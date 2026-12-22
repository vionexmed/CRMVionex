import { useEffect, useState } from "react";
import { Download, FileText, Image, Loader2 } from "@/components/icones";
import { BotaoDeIcone } from "@/components/padrao";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAcao } from "@/hooks/useAcao";
import { supabase } from "@/integrations/supabase/client";
import type { Email } from "@/lib/api/emails";
import { erroDaFuncao } from "@/lib/erro-supabase";
import { formatarTamanho, pluralizar } from "@/lib/formato";

type Anexo = NonNullable<Email["attachments"]>[number];
const eImagem = (a: Anexo) => !!a.mime_type?.startsWith("image/");
const daParaVer = (a: Anexo) => eImagem(a) || a.mime_type === "application/pdf";

/** Os arquivos de uma mensagem. Cada um é baixado do Gmail quando pedido; imagem já vem com miniatura. */
export function Anexos({ messageId, anexos }: { messageId: string; anexos: Anexo[] }) {
  const agir = useAcao();
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [baixando, setBaixando] = useState<Record<string, boolean>>({});
  const [vendo, setVendo] = useState<Anexo | null>(null);

  const buscar = async (a: Anexo): Promise<string | null> => {
    if (urls[a.attachment_id]) return urls[a.attachment_id];
    let url: string | null = null;
    setBaixando((b) => ({ ...b, [a.attachment_id]: true }));
    await agir(async () => {
      const res = await supabase.functions.invoke("gmail-attachment", { body: { message_id: messageId, attachment_id: a.attachment_id, mime_type: a.mime_type } });
      const motivo = await erroDaFuncao(res);
      url = (res.data as { data_url?: string } | null)?.data_url ?? null;
      if (motivo || !url) throw new Error(motivo || "O Gmail não devolveu o arquivo.");
      setUrls((u) => ({ ...u, [a.attachment_id]: url! }));
    }, { erro: `${a.filename} não foi baixado` });
    setBaixando((b) => ({ ...b, [a.attachment_id]: false }));
    return url;
  };

  useEffect(() => {
    for (const a of anexos) if (eImagem(a)) void buscar(a);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messageId]);

  const baixar = async (a: Anexo) => {
    const url = await buscar(a);
    if (!url) return;
    const link = document.createElement("a");
    link.href = url;
    link.download = a.filename;
    link.click();
  };
  const ver = async (a: Anexo) => { if (await buscar(a)) setVendo(a); };

  return (
    <section aria-label="Anexos" className="space-y-2">
      <h3 className="vx-titulo-item">{anexos.length} {pluralizar(anexos.length, "anexo")}</h3>
      <ul className="grid gap-2 sm:grid-cols-2">
        {anexos.map((a) => {
          const url = urls[a.attachment_id];
          const Icone = eImagem(a) ? Image : FileText;
          return (
            <li key={a.attachment_id} className="relative flex items-center gap-3 rounded-md border border-border bg-card p-2 pr-1 transition-colors hover:bg-surface-2">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded bg-secondary text-muted-foreground">
                {eImagem(a) && url ? <img src={url} alt="" className="h-full w-full object-cover" /> : <Icone aria-hidden="true" className="h-5 w-5" />}
              </span>
              <button type="button" onClick={() => void (daParaVer(a) ? ver(a) : baixar(a))} title={a.filename}
                className="min-w-0 flex-1 text-left outline-none after:absolute after:inset-0 after:rounded-md focus-visible:after:ring-2 focus-visible:after:ring-ring">
                <span className="block truncate text-sm">{a.filename}</span>
                <span className="block text-xs text-muted-foreground">{formatarTamanho(a.size)}</span>
              </button>
              <BotaoDeIcone className="z-10" aria-label={`Baixar ${a.filename}`} title="Baixar" disabled={baixando[a.attachment_id]} onClick={() => void baixar(a)}
                icone={baixando[a.attachment_id] ? <Loader2 aria-hidden="true" className="animate-spin" /> : <Download aria-hidden="true" />} />
            </li>
          );
        })}
      </ul>

      <Dialog open={!!vendo} onOpenChange={(o) => { if (!o) setVendo(null); }}>
        <DialogContent className="sm:max-w-4xl" aria-describedby={undefined}>
          <DialogHeader><DialogTitle className="truncate pr-6">{vendo?.filename}</DialogTitle></DialogHeader>
          {vendo && (eImagem(vendo)
            ? <img src={urls[vendo.attachment_id]} alt={vendo.filename} className="mx-auto max-h-[70vh] max-w-full rounded object-contain" />
            : <iframe src={urls[vendo.attachment_id]} title={vendo.filename} className="h-[70vh] w-full rounded border border-border bg-white" />)}
          <DialogFooter><Button variant="outline" onClick={() => vendo && void baixar(vendo)}><Download aria-hidden="true" />Baixar</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
