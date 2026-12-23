import { supabase } from "@/integrations/supabase/client";
import type { TipoDeParte } from "@/lib/atendente";

export type TipoDeArquivo = Exclude<TipoDeParte, "texto" | "espera">;

const OFFICE = "application/vnd.openxmlformats-officedocument.";
/** O que o WhatsApp aceita de cada tipo. O bucket `fluxo` confere de novo. */
export const ACEITOS: Record<TipoDeArquivo, { tipos: string[]; mb: number; ajuda: string }> = {
  imagem: { tipos: ["image/jpeg", "image/png"], mb: 5, ajuda: "JPG ou PNG, até 5 MB" },
  video: { tipos: ["video/mp4"], mb: 16, ajuda: "MP4, até 16 MB" },
  audio: { tipos: ["audio/mpeg", "audio/mp4", "audio/x-m4a", "audio/aac", "audio/ogg"], mb: 16, ajuda: "MP3, M4A ou OGG, até 16 MB" },
  arquivo: {
    tipos: ["application/pdf", "text/plain", "text/csv", "application/msword", `${OFFICE}wordprocessingml.document`, "application/vnd.ms-excel", `${OFFICE}spreadsheetml.sheet`, "application/vnd.ms-powerpoint", `${OFFICE}presentationml.presentation`],
    mb: 16, ajuda: "PDF, Word, Excel ou PowerPoint, até 16 MB",
  },
};

/** Guarda na pasta da empresa e devolve o caminho. O endereço para abrir é gerado na hora, e vence. */
export async function guardarArquivoDoFluxo(orgId: string, tipo: TipoDeArquivo, arquivo: File): Promise<{ caminho: string; nome: string }> {
  const { tipos, mb, ajuda } = ACEITOS[tipo];
  if (!tipos.includes(arquivo.type)) throw { message: `Este formato o WhatsApp não aceita. Use ${ajuda}.` };
  if (arquivo.size > mb * 1024 * 1024) throw { message: `O arquivo passa de ${mb} MB.` };
  const extensao = /\.([a-z0-9]{1,5})$/i.exec(arquivo.name)?.[1]?.toLowerCase() ?? "bin";
  const caminho = `${orgId}/${crypto.randomUUID()}.${extensao}`;
  const { error } = await supabase.storage.from("fluxo").upload(caminho, arquivo, { contentType: arquivo.type });
  if (error) throw error;
  return { caminho, nome: arquivo.name.slice(0, 120) };
}

export async function enderecoDoArquivoDoFluxo(caminho: string): Promise<string> {
  const { data, error } = await supabase.storage.from("fluxo").createSignedUrl(caminho, 3600);
  if (error) throw error;
  return data.signedUrl;
}
