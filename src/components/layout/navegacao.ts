import type { ElementType } from "react";
import { EMAIL_DE_SUPORTE } from "@/lib/plataforma";
import { cn } from "@/lib/utils";
import {
  BarChart3, Briefcase, Building2, CheckSquare, Home,
  MessageSquare, Package, Receipt, Server, Settings, Sparkles, SquareKanban, Users,
} from "@/components/icones";

export type NavItem = {
  label: string;
  path: string;
  icon: ElementType;
  adminOnly?: boolean;
  /** Só aparece para a empresa que tem a IA no plano. */
  comIa?: boolean;
  aliases?: string[];
};
export type NavSection = {
  id: string;
  label: string;
  icon: ElementType;
  entryPath: string;
  items: NavItem[];
  /** Seções vizinhas do mesmo bloco ficam juntas na lateral; entre blocos há um respiro, sem título. */
  bloco: "dia" | "vendas" | "analise";
};

/** Fonte única: a lateral lista cada página como item de primeiro nível, na ordem em que se trabalha. */
export const NAV_SECTIONS: NavSection[] = [
  { id: "painel", label: "Início", bloco: "dia", icon: Home, entryPath: "/dashboard", items: [
    { label: "Início", path: "/dashboard", icon: Home },
  ] },
  { id: "agente", label: "Agente", bloco: "dia", icon: Sparkles, entryPath: "/agente", items: [
    { label: "Agente", path: "/agente", icon: Sparkles, comIa: true },
  ] },
  /*
   * UM destino para WhatsApp e Instagram. O canal é filtro DENTRO de Atendimento
   * (`?canal=`), porque quem atende pensa em QUEM espera resposta, não no
   * aplicativo por onde a pergunta chegou. `/inbox` (caixa de e-mail completa:
   * pastas, spam, anexos) continua sendo tela, fora do menu -- o cabeçalho de
   * Atendimento leva até ela --, e por isso é alias: abrir a caixa mantém
   * Atendimento aceso. As rotas antigas de canal redirecionam para cá.
   */
  { id: "comunicacao", label: "Comunicação", bloco: "dia", icon: MessageSquare, entryPath: "/atendimento", items: [
    { label: "Atendimento", path: "/atendimento", icon: MessageSquare, aliases: ["/conversations", "/instagram", "/inbox", "/comunicacao"] },
  ] },
  { id: "atividades", label: "Atividades", bloco: "dia", icon: CheckSquare, entryPath: "/activities", items: [
    { label: "Atividades", path: "/activities", icon: CheckSquare, aliases: ["/tasks"] },
  ] },
  { id: "negocios", label: "Negócios", bloco: "vendas", icon: Briefcase, entryPath: "/deals", items: [
    { label: "Pipeline", path: "/deals", icon: SquareKanban },
    { label: "Orçamentos", path: "/orcamentos", icon: Receipt },
    { label: "Produtos", path: "/produtos", icon: Package },
  ] },
  { id: "clientes", label: "Clientes", bloco: "vendas", icon: Users, entryPath: "/contacts", items: [
    { label: "Contatos", path: "/contacts", icon: Users, aliases: ["/leads"] },
    { label: "Empresas", path: "/companies", icon: Building2 },
  ] },
  { id: "analise", label: "Análise", bloco: "analise", icon: BarChart3, entryPath: "/reports", items: [
    { label: "Relatórios", path: "/reports", icon: BarChart3, aliases: ["/marketing"] },
  ] },
];

/** O que fica no menu da conta. As seções das Configurações estão em `settings/secoes.ts`. */
export const ACCOUNT_ITEMS: NavItem[] = [
  { label: "Configurações", path: "/settings", icon: Settings, aliases: ["/team"] },
];

/** Só para a conta que opera a plataforma: as empresas clientes e o que cada uma pode usar. */
export const PAGINA_DA_PLATAFORMA: NavItem = { label: "Plataforma", path: "/plataforma", icon: Server };
export const itensDaConta = (isAdmin: boolean, dono = false): NavItem[] =>
  [...(dono ? [PAGINA_DA_PLATAFORMA] : []), ...ACCOUNT_ITEMS.filter((item) => isAdmin || !item.adminOnly)];

export function getVisibleNavigation(isAdmin: boolean, temIa = false): NavSection[] {
  return NAV_SECTIONS.map((section) => ({ ...section, items: section.items.filter((item) => (isAdmin || !item.adminOnly) && (temIa || !item.comIa)) }))
    .filter((section) => section.items.length > 0);
}

export type ItemDaLateral = { item: NavItem; secao: NavSection; rotulo: string };
export type BlocoDaLateral = { id: string; itens: ItemDaLateral[] };

/** A lista PLANA da lateral: cada página é um item, em blocos. */
export function getListaDaLateral(isAdmin: boolean, temIa = false): BlocoDaLateral[] {
  const blocos: BlocoDaLateral[] = [];
  for (const secao of getVisibleNavigation(isAdmin, temIa)) {
    let bloco = blocos[blocos.length - 1];
    if (bloco?.id !== secao.bloco) { bloco = { id: secao.bloco, itens: [] }; blocos.push(bloco); }
    for (const item of secao.items) bloco.itens.push({ item, secao, rotulo: item.label });
  }
  return blocos;
}

/** Limite de segmento evita marcar /deals-old como se fosse /deals. */
const cleanPath = (path: string) => path.split(/[?#]/)[0].replace(/\/+$/, "") || "/";
const matches = (path: string, prefix: string) => path === prefix || path.startsWith(`${prefix}/`);
const destinations = [
  ...NAV_SECTIONS.flatMap((section) => section.items.flatMap((item) =>
    [item.path, ...(item.aliases ?? [])].map((path) => ({ path, item, section })))),
  ...[PAGINA_DA_PLATAFORMA, ...ACCOUNT_ITEMS].flatMap((item) => [item.path, ...(item.aliases ?? [])].map((path) => ({ path, item, section: null as NavSection | null }))),
].sort((a, b) => b.path.length - a.path.length);

export function getActiveSection(pathname: string): string | null {
  return destinations.find((destination) => matches(cleanPath(pathname), destination.path))?.section?.id ?? null;
}
export function getActiveNavItem(pathname: string): NavItem | null {
  return destinations.find((destination) => matches(cleanPath(pathname), destination.path))?.item ?? null;
}

// Projeções compatíveis: PageHeader e consumidores antigos continuam lendo a
// mesma fonte. Não introduzir um segundo catálogo ao evoluir esses consumidores.
export type ItemNav = { title: string; url: string; icon: ElementType; adminOnly?: boolean; noCelular?: boolean };
export type GrupoNav = { id: string; items: ItemNav[] };
const toLegacyItem = (item: NavItem): ItemNav => ({ title: item.label, url: item.path, icon: item.icon, adminOnly: item.adminOnly });
export const MENU_DA_CONTA: ItemNav[] = ACCOUNT_ITEMS.map(toLegacyItem);
/** As quatro telas do dia a dia, com o nome que têm na lateral: a aba diz a tela que abre. */
export const ABAS_CELULAR: ItemNav[] = ["/dashboard", "/contacts", "/deals", "/atendimento"].map((path) =>
  ({ ...toLegacyItem(NAV_SECTIONS.flatMap((s) => s.items).find((i) => i.path === path)!), noCelular: true }));
export function gruposDoMenuMais(isAdmin: boolean, temIa = false, dono = false): GrupoNav[] {
  const fixedPaths = new Set(ABAS_CELULAR.map((item) => item.url));
  return [
    ...getListaDaLateral(isAdmin, temIa).map((bloco) => ({ id: bloco.id, items: bloco.itens.map(({ item }) => toLegacyItem(item)) })),
    { id: "conta", items: itensDaConta(isAdmin, dono).map(toLegacyItem) },
  ].map((group) => ({ ...group, items: group.items.filter((item) => !fixedPaths.has(item.url)) }))
    .filter((group) => group.items.length > 0);
}
/** O mesmo e-mail de suporte que a tela de erro usa. */
export const LINK_DE_AJUDA = `mailto:${EMAIL_DE_SUPORTE}?subject=Ajuda%20com%20o%20CRM`;

/** Botão de ícone da barra do celular: 36px, sem fundo em repouso. */
export const CLASSE_DO_BOTAO_DA_BARRA = "relative flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-sidebar-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring data-[state=open]:bg-sidebar-ativo";

/**
 * Classe do item da lateral: ícone de 20px + rótulo de 14px, 32px de altura (44px no
 * toque). Ativo = `.vx-nav-active` (superfície clara e ícone cheio na cor de destaque).
 *
 * O recuo é o MESMO aberta e recolhida: 8px da lateral + 10px do item põem o ícone no
 * meio dos 56px recolhidos, e por isso ele não sai do lugar quando a largura anima.
 */
export function classeDoItemDaLateral(ativo: boolean) {
  return cn("vx-nav-item relative flex h-8 w-full shrink-0 items-center gap-3 overflow-hidden rounded-md px-2.5 text-left text-sm text-sidebar-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sidebar-ring max-md:h-11",
    ativo && "vx-nav-active");
}
