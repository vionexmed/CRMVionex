import { PLATAFORMA } from "../plataforma.ts";
/**
 * Tudo que é da Twilio mora aqui. Trocar de operadora é escrever outro arquivo com as mesmas
 * funções: o resto do CRM só conhece ligação, número e gravação.
 */
const API = "https://api.twilio.com/2010-04-01";
const utf8 = new TextEncoder();

export type Conta = { conta: string; usuario: string; senha: string };

const base64 = (bytes: ArrayBuffer | Uint8Array) => {
  let s = "";
  for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);
  return btoa(s);
};
const base64url = (texto: string) => base64(utf8.encode(texto)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

export async function hmac(hash: "SHA-1" | "SHA-256", chave: string, texto: string): Promise<ArrayBuffer> {
  const k = await crypto.subtle.importKey("raw", utf8.encode(chave), { name: "HMAC", hash }, false, ["sign"]);
  return crypto.subtle.sign("HMAC", k, utf8.encode(texto));
}

/** Comparar parando no primeiro byte diferente deixa adivinhar a assinatura pelo tempo. */
export function iguais(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

async function pedir<T>(c: Conta, metodo: string, caminho: string, corpo?: Record<string, string>): Promise<T> {
  const r = await fetch(`${API}/Accounts/${c.conta}/${caminho}`, {
    method: metodo,
    headers: { Authorization: `Basic ${btoa(`${c.usuario}:${c.senha}`)}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: corpo ? new URLSearchParams(corpo).toString() : undefined,
  });
  if (r.status === 401) throw new Error("A Twilio não reconheceu o Account SID e o Auth Token.");
  if (!r.ok) throw new Error(`A Twilio recusou: ${(await r.json().catch((): null => null))?.message ?? `erro ${r.status}`}`);
  return await r.json() as T;
}

export async function listarNumeros(c: Conta): Promise<{ numero: string; nome: string }[]> {
  const r = await pedir<{ incoming_phone_numbers?: { phone_number: string; friendly_name: string; capabilities?: { voice?: boolean } }[] }>(
    c, "GET", "IncomingPhoneNumbers.json?PageSize=100");
  return (r.incoming_phone_numbers ?? []).filter((n) => n.capabilities?.voice !== false)
    .map((n) => ({ numero: n.phone_number, nome: n.friendly_name }));
}

/** A chave que assina o acesso do navegador. O Auth Token não serve para isso. */
export async function criarChave(c: Conta): Promise<{ sid: string; segredo: string }> {
  const r = await pedir<{ sid: string; secret: string }>(c, "POST", "Keys.json", { FriendlyName: PLATAFORMA });
  return { sid: r.sid, segredo: r.secret };
}

export async function criarAplicativo(c: Conta, endereco: string): Promise<string> {
  const r = await pedir<{ sid: string }>(c, "POST", "Applications.json", { FriendlyName: PLATAFORMA, VoiceUrl: endereco, VoiceMethod: "POST" });
  return r.sid;
}

/** O navegador só consegue chamar o aplicativo da própria empresa, por uma hora. */
export async function acessoDoNavegador(p: { conta: string; app: string; chave: string; segredo: string; quem: string }): Promise<string> {
  const agora = Math.floor(Date.now() / 1000);
  const corpo = `${base64url(JSON.stringify({ typ: "JWT", alg: "HS256", cty: "twilio-fpa;v=1" }))}.${base64url(JSON.stringify({
    jti: `${p.chave}-${agora}`, iss: p.chave, sub: p.conta, iat: agora, exp: agora + 3600,
    grants: { identity: p.quem, voice: { outgoing: { application_sid: p.app } } },
  }))}`;
  const assinatura = base64(await hmac("SHA-256", p.segredo, corpo)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return `${corpo}.${assinatura}`;
}

/** `X-Twilio-Signature`: o endereço exato que a Twilio chamou e os campos em ordem. */
export async function assinaturaConfere(token: string, endereco: string, campos: Record<string, string>, assinatura: string | null): Promise<boolean> {
  if (!assinatura) return false;
  const texto = endereco + Object.keys(campos).sort().map((k) => k + campos[k]).join("");
  return iguais(base64(await hmac("SHA-1", token, texto)), assinatura);
}

const xml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export const VAZIO = "<Response/>";
export const falar = (texto: string) => `<Response><Say language="pt-BR">${xml(texto)}</Say></Response>`;

export function chamar(p: { de: string; para: string; aoMudar: string; aoGravar?: string; aviso?: string }): string {
  const gravar = p.aoGravar
    ? ` record="record-from-answer-dual" recordingStatusCallback="${xml(p.aoGravar)}" recordingStatusCallbackEvent="completed absent"` : "";
  const aviso = p.aviso ? ` url="${xml(p.aviso)}"` : "";
  return `<Response><Dial callerId="${xml(p.de)}" answerOnBridge="true" timeout="35" timeLimit="7200"${gravar}>`
    + `<Number statusCallback="${xml(p.aoMudar)}" statusCallbackEvent="answered completed"${aviso}>${xml(p.para)}</Number></Dial></Response>`;
}

export const ESTADO: Record<string, string> = {
  completed: "concluida", busy: "ocupado", "no-answer": "nao_atendida", canceled: "nao_atendida", failed: "falhou",
};

export async function baixarGravacao(c: Conta, sid: string): Promise<ArrayBuffer> {
  const r = await fetch(`${API}/Accounts/${c.conta}/Recordings/${sid}.mp3?RequestedChannels=2`, {
    headers: { Authorization: `Basic ${btoa(`${c.usuario}:${c.senha}`)}` },
  });
  if (!r.ok) throw new Error(`A gravação não pôde ser baixada (erro ${r.status}).`);
  return await r.arrayBuffer();
}
/** A cópia fica só no CRM, onde excluir a ligação exclui o áudio. */
export async function apagarGravacao(c: Conta, sid: string): Promise<void> {
  const r = await fetch(`${API}/Accounts/${c.conta}/Recordings/${sid}.json`, {
    method: "DELETE", headers: { Authorization: `Basic ${btoa(`${c.usuario}:${c.senha}`)}` },
  });
  await r.body?.cancel();
}
