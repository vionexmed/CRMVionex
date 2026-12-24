/*
 * O que a empresa contou de si ao entrar. Mora em `organizations.settings.perfil` e cada resposta
 * muda alguma coisa: o ramo sugere o funil, o resto escolhe os próximos passos. O dono da
 * plataforma também lê. Pergunta que não muda nada não entra aqui.
 */
export type FunilSugerido = "simples" | "consultiva" | "projetos" | "assinaturas" | "visitas" | "agenda";

/** Ramo que a própria pessoa escolhe, com o jeito de vender mais comum nele. */
const FUNIL_DO_RAMO: Record<string, FunilSugerido> = {
  "Comércio": "simples", "Serviços": "projetos", "Indústria e distribuição": "consultiva", "Tecnologia": "assinaturas",
  "Agência e marketing": "projetos", "Saúde e bem-estar": "agenda", "Beleza e estética": "agenda", "Educação e cursos": "simples",
  "Imóveis": "visitas", "Veículos": "visitas", "Construção e reforma": "projetos", "Alimentação": "simples",
  "Finanças e seguros": "consultiva", "Jurídico e contábil": "consultiva", "Turismo e eventos": "projetos", "Agronegócio": "consultiva",
  "Academia e esporte": "assinaturas",
};
export const OUTRO_RAMO = "Outro";
export const RAMOS = [...Object.keys(FUNIL_DO_RAMO), OUTRO_RAMO];
export const funilDoRamo = (ramo: string): FunilSugerido => FUNIL_DO_RAMO[ramo] ?? "simples";

export const SO_EU = "Só eu";
export const EQUIPES = [SO_EU, "2 a 5", "6 a 15", "16 a 50", "Mais de 50"] as const;
export const CANAIS = ["WhatsApp", "Instagram", "Indicação", "Anúncios", "Site", "Ligação", "E-mail", "Loja física"] as const;
export const ANOTADOS = ["Planilha", "Só no WhatsApp", "Outro CRM", "Papel ou memória"] as const;
export const DORES = ["Demora para responder", "Cliente esquecido", "Informação espalhada", "Falta de números"] as const;

export type PerfilDaEmpresa = { ramo: string; equipe: string; canais: string[]; anotados: string; dor: string; whatsapp: string };
export const PERFIL_VAZIO: PerfilDaEmpresa = { ramo: "", equipe: "", canais: [], anotados: "", dor: "", whatsapp: "" };

/** Tolera qualquer json: o que não tem o formato certo é como se não houvesse. */
export function lerPerfil(bruto: unknown): PerfilDaEmpresa {
  const p = (bruto && typeof bruto === "object" ? bruto : {}) as Record<string, unknown>;
  const texto = (k: string) => (typeof p[k] === "string" ? (p[k] as string).trim() : "");
  return {
    ramo: texto("ramo"), equipe: texto("equipe"), anotados: texto("anotados"), dor: texto("dor"), whatsapp: texto("whatsapp"),
    canais: Array.isArray(p.canais) ? p.canais.filter((c): c is string => typeof c === "string") : [],
  };
}

/** O nome que o banco dá à empresa de quem não disse o nome dela. */
export const SEM_NOME = "Minha Empresa";

export type ProximoPasso = "importar" | "whatsapp" | "resposta" | "lembretes" | "meta" | "email" | "equipe";
/** Por onde continuar, do que mais pesa para o que menos pesa para esta empresa. No máximo quatro. */
export function proximosPassos({ equipe, canais, anotados, dor }: PerfilDaEmpresa): ProximoPasso[] {
  const quando: [vale: boolean, passo: ProximoPasso][] = [
    [anotados === "Planilha" || anotados === "Outro CRM" || dor === "Informação espalhada", "importar"],
    [!canais.length || canais.includes("WhatsApp") || anotados === "Só no WhatsApp", "whatsapp"],
    [dor === "Demora para responder", "resposta"],
    [dor === "Cliente esquecido", "lembretes"],
    [dor === "Falta de números", "meta"],
    [canais.includes("E-mail"), "email"],
    [equipe !== SO_EU, "equipe"],
    [true, "importar"], [true, "email"],
  ];
  return [...new Set(quando.filter(([vale]) => vale).map(([, passo]) => passo))].slice(0, 4);
}
