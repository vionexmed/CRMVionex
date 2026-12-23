import { useEffect, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Settings2 } from "@/components/icones";
import { CartaoDeIntegracao } from "@/components/integrations/CartaoDeIntegracao";
import { useContextoDoPainel } from "@/components/integrations/contexto-do-painel";
import { LogoTelefone } from "@/components/integrations/logos-de-integracao";
import { PainelDeIntegracao } from "@/components/integrations/PainelDeIntegracao";
import { LinkExterno, Passos } from "@/components/integrations/Passos";
import { Campo } from "@/components/padrao";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { telefoneKey, useTelefone } from "@/hooks/queries/useLigacoes";
import { useAcao } from "@/hooks/useAcao";
import { useOrg } from "@/hooks/useOrg";
import { chamarFuncao } from "@/lib/api/funcoes";
import { formatarTelefone } from "@/lib/contato-formato";

const DESCRICAO = "Ligue pela ficha, com gravação e resumo";
const PASSOS = [
  { titulo: "Crie a conta na Twilio", detalhe: <>Em <LinkExterno href="https://www.twilio.com/try-twilio">twilio.com</LinkExterno>, em nome da empresa. É dela que sai a cobrança por minuto.</> },
  { titulo: "Compre um número do Brasil", detalhe: "Em Phone Numbers, “Buy a number”, com voz. A Twilio pede CNPJ e comprovante de endereço, e a análise leva alguns dias." },
  { titulo: "Libere ligações para o Brasil", detalhe: "Em Voice, Settings, “Geo permissions”, marque Brazil. Sem isso, nenhuma ligação sai." },
  { titulo: "Cole os dois códigos", detalhe: "Na página inicial da conta estão o Account SID e o Auth Token." },
];
const VAZIO = { conta: "", auth_token: "", numero: "", deepgram_key: "", anthropic_key: "", gravar: true, avisar: true };

export function CartaoDoTelefone() {
  const { abrir, aberto, fechar } = useContextoDoPainel();
  const { orgId } = useOrg();
  const { data: conta } = useTelefone();
  const cache = useQueryClient();
  const agir = useAcao();
  const [form, setForm] = useState(VAZIO);
  const [numeros, setNumeros] = useState<{ numero: string; nome: string }[]>([]);
  const [ocupado, setOcupado] = useState(false);
  const campo = (c: Partial<typeof VAZIO>) => setForm((f) => ({ ...f, ...c }));

  useEffect(() => {
    if (aberto !== "telefone") return;
    setNumeros([]);
    setForm({ ...VAZIO, numero: conta?.numero ?? "", gravar: conta?.gravar ?? true, avisar: conta?.avisar ?? true });
  }, [aberto, conta]);

  const fazer = async (acao: () => Promise<unknown>, textos: { ok?: string; detalhe?: string; erro: string }) => {
    setOcupado(true);
    const ok = await agir(acao, textos);
    setOcupado(false);
    void cache.invalidateQueries({ queryKey: telefoneKey(orgId!) });
    return ok;
  };

  const novaConta = !!form.conta.trim() || !!form.auth_token.trim();
  const buscar = () => fazer(async () => {
    const r = await chamarFuncao<{ numeros: typeof numeros }>("telefonia-conectar", { acao: "numeros", conta: form.conta, auth_token: form.auth_token });
    if (!r.numeros.length) throw { message: "Esta conta ainda não tem número com voz." };
    setNumeros(r.numeros);
    campo({ numero: r.numeros.some((n) => n.numero === form.numero) ? form.numero : r.numeros[0].numero });
  }, { erro: "Não deu para buscar os números" });

  const pronto = !!form.numero && (numeros.length > 0 || (!!conta && !novaConta));
  const salvar = async (e: FormEvent) => {
    e.preventDefault();
    if (ocupado) return;
    if (!pronto) { void buscar(); return; }
    if (await fazer(() => chamarFuncao("telefonia-conectar", { acao: "salvar", ...form }), { ok: conta ? "Telefone atualizado" : "Telefone conectado", detalhe: conta ? undefined : "O botão Ligar já aparece nas fichas.", erro: "Não deu para salvar" })) fechar();
  };
  const alternar = (ligada: boolean) => {
    void fazer(() => chamarFuncao("telefonia-conectar", { acao: "alternar", ligada }), { erro: "Não deu para mudar o telefone" });
  };

  const estado = conta?.ligada ? "ativo" : "disponivel";
  const guardada = "Por segurança, a chave salva não aparece. Deixe vazio para manter.";
  return (
    <>
      <CartaoDeIntegracao
        recurso="ligacao" icone={LogoTelefone} nome="Telefone" descricao={DESCRICAO} estado={estado} aoAlternar={conta ? alternar : undefined}
        nota={conta ? <p className="text-sm tabular-nums">{formatarTelefone(conta.numero)}</p> : undefined}
        acoes={<Button variant="outline" size="sm" onClick={() => abrir("telefone")}><Settings2 />{conta ? "Gerenciar" : "Conectar"}</Button>}
      />
      <PainelDeIntegracao chave="telefone" nome="Telefone" icone={LogoTelefone} descricao={DESCRICAO} estado={estado} aoAlternarAtivo={conta ? alternar : undefined}
        rodape={
          <>
            <Button variant="outline" onClick={fechar}>Cancelar</Button>
            <Button type="submit" form="form-telefone" disabled={ocupado || (!pronto && !novaConta)}>{ocupado ? "Aguarde…" : pronto ? "Salvar" : "Buscar números"}</Button>
          </>
        }>
        <form id="form-telefone" onSubmit={(e) => void salvar(e)} className="space-y-5">
          {!conta && <Passos passos={PASSOS} />}
          <Campo rotulo="Account SID" ajuda={conta ? "Só para trocar de conta." : undefined}>
            <Input autoComplete="off" className="font-mono" placeholder="AC…" value={form.conta} onChange={(e) => { campo({ conta: e.target.value }); setNumeros([]); }} />
          </Campo>
          <Campo rotulo="Auth Token" ajuda={conta ? guardada : undefined}>
            <Input type="password" autoComplete="off" className="font-mono" value={form.auth_token} onChange={(e) => { campo({ auth_token: e.target.value }); setNumeros([]); }} />
          </Campo>
          {pronto && (
            <Campo rotulo="Número que aparece para o cliente">
              {(p) => numeros.length ? (
                <Select value={form.numero} onValueChange={(numero) => campo({ numero })}>
                  <SelectTrigger {...p}><SelectValue /></SelectTrigger>
                  <SelectContent>{numeros.map((n) => <SelectItem key={n.numero} value={n.numero}>{formatarTelefone(n.numero)}</SelectItem>)}</SelectContent>
                </Select>
              ) : (
                <div className="flex items-center gap-2"><Input {...p} readOnly value={formatarTelefone(form.numero)} /><Button type="button" variant="outline" disabled={ocupado} onClick={() => void buscar()}>Trocar</Button></div>
              )}
            </Campo>
          )}
          <div className="space-y-3">
            <Marcar valor={form.gravar} mudar={(gravar) => campo({ gravar })}>Gravar as ligações</Marcar>
            <Marcar valor={form.gravar && form.avisar} travado={!form.gravar} mudar={(avisar) => campo({ avisar })}>Avisar o cliente, ao atender, que a ligação é gravada</Marcar>
          </div>
          <Campo rotulo="Chave da Deepgram, para transcrever" ajuda={conta?.transcreve ? guardada : <>Opcional. Crie em <LinkExterno href="https://console.deepgram.com">console.deepgram.com</LinkExterno>.</>}>
            <Input type="password" autoComplete="off" className="font-mono" value={form.deepgram_key} onChange={(e) => campo({ deepgram_key: e.target.value })} />
          </Campo>
          <Campo rotulo="Chave da Anthropic, para resumir" ajuda={conta?.resume ? guardada : <>Opcional. Crie em <LinkExterno href="https://platform.claude.com">platform.claude.com</LinkExterno>.</>}>
            <Input type="password" autoComplete="off" className="font-mono" value={form.anthropic_key} onChange={(e) => campo({ anthropic_key: e.target.value })} />
          </Campo>
        </form>
      </PainelDeIntegracao>
    </>
  );
}

function Marcar({ valor, mudar, travado, children }: { valor: boolean; mudar: (v: boolean) => void; travado?: boolean; children: string }) {
  return <label className="flex items-center gap-2 text-sm"><Checkbox checked={valor} disabled={travado} onCheckedChange={(v) => mudar(v === true)} />{children}</label>;
}
