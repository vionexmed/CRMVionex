import { escolherMedicao, prepararMedicao, type Escolha } from "@/lib/medicao";
import { guardarOrigem } from "@/lib/origem";

guardarOrigem();
// O que veio do anúncio segue no endereço: o Google e a Meta também leem por ali.
document.querySelectorAll<HTMLAnchorElement>("a[data-criar]").forEach((a) => { a.search = window.location.search; });

const aviso = document.querySelector<HTMLElement>(".cookies");
void prepararMedicao().then((r) => { if (aviso) aviso.hidden = r !== "perguntar"; });
aviso?.addEventListener("click", (e) => {
  const escolha = (e.target as HTMLElement).closest<HTMLElement>("[data-escolha]")?.dataset.escolha as Escolha | undefined;
  if (!escolha) return;
  escolherMedicao(escolha);
  aviso.hidden = true;
  void prepararMedicao();
});

/** Depois que a página terminou, adianta os arquivos do cadastro: o clique em "Criar conta" abre sem espera. */
async function adiantarCadastro() {
  if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
  const html = await (await fetch("/criar-conta")).text();
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc.querySelectorAll<HTMLElement>("script[src^='/assets/'], link[href^='/assets/']").forEach((x) => {
    const l = document.createElement("link");
    l.rel = "prefetch";
    l.href = x.getAttribute("src") ?? x.getAttribute("href") ?? "";
    document.head.appendChild(l);
  });
}
window.addEventListener("load", () => setTimeout(() => { adiantarCadastro().catch((): void => { /* Só adiantava. */ }); }, 2500));
