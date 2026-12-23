import { supabase } from "@/integrations/supabase/client";
import type { Canal, TipoDeParte } from "@/lib/atendente";

export type TipoDeArquivo = Exclude<TipoDeParte, "texto" | "espera" | "link">;

const OFFICE = "application/vnd.openxmlformats-officedocument.";
type Aceito = { tipos: string[]; mb: number; ajuda: string };
const NO_WHATSAPP: Record<TipoDeArquivo, Aceito> = {
  imagem: { tipos: ["image/jpeg", "image/png"], mb: 5, ajuda: "JPG ou PNG, até 5 MB" },
  video: { tipos: ["video/mp4"], mb: 16, ajuda: "MP4, até 16 MB" },
  audio: { tipos: ["audio/mpeg", "audio/mp4", "audio/x-m4a", "audio/aac", "audio/ogg"], mb: 16, ajuda: "MP3, M4A ou OGG, até 16 MB" },
  arquivo: {
    tipos: ["application/pdf", "text/plain", "text/csv", "application/msword", `${OFFICE}wordprocessingml.document`, "application/vnd.ms-excel", `${OFFICE}spreadsheetml.sheet`, "application/vnd.ms-powerpoint", `${OFFICE}presentationml.presentation`],
    mb: 16, ajuda: "PDF, Word, Excel ou PowerPoint, até 16 MB",
  },
};
const NO_INSTAGRAM: Record<TipoDeArquivo, Aceito> = {
  imagem: { ...NO_WHATSAPP.imagem, mb: 8, ajuda: "JPG ou PNG, até 8 MB" },
  video: NO_WHATSAPP.video,
  audio: { tipos: ["audio/mp4", "audio/x-m4a", "audio/aac"], mb: 16, ajuda: "M4A ou AAC, até 16 MB" },
  arquivo: { tipos: ["application/pdf"], mb: 16, ajuda: "PDF, até 16 MB" },
};
/** O que cada canal aceita. O bucket `fluxo` confere de novo. */
export const aceitos = (tipo: TipoDeArquivo, canal: Canal) => (canal === "instagram" ? NO_INSTAGRAM : NO_WHATSAPP)[tipo];

/** Guarda na pasta da empresa e devolve o caminho. O endereço para abrir é gerado na hora, e vence. */
export async function guardarArquivoDoFluxo(orgId: string, tipo: TipoDeArquivo, canal: Canal, arquivo: File): Promise<{ caminho: string; nome: string }> {
  const { tipos, mb, ajuda } = aceitos(tipo, canal);
  if (!tipos.includes(arquivo.type)) throw { message: `Este formato o ${canal === "instagram" ? "Instagram" : "WhatsApp"} não aceita. Use ${ajuda}.` };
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
