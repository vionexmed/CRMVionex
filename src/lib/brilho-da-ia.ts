import { corDeDestaque, rampaDaCor } from "./cores-de-destaque";

/** As três cores que giram na borda da caixa da IA (`.vx-ia`). Cada pessoa escolhe a sua em Aparência. */
export type Brilho = { value: string; nome: string; cores: readonly [string, string, string] };

export const BRILHO_PADRAO = "verde-azul";
/** Tirada da cor em uso (a da empresa, quando há), e não de uma lista. */
export const BRILHO_DA_COR = "cor-em-uso";

const BRILHOS: readonly Brilho[] = [
  { value: "verde-azul", nome: "Verde e azul", cores: ["#00e676", "#00d5ff", "#0a5cff"] },
  { value: "ciano-violeta", nome: "Ciano e violeta", cores: ["#00e5ff", "#0a5cff", "#a21fff"] },
  { value: "azul-magenta", nome: "Azul e magenta", cores: ["#006bff", "#8a1fff", "#ff1fb0"] },
  { value: "ciano-magenta", nome: "Ciano e magenta", cores: ["#00e0ff", "#7a2bff", "#ff1fc0"] },
  { value: "violeta-laranja", nome: "Violeta e laranja", cores: ["#7a1cff", "#ff1f9c", "#ff8a00"] },
  { value: "azul-laranja", nome: "Azul e laranja", cores: ["#0a5cff", "#ff1f9c", "#ff8a00"] },
  { value: "ciano-limao", nome: "Ciano e limão", cores: ["#00cfff", "#00e08a", "#c6ff00"] },
  { value: "brasil", nome: "Brasil", cores: ["#ffd600", "#00c244", "#0a4dff"] },
];

/** A cor em uso e os dois tons vizinhos dela. */
function daCor(cor: string): Brilho["cores"] {
  const rampa = cor.startsWith("#") ? rampaDaCor(cor) : corDeDestaque(cor).rampa;
  const h = parseFloat(rampa[80]);
  const girar = (graus: number) => Math.round((h + graus + 360) % 360);
  return [`hsl(${girar(-24)} 85% 55%)`, `hsl(${rampa[80]})`, `hsl(${girar(40)} 85% 66%)`];
}

export const brilhosPara = (cor: string): Brilho[] => [...BRILHOS, { value: BRILHO_DA_COR, nome: "Cor do CRM", cores: daCor(cor) }];

/** Valor desconhecido (guardado por uma versão antiga) cai no padrão. */
export function lerBrilho(valor: string | null): string {
  return valor === BRILHO_DA_COR || BRILHOS.some((b) => b.value === valor) ? valor! : BRILHO_PADRAO;
}

/** `{ "--ia-1": …, "--ia-2": …, "--ia-3": … }` */
export const tokensDoBrilho = (cores: Brilho["cores"]): Record<string, string> =>
  Object.fromEntries(cores.map((c, i) => [`--ia-${i + 1}`, c]));
