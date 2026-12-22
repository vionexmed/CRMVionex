import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import type { DadosDoWhatsapp } from "@/components/crm/WhatsAppCard";
import { Loader2, QrCode, Smartphone } from "@/components/icones";
import { BarraDeMensagem, Campo, ConfirmarExclusao } from "@/components/padrao";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/contexts/AuthContext";
import { useAcao } from "@/hooks/useAcao";
import { useToast } from "@/hooks/use-toast";
import { chamarFuncao } from "@/lib/api/funcoes";
import { mensagemErro } from "@/lib/erro-supabase";

type Pareamento = {
  estado: "aguardando" | "conectado" | "desconectado";
  qr: string | null;
  codigo: string | null;
  telefone: string | null;
};
type Resposta = { pareamento: Pareamento; avisoWebhook?: string | null };

/** De quanto em quanto se pergunta ao servidor enquanto o código está na tela. */
const INTERVALO_MS = 3000;

/**
 * WhatsApp por QR code (Evolution API), dentro da gaveta do WhatsApp.
 *
 * Duas etapas com donos diferentes: quem administra cadastra o servidor uma vez, e depois cada
 * pessoa conecta o próprio aparelho.
 *
 * O código é acompanhado perguntando ao servidor, e não por webhook: o `connection.update` da
 * Evolution se perde, e a tela ficava em "esperando" depois de a pessoa já ter lido o código.
 */
export function WhatsAppEvolutionCard({ dados, reler }: { dados: DadosDoWhatsapp; reler: () => Promise<unknown> }) {
  const { isAdmin } = useAuth();
  const { toast } = useToast();
  const agir = useAcao();
  const configurado = !!dados.conta?.is_active && dados.conta.provider === "evolution";
  const aparelho = dados.meuAparelho;

  const [url, setUrl] = useState(dados.conta?.server_url ?? "");
  const [chave, setChave] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [confirmar, setConfirmar] = useState<"aparelho" | "servidor" | null>(null);
  const [pareamento, setPareamento] = useState<Pareamento | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  // Num ref para a limpeza alcançá-lo: um intervalo órfão seguiria batendo no servidor até a aba fechar.
  const relogio = useRef<ReturnType<typeof setInterval> | null>(null);
  const parar = useCallback(() => {
    if (relogio.current) clearInterval(relogio.current);
    relogio.current = null;
  }, []);
  useEffect(() => parar, [parar]);

  const consultar = useCallback(async () => {
    try {
      const { pareamento: p } = await chamarFuncao<Resposta>("whatsapp-pair", { acao: "consultar" });
      // Uma resposta que chega depois de "Cancelar" não pode reabrir o código.
      if (!relogio.current) return;
      if (p.estado !== "conectado") { setPareamento(p); return; }
      parar();
      setPareamento(null);
      toast({ title: "WhatsApp conectado", description: p.telefone ? `+${p.telefone}` : undefined });
      void reler();
    } catch (e) {
      if (!relogio.current) return;
      parar();
      setPareamento(null);
      setErro(mensagemErro(e));
    }
  }, [parar, reler, toast]);

  const iniciar = async () => {
    setOcupado(true);
    setErro(null);
    setAviso(null);
    try {
      const r = await chamarFuncao<Resposta>("whatsapp-pair", { acao: "iniciar" });
      setPareamento(r.pareamento);
      // Sem o webhook o envio funciona e só o recebimento fica mudo: vale conectar e avisar.
      if (r.avisoWebhook) setAviso(`O envio vai funcionar, mas o recebimento de mensagens não foi configurado no servidor: ${r.avisoWebhook}`);
      parar();
      relogio.current = setInterval(() => void consultar(), INTERVALO_MS);
    } catch (e) {
      setErro(mensagemErro(e));
    }
    setOcupado(false);
  };

  const cancelar = () => { parar(); setPareamento(null); };

  const salvarServidor = async (e: FormEvent) => {
    e.preventDefault();
    if (!url.trim() || !chave.trim() || ocupado) return;
    setOcupado(true);
    const ok = await agir(() => chamarFuncao("whatsapp-waba-setup", { provider: "evolution", server_url: url.trim(), access_token: chave.trim() }),
      { ok: "Servidor conectado", detalhe: "Agora cada pessoa conecta o próprio aparelho.", erro: "Não foi possível conectar o servidor" });
    setOcupado(false);
    if (!ok) return;
    setChave("");
    void reler();
  };

  const desconectar = async () => {
    const ok = confirmar === "aparelho"
      ? await agir(() => chamarFuncao("whatsapp-disconnect", { connection_id: aparelho!.id }), { ok: "Aparelho desconectado", erro: "Não foi possível desconectar" })
      : await agir(() => chamarFuncao("whatsapp-waba-setup", { remover: true }), { ok: "Servidor desconectado", erro: "Não foi possível desconectar" });
    if (!ok) return;
    setConfirmar(null);
    void reler();
  };

  if (!configurado) {
    if (!isAdmin) return <p className="text-sm text-muted-foreground">O WhatsApp da empresa ainda não foi configurado. Peça a quem administra a conta.</p>;
    return (
      <form onSubmit={(e) => void salvarServidor(e)} className="space-y-4">
        <Campo rotulo="Endereço do servidor Evolution">
          <Input type="url" autoComplete="off" placeholder="https://evolution.suaempresa.com.br" value={url} onChange={(e) => setUrl(e.target.value)} />
        </Campo>
        <Campo rotulo="Chave da API" ajuda={<>A <code>AUTHENTICATION_API_KEY</code> do servidor. Depois de salva, não aparece mais.</>}>
          <Input type="password" autoComplete="off" className="font-mono" value={chave} onChange={(e) => setChave(e.target.value)} />
        </Campo>
        <div className="flex justify-end"><Button type="submit" disabled={ocupado || !url.trim() || !chave.trim()}>{ocupado ? "Conferindo…" : "Conectar servidor"}</Button></div>
      </form>
    );
  }

  return (
    <div className="space-y-4">
      {aparelho ? (
        <div className="flex min-h-row items-center gap-3 rounded-lg border border-border p-3">
          <Smartphone aria-hidden="true" className="h-5 w-5 shrink-0 text-muted-foreground" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{aparelho.display_phone_number ? `+${aparelho.display_phone_number}` : "Meu aparelho"}</p>
            <p className="truncate text-xs text-muted-foreground">{aparelho.verified_name || "Conectado"}</p>
          </div>
          <Button variant="outline" size="sm" onClick={() => setConfirmar("aparelho")}>Desconectar</Button>
        </div>
      ) : pareamento?.qr ? (
        <div className="space-y-4 rounded-lg border border-border p-4">
          <ol className="list-decimal space-y-1 pl-5 text-sm">
            <li>Abra o WhatsApp no celular</li>
            <li>Toque em <strong className="font-semibold">Aparelhos conectados</strong> e em <strong className="font-semibold">Conectar aparelho</strong></li>
            <li>Aponte a câmera para o código</li>
          </ol>
          {/* Fundo branco nos dois temas: o código é preto sobre transparente e sumiria no escuro. */}
          <img src={pareamento.qr} alt="Código QR para conectar o WhatsApp" className="mx-auto h-56 w-56 rounded-md bg-white p-2" />
          {pareamento.codigo && <p className="text-center text-sm">Ou digite o código <span className="font-mono font-semibold">{pareamento.codigo}</span></p>}
          <div className="flex items-center justify-between gap-2">
            <p role="status" className="flex items-center gap-2 text-xs text-muted-foreground"><Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />Esperando a leitura…</p>
            <Button variant="outline" size="sm" onClick={cancelar}>Cancelar</Button>
          </div>
        </div>
      ) : (
        <Button onClick={() => void iniciar()} disabled={ocupado}><QrCode />{ocupado ? "Gerando o código…" : "Conectar meu WhatsApp"}</Button>
      )}

      {aviso && <BarraDeMensagem tom="atencao">{aviso}</BarraDeMensagem>}
      {erro && <BarraDeMensagem tom="perigo">{erro}</BarraDeMensagem>}

      {isAdmin && !pareamento && (
        <div className="flex items-center gap-3 border-t border-border pt-4">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">Servidor da empresa</p>
            <p className="truncate text-xs text-muted-foreground">{dados.conta?.server_url}</p>
          </div>
          <Button variant="outline" size="sm" onClick={() => setConfirmar("servidor")}>Desconectar servidor</Button>
        </div>
      )}

      <ConfirmarExclusao aberto={confirmar !== null} rotulo="Desconectar" onConfirmar={desconectar} onFechar={() => setConfirmar(null)}
        titulo={confirmar === "servidor" ? "Desconectar o servidor da empresa?" : "Desconectar o seu WhatsApp?"}>
        {confirmar === "servidor"
          ? "Ninguém da equipe envia nem recebe WhatsApp até um servidor ser conectado de novo. O histórico das conversas continua aqui."
          : "O CRM para de enviar e receber pelo seu número. O histórico das conversas continua aqui."}
      </ConfirmarExclusao>
    </div>
  );
}
