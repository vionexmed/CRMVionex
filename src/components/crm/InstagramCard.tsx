import { useEffect, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { ExternalLink, Settings2 } from "@/components/icones";
import { LinhaParaCopiar } from "@/components/integrations/BlocoDeCodigo";
import { CartaoDeIntegracao } from "@/components/integrations/CartaoDeIntegracao";
import { useContextoDoPainel } from "@/components/integrations/contexto-do-painel";
import { LogoInstagram } from "@/components/integrations/logos-de-integracao";
import { PainelDeIntegracao } from "@/components/integrations/PainelDeIntegracao";
import { LinkExterno, Passos } from "@/components/integrations/Passos";
import { BarraDeMensagem, Campo, ConfirmarExclusao } from "@/components/padrao";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { integracoesKey } from "@/hooks/queries/useIntegracoes";
import { useAcao } from "@/hooks/useAcao";
import { useOrg } from "@/hooks/useOrg";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { chamarFuncao } from "@/lib/api/funcoes";
import { gravar } from "@/lib/erro-supabase";
import { formatarData, pluralizar } from "@/lib/formato";
import { enderecoPublico } from "@/lib/endereco-publico";
import { concluirAutorizacao } from "@/lib/api/autorizacao";

/** Os códigos que o callback da Meta devolve na URL. */
const MOTIVOS: Record<string, string> = {
  state_expirou: "A autorização demorou demais. Tente de novo.",
  state_invalido: "A resposta do Instagram não pôde ser validada. Tente de novo.",
  faltou_codigo: "O Instagram não devolveu o código de autorização.",
  app_nao_configurado: "Faltam o ID e a chave secreta do app. Cadastre os dois em Credenciais.",
  troca_falhou: "O Instagram recusou a autorização. Confira a chave secreta do app.",
  gravar_conexao: "A conta foi autorizada, mas não foi possível salvar a conexão.",
  gravar_segredo: "A conta foi autorizada, mas não foi possível salvar a credencial.",
  webhook_nao_assinado: "Dá para enviar, mas não para receber mensagens. Reconecte para tentar de novo.",
  instagram_recusou: "O Instagram recusou a autorização.",
  outra_pessoa: "A autorização foi iniciada por outra pessoa. Clique em Conectar com a sua conta do CRM.",
  conta_de_outra_empresa: "Esta conta já está conectada em outra empresa do CRM. Desconecte lá primeiro.",
  erro_inesperado: "Algo falhou no meio do caminho.",
};

const WEBHOOK = enderecoPublico("instagram-webhook");
const CALLBACK = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/instagram-oauth-callback`;

function useInstagram() {
  const { orgId } = useOrg();
  const conexao = useQuery({
    queryKey: [...integracoesKey(orgId ?? ""), "instagram"],
    enabled: !!orgId,
    queryFn: async () => {
      const { data } = await supabase.from("instagram_connections")
        .select("id, username, webhook_verify_token, le_comentarios, ultimo_erro")
        .eq("org_id", orgId!).eq("is_active", true)
        .order("connected_at", { ascending: true }).limit(1).maybeSingle().throwOnError();
      if (!data) return null;
      // O vencimento vem de uma função: o token mora numa tabela sem nenhuma policy, e ler dali
      // pelo navegador devolveria "sem vencimento" para uma conexão boa.
      const { data: venceEm } = await supabase.rpc("instagram_token_vence_em", { _connection_id: data.id });
      return { ...data, venceEm: (venceEm as string | null) ?? null };
    },
  });
  // O navegador não lê a credencial do app: pergunta se ela existe e de onde vem.
  const app = useQuery({
    queryKey: [...integracoesKey(orgId ?? ""), "instagram-app"],
    enabled: !!orgId,
    retry: false,
    queryFn: () => chamarFuncao<{ configurado?: boolean; origem?: string }>("instagram-oauth-start", { verificar: true }),
  });
  return { conexao, app };
}

export function InstagramCard() {
  const { orgId } = useOrg();
  const { abrir, aberto, fechar } = useContextoDoPainel();
  const { toast } = useToast();
  const agir = useAcao();
  const cache = useQueryClient();
  const [params, setParams] = useSearchParams();
  const { conexao: { data: conexao, isPending }, app: { data: app } } = useInstagram();
  const [formAppId, setFormAppId] = useState("");
  const [formSegredo, setFormSegredo] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [desconectando, setDesconectando] = useState(false);

  const reler = () => cache.invalidateQueries({ queryKey: integracoesKey(orgId ?? "") });

  useEffect(() => {
    if (aberto === "instagram") { setFormAppId(""); setFormSegredo(""); }
  }, [aberto]);

  // O resultado da autorização volta na URL. Sai dela depois de lido: um F5 repetiria o aviso.
  useEffect(() => {
    const resultado = params.get("instagram");
    if (!resultado) return;
    if (resultado === "confirmar") {
      void concluirAutorizacao("instagram-oauth-callback", params).then((r) => { if (r) setParams(r, { replace: true }); });
      return;
    }
    const conta = params.get("conta");
    const motivo = MOTIVOS[params.get("motivo") ?? ""] ?? params.get("detalhe");
    if (resultado === "ok") toast({ title: "Instagram conectado", description: conta ? `@${conta} já recebe e responde mensagens pelo CRM.` : undefined });
    else if (resultado === "parcial") toast({ title: "Conectado pela metade", description: motivo ?? MOTIVOS.webhook_nao_assinado, variant: "destructive" });
    else if (resultado === "cancelado") toast({ title: "Autorização cancelada", description: "Nada foi alterado." });
    else toast({ title: "Não foi possível conectar", description: motivo ?? "Tente de novo.", variant: "destructive" });
    void cache.invalidateQueries({ queryKey: integracoesKey(orgId ?? "") });

    const limpo = new URLSearchParams(params);
    for (const k of ["instagram", "motivo", "detalhe", "conta"]) limpo.delete(k);
    setParams(limpo, { replace: true });
  }, [params, setParams, toast, cache, orgId]);

  const salvarCredencial = async (e: FormEvent) => {
    e.preventDefault();
    if (!formAppId.trim() || !formSegredo.trim() || ocupado) return;
    setOcupado(true);
    const ok = await agir(() => chamarFuncao("instagram-credentials-save", { app_id: formAppId.trim(), app_secret: formSegredo.trim() }),
      { ok: "Credencial salva", detalhe: "Já dá para conectar a conta do Instagram.", erro: "Não foi possível salvar" });
    setOcupado(false);
    // O segredo sai da memória mesmo na falha de rede: deixá-lo à vista sugere que dá para relê-lo.
    setFormSegredo("");
    if (!ok) return;
    fechar();
    void reler();
  };

  const removerCredencial = async () => {
    setOcupado(true);
    await agir(() => chamarFuncao("instagram-credentials-save", { remover: true }), { ok: "Credencial removida", erro: "Não foi possível remover" });
    setOcupado(false);
    void reler();
  };

  const conectar = async () => {
    setOcupado(true);
    const ok = await agir(async () => {
      const r = await chamarFuncao<{ url?: string }>("instagram-oauth-start");
      if (!r?.url) throw { message: "O servidor não devolveu o endereço de autorização." };
      // `assign` e não uma janela nova, que o bloqueador de pop-up mataria.
      window.location.assign(r.url);
    }, { erro: "Não foi possível conectar" });
    if (!ok) setOcupado(false);
  };

  /** Desliga em vez de apagar: as mensagens apontam para a conexão e iriam embora com ela. */
  const desconectar = async () => {
    if (!conexao) return;
    const ok = await agir(() => gravar(supabase.from("instagram_connections").update({ is_active: false }).eq("id", conexao.id)),
      { ok: "Instagram desconectado", detalhe: "O histórico das conversas continua no CRM.", erro: "Não foi possível desconectar" });
    if (!ok) return;
    setDesconectando(false);
    fechar();
    void reler();
  };

  const ligado = !!conexao;
  const semCredencial = app?.configurado === false;
  // O token vence em 60 dias. Sem aviso, a integração morre calada até alguém tentar responder.
  const dias = conexao?.venceEm ? Math.ceil((new Date(conexao.venceEm).getTime() - Date.now()) / 86_400_000) : null;
  const vencendo = dias !== null && dias <= 7;

  return (
    <>
      <CartaoDeIntegracao
        icone={LogoInstagram} nome="Instagram" estado={ligado ? "ativo" : "disponivel"}
        descricao={isPending && !!orgId ? undefined : ligado ? `@${conexao.username ?? "conta conectada"}` : semCredencial ? "Cadastre o app da Meta uma vez para a empresa" : "Direct, comentários e stories do perfil"}
        nota={vencendo ? (
          <BarraDeMensagem tom="atencao">
            {dias <= 0 ? "A autorização venceu" : `A autorização vence em ${dias} ${pluralizar(dias, "dia")} (${formatarData(conexao!.venceEm!)})`}. Reconecte para renovar.
          </BarraDeMensagem>
        ) : conexao?.ultimo_erro ? <BarraDeMensagem tom="perigo">{conexao.ultimo_erro}</BarraDeMensagem> : null}
        acoes={
          <>
            {(vencendo || conexao?.ultimo_erro) && <Button size="sm" disabled={ocupado} onClick={() => void conectar()}>Reconectar</Button>}
            {!ligado && !semCredencial && <Button variant="outline" size="sm" disabled={ocupado || !app} onClick={() => void conectar()}>{ocupado ? "Abrindo…" : "Conectar"}<ExternalLink /></Button>}
            <Button variant={ligado || semCredencial ? "outline" : "ghost"} size="sm" onClick={() => abrir("instagram")}><Settings2 />{ligado ? "Gerenciar" : semCredencial ? "Conectar" : "Credenciais"}</Button>
          </>
        }
      />

      <PainelDeIntegracao
        chave="instagram" nome="Instagram" icone={LogoInstagram}
        descricao={ligado ? `@${conexao.username ?? "conta conectada"}` : "Mensagens do perfil da empresa"}
        estado={ligado ? "ativo" : "disponivel"}
        rodape={ligado ? (
          <>
            <Button variant="outline" disabled={ocupado} onClick={() => setDesconectando(true)}>Desconectar</Button>
            <Button variant="outline" disabled={ocupado} onClick={() => void conectar()}>Reconectar</Button>
          </>
        ) : (
          <>
            {app?.origem === "crm" && <Button variant="outline" disabled={ocupado} onClick={() => void removerCredencial()}>Remover credencial</Button>}
            <Button type="submit" form="form-instagram" disabled={ocupado || !formAppId.trim() || !formSegredo.trim()}>{ocupado ? "Salvando…" : "Salvar"}</Button>
          </>
        )}
      >
        {ligado ? (
          <>
            <BarraDeMensagem>O Instagram não deixa a empresa iniciar conversa. O CRM responde quem escreveu, por até 7 dias.</BarraDeMensagem>
            {!conexao.le_comentarios && <BarraDeMensagem tom="atencao">Para responder comentários, reconecte e autorize “gerenciar comentários”.</BarraDeMensagem>}
            <section className="space-y-3">
              <div>
                <h3 className="vx-titulo-item">Recebimento de mensagens e comentários</h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  Em <LinkExterno href="https://developers.facebook.com/apps">developers.facebook.com</LinkExterno>, abra o app, vá em Instagram, Configuração de webhooks. Cole os dois valores e assine os campos <strong className="font-semibold">messages</strong>, <strong className="font-semibold">messaging_postbacks</strong>, <strong className="font-semibold">comments</strong> e <strong className="font-semibold">live_comments</strong>.
                </p>
              </div>
              {[["URL de callback", WEBHOOK], ["Token de verificação", conexao.webhook_verify_token ?? ""]].map(([rotulo, valor]) => (
                <div key={rotulo} className="space-y-1">
                  <p className="text-sm font-medium">{rotulo}</p>
                  <LinhaParaCopiar texto={valor} oQue={rotulo} />
                </div>
              ))}
            </section>
          </>
        ) : (
          <>
            <Passos passos={[
              { titulo: "Crie o app na Meta", detalhe: <>Em <LinkExterno href="https://developers.facebook.com/apps">developers.facebook.com/apps</LinkExterno>, caso de uso “Outro”, tipo “Empresa”.</> },
              { titulo: "Adicione o Instagram", detalhe: "Escolha “API com login do Instagram”. Ela dispensa página do Facebook, mas a conta precisa ser profissional." },
              { titulo: "Cole o endereço de retorno", detalhe: <><p>Em Instagram, Configuração básica da API, no campo “URIs de redirecionamento OAuth”:</p><LinhaParaCopiar texto={CALLBACK} oQue="Endereço de retorno" /></> },
              { titulo: "Copie o ID e a chave secreta", detalhe: "Na mesma página do passo 3. Os que aparecem em Configurações, Básico são do Facebook e não servem." },
            ]} />
            <form id="form-instagram" onSubmit={(e) => void salvarCredencial(e)} className="space-y-4">
              {app?.configurado && <BarraDeMensagem tom="sucesso">O app já está cadastrado. Preencha só para trocar.</BarraDeMensagem>}
              <Campo rotulo="ID do app do Instagram">
                <Input inputMode="numeric" autoComplete="off" className="font-mono" placeholder="1234567890123456" value={formAppId} onChange={(e) => setFormAppId(e.target.value)} />
              </Campo>
              <Campo rotulo="Chave secreta do app" ajuda="Depois de salva, não aparece mais, nem para quem administra.">
                <Input type="password" autoComplete="off" className="font-mono" value={formSegredo} onChange={(e) => setFormSegredo(e.target.value)} />
              </Campo>
            </form>
            <p className="text-xs text-muted-foreground">Enquanto a Meta não aprova o app, só conectam as contas adicionadas nele como testadoras.</p>
          </>
        )}
      </PainelDeIntegracao>

      <ConfirmarExclusao aberto={desconectando} titulo="Desconectar o Instagram?" rotulo="Desconectar" onConfirmar={desconectar} onFechar={() => setDesconectando(false)}>
        O CRM para de receber e enviar mensagens por @{conexao?.username ?? "esta conta"}. O histórico das conversas continua aqui.
      </ConfirmarExclusao>
    </>
  );
}
