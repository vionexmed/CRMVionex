import { useMemo, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useOrg } from "@/hooks/useOrg";
import { useAuth } from "@/contexts/AuthContext";
import {
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CamposExtras } from "@/components/crm/CamposExtras";
import { Escolher } from "@/components/crm/Ficha";
import { Loader2 } from "@/components/icones";
import { Campo, SeletorComBusca } from "@/components/padrao";
import { avisar } from "@/components/padrao/avisar";
import { useFechamento, useRascunho, type Fechamento } from "@/hooks/useRascunho";
import { useToast } from "@/hooks/use-toast";
import { PhoneInput } from "@/components/ui/phone-input";
import { AREAS_ATUACAO, PAISES } from "@/lib/contact-options";
import { SeletorDeOrigem } from "@/components/crm/SeletorDeOrigem";
import { useCamposPersonalizados } from "@/hooks/queries/useCamposPersonalizados";
import { obrigatorioFaltando, type ValoresExtras } from "@/lib/campos-extras";
import { mensagemErro } from "@/lib/erro-supabase";
import type { Database } from "@/integrations/supabase/types";

type Company = Database["public"]["Tables"]["companies"]["Row"];

interface ContactCreateModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: () => void;
  companies: Company[];
  /** O nome digitado na busca e a empresa da ficha de onde se veio. */
  nomeInicial?: string;
  empresaInicial?: string | null;
}

export function ContactCreateModal({ open, onOpenChange, ...resto }: ContactCreateModalProps) {
  const fechamento = useFechamento(() => onOpenChange(false));
  return (
    <>
      <Dialog open={open} onOpenChange={(o) => { if (!o) fechamento.fechar(); }}>
        <DialogContent className="sm:max-w-lg">
          {/* Só existe aberto: cada cadastro começa em branco. */}
          <NovoContato {...resto} fechamento={fechamento} onFechar={() => onOpenChange(false)} />
        </DialogContent>
      </Dialog>
      {fechamento.pergunta}
    </>
  );
}

function NovoContato({ onCreated, companies, nomeInicial = "", empresaInicial, fechamento, onFechar }:
  Omit<ContactCreateModalProps, "open" | "onOpenChange"> & { fechamento: Fechamento; onFechar: () => void }) {
  const navigate = useNavigate();
  const { orgId } = useOrg();
  const { user } = useAuth();
  const { toast } = useToast();

  const [saving, setSaving] = useState(false);
  const [fullName, setFullName] = useState(nomeInicial);
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [phoneValid, setPhoneValid] = useState(false);
  const [companyId, setCompanyId] = useState(empresaInicial || "none");
  const [companyName, setCompanyName] = useState("");
  const [pais, setPais] = useState("");
  const [cidade, setCidade] = useState("");
  const [areaAtuacao, setAreaAtuacao] = useState("");
  const [interesse, setInteresse] = useState("");
  /* Origem, e o padrão continua sendo "manual" -- que é o que este formulário
     gravava fixo. A diferença é que agora dá para dizer outra coisa: quem
     cadastra à mão o lead que veio de indicação, de evento ou de campanha
     sabe disso na hora, e era a única hora em que se sabia. Depois vira
     arqueologia. */
  const [origem, setOrigem] = useState("manual");
  /** Aqui, só os obrigatórios: os outros se completam na ficha. */
  const campos = useCamposPersonalizados("contacts").filter((c) => c.is_required);
  const [extras, setExtras] = useState<ValoresExtras>({});
  const empresas = useMemo(() => companies.map((c) => ({ valor: c.id, rotulo: c.name, busca: c.domain })), [companies]);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useRascunho(fechamento, { fullName, email, phone, companyId, companyName, pais, cidade, areaAtuacao, interesse, origem, extras }, { ocupado: saving });

  const validate = () => {
    const errs: Record<string, string> = {};
    if (!fullName.trim()) errs.fullName = "Nome é obrigatório";
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errs.email = "E-mail inválido";
    if (phone && !phoneValid) errs.phone = "Telefone inválido (inclua DDI + DDD)";
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!orgId || saving || !validate()) return;
    const faltando = obrigatorioFaltando(campos, extras);
    if (faltando) { toast({ title: `Preencha “${faltando.field_label}”`, variant: "destructive" }); return; }
    setSaving(true);

    const [first, ...rest] = fullName.trim().split(/\s+/);
    const last = rest.join(" ") || null;

    // Se digitou nome de empresa manualmente e não selecionou uma existente,
    // salvamos no título/metadata
    const resolvedCompanyId = companyId !== "none" ? companyId : null;

    const { data: novo, error } = await supabase.from("contacts").insert({
      org_id: orgId,
      first_name: first,
      last_name: last,
      email: email || null,
      phone: phone || null,
      title: areaAtuacao || null,
      // Nem `status` nem `lifecycle_stage`: o default da coluna é 'lead', que é
      // o certo -- pessoa nova entra na boca do funil.
      //
      // Havia `status: "prospect"` aqui, e não era enfeite. O trigger deriva o
      // ciclo de vida do status no INSERT, e 'prospect' vira 'qualified' -- ou
      // seja, todo contato cadastrado à mão nascia QUALIFICADO sem ninguém ter
      // qualificado, e por isso nunca aparecia na tela de Leads. Escrever
      // 'lead' explicitamente seria inócuo: nesse ramo do trigger o status
      // vence de todo jeito. O que resolve é não escrever o status.
      owner_id: user?.id,
      company_id: resolvedCompanyId,
      metadata: {
        ...extras,
        source: origem || "manual",
        pais,
        cidade,
        area_atuacao: areaAtuacao,
        interesse,
        empresa_manual: companyId === "none" ? companyName : "",
        responsavel_cadastro: user?.email || "",
      } as never,
    }).select("id").single();

    setSaving(false);
    if (error) {
      toast({ title: "Não foi possível criar o contato", description: mensagemErro(error), variant: "destructive" });
      return;
    }
    onFechar();
    onCreated();
    avisar({ titulo: "Contato criado", detalhe: fullName.trim(), acao: { rotulo: "Abrir", aoClicar: () => navigate(`/contacts?id=${novo.id}`) } });
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>Novo contato</DialogTitle>
        <DialogDescription>{campos.length > 0 ? "Só o nome e os campos marcados são obrigatórios." : "Só o nome é obrigatório."}</DialogDescription>
      </DialogHeader>
      <form onSubmit={handleCreate} noValidate className="space-y-3">
        <Campo rotulo="Nome completo" erro={errors.fullName}>
          <Input value={fullName} onChange={(e) => { setFullName(e.target.value); setErrors({}); }} placeholder="Ex.: Ana Beatriz Costa" autoFocus />
        </Campo>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Campo rotulo="Telefone" erro={errors.phone}>
            <PhoneInput value={phone} onChange={(e164, valid) => { setPhone(e164); setPhoneValid(valid); }} />
          </Campo>
          <Campo rotulo="E-mail" erro={errors.email}>
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nome@clinica.com.br" />
          </Campo>
        </div>
        <Campo rotulo="Empresa">
          {(p) => companies.length > 0 ? (
            <SeletorComBusca id={p.id} opcoes={empresas} valor={companyId} aoMudar={setCompanyId} permitirNenhum rotuloNenhum="Nenhuma"
              textoDaBusca="Buscar empresa" textoVazio="Nenhuma empresa encontrada." />
          ) : (
            <Input {...p} value={companyName} onChange={(e) => setCompanyName(e.target.value)} placeholder="Nome da empresa" />
          )}
        </Campo>
        <div className="grid grid-cols-2 gap-3">
          <Campo rotulo="Cidade"><Input value={cidade} onChange={(e) => setCidade(e.target.value)} placeholder="Ex.: São Paulo" /></Campo>
          <Campo rotulo="País"><Escolher valor={pais} aoMudar={setPais} opcoes={PAISES.map((v) => [v, v])} /></Campo>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {/* O mesmo campo (`title`) que a lista de Contatos chama de "Especialidade". */}
          <Campo rotulo="Especialidade"><Escolher valor={areaAtuacao} aoMudar={setAreaAtuacao} opcoes={AREAS_ATUACAO.map((v) => [v, v])} vazio="Nenhuma" /></Campo>
          <Campo rotulo="Origem">{(p) => <SeletorDeOrigem id={p.id} valor={origem} aoMudar={setOrigem} permitirVazio={false} />}</Campo>
        </div>
        <Campo rotulo="Produto de interesse">
          <Input value={interesse} onChange={(e) => setInteresse(e.target.value)} placeholder="Ex.: ondas de choque" />
        </Campo>
        <CamposExtras campos={campos} valores={extras} onChange={(k, v) => setExtras((x) => ({ ...x, [k]: v }))} />
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => fechamento.fechar()} disabled={saving}>Cancelar</Button>
          <Button type="submit" disabled={saving}>{saving && <Loader2 aria-hidden="true" className="animate-spin" />}Criar contato</Button>
        </DialogFooter>
      </form>
    </>
  );
}
