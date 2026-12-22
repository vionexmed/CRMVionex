import { createContext, useContext, type ElementType } from "react";
import { Briefcase, Building2, Calendar, Mail, Receipt, UserPlus } from "@/components/icones";
import type { ActivityType } from "@/lib/atividade-tipos";

/** O que se pode criar sem sair da tela, com o que já se sabe de onde se está. */
export type Criar =
  | { tipo: "contato"; nome?: string; empresa?: string | null }
  | { tipo: "empresa"; nome?: string }
  | { tipo: "negocio"; titulo?: string; contato?: string | null; empresa?: string | null }
  | { tipo: "atividade"; atividade?: ActivityType; titulo?: string; contato?: string | null; negocio?: string | null }
  | { tipo: "orcamento"; contato?: string | null; negocio?: string | null }
  | { tipo: "email"; para?: string; contato?: string | null; negocio?: string | null };

/** O menu "Novo", na ordem em que se usa. */
export const O_QUE_CRIAR: { tipo: Criar["tipo"]; rotulo: string; Icone: ElementType }[] = [
  { tipo: "contato", rotulo: "Contato", Icone: UserPlus },
  { tipo: "empresa", rotulo: "Empresa", Icone: Building2 },
  { tipo: "negocio", rotulo: "Negócio", Icone: Briefcase },
  { tipo: "atividade", rotulo: "Atividade", Icone: Calendar },
  { tipo: "orcamento", rotulo: "Orçamento", Icone: Receipt },
  { tipo: "email", rotulo: "E-mail", Icone: Mail },
];

export const ContextoDeCriar = createContext<(pedido: Criar) => void>(() => {});

/** `criar({ tipo: "negocio", contato })` abre o formulário por cima da tela atual. */
export const useCriar = () => useContext(ContextoDeCriar);
