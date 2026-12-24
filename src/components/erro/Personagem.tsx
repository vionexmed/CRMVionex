import { useState, type CSSProperties } from "react";
import { cn } from "@/lib/utils";
import { arquivo, PERSONAGENS, type Nome, type Olho } from "./personagens";
import { Rosto } from "./Rosto";

/** O branco do olho vem no desenho; a pupila é daqui, para o olhar seguir o cursor. */
const Pupilas = ({ olhos }: { olhos: readonly Olho[] }) => olhos.map(([x, y, r, palpebra]) => (
  <i key={x} className="vx-pupila" style={{ left: `${x}%`, top: `${y}%`, width: `${r * 2}%`, "--palpebra": palpebra } as CSSProperties} />
));

/**
 * Um da turma, feito no Blender (`infra/personagens/turma.py`): a cara de sempre e a de susto, que o
 * CSS troca quando ele está na mão ou no ar. Sem o desenho, porque caiu a internet, entra o `Rosto`.
 */
export function Personagem({ nome, className }: { nome: Nome; className?: string }) {
  const [falhou, setFalhou] = useState<"normal" | "susto" | null>(null), p = PERSONAGENS[nome];
  if (falhou === "normal") return <Rosto tom={(nome.length % 3 + 1) as 1 | 2 | 3} className={cn("h-full rounded-3xl", className)} />;
  return (
    <span className={cn("vx-personagem", className)} style={{ aspectRatio: `${p.l} / ${p.a}` }}>
      {(falhou ? ["normal"] as const : ["normal", "susto"] as const).map((cara) => (
        <span key={cara} data-cara={cara}>
          <img src={arquivo(nome, cara === "susto")} alt="" draggable={false} onError={() => setFalhou((f) => (f === "normal" ? f : cara))} />
          <Pupilas olhos={p[cara]} />
        </span>
      ))}
    </span>
  );
}
