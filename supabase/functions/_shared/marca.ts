/** A marca que a empresa pôs em `organizations.settings.marca`. Usada pela tela e pelo orçamento público. */
export type Marca = {
  logo: string;
  /** `#rrggbb`. Vazia, vale a cor do sistema. */
  cor: string;
  /** Logo com o nome escrito: ocupa a largura e dispensa o nome ao lado. */
  larga: boolean;
  /** Logo clara, feita para fundo escuro. */
  clara: boolean;
  /** As cores achadas na logo, para escolher outra depois. */
  cores: string[];
};

export const SEM_MARCA: Marca = { logo: "", cor: "", larga: false, clara: false, cores: [] };

const corValida = (v: unknown): v is string => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v);

/** Tolera qualquer json: o que não tem o formato certo é como se não houvesse. */
export function marcaDeSettings(settings: unknown): Marca {
  const m = (settings && typeof settings === "object" ? (settings as Record<string, unknown>).marca : null) as Record<string, unknown> | null;
  if (!m || typeof m !== "object") return SEM_MARCA;
  return {
    logo: typeof m.logo === "string" && /^https?:\/\/[^\s"'<>]+$/.test(m.logo) ? m.logo : "",
    cor: corValida(m.cor) ? m.cor : "",
    larga: m.larga === true, clara: m.clara === true,
    cores: Array.isArray(m.cores) ? m.cores.filter(corValida).slice(0, 5) : [],
  };
}
