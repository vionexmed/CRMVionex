import { useNavigate } from "react-router-dom";
import { ChevronDown, Plus } from "@/components/icones";
import { Button } from "@/components/ui/button";
import { MenuDeOpcoes } from "@/components/padrao/MenuDeOpcoes";
import { formatarNumero } from "@/lib/formato";
import { AvatarDaPessoa } from "@/components/negocios/AvatarDaPessoa";

const NOVO_FUNIL = "__novo_funil__";

/**
 * O SELETOR DE FUNIL: o próprio botão diz em qual se está e abre a lista.
 *
 * A contagem é de negócios ABERTOS: é o que o quadro mostra em colunas, e o
 * mesmo número do indicador "Em aberto" do resumo.
 */
export function AbaDeFunis({ funis, valor, onChange, contagens, linkNovoFunil }: {
  funis: { id: string; name: string; is_default?: boolean | null }[];
  valor: string;
  onChange: (id: string) => void;
  /** Ausente para um funil: a contagem não aparece (ainda carregando). */
  contagens?: Map<string, number>;
  /**
   * Para onde leva "Novo funil". Ausente: o item não aparece. Criar funil existe
   * só em Configurações (admin), então não há por que oferecer a quem não pode.
   */
  linkNovoFunil?: string;
}) {
  const navigate = useNavigate();
  // O padrão primeiro, os outros por nome: a ordem de criação no banco não diz
  // nada a quem lê, e mudaria a posição dos funis a cada funil novo.
  const ordenados = [...funis].sort((a, b) =>
    Number(!!b.is_default) - Number(!!a.is_default) || a.name.localeCompare(b.name, "pt-BR"));
  const atual = funis.find((f) => f.id === valor);
  return (
    <MenuDeOpcoes
      rotuloDaLista="Funis"
      valor={valor}
      onChange={(v) => (v === NOVO_FUNIL ? navigate(linkNovoFunil!) : onChange(v))}
      opcoes={[
        ...ordenados.map((f) => {
          const n = contagens?.get(f.id);
          return { valor: f.id, rotulo: f.name, detalhe: n === undefined ? undefined : formatarNumero(n) };
        }),
        ...(linkNovoFunil ? [{ valor: NOVO_FUNIL, rotulo: "Novo funil", icone: <Plus aria-hidden="true" />, separada: true }] : []),
      ]}
      gatilho={
        <Button variant="outline" aria-haspopup="listbox" aria-label={`Trocar de funil. Atual: ${atual?.name ?? "nenhum"}`} className="max-w-full sm:max-w-[18rem]">
          <span className="truncate">{atual?.name ?? "Escolher funil"}</span>
          <ChevronDown aria-hidden="true" className="!h-3 !w-3 text-muted-foreground" />
        </Button>
      }
    />
  );
}

/**
 * Quem trabalha o funil: as iniciais de quem tem negócio ABERTO nele, de quem
 * tem mais para quem tem menos -- a pilha responde "de quem é este funil?".
 *
 * Só informa: filtrar por pessoa é o campo "Responsável" dos filtros, e duas portas
 * para o mesmo filtro confundiriam qual está ligada. O nome completo de todos vai no
 * `title`, já que as iniciais sozinhas não identificam.
 */
export function TimeDoFunil({ pessoas, tons, maximo = 4 }: {
  /** Já em ordem. */
  pessoas: { id: string; name: string | null; email?: string | null }[];
  /** Tom de cada pessoa, de `tonsDaEquipe`. */
  tons: Map<string, string>;
  maximo?: number;
}) {
  if (pessoas.length === 0) return null;
  // Sem "+N": a pilha mostra os que mais carregam o funil, e o `title` lista
  // todos -- um quinto círculo só com número disputaria com as iniciais.
  const visiveis = pessoas.slice(0, maximo);
  const nomes = pessoas.map((m) => m.name || m.email || "Sem nome").join(", ");
  return (
    <div title={nomes} role="img" aria-label={`Quem trabalha neste funil: ${nomes}`} className="flex shrink-0 -space-x-1">
      {visiveis.map((m) => (
        <AvatarDaPessoa key={m.id} nome={m.name || m.email} tom={tons.get(m.id)} tamanho="md" className="ring-2 ring-background" />
      ))}
    </div>
  );
}
