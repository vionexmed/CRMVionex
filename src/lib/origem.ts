/** De onde a pessoa veio: o anúncio, a campanha ou o site que a mandou para cá. Fica no aparelho até ela criar a conta. */
const CAMPOS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "gclid", "gbraid", "wbraid", "fbclid"] as const;
export type Origem = Partial<Record<(typeof CAMPOS)[number] | "site" | "pagina", string>>;

const CHAVE = "vx-origem";
const VALE_POR = 90 * 86_400_000;

/** Um anúncio novo substitui o anterior. Voltar direto, sem nada no endereço, não apaga de onde veio. */
export function guardarOrigem(endereco = window.location.href, veioDe = document.referrer): void {
  const url = new URL(endereco), achado: Origem = {};
  for (const c of CAMPOS) { const v = url.searchParams.get(c)?.trim(); if (v) achado[c] = v.slice(0, 200); }
  const doAnuncio = Object.keys(achado).length > 0;
  try { const site = veioDe ? new URL(veioDe).hostname : ""; if (site && site !== url.hostname) achado.site = site; } catch { /* Endereço estranho: fica sem. */ }
  const antes = origemGuardada();
  if (!doAnuncio && (!achado.site || antes)) return;
  // O endereço do anúncio acompanha a pessoa pelas páginas: vale a primeira em que ela entrou.
  if (antes && CAMPOS.every((c) => antes[c] === achado[c])) return;
  try { localStorage.setItem(CHAVE, JSON.stringify({ ...achado, pagina: url.pathname, em: Date.now() })); } catch { /* Navegação privada. */ }
}

export function origemGuardada(): Origem | undefined {
  try {
    const { em, ...origem } = JSON.parse(localStorage.getItem(CHAVE) ?? "{}") as Origem & { em?: number };
    return em && Date.now() - em < VALE_POR && Object.keys(origem).length ? origem : undefined;
  } catch { return undefined; }
}

export function esquecerOrigem(): void {
  try { localStorage.removeItem(CHAVE); } catch { /* Navegação privada. */ }
}

const PAGO = /cpc|ppc|paid|pago|ads?$/i;
const DA_META = /^(meta|facebook|fb|instagram|ig|an|msg)$/i;

/** Como o dono da plataforma lê a origem. O `fbclid` sozinho não prova anúncio: a Meta também o põe em link comum. */
export function nomeDaOrigem(o: Origem | null | undefined): string {
  if (!o) return "";
  const fonte = o.utm_source ?? "", pago = PAGO.test(o.utm_medium ?? "");
  if (o.gclid || o.gbraid || o.wbraid || (/^google$/i.test(fonte) && pago)) return "Google Ads";
  if (DA_META.test(fonte) || (!fonte && o.fbclid)) return pago || (!!fonte && !!o.utm_campaign) ? "Meta Ads" : "Facebook ou Instagram";
  if (fonte) return fonte;
  const site = (o.site ?? "").replace(/^(www|l|lm|m)\./, "");
  if (/^google\./.test(site)) return "Busca do Google";
  return /facebook\.com|instagram\.com/.test(site) ? "Facebook ou Instagram" : site;
}

/** O que colar no anúncio para a campanha chegar com o nome dela. As chaves são trocadas pela Meta e pelo Google. */
export const linkDoAnuncio = (site: string, onde: "meta" | "google", pagina = "/conheca") =>
  `${site}${pagina}?` + (onde === "meta"
    ? "utm_source=meta&utm_medium=cpc&utm_campaign={{campaign.name}}&utm_content={{ad.name}}"
    : "utm_source=google&utm_medium=cpc&utm_campaign={campaignid}&utm_term={keyword}");
