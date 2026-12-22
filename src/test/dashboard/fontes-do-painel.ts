import { readFileSync } from "node:fs";

/** O painel dos Relatórios mora em vários arquivos; os testes de varredura leem todos. */
export const ARQUIVOS_DO_PAINEL = [
  "src/components/dashboard/PainelDoPeriodo.tsx",
  "src/components/dashboard/VisaoComercial.tsx",
  "src/components/dashboard/VisaoAtendimento.tsx",
  "src/components/dashboard/dados-do-painel.tsx",
  "src/components/dashboard/indicadores.ts",
];

export const fontesDoPainel = () => ARQUIVOS_DO_PAINEL.map((f) => readFileSync(f, "utf8")).join("\n");
