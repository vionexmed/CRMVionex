import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { Database, Json } from "@/integrations/supabase/types";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useAcao } from "@/hooks/useAcao";
import { gravar } from "@/lib/erro-supabase";
import { cn } from "@/lib/utils";

const CRITERIOS = [
  { chave: "budget", rotulo: "Orçamento", pergunta: "O cliente tem verba para isto?" },
  { chave: "authority", rotulo: "Decisor", pergunta: "Falamos com quem decide?" },
  { chave: "need", rotulo: "Necessidade", pergunta: "Existe um problema real a resolver?" },
  { chave: "timeline", rotulo: "Prazo", pergunta: "Há data para a decisão?" },
] as const;
type Chave = (typeof CRITERIOS)[number]["chave"];

/** Os nomes são os da coluna `deals.qualification`: mudá-los perderia o que já foi respondido. */
type Respostas = Record<Chave, boolean | null> & Record<`${Chave}_notes`, string>;

const VAZIAS: Respostas = {
  budget: null, authority: null, need: null, timeline: null,
  budget_notes: "", authority_notes: "", need_notes: "", timeline_notes: "",
};

/** Os quatro critérios valem 25 cada. */
const pontuacao = (r: Respostas) => CRITERIOS.filter(({ chave }) => r[chave] === true).length * 25;

/**
 * As quatro perguntas que dizem se o negócio merece tempo.
 *
 * Cada resposta grava na hora, como um ajuste do sistema: havia um modo de edição com
 * Salvar e Cancelar para marcar "sim" em uma linha. Se a gravação falhar, a resposta volta
 * ao que era. Tocar na resposta marcada limpa.
 */
export function DealQualification({ dealId, qualification, onUpdate }: {
  dealId: string;
  qualification: Json | null | undefined;
  onUpdate: () => void;
}) {
  const agir = useAcao();
  const gravadas = { ...VAZIAS, ...((qualification as Partial<Respostas> | null) ?? {}) } as Respostas;
  const [respostas, setRespostas] = useState<Respostas>(gravadas);
  const [comNota, setComNota] = useState<Set<Chave>>(new Set());
  const assinatura = JSON.stringify(gravadas);
  useEffect(() => { setRespostas(JSON.parse(assinatura) as Respostas); }, [assinatura, dealId]);

  const salvar = async (novas: Respostas) => {
    const antes = respostas;
    setRespostas(novas);
    const mudanca: Database["public"]["Tables"]["deals"]["Update"] = {
      qualification: novas as unknown as Json, qualification_score: pontuacao(novas),
    };
    const ok = await agir(() => gravar(supabase.from("deals").update(mudanca).eq("id", dealId)), { erro: "Não foi possível salvar a qualificação" });
    if (ok) onUpdate(); else setRespostas(antes);
  };

  const confirmados = CRITERIOS.filter(({ chave }) => respostas[chave] === true).length;

  return (
    <Card>
      <CardHeader>
        <div className="flex items-baseline justify-between gap-3">
          <CardTitle>Qualificação</CardTitle>
          <span className="text-sm tabular-nums text-muted-foreground">{confirmados} de 4</span>
        </div>
      </CardHeader>
      <CardContent className="space-y-1">
        <div aria-hidden="true" className="mb-3 grid grid-cols-4 gap-1">
          {CRITERIOS.map(({ chave }) => (
            <span key={chave} className={cn("h-1 rounded-full", respostas[chave] === true ? "bg-primary" : respostas[chave] === false ? "bg-muted-foreground/60" : "bg-pressionado")} />
          ))}
        </div>
        {CRITERIOS.map(({ chave, rotulo, pergunta }) => {
          const nota = respostas[`${chave}_notes`];
          return (
            <div key={chave} className="py-1.5">
              <div className="flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">{rotulo}</p>
                  <p className="text-xs text-muted-foreground">{pergunta}</p>
                </div>
                <div role="group" aria-label={rotulo} className="flex h-control shrink-0 rounded-md bg-muted p-0.5 max-md:h-10">
                  {([[true, "Sim"], [false, "Não"]] as const).map(([valor, texto]) => {
                    const marcada = respostas[chave] === valor;
                    return (
                      <button key={texto} type="button" aria-pressed={marcada}
                        onClick={() => void salvar({ ...respostas, [chave]: marcada ? null : valor })}
                        className={cn(
                          "h-full min-w-10 rounded px-2 text-xs outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring max-md:min-w-12",
                          marcada ? "bg-card font-semibold text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
                        )}>
                        {texto}
                      </button>
                    );
                  })}
                </div>
              </div>
              {nota || comNota.has(chave) ? (
                <Input aria-label={`Observação sobre ${rotulo.toLowerCase()}`} placeholder="Observação" defaultValue={nota} key={nota} className="mt-1.5"
                  autoFocus={!nota}
                  onBlur={(e) => {
                    const texto = e.target.value.trim();
                    if (texto !== nota) void salvar({ ...respostas, [`${chave}_notes`]: texto });
                    if (!texto) setComNota((s) => new Set([...s].filter((c) => c !== chave)));
                  }}
                  onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} />
              ) : respostas[chave] !== null && (
                <button type="button" onClick={() => setComNota((s) => new Set(s).add(chave))}
                  className="text-xs text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring max-md:min-h-8">
                  Adicionar observação
                </button>
              )}
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
