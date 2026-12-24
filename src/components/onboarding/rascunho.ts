import type { Marca } from "@/lib/marca-da-empresa";
import type { FunilSugerido, PerfilDaEmpresa } from "@/lib/perfil-da-empresa";

/** Tudo o que a pessoa já respondeu nas boas-vindas. A prévia ao lado desenha a partir daqui. */
export type Rascunho = PerfilDaEmpresa & { nome: string; moeda: string; marca: Marca; funil: FunilSugerido };

export type PassoProps = {
  rascunho: Rascunho;
  mudar: (parte: Partial<Rascunho>) => void;
  /** Grava o que foi respondido e passa ao próximo. */
  seguir: (parte?: Partial<Rascunho>) => void;
  voltar: () => void;
  ocupado: boolean;
};
