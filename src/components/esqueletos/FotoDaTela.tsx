import { useMemo, type CSSProperties } from "react";
import { Tipo, type Foto, type No, type Tracado } from "@/lib/foto-da-tela";

const emObjeto = (css: string) => Object.fromEntries(css.split(";").filter(Boolean).map((p) => {
  const i = p.indexOf(":");
  return [p.slice(0, i).replace(/-([a-z])/g, (_, l: string) => l.toUpperCase()), p.slice(i + 1)];
})) as CSSProperties;

function Peca({ no, estilo }: { no: No; estilo: CSSProperties }) {
  const [tipo, x, y, width, height, , extra] = no;
  const lugar: CSSProperties = { position: "absolute", boxSizing: "border-box", maxWidth: "none", left: x, top: y, width, height, ...estilo };
  if (tipo === Tipo.Texto) return <span style={{ ...lugar, width: width + 1, lineHeight: `${height}px`, whiteSpace: "pre", overflow: "hidden", textOverflow: "ellipsis" }}>{extra as string}</span>;
  if (tipo === Tipo.Imagem) return <img src={extra as string} alt="" style={lugar} />;
  if (tipo === Tipo.Icone) {
    const [viewBox, proporcao, ...caminhos] = extra as Tracado;
    return (
      <svg viewBox={viewBox} preserveAspectRatio={proporcao || undefined} style={lugar}>
        {caminhos.map(([d, espessura, transform], i) => (
          <path key={i} d={d} transform={transform || undefined} strokeWidth={espessura || undefined} strokeLinecap="round" vectorEffect={proporcao === "none" ? "non-scaling-stroke" : undefined} fill={espessura ? "none" : "currentColor"} stroke={espessura ? "currentColor" : "none"} />
        ))}
      </svg>
    );
  }
  return <span style={tipo === Tipo.Bloco ? { ...lugar, background: "hsl(var(--esqueleto))" } : lugar} />;
}

/** A foto inteira, deslocada para o pedaço que esta moldura cobre. Só as barras pulsam; a estrutura fica parada. */
export function FotoDaTela({ foto, x = 0, y = 0 }: { foto: Foto; x?: number; y?: number }) {
  const estilos = useMemo(() => foto.estilos.map(emObjeto), [foto]);
  // A lupa vem antes do campo na árvore: por isso as superfícies vão todas embaixo, e o que se lê, em cima.
  const camada = (...tipos: number[]) => foto.nos.map((no, i) => (tipos.includes(no[0]) ? <Peca key={i} no={no} estilo={estilos[no[5]] ?? {}} /> : null));
  return (
    <div className="absolute" style={{ left: -x, top: -y }}>
      {camada(Tipo.Superficie)}
      {camada(Tipo.Texto, Tipo.Icone, Tipo.Imagem)}
      <div className="vx-pulsa">{camada(Tipo.Bloco)}</div>
    </div>
  );
}
