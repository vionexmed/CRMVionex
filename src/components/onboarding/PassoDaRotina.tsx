import { useState, type FormEvent } from "react";
import { Escolhas } from "@/components/padrao";
import { ANOTADOS, CANAIS, DORES } from "@/lib/perfil-da-empresa";
import { ICONES_DO_PERFIL } from "./icones-do-perfil";
import { BotaoDeSeguir, Rodape } from "./Rodape";
import type { PassoProps } from "./rascunho";

/** Como a empresa trabalha hoje. Cada resposta muda os próximos passos. */
export function PassoDaRotina({ rascunho: r, mudar, seguir, voltar, ocupado }: PassoProps) {
  const [tentou, setTentou] = useState(false);
  const falta = { canais: !r.canais.length, anotados: !r.anotados, dor: !r.dor };
  const erro = (c: keyof typeof falta) => (tentou && falta[c] ? "Escolha uma opção." : null);
  const enviar = (e: FormEvent) => {
    e.preventDefault();
    setTentou(true);
    if (!Object.values(falta).some(Boolean)) seguir();
  };
  return (
    <form onSubmit={enviar} noValidate className="flex flex-1 flex-col">
      <div className="space-y-8">
        <Escolhas varias pergunta="Por onde os clientes chegam" ajuda="Marque todos os que usa." icones={ICONES_DO_PERFIL} colunas="grid-cols-2 sm:grid-cols-3" opcoes={CANAIS} valor={r.canais} erro={erro("canais")} onChange={(canais) => mudar({ canais })} />
        <Escolhas pergunta="Onde os clientes estão anotados hoje" icones={ICONES_DO_PERFIL} colunas="grid-cols-2 sm:grid-cols-4" opcoes={ANOTADOS} valor={[r.anotados]} erro={erro("anotados")} onChange={([anotados]) => mudar({ anotados })} />
        <Escolhas pergunta="O que mais atrapalha hoje" icones={ICONES_DO_PERFIL} colunas="grid-cols-2 sm:grid-cols-4" opcoes={DORES} valor={[r.dor]} erro={erro("dor")} onChange={([dor]) => mudar({ dor })} />
      </div>
      <Rodape aoVoltar={voltar} ocupado={ocupado}><BotaoDeSeguir ocupado={ocupado} rotulo="Continuar" enquanto="Salvando…" /></Rodape>
    </form>
  );
}
