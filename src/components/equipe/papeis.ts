import type { Papel } from "@/hooks/queries/useEquipe";

export const PAPEIS: { valor: Papel; rotulo: string }[] = [
  { valor: "owner", rotulo: "Proprietário" },
  { valor: "admin", rotulo: "Administrador" },
  { valor: "member", rotulo: "Comercial" },
];

/**
 * O que cada papel pode fazer: reflete as políticas do banco
 * (20260702110000_rbac_comercial, 20260909120000 e 20260909140000). Não é configurável
 * na tela; mudar exige mudar a política.
 */
export const PERMISSOES: { oQue: string; quem: Papel[] }[] = [
  { oQue: "Ver e editar contatos, empresas e negócios", quem: ["owner", "admin", "member"] },
  { oQue: "Registrar atividades e responder conversas", quem: ["owner", "admin", "member"] },
  { oQue: "Trocar o responsável de um registro", quem: ["owner", "admin", "member"] },
  { oQue: "Ver painel e relatórios", quem: ["owner", "admin", "member"] },
  { oQue: "Conectar o próprio e-mail", quem: ["owner", "admin", "member"] },
  { oQue: "Excluir contatos e negócios", quem: ["owner", "admin"] },
  { oQue: "Exportar dados", quem: ["owner", "admin"] },
  { oQue: "Convidar pessoas e montar equipes", quem: ["owner", "admin"] },
  { oQue: "Remover quem é do Comercial", quem: ["owner", "admin"] },
  { oQue: "Ver o relatório de Marketing", quem: ["owner", "admin"] },
  { oQue: "Mudar funis, campos e integrações", quem: ["owner", "admin"] },
  { oQue: "Mudar os dados da empresa", quem: ["owner"] },
  { oQue: "Mudar papéis e remover administradores", quem: ["owner"] },
];
