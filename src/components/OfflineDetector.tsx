import { useEffect, useState } from "react";
import { Wifi, WifiOff } from "@/components/icones";
import { guardarTurma } from "@/components/erro/personagens";
import { cn } from "@/lib/utils";

/** Caiu a internet: o aviso desce e fica. Voltou: ele diz que voltou e vai embora sozinho. */
export function OfflineDetector() {
  const [estado, setEstado] = useState<"com" | "sem" | "voltou">(() => (navigator.onLine ? "com" : "sem"));
  useEffect(() => {
    let some = 0;
    const caiu = () => { window.clearTimeout(some); setEstado("sem"); };
    const voltou = () => { setEstado("voltou"); some = window.setTimeout(() => setEstado("com"), 3000); };
    window.addEventListener("offline", caiu);
    window.addEventListener("online", voltou);
    // Sem internet não dá para buscar o desenho de quem avisa que ela caiu.
    const guardar = window.setTimeout(() => { if (navigator.onLine) guardarTurma(); }, 6_000);
    return () => { window.clearTimeout(some); window.clearTimeout(guardar); window.removeEventListener("offline", caiu); window.removeEventListener("online", voltou); };
  }, []);
  if (estado === "com") return null;
  const Icone = estado === "sem" ? WifiOff : Wifi;
  return (
    <div className="pointer-events-none fixed inset-x-0 top-3 z-[100] flex justify-center px-4">
      <p key={estado} role={estado === "sem" ? "alert" : "status"} data-state="open" className="vx-aviso pointer-events-auto flex items-center gap-2.5 rounded-full py-2.5 pl-4 pr-5 text-sm font-medium">
        <Icone aria-hidden="true" className={cn("h-5 w-5 shrink-0", estado === "sem" ? "vx-aviso-falha vx-balanca" : "vx-aviso-certo")} />
        {estado === "sem" ? "Sem internet. O que mudar agora não será salvo." : "A internet voltou"}
      </p>
    </div>
  );
}
