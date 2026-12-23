import type { TipoIcone } from "@/components/icones";
import {
  ArrowLeftRight, FormInput, GitBranch, KeyRound, Magnet, Mail, MonitorSmartphone, Palette, Pencil, Plug, Radar,
  ScrollText, SlidersHorizontal, Sparkles, User, UsersRound, Zap,
} from "@/components/icones";

export type Secao = {
  rotulo: string;
  descricao: string;
  /** O endereço. As rotas são de verdade: a autorização do Google e a do Instagram voltam para elas. */
  rota: string;
  aba?: string;
  /** Valores antigos de `?aba=` que caem aqui. */
  apelidos?: string[];
  icone: TipoIcone;
  /** Só proprietário e administrador. */
  admin?: boolean;
  /** Só para a empresa que tem a IA no plano. */
  comIa?: boolean;
};

/** Fonte única das Configurações: o menu, o título de cada tela e a busca global leem daqui. */
export const GRUPOS_DE_SECOES: { rotulo: string; secoes: Secao[] }[] = [
  { rotulo: "Você", secoes: [
    { rotulo: "Perfil", descricao: "Seu nome, cargo e foto, como a equipe vê", rota: "/settings", aba: "profile", icone: User },
    { rotulo: "Aparência", descricao: "Tema e espaçamento. Vale só para você", rota: "/settings", aba: "appearance", icone: Palette },
    { rotulo: "Meu e-mail", descricao: "A conta de onde saem e chegam os seus e-mails", rota: "/settings/email", icone: Mail },
  ] },
  { rotulo: "Empresa", secoes: [
    { rotulo: "Geral", descricao: "Nome, logo e cor, moeda, segmentos e os dados que saem nos orçamentos", rota: "/settings", aba: "general", icone: SlidersHorizontal, admin: true },
    { rotulo: "Equipe", descricao: "Convide, mude o papel e remova quem usa o CRM", rota: "/team", icone: UsersRound },
    { rotulo: "Funis e etapas", descricao: "Por onde um negócio passa até fechar", rota: "/settings", aba: "pipelines", icone: GitBranch, admin: true },
    { rotulo: "Automações", descricao: "O que o CRM faz sozinho quando algo acontece", rota: "/settings", aba: "automacoes", icone: Zap, admin: true },
    { rotulo: "Agente de IA", descricao: "Quem pode alterar dados pelo agente", rota: "/settings", aba: "agente", icone: Sparkles, admin: true, comIa: true },
    { rotulo: "Campos personalizados", descricao: "Informações extras nas fichas e as tags dos contatos", rota: "/settings", aba: "custom-fields", icone: FormInput, admin: true },
    { rotulo: "Assinatura de e-mail", descricao: "A assinatura de quem ainda não montou a própria", rota: "/settings", aba: "email-signature", icone: Pencil, admin: true },
  ] },
  { rotulo: "Integrações", secoes: [
    { rotulo: "Conexões", descricao: "WhatsApp, Instagram, e-mail e anúncios ligados ao CRM", rota: "/settings/integrations", aba: "integrations", icone: Plug, admin: true },
    { rotulo: "Captação de leads", descricao: "Como o formulário do site manda leads para o CRM", rota: "/settings/integrations", aba: "lead-capture", icone: Magnet, admin: true },
    { rotulo: "Rastreamento do site", descricao: "Quem visita o site e quanto isso soma na pontuação do lead", rota: "/settings/integrations", aba: "tracking", icone: Radar, admin: true },
    { rotulo: "API e webhooks", descricao: "Chaves de acesso e avisos automáticos para outros sistemas", rota: "/settings/integrations", aba: "api", apelidos: ["webhooks"], icone: KeyRound, admin: true },
    { rotulo: "Importar e exportar", descricao: "Seus dados em planilha, na entrada e na saída", rota: "/settings/integrations", aba: "import-export", icone: ArrowLeftRight, admin: true },
  ] },
  { rotulo: "Segurança", secoes: [
    { rotulo: "Sessões", descricao: "Onde a conta está aberta agora", rota: "/settings/security", aba: "sessions", icone: MonitorSmartphone },
    { rotulo: "Registro de auditoria", descricao: "Quem fez o quê, e quando", rota: "/settings/security", aba: "audit", icone: ScrollText, admin: true },
  ] },
];

export const enderecoDaSecao = (s: Secao) => (s.aba ? `${s.rota}?aba=${s.aba}` : s.rota);

export function gruposVisiveis(isAdmin: boolean, temIa = false) {
  return GRUPOS_DE_SECOES
    .map((g) => ({ ...g, secoes: g.secoes.filter((s) => (isAdmin || !s.admin) && (temIa || !s.comIa)) }))
    .filter((g) => g.secoes.length > 0);
}

/**
 * A seção aberta num endereço. Aba desconhecida, ou que o papel não alcança, cai na
 * primeira da rota: um funcionário que cole `?aba=pipelines` vê o próprio perfil.
 */
export function secaoAberta(rota: string, aba: string | null, isAdmin: boolean): Secao {
  // Quem cola o endereço do agente sem ter a IA vê o aviso da própria tela.
  const daRota = gruposVisiveis(isAdmin, true).flatMap((g) => g.secoes).filter((s) => s.rota === rota.replace(/\/+$/, ""));
  return daRota.find((s) => aba !== null && (s.aba === aba || s.apelidos?.includes(aba))) ?? daRota[0] ?? GRUPOS_DE_SECOES[0].secoes[0];
}
