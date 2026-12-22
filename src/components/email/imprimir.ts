import { documentoDoEmail } from "@/components/atendimento/documento-do-email";
import type { Email } from "@/lib/api/emails";
import { textoParaHtml } from "@/lib/email-composto";
import { formatarDataHora } from "@/lib/formato";
import { quandoFoi } from "./caixa";

/** Imprime só a mensagem. `window.print()` imprimia a tela do CRM, com a lista e cortada na primeira folha. */
export function imprimirEmail(email: Email, html: string) {
  const cabecalho = `<h1 style="font-size:20px;margin:0 0 8px">${textoParaHtml(email.subject || "(sem assunto)")}</h1>${textoParaHtml(
    [`De: ${email.from_email ?? ""}`, `Para: ${(email.to_emails ?? []).join(", ")}`, formatarDataHora(quandoFoi(email))].join("\n"),
  )}<hr style="border:0;border-top:1px solid #d1d1d1;margin:16px 0">`;
  const quadro = document.createElement("iframe");
  quadro.setAttribute("sandbox", "allow-same-origin allow-modals");
  quadro.style.cssText = "position:fixed;width:0;height:0;border:0;visibility:hidden";
  quadro.srcdoc = documentoDoEmail(html, cabecalho).replace("overflow-y:hidden", "");
  quadro.onload = () => {
    quadro.contentWindow!.onafterprint = () => quadro.remove();
    quadro.contentWindow!.print();
  };
  document.body.append(quadro);
}
