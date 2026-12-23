import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { escolherMedicao, prepararMedicao, type Escolha } from "@/lib/medicao";

/** Pergunta uma vez se pode contar a visita para os anúncios. Sem medição cadastrada na página Plataforma, não aparece. */
export function AvisoDeMedicao() {
  const [perguntar, setPerguntar] = useState(false);
  useEffect(() => {
    let vale = true;
    void prepararMedicao().then((r) => { if (vale) setPerguntar(r === "perguntar"); });
    return () => { vale = false; };
  }, []);
  if (!perguntar) return null;
  const responder = (e: Escolha) => { escolherMedicao(e); setPerguntar(false); void prepararMedicao(); };
  return (
    <>
    {/* No celular o aviso cobre o fim da página: sobra espaço para rolar. */}
    <div aria-hidden="true" className="h-32 sm:hidden" />
    <section aria-label="Cookies" className="fixed inset-x-3 bottom-3 z-40 rounded-xl border border-border bg-card p-4 shadow-lg sm:left-auto sm:right-5 sm:w-[22rem] lg:left-5 lg:right-auto">
      <p className="text-sm">Podemos usar cookies para saber quais anúncios funcionam? <Link to="/privacidade#cookies" className="text-primary hover:underline">Saiba mais</Link></p>
      <div className="mt-3 flex gap-2">
        <Button size="sm" className="flex-1" onClick={() => responder("sim")}>Aceitar</Button>
        <Button size="sm" variant="outline" className="flex-1" onClick={() => responder("nao")}>Recusar</Button>
      </div>
    </section>
    </>
  );
}
