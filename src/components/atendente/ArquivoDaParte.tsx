import { useQuery } from "@tanstack/react-query";
import { FileText, Image, Mic, Video, type TipoIcone } from "@/components/icones";
import { enderecoDoArquivoDoFluxo, type TipoDeArquivo } from "@/lib/api/arquivos-do-fluxo";
import { cn } from "@/lib/utils";

const ICONES: Record<TipoDeArquivo, TipoIcone> = { imagem: Image, video: Video, audio: Mic, arquivo: FileText };

/** O arquivo como a pessoa vai receber. `tocar`: com som e vídeo que tocam; no quadro, só o nome. */
export function ArquivoDaParte({ tipo, caminho, nome, tocar, className }: { tipo: TipoDeArquivo; caminho: string; nome: string; tocar?: boolean; className?: string }) {
  // O endereço vale uma hora. Renovado antes, para a imagem não quebrar com a tela aberta.
  const { data: url } = useQuery({
    queryKey: ["arquivo-do-fluxo", caminho], enabled: tipo === "imagem" || !!tocar, staleTime: 50 * 60_000, refetchInterval: 50 * 60_000,
    queryFn: () => enderecoDoArquivoDoFluxo(caminho),
  });
  if (tipo === "imagem") {
    return url ? <img src={url} alt={nome} draggable={false} className={cn("h-28 w-full rounded-md object-cover", className)} /> : <div aria-hidden="true" className={cn("h-28 w-full rounded-md bg-secondary", className)} />;
  }
  if (tocar && url && tipo === "video") return <video src={url} controls preload="metadata" aria-label={nome} className={cn("max-h-48 w-full rounded-md", className)} />;
  if (tocar && url && tipo === "audio") return <audio src={url} controls preload="metadata" aria-label={nome} className={cn("h-10 w-full", className)} />;
  const Icone = ICONES[tipo];
  return <span className={cn("flex min-w-0 items-center gap-2", className)}><Icone aria-hidden="true" className="h-4 w-4 shrink-0" /><span className="truncate">{nome}</span></span>;
}
