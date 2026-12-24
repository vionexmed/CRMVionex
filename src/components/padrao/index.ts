/**
 * Componentes compartilhados do padrão da plataforma. As telas importam daqui
 * (`@/components/padrao`) em vez de remontar barra, tabela, kanban e painel.
 */
export { ConfirmarExclusao, type ConfirmarExclusaoProps } from "./ConfirmarExclusao";
export { Pagina, type PaginaProps } from "./Pagina";
export { BarraDeFerramentas, textoDeContagem, type BarraDeFerramentasProps } from "./BarraDeFerramentas";
export {
  BotaoTracejado,
  SeletorTracejado,
  BotaoDeIcone,
  type BotaoTracejadoProps,
  type SeletorTracejadoProps,
  type BotaoDeIconeProps,
} from "./Controles";
export type { Opcao } from "./MenuDeOpcoes";
export { ChipDeEstado, type ChipDeEstadoProps } from "./ChipDeEstado";
export { BarraDeMensagem, type BarraDeMensagemProps } from "./BarraDeMensagem";
export { AvisoDeDesligado, SeDesligado } from "./RecursoDesligado";
export { CaixaDeSelecao } from "./CaixaDeSelecao";
export { Campo } from "./Campo";
export { Escolhas } from "./Escolhas";
export { CampoDeValor, type CampoDeValorProps } from "./CampoDeValor";
export { SeletorComBusca, type SeletorComBuscaProps, type OpcaoComBusca } from "./SeletorComBusca";
export { MenuExibir, type MenuExibirProps } from "./MenuExibir";
export { CartaoDeRegistro, GradeDeRegistros } from "./CartaoDeRegistro";
export { TabelaDeCartoes, type TabelaDeCartoesProps, type CabecalhoProps, type LinhaProps } from "./TabelaDeCartoes";
export {
  CelulaDeNome,
  Metrica,
  Pontuacao,
  MenuDeLinha,
  type CelulaDeNomeProps,
  type MetricaProps,
  type MenuDeLinhaProps,
  type AcaoDeLinha,
} from "./CelulasDeTabela";
export {
  ColunaKanban,
  NovaColuna,
  textoDeNegocios,
  type ColunaKanbanProps,
  type NovaColunaProps,
  type CorDaEtapa,
} from "./ColunaKanban";
export { CartaoDeIndicador, GradeDeIndicadores, type CartaoDeIndicadorProps } from "./Indicadores";
export { AbasSegmentadas, type AbasSegmentadasProps, type AbaSegmentada } from "./AbasSegmentadas";
export { Escolha, GrupoDeEscolhas, SeletorDePeriodo, type SeletorDePeriodoProps } from "./SeletorDePeriodo";
export { EscolherArquivo } from "./EscolherArquivo";
export { EscolhaEmCartoes } from "./EscolhaEmCartoes";
