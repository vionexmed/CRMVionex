import { useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { Image, Loader2, Upload } from "@/components/icones";
import { Iniciais } from "@/components/layout/ListaV1";
import { mensagemErro } from "@/lib/erro-supabase";
import { cn } from "@/lib/utils";

export function LogoUploadField({
  value, onChange, bucket = "email-logos", rotulo = "logo", redondo = false, nome,
}: {
  value: string;
  onChange: (url: string) => void;
  bucket?: string;
  /** Aparece nos botões e avisos. "logo" da empresa, "foto" da pessoa. */
  rotulo?: string;
  /** Prévia redonda, para foto de pessoa. */
  redondo?: boolean;
  /** Sem foto, mostra as iniciais deste nome. */
  nome?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [enviando, setEnviando] = useState(false);
  const { toast } = useToast();

  const enviar = async (arquivo: File) => {
    if (arquivo.size > 2 * 1024 * 1024) {
      toast({ title: "Imagem muito grande", description: "O máximo é 2 MB.", variant: "destructive" });
      return;
    }
    setEnviando(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw { message: "Sua sessão terminou. Entre de novo." };
      const extensao = arquivo.name.split(".").pop() || "png";
      const caminho = `${user.id}/${crypto.randomUUID()}.${extensao}`;
      const { error } = await supabase.storage.from(bucket).upload(caminho, arquivo, { upsert: false, contentType: arquivo.type });
      if (error) throw error;
      onChange(supabase.storage.from(bucket).getPublicUrl(caminho).data.publicUrl);
    } catch (e: unknown) {
      toast({ title: `Não foi possível enviar a ${rotulo === "logo" ? "imagem" : rotulo}`, description: mensagemErro(e), variant: "destructive" });
    } finally {
      setEnviando(false);
    }
  };

  const forma = cn("h-16 w-16 shrink-0 overflow-hidden", redondo ? "rounded-full" : "rounded-md");
  return (
    <div className="flex items-center gap-4">
      {value ? <img src={value} alt="" className={cn(forma, "border border-border bg-card", redondo ? "object-cover" : "object-contain")} />
        : redondo && nome ? <Iniciais nome={nome} className={cn(forma, "text-xl")} />
        : <span aria-hidden="true" className={cn(forma, "flex items-center justify-center bg-secondary")}><Image className="h-5 w-5 text-muted-foreground" /></span>}
      <div className="min-w-0 space-y-1">
        <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={(e) => {
          const arquivo = e.target.files?.[0];
          if (arquivo) void enviar(arquivo);
          // Limpa para que escolher o MESMO arquivo de novo dispare outra vez.
          e.target.value = "";
        }} />
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => inputRef.current?.click()} disabled={enviando}>
            {enviando ? <Loader2 aria-hidden="true" className="animate-spin" /> : <Upload aria-hidden="true" />}
            {enviando ? "Enviando…" : value ? `Trocar ${rotulo}` : `Enviar ${rotulo}`}
          </Button>
          {value && <Button type="button" variant="ghost" size="sm" onClick={() => onChange("")}>Remover</Button>}
        </div>
        <p className="text-xs text-muted-foreground">PNG ou JPG, até 2 MB</p>
      </div>
    </div>
  );
}
