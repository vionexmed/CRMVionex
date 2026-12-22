import { useMemo, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { documentoDoEmail } from "./documento-do-email";

/**
 * O e-mail como foi enviado, dentro de um quadro isolado.
 *
 * Injetado direto na página, o HTML de fora trazia o próprio estilo: tabela de
 * 600px estourando a coluna, texto branco sobre branco, `position: fixed` cobrindo
 * a tela. O `sandbox` sem `allow-scripts` não roda nada, e a folha é sempre clara
 * porque é para isso que o remetente a desenhou.
 */
export function EmailFormatado({ html, titulo, className }: { html: string; titulo: string; className?: string }) {
  const quadro = useRef<HTMLIFrameElement>(null);
  const [altura, setAltura] = useState(160);
  const documento = useMemo(() => documentoDoEmail(html), [html]);

  const medir = () => {
    const corpo = quadro.current?.contentDocument?.body;
    if (corpo) setAltura(Math.min(4000, corpo.scrollHeight + 4));
  };
  return (
    <iframe
      ref={quadro}
      title={titulo}
      srcDoc={documento}
      sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
      referrerPolicy="no-referrer"
      style={{ height: altura }}
      className={cn("block w-full rounded-md border border-border bg-white", className)}
      onLoad={() => {
        medir();
        // Imagem que chega depois muda a altura.
        quadro.current?.contentDocument?.querySelectorAll("img").forEach((i) => i.addEventListener("load", medir));
      }}
    />
  );
}
