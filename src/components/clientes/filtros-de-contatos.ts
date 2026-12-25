import type { MudancaDeParametros } from "@/hooks/useParametrosDaUrl";
import { LIFECYCLE_LABELS } from "@/lib/contact-options";

/**
 * Os filtros da lista de Contatos. Os nomes são os de `ContactListParams`: vão para a API
 * por espalhamento, e uma chave renomeada de um lado só sumiria em silêncio do outro.
 *
 * O estágio é o ciclo de vida (`lifecycle_stage`), nunca a coluna legada `status`.
 */
export interface FiltrosDeContatos {
  lifecycleStages?: string[];
  /** "Sem resposta há 3+ dias". */
  semResposta?: boolean;
  tagId?: string;
  ownerId?: string;
  companyId?: string;
  country?: string;
  city?: string;
  origin?: string;
  createdFrom?: string;
  createdTo?: string;
}

/** `?estagio=lead` é para onde `/leads` redireciona, e `?empresa=` vem da ficha da empresa. */
const NA_URL: Record<keyof FiltrosDeContatos, string> = {
  lifecycleStages: "estagio", semResposta: "semresposta", tagId: "tag", ownerId: "responsavel", companyId: "empresa",
  country: "pais", city: "cidade", origin: "origem", createdFrom: "de", createdTo: "ate",
};

export function filtrosDaUrl(params: URLSearchParams): FiltrosDeContatos {
  const f: FiltrosDeContatos = {};
  for (const campo of ["tagId", "ownerId", "companyId", "country", "city", "origin", "createdFrom", "createdTo"] as const) {
    const valor = params.get(NA_URL[campo]);
    if (valor) f[campo] = valor;
  }
  // Vazio e `false` são "sem filtro", e ficam de fora: no objeto, acenderiam o "Limpar filtros".
  const estagios = (params.get(NA_URL.lifecycleStages) ?? "").split(",").filter((e) => e in LIFECYCLE_LABELS);
  if (estagios.length > 0) f.lifecycleStages = estagios;
  if (params.get(NA_URL.semResposta) === "1") f.semResposta = true;
  return f;
}

/** Só o que está em `mudanca`; o resto da URL continua como estava. */
export function filtrosParaUrl(mudanca: Partial<FiltrosDeContatos>): MudancaDeParametros {
  return Object.fromEntries((Object.keys(mudanca) as (keyof FiltrosDeContatos)[]).map((campo): [string, string | null] => {
    const valor = mudanca[campo];
    return [NA_URL[campo], Array.isArray(valor) ? valor.join(",") : valor === true ? "1" : valor || null];
  }));
}

export const SEM_FILTRO: MudancaDeParametros = Object.fromEntries(Object.values(NA_URL).map((chave): [string, null] => [chave, null]));
