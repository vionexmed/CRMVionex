/**
 * A medição dos anúncios (Pixel da Meta e tag do Google), com os números que o dono cadastra na página Plataforma.
 *
 * Só existe nas páginas de antes do login, e só depois de a pessoa aceitar. Dentro do CRM há dados de cliente:
 * lá estes códigos não entram, e quem passou por aqui troca de página por inteiro para que saiam da memória.
 * Sem React: a página de apresentação também usa.
 */
export type Medicao = { meta?: string; google?: string; cadastro?: string };
type Fila = ((...a: unknown[]) => void) & { callMethod?: (...a: unknown[]) => void; queue: unknown[]; push?: unknown; loaded?: boolean; version?: string; disablePushState?: boolean };
declare global { interface Window { fbq?: Fila; _fbq?: Fila; dataLayer?: unknown[]; gtag?: (...a: unknown[]) => void } }

const CHAVE = "vx-medicao";
let lida: Promise<Medicao> | undefined;
let ligada: Promise<unknown> | undefined;

export function lerMedicao(): Promise<Medicao> {
  return (lida ??= fetch(`${import.meta.env.VITE_SUPABASE_URL}/rest/v1/rpc/medicao_da_plataforma`, { headers: { apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY } })
    .then(async (r) => (r.ok ? ((await r.json()) as Medicao | null) ?? {} : {})).catch((): Medicao => ({})));
}

export type Escolha = "sim" | "nao";
export function escolhaDaMedicao(): Escolha | null {
  if ((navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl) return "nao";
  try { const e = localStorage.getItem(CHAVE); return e === "sim" || e === "nao" ? e : null; } catch { return "nao"; }
}
export function escolherMedicao(e: Escolha): void {
  try { localStorage.setItem(CHAVE, e); } catch { /* Navegação privada. */ }
}

const baixar = (src: string) => new Promise<void>((pronto) => {
  const s = document.createElement("script");
  // Bloqueador de anúncio derruba o arquivo: a página segue igual.
  s.async = true; s.src = src; s.onload = () => pronto(); s.onerror = () => pronto();
  document.head.appendChild(s);
});

function ligar({ meta, google, cadastro }: Medicao): Promise<unknown> {
  const arquivos: Promise<void>[] = [];
  if (meta) {
    const f: Fila = Object.assign((...a: unknown[]) => { if (f.callMethod) f.callMethod(...a); else f.queue.push(a); }, { queue: [] as unknown[], loaded: true, version: "2.0", disablePushState: true });
    f.push = f;
    window.fbq = window._fbq = f;
    // Sem isto o Pixel lê sozinho os botões e os campos da página.
    f("set", "autoConfig", false, meta);
    f("init", meta);
    f("track", "PageView");
    arquivos.push(baixar("https://connect.facebook.net/pt_BR/fbevents.js"));
  }
  const doGoogle = [...new Set([google, cadastro?.split("/")[0]].filter((x): x is string => !!x))];
  if (doGoogle.length) {
    window.dataLayer = [];
    // O Google exige o objeto `arguments`, e não uma lista.
    window.gtag = function () { window.dataLayer!.push(arguments); }; // eslint-disable-line prefer-rest-params
    window.gtag("js", new Date());
    for (const id of doGoogle) window.gtag("config", id);
    arquivos.push(baixar(`https://www.googletagmanager.com/gtag/js?id=${doGoogle[0]}`));
  }
  return Promise.all(arquivos);
}

/** Liga se a pessoa já aceitou. "perguntar": há o que medir e ela ainda não respondeu. */
export async function prepararMedicao(): Promise<"nada" | "perguntar" | "ligada"> {
  const numeros = await lerMedicao();
  if (!numeros.meta && !numeros.google && !numeros.cadastro) return "nada";
  const escolha = escolhaDaMedicao();
  if (escolha !== "sim") return escolha ? "nada" : "perguntar";
  ligada ??= ligar(numeros);
  return "ligada";
}

export const medicaoLigada = () => !!ligada;
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** A conta foi criada: é isto que a Meta e o Google usam para achar mais gente parecida. Nunca segura a pessoa por mais de 2 segundos. */
export async function contarCadastro(): Promise<void> {
  if (await prepararMedicao() !== "ligada") return;
  const { cadastro } = await lerMedicao();
  window.fbq?.("track", "CompleteRegistration");
  window.gtag?.("event", "sign_up");
  if (cadastro) window.gtag?.("event", "conversion", { send_to: cadastro });
  await Promise.race([ligada, espera(1500)]);
  await espera(400);
}
