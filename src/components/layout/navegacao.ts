import type { ElementType } from "react";
import { cn } from "@/lib/utils";
import {
  Activity, BarChart3, Briefcase, Building2, Handshake,
  LayoutDashboard, MessageSquare, Package, Receipt, Settings, Users,
} from "@/components/icones";

export type NavItem = {
  label: string;
  path: string;
  icon: ElementType;
  adminOnly?: boolean;
  aliases?: string[];
};
export type NavSection = {
  id: string;
  label: string;
  icon: ElementType;
  entryPath: string;
  items: NavItem[];
  /**
   * Rótulo de EXIBIÇÃO do grupo na lateral (lista plana). Seções vizinhas com o
   * mesmo `grupo` formam um bloco só; sem `grupo`, o bloco não tem rótulo.
   * `label`, ids, aliases e `entryPath` seguem servindo rota, trilha do celular
   * e testes: o grupo é só apresentação.
   */
  grupo?: string;
};

/** Fonte única: a lateral lista cada página como item de primeiro nível, agrupadas por `grupo`. */
export const NAV_SECTIONS: NavSection[] = [
  { id: "painel", label: "Painel", icon: LayoutDashboard, entryPath: "/dashboard", items: [
    { label: "Painel", path: "/dashboard", icon: LayoutDashboard },
  ] },
  { id: "atividades", label: "Atividades", icon: Activity, entryPath: "/activities", items: [
    { label: "Atividades", path: "/activities", icon: Activity, aliases: ["/tasks"] },
  ] },
  { id: "clientes", label: "Clientes", grupo: "Clientes", icon: Users, entryPath: "/contacts", items: [
    { label: "Contatos", path: "/contacts", icon: Users, aliases: ["/leads"] },
    { label: "Empresas", path: "/companies", icon: Building2 },
  ] },
  { id: "negocios", label: "Negócios", grupo: "Vendas", icon: Briefcase, entryPath: "/deals", items: [
    { label: "Pipeline", path: "/deals", icon: Handshake },
    { label: "Produtos", path: "/produtos", icon: Package },
    { label: "Orçamentos", path: "/orcamentos", icon: Receipt },
  ] },
  /*
   * UM destino para os três canais. O canal é filtro DENTRO de Atendimento
   * (`?canal=`), porque quem atende pensa em QUEM espera resposta, não no
   * aplicativo por onde a pergunta chegou. `/inbox` (caixa de e-mail completa:
   * pastas, spam, anexos) continua sendo tela, fora do menu -- o cabeçalho de
   * Atendimento leva até ela --, e por isso é alias: abrir a caixa mantém
   * Comunicação acesa. As rotas antigas de canal redirecionam para cá.
   */
  { id: "comunicacao", label: "Comunicação", grupo: "Comunicação", icon: MessageSquare, entryPath: "/atendimento", items: [
    { label: "Atendimento", path: "/atendimento", icon: MessageSquare, aliases: ["/conversations", "/instagram", "/inbox", "/comunicacao"] },
  ] },
  { id: "analise", label: "Análise", grupo: "Análise", icon: BarChart3, entryPath: "/reports", items: [
    { label: "Relatórios", path: "/reports", icon: BarChart3, aliases: ["/marketing"] },
  ] },
];

/** O que fica no menu da conta. As seções das Configurações estão em `settings/secoes.ts`. */
export const ACCOUNT_ITEMS: NavItem[] = [
  { label: "Configurações", path: "/settings", icon: Settings, aliases: ["/team"] },
];

export function getVisibleNavigation(isAdmin: boolean): NavSection[] {
  return NAV_SECTIONS.map((section) => ({ ...section, items: section.items.filter((item) => isAdmin || !item.adminOnly) }))
    .filter((section) => section.items.length > 0);
}

export type ItemDaLateral = { item: NavItem; secao: NavSection; rotulo: string };
export type GrupoDaLateral = { id: string; rotulo: string | null; itens: ItemDaLateral[] };

/**
 * A lista PLANA da lateral: cada página é um item, em blocos por `grupo`.
 * "Painel" leva o nome da área (o módulo se chama "Visão geral", mas o menu e a
 * paleta dizem Painel).
 */
export function getListaDaLateral(isAdmin: boolean): GrupoDaLateral[] {
  const grupos: GrupoDaLateral[] = [];
  for (const secao of getVisibleNavigation(isAdmin)) {
    const rotulo = secao.grupo ?? null;
    let grupo = grupos[grupos.length - 1];
    if (!grupo || grupo.rotulo !== rotulo) { grupo = { id: rotulo ?? `sem-rotulo-${grupos.length}`, rotulo, itens: [] }; grupos.push(grupo); }
    for (const item of secao.items) grupo.itens.push({ item, secao, rotulo: item.path === "/dashboard" ? secao.label : item.label });
  }
  return grupos;
}

/** Limite de segmento evita marcar /deals-old como se fosse /deals. */
const cleanPath = (path: string) => path.split(/[?#]/)[0].replace(/\/+$/, "") || "/";
const matches = (path: string, prefix: string) => path === prefix || path.startsWith(`${prefix}/`);
const destinations = [
  ...NAV_SECTIONS.flatMap((section) => section.items.flatMap((item) =>
    [item.path, ...(item.aliases ?? [])].map((path) => ({ path, item, section })))),
  ...ACCOUNT_ITEMS.flatMap((item) => [item.path, ...(item.aliases ?? [])].map((path) => ({ path, item, section: null as NavSection | null }))),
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
/** `label` vazio é o bloco sem título, como na lateral. */
export type GrupoNav = { label: string; items: ItemNav[] };
const toLegacyItem = (item: NavItem): ItemNav => ({ title: item.label, url: item.path, icon: item.icon, adminOnly: item.adminOnly });
export const MENU_DA_CONTA: ItemNav[] = ACCOUNT_ITEMS.map(toLegacyItem);
/** As quatro telas do dia a dia, com o nome que têm na lateral: a aba diz a tela que abre. */
export const ABAS_CELULAR: ItemNav[] = ["/dashboard", "/contacts", "/deals", "/atendimento"].map((path) =>
  ({ ...toLegacyItem(NAV_SECTIONS.flatMap((s) => s.items).find((i) => i.path === path)!), noCelular: true }));
export function gruposDoMenuMais(isAdmin: boolean): GrupoNav[] {
  const fixedPaths = new Set(ABAS_CELULAR.map((item) => item.url));
  return [
    ...getVisibleNavigation(isAdmin).map((section) => ({ label: section.grupo ?? "", items: section.items.map(toLegacyItem) })),
    { label: "Conta", items: MENU_DA_CONTA.filter((item) => isAdmin || !item.adminOnly) },
  ].map((group) => ({ ...group, items: group.items.filter((item) => !fixedPaths.has(item.url)) }))
    .filter((group) => group.items.length > 0);
}
/** O mesmo e-mail de suporte que a tela de erro usa. */
export const LINK_DE_AJUDA = "mailto:suporte@vionex.com?subject=Ajuda%20com%20o%20Vionex%20CRM";

/** Botão de ícone da barra superior: 36px, sem fundo em repouso. */
export const CLASSE_DO_BOTAO_DA_BARRA = "relative flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-sidebar-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring data-[state=open]:bg-sidebar-ativo";

/**
 * Classe do item da lateral: ícone de 20px + rótulo de 14px, 36px de altura (44px no
 * toque). Ativo = `.vx-nav-active` (superfície clara, barrinha e ícone na cor de destaque).
 *
 * O recuo é o MESMO aberta e recolhida: 8px da lateral + 10px do item põem o ícone no
 * meio dos 56px recolhidos, e por isso ele não sai do lugar quando a largura anima.
 */
export function classeDoItemDaLateral(ativo: boolean) {
  return cn("vx-nav-item relative flex h-9 w-full items-center gap-3 overflow-hidden rounded-md px-2.5 text-sm text-sidebar-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sidebar-ring max-md:h-11",
    ativo && "vx-nav-active");
}
