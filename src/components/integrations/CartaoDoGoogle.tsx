import { useEffect, useState, type FormEvent } from "react";
import { Settings2 } from "@/components/icones";
import { CartaoDeIntegracao } from "@/components/integrations/CartaoDeIntegracao";
import { useContextoDoPainel } from "@/components/integrations/contexto-do-painel";
import { LogoGmail } from "@/components/integrations/logos-de-integracao";
import { PainelDeIntegracao } from "@/components/integrations/PainelDeIntegracao";
import { SeloComPonto } from "@/components/layout/ListaV1";
import { BarraDeMensagem, Campo } from "@/components/padrao";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/contexts/AuthContext";
import { useContasDeEmailDaEquipe, useCredencialDoGoogle, useRelerIntegracoes } from "@/hooks/queries/useIntegracoes";
import { useAcao } from "@/hooks/useAcao";
import { chamarFuncao } from "@/lib/api/funcoes";
import { formatarData, pluralizar } from "@/lib/formato";

const MOTIVOS: Record<string, string> = { credenciais_trocadas: "Reconectar: credencial trocada", token_revogado: "Reconectar: acesso revogado" };

/**
 * A credencial da EMPRESA no Google; cada pessoa conecta o próprio Gmail em Meu e-mail. O
 * que não é de contato, empresa ou negócio fica só com quem conectou (política `emails_select`).
 * Vai por edge function, que confere com o Google e marca as contas que precisam reconectar.
 */
export function CartaoDoGoogle() {
  const { abrir, aberto, fechar } = useContextoDoPainel();
  const { isAdmin } = useAuth();
  const { data: credencial } = useCredencialDoGoogle();
  const { data: contas = [] } = useContasDeEmailDaEquipe();
  const reler = useRelerIntegracoes();
  const agir = useAcao();
  const [id, setId] = useState("");
  const [segredo, setSegredo] = useState("");
  const [trocando, setTrocando] = useState(false);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (aberto === "google-oauth") { setId(""); setSegredo(""); setTrocando(false); }
  }, [aberto]);

  const configurada = !!credencial?.configurada;
  const editando = !configurada || trocando;
  const completo = !!id.trim() && !!segredo.trim();

  const salvar = async (e: FormEvent) => {
    e.preventDefault();
    if (!completo || salvando) return;
    setSalvando(true);
    const ok = await agir(() => chamarFuncao("gmail-credentials-save", { client_id: id.trim(), client_secret: segredo.trim() }),
      { ok: "Credencial conferida e salva", detalhe: contas.length > 0 ? "Quem precisar reconectar vê o aviso em Meu e-mail." : undefined, erro: "Credencial recusada" });
    setSalvando(false);
    if (!ok) return;
    void reler();
    fechar();
  };

  const estado = configurada ? "ativo" as const : "disponivel" as const;
  return (
    <>
      <CartaoDeIntegracao
        recurso="email" icone={LogoGmail} nome="Gmail da equipe" estado={estado}
        descricao={configurada
          ? contas.length > 0 ? `${contas.length} ${pluralizar(contas.length, "conta conectada", "contas conectadas")}` : "Pronto: cada pessoa já pode conectar a conta dela"
          : "Cadastre a credencial do Google uma vez para a empresa"}
        acoes={<Button variant="outline" size="sm" onClick={() => abrir("google-oauth")}><Settings2 />{configurada ? "Gerenciar" : "Conectar"}</Button>}
      />
      <PainelDeIntegracao
        chave="google-oauth" nome="Gmail da equipe" icone={LogoGmail} estado={estado}
        descricao="Cada pessoa conecta a própria conta. A equipe só vê os e-mails ligados a um cliente."
        rodape={editando ? (
          <>
            <Button variant="outline" onClick={() => (trocando ? setTrocando(false) : fechar())}>Cancelar</Button>
            <Button type="submit" form="form-google" disabled={!completo || salvando}>{salvando ? "Conferindo…" : "Salvar"}</Button>
          </>
        ) : (
          <Button variant="outline" onClick={() => setTrocando(true)}>Trocar credencial</Button>
        )}
      >
        {credencial?.origem === "legado" && (
          <BarraDeMensagem tom="atencao">Esta credencial está guardada do jeito antigo. Clique em Trocar credencial e cadastre a mesma para protegê-la. Ninguém precisa reconectar.</BarraDeMensagem>
        )}
        {editando && (
          <form id="form-google" onSubmit={(e) => void salvar(e)} className="space-y-4">
            {trocando && contas.length > 0 && (
              <BarraDeMensagem tom="atencao">
                {contas.length === 1 ? "1 conta conectada precisará" : `${contas.length} contas conectadas precisarão`} reconectar depois da troca.
              </BarraDeMensagem>
            )}
            <Campo rotulo="Client ID">
              <Input autoComplete="off" className="font-mono" placeholder="000000000000-xxxx.apps.googleusercontent.com" value={id} onChange={(e) => setId(e.target.value)} />
            </Campo>
            <Campo rotulo="Client Secret" ajuda="Conferido com o Google antes de salvar. Depois disso, não aparece mais.">
              <Input type="password" autoComplete="off" className="font-mono" placeholder="GOCSPX-…" value={segredo} onChange={(e) => setSegredo(e.target.value)} />
            </Campo>
          </form>
        )}
        {/* A RLS mostra a equipe inteira só a quem administra. Para os demais, a lista pareceria
            dizer que ninguém mais conectou. */}
        {isAdmin && !editando && (contas.length > 0 ? (
          <section>
            <h3 className="mb-2 vx-titulo-item">Contas conectadas</h3>
            <ul className="divide-y divide-border rounded-lg border border-border">
              {contas.map((c) => (
                <li key={c.id} className="flex min-h-row items-center gap-3 px-3 py-2 text-sm">
                  <span className="min-w-0 flex-1 truncate">{c.email_address}</span>
                  {c.invalid_since
                    ? <SeloComPonto tom="perigo">{MOTIVOS[c.invalid_reason ?? ""] ?? "Reconectar"}</SeloComPonto>
                    : <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{c.connected_at ? `Desde ${formatarData(c.connected_at)}` : "Conectada"}</span>}
                </li>
              ))}
            </ul>
          </section>
        ) : (
          <p className="text-sm text-muted-foreground">Ninguém conectou ainda. Cada pessoa faz isso em Configurações, na seção Meu e-mail.</p>
        ))}
      </PainelDeIntegracao>
    </>
  );
}
