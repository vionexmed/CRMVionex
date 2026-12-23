import { Campo } from "@/components/padrao";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export function Escolher<V extends string>({ rotulo, ajuda, valor, mudar, opcoes }: { rotulo: string; ajuda?: string; valor: V; mudar: (v: V) => void; opcoes: readonly (readonly [V, string])[] }) {
  return (
    <Campo rotulo={rotulo} ajuda={ajuda}>
      {(p) => (
        <Select value={valor} onValueChange={(x) => mudar(x as V)}>
          <SelectTrigger {...p}><SelectValue placeholder="Escolha" /></SelectTrigger>
          <SelectContent>{opcoes.map(([v, r]) => <SelectItem key={v} value={v}>{r}</SelectItem>)}</SelectContent>
        </Select>
      )}
    </Campo>
  );
}
