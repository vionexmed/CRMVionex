import { useState, type FormEvent } from "react";
import { Campo, Escolhas } from "@/components/padrao";
import { Input } from "@/components/ui/input";
import { EQUIPES, OUTRO_RAMO, RAMOS } from "@/lib/perfil-da-empresa";
import { ICONES_DO_PERFIL } from "./icones-do-perfil";
import { BotaoDeSeguir, Rodape } from "./Rodape";
import type { PassoProps } from "./rascunho";

/** O que a empresa faz e com quantas pessoas. O ramo já monta o funil na prévia ao lado. */
export function PassoDoRamo({ rascunho: r, mudar, seguir, voltar, ocupado }: PassoProps) {
  const [tentou, setTentou] = useState(false);
  const [escrevendo, setEscrevendo] = useState(!!r.ramo && !RAMOS.includes(r.ramo));
  const enviar = (e: FormEvent) => {
    e.preventDefault();
    setTentou(true);
    if (r.ramo.trim() && r.equipe) seguir();
  };
  return (
    <form onSubmit={enviar} noValidate className="flex flex-1 flex-col">
      <div className="space-y-8">
        <div className="space-y-4">
          <Escolhas pergunta="Ramo" icones={ICONES_DO_PERFIL} colunas="grid-cols-2 sm:grid-cols-3" opcoes={RAMOS} valor={[escrevendo ? OUTRO_RAMO : r.ramo]}
            erro={tentou && !escrevendo && !r.ramo ? "Escolha o que mais se parece." : null}
            onChange={([v]) => { setEscrevendo(v === OUTRO_RAMO); mudar({ ramo: v === OUTRO_RAMO ? "" : v }); }} />
          {escrevendo && (
            <div className="vx-campos-grandes">
              <Campo rotulo="Qual ramo" erro={tentou && !r.ramo.trim() ? "Escreva o que a empresa faz." : null}>
                <Input maxLength={60} value={r.ramo} onChange={(e) => mudar({ ramo: e.target.value })} autoFocus />
              </Campo>
            </div>
          )}
        </div>
        <Escolhas pergunta="Quantas pessoas vendem ou atendem" colunas="grid-cols-2 sm:grid-cols-5" opcoes={EQUIPES} valor={[r.equipe]} erro={tentou && !r.equipe ? "Escolha uma opção." : null} onChange={([equipe]) => mudar({ equipe })} />
      </div>
      <Rodape aoVoltar={voltar} ocupado={ocupado}><BotaoDeSeguir ocupado={ocupado} rotulo="Continuar" enquanto="Salvando…" /></Rodape>
    </form>
  );
}
