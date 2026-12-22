import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { EnderecosDeEmail, type EnderecoConhecido } from "@/components/crm/EnderecosDeEmail";
import { SeletorDeContato } from "@/components/crm/SeletorDeContato";
import { ChevronDown, FileText, Loader2, Send, Variable } from "@/components/icones";
import { BarraDeMensagem, Campo, SeletorComBusca } from "@/components/padrao";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/contexts/AuthContext";
import { useContactsPicker } from "@/hooks/queries/useContacts";
import { useDealsPicker } from "@/hooks/queries/useDeals";
import { useEmailConnections } from "@/hooks/queries/useEmails";
import { useAcao } from "@/hooks/useAcao";
import { useOrg } from "@/hooks/useOrg";
import { useFechamento, useRascunho, type Fechamento } from "@/hooks/useRascunho";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { nomeDoContato } from "@/lib/contato-formato";
import {
  enderecoValido, paraHtml, paraTexto, preencherVariaveis, separarEnderecos, VARIAVEIS_DO_EMAIL, variaveisSobrando,
} from "@/lib/email-composto";
import { erroDaFuncao, gravar } from "@/lib/erro-supabase";

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onSent?: () => void;
  defaultTo?: string;
  defaultContactId?: string;
  defaultDealId?: string;
  defaultSubject?: string;
  defaultBody?: string;
}

export function EmailComposeModal({ open, onOpenChange, ...resto }: Props) {
  const fechamento = useFechamento(() => onOpenChange(false));
  return (
    <>
      <Dialog open={open} onOpenChange={(o) => { if (!o) fechamento.fechar(); }}>
        <DialogContent className="sm:max-w-2xl">
          {/* Só existe aberto: cada abertura começa limpa e nada é lido antes dela. */}
          <Compor {...resto} fechamento={fechamento} onFechar={() => onOpenChange(false)} />
        </DialogContent>
      </Dialog>
      {fechamento.pergunta}
    </>
  );
}

type Endereco = string | { email?: string } | null;

function Compor({ onFechar, fechamento, onSent, defaultTo, defaultContactId, defaultDealId, defaultSubject, defaultBody }: Omit<Props, "open" | "onOpenChange"> & {
  onFechar: () => void;
  fechamento: Fechamento;
}) {
  const { orgId } = useOrg();
  const { user, profile, isAdmin } = useAuth();
  const { toast } = useToast();
  const agir = useAcao();
  const cache = useQueryClient();
  const conexoes = useEmailConnections();
  const { data: contatos = [] } = useContactsPicker();
  const { data: negocios = [] } = useDealsPicker();

  const [to, setTo] = useState(defaultTo ?? "");
  const [cc, setCc] = useState("");
  const [cco, setCco] = useState("");
  const [comCopia, setComCopia] = useState(false);
  const [assunto, setAssunto] = useState(defaultSubject ?? "");
  const [corpo, setCorpo] = useState(defaultBody ?? "");
  const [contatoId, setContatoId] = useState(defaultContactId || "none");
  const [negocioId, setNegocioId] = useState(defaultDealId || "none");
  const [enviando, setEnviando] = useState(false);
  const campoDoCorpo = useRef<HTMLTextAreaElement>(null);
  // Só o que foi escrito: o destinatário muitas vezes entra sozinho, pelo contato.
  useRascunho(fechamento, { assunto, corpo }, { ocupado: enviando });

  const contato = useQuery({
    queryKey: ["contacts", orgId, "para-email", contatoId],
    enabled: contatoId !== "none",
    queryFn: async () => (await supabase.from("contacts").select("first_name, last_name, email, metadata, company:companies(name)")
      .eq("id", contatoId).maybeSingle().throwOnError()).data,
  });
  const modelosKey = ["email-modelos", orgId];
  const { data: modelos = [] } = useQuery({
    queryKey: modelosKey,
    enabled: !!orgId,
    queryFn: async () => (await supabase.from("email_templates").select("id, name, subject, body_html").eq("org_id", orgId!).order("name").limit(200).throwOnError()).data ?? [],
  });
  /** Quem já apareceu nas conversas. As 500 mais recentes bastam para sugerir. */
  const { data: historico = [] } = useQuery({
    queryKey: ["emails", orgId, "enderecos"],
    enabled: !!orgId,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => (await supabase.from("emails").select("from_email, to_emails, cc_emails").eq("org_id", orgId!)
      .order("created_at", { ascending: false }).limit(500).throwOnError()).data ?? [],
  });

  // O endereço do contato entra quando o campo ainda está vazio: nunca por cima do digitado.
  const emailDoContato = contato.data?.email ?? "";
  useEffect(() => { if (emailDoContato) setTo((t) => t || emailDoContato); }, [emailDoContato]);

  const conhecidos = useMemo(() => {
    const mapa = new Map<string, EnderecoConhecido>();
    for (const c of contatos) if (c.email) mapa.set(c.email.toLowerCase(), { email: c.email, name: nomeDoContato(c.first_name, c.last_name) });
    const somar = (bruto: Endereco) => {
      const email = typeof bruto === "string" ? bruto : bruto?.email ?? "";
      if (enderecoValido(email) && !mapa.has(email.toLowerCase())) mapa.set(email.toLowerCase(), { email });
    };
    for (const e of historico) [e.from_email, ...((e.to_emails ?? []) as Endereco[]), ...((e.cc_emails ?? []) as Endereco[])].forEach(somar);
    return [...mapa.values()];
  }, [contatos, historico]);

  const opcoesDeNegocio = useMemo(
    () => negocios.filter((d) => contatoId === "none" || d.contact_id === contatoId).map((d) => ({ valor: d.id, rotulo: d.title })),
    [negocios, contatoId],
  );

  const minhaConta = conexoes.data?.find((c) => c.user_id === user?.id);
  const semConta = conexoes.isSuccess && !minhaConta;
  const empresaManual = (contato.data?.metadata as { empresa_manual?: string } | null)?.empresa_manual;
  const dados = {
    primeiro_nome: contato.data?.first_name, sobrenome: contato.data?.last_name, email: contato.data?.email,
    empresa: contato.data?.company?.name ?? empresaManual, dono_nome: profile?.name,
  };

  const escolherContato = (id: string) => {
    setContatoId(id);
    setNegocioId("none");
    // Trocar de pessoa troca o destinatário que veio dela.
    if (to === emailDoContato) setTo("");
  };

  const inserirVariavel = (codigo: string) => {
    const campo = campoDoCorpo.current;
    const [de, ate] = campo ? [campo.selectionStart, campo.selectionEnd] : [corpo.length, corpo.length];
    setCorpo(corpo.slice(0, de) + codigo + corpo.slice(ate));
    requestAnimationFrame(() => { campo?.focus(); campo?.setSelectionRange(de + codigo.length, de + codigo.length); });
  };

  const salvarModelo = () => agir(async () => {
    await gravar(supabase.from("email_templates").insert({
      org_id: orgId!, name: assunto.trim(), subject: assunto.trim(), body_html: paraHtml(corpo), created_by: user?.id,
    }));
    await cache.invalidateQueries({ queryKey: modelosKey });
  }, { ok: "Modelo salvo", detalhe: "Aparece em Modelos para toda a equipe.", erro: "Não foi possível salvar o modelo" });

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    if (enviando) return;
    const recusar = (title: string, description?: string) => toast({ title, description, variant: "destructive" });

    const listas = [to, cc, cco].map(separarEnderecos);
    const invalido = listas.flat().find((x) => !enderecoValido(x));
    if (invalido) return recusar("Endereço inválido", `Confira “${invalido}”.`);

    const subject = preencherVariaveis(assunto.trim(), dados);
    const texto = preencherVariaveis(corpo, dados);
    const sobrando = variaveisSobrando(`${subject} ${texto}`);
    if (sobrando.length > 0) {
      return recusar(`Falta preencher ${sobrando.join(", ")}`, contatoId === "none" ? "Escolha o contato ou apague do texto." : "O contato não tem esse dado. Apague do texto ou complete a ficha.");
    }

    setEnviando(true);
    const ok = await agir(async () => {
      const erro = await erroDaFuncao(await supabase.functions.invoke("gmail-send", {
        body: {
          org_id: orgId, user_id: user?.id,
          contact_id: contatoId !== "none" ? contatoId : null,
          deal_id: negocioId !== "none" ? negocioId : null,
          to: listas[0], cc: listas[1], bcc: listas[2],
          subject, html: paraHtml(texto),
        },
      }));
      if (erro) throw { message: erro };
    }, { ok: "E-mail enviado", erro: "Não foi possível enviar o e-mail" });
    setEnviando(false);
    if (!ok) return;
    onFechar();
    onSent?.();
  };

  const pronto = to.trim() !== "" && assunto.trim() !== "" && corpo.trim() !== "" && !semConta;

  return (
    <>
      <DialogHeader>
        <DialogTitle>Novo e-mail</DialogTitle>
        <DialogDescription>{minhaConta ? `Sai de ${minhaConta.email_address} e fica no histórico.` : "Sai pela sua conta e fica no histórico."}</DialogDescription>
      </DialogHeader>
      <form onSubmit={enviar} className="space-y-3">
        {semConta && (
          <BarraDeMensagem tom="atencao" acao={<Button size="sm" variant="outline" className="mr-1 shrink-0" asChild><Link to="/settings/email">Conectar</Link></Button>}>
            Conecte seu e-mail para enviar daqui.
          </BarraDeMensagem>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <Campo rotulo="Contato">
            {(p) => <SeletorDeContato id={p.id} contatos={contatos} valor={contatoId} aoMudar={escolherContato} permitirNenhum />}
          </Campo>
          <Campo rotulo="Negócio">
            {(p) => (
              <SeletorComBusca id={p.id} opcoes={opcoesDeNegocio} valor={negocioId} aoMudar={setNegocioId} permitirNenhum
                textoDaBusca="Buscar negócio" textoVazio="Nenhum negócio encontrado." />
            )}
          </Campo>
        </div>

        <Campo rotulo="Para"><EnderecosDeEmail value={to} onChange={setTo} suggestions={conhecidos} placeholder="nome@clinica.com.br" /></Campo>
        {comCopia ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo rotulo="Cc"><EnderecosDeEmail value={cc} onChange={setCc} suggestions={conhecidos} /></Campo>
            <Campo rotulo="Cco"><EnderecosDeEmail value={cco} onChange={setCco} suggestions={conhecidos} /></Campo>
          </div>
        ) : (
          <Button type="button" variant="link" className="h-auto p-0" onClick={() => setComCopia(true)}>Adicionar cópia</Button>
        )}
        <Campo rotulo="Assunto"><Input value={assunto} onChange={(e) => setAssunto(e.target.value)} /></Campo>

        <div className="flex flex-wrap items-center gap-1">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button type="button" variant="ghost" size="sm"><FileText aria-hidden="true" />Modelos<ChevronDown aria-hidden="true" className="!h-3 !w-3" /></Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="max-h-72 w-72 overflow-y-auto">
              {modelos.map((m) => (
                <DropdownMenuItem key={m.id} onSelect={() => { setAssunto(m.subject); setCorpo(paraTexto(m.body_html)); }}><span className="truncate">{m.name}</span></DropdownMenuItem>
              ))}
              {modelos.length === 0 && <p className="px-2 py-3 text-sm text-muted-foreground">Nenhum modelo salvo.</p>}
              {/* Só admin: é a regra de acesso da tabela, e um botão que o banco recusa é pior que nenhum. */}
              {isAdmin && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem disabled={!assunto.trim() || !corpo.trim()} onSelect={() => void salvarModelo()}>Salvar este e-mail como modelo</DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button type="button" variant="ghost" size="sm"><Variable aria-hidden="true" />Inserir dado do contato<ChevronDown aria-hidden="true" className="!h-3 !w-3" /></Button>
            </DropdownMenuTrigger>
            {/* O foco volta para o texto, e não para o botão: é lá que a pessoa continua. */}
            <DropdownMenuContent align="start" onCloseAutoFocus={(e) => e.preventDefault()}>
              {VARIAVEIS_DO_EMAIL.map((v) => <DropdownMenuItem key={v.codigo} onSelect={() => inserirVariavel(v.codigo)}>{v.rotulo}</DropdownMenuItem>)}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        <Textarea ref={campoDoCorpo} aria-label="Mensagem" value={corpo} onChange={(e) => setCorpo(e.target.value)} placeholder="Escreva a mensagem" rows={10} />

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => fechamento.fechar()} disabled={enviando}>Cancelar</Button>
          <Button type="submit" disabled={!pronto || enviando}>
            {enviando ? <Loader2 aria-hidden="true" className="animate-spin" /> : <Send aria-hidden="true" />}{enviando ? "Enviando…" : "Enviar"}
          </Button>
        </DialogFooter>
      </form>
    </>
  );
}
