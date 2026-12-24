import { useRef, useState } from "react";
import { Image, Loader2 } from "@/components/icones";
import { LogoDaEmpresa } from "@/components/layout/Marca";
import { Button } from "@/components/ui/button";
import { MB_DA_LOGO, TIPOS_DE_LOGO } from "@/hooks/useEnviarLogo";
import { SEM_MARCA, type Marca } from "@/lib/marca-da-empresa";
import { cn } from "@/lib/utils";

/** Soltar a logo aqui, ou tocar para escolher. Com ela, o CRM ao lado já troca de cor. */
export function CampoDaLogo({ marca, enviar, enviando, onChange }: { marca: Marca; enviar: (a: File) => Promise<void>; enviando: boolean; onChange: (m: Marca) => void }) {
  const campo = useRef<HTMLInputElement>(null);
  const [sobre, setSobre] = useState(false);
  return (
    <div>
      <p className="text-base font-semibold">Logo <span className="font-normal text-muted-foreground">(opcional)</span></p>
      <div
        onDragOver={(e) => { e.preventDefault(); setSobre(true); }} onDragLeave={() => setSobre(false)}
        onDrop={(e) => { e.preventDefault(); setSobre(false); const a = e.dataTransfer.files[0]; if (a && !enviando) void enviar(a); }}
        className={cn("mt-2 flex min-h-28 flex-wrap items-center gap-x-5 gap-y-3 rounded-xl border border-dashed p-4 transition-colors", sobre ? "border-primary bg-accent" : "border-input bg-surface-2")}
      >
        {marca.logo
          ? <LogoDaEmpresa marca={marca} nome="Logo enviada" className="h-20 w-40 p-3" />
          : <span aria-hidden="true" className="flex h-20 w-20 shrink-0 items-center justify-center rounded-lg bg-card text-primary shadow-card">{enviando ? <Loader2 className="h-7 w-7 animate-spin" /> : <Image className="h-7 w-7" />}</span>}
        <div className="min-w-0 flex-1 basis-48">
          <p className="text-sm font-semibold">{marca.logo ? "Ficou assim. O CRM já está com a sua cor." : "Arraste a logo para cá"}</p>
          <p className="mt-0.5 text-sm text-muted-foreground">{marca.logo ? "Dá para mudar a cor depois, em Configurações." : `O CRM fica com a cor dela. PNG, JPG ou SVG, até ${MB_DA_LOGO} MB.`}</p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            <input ref={campo} type="file" aria-label="Escolher a logo" accept={TIPOS_DE_LOGO} className="hidden" onChange={(e) => { const a = e.target.files?.[0]; if (a) void enviar(a); e.target.value = ""; }} />
            <Button type="button" variant="outline" size="sm" disabled={enviando} onClick={() => campo.current?.click()}>{enviando ? "Enviando…" : marca.logo ? "Trocar" : "Escolher arquivo"}</Button>
            {marca.logo && <Button type="button" variant="ghost" size="sm" onClick={() => onChange(SEM_MARCA)}>Tirar</Button>}
          </div>
        </div>
      </div>
    </div>
  );
}
