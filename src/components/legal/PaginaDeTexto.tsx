import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { MarcaDaPlataforma } from "@/components/layout/Marca";
import { EMAIL_DE_SUPORTE, PLATAFORMA, RESPONSAVEL } from "@/lib/plataforma";

/** Termos e privacidade: públicos, no tema claro, com a largura de um texto para ler. */
export function PaginaDeTexto({ titulo, desde, children }: { titulo: string; desde: string; children: ReactNode }) {
  return (
    <div className="vx-claro min-h-dvh bg-card text-foreground">
      <header className="mx-auto flex w-full max-w-[44rem] items-center justify-between px-6 pt-8">
        <MarcaDaPlataforma className="text-xl" />
        <Link to="/" className="text-sm text-primary hover:underline">Entrar</Link>
      </header>
      <main className="mx-auto w-full max-w-[44rem] px-6 pb-20 pt-12">
        <h1 className="vx-titulo-tela !text-3xl !leading-tight tracking-tight">{titulo}</h1>
        <p className="mt-2 text-sm text-muted-foreground">Vale desde {desde}</p>
        <div className="mt-8 space-y-8 text-base leading-7">{children}</div>
        <footer className="mt-12 border-t border-border pt-6 text-sm text-muted-foreground">
          <p>{RESPONSAVEL.razao || PLATAFORMA}{RESPONSAVEL.cnpj && `, CNPJ ${RESPONSAVEL.cnpj}`}</p>
          <p><a href={`mailto:${EMAIL_DE_SUPORTE}`} className="text-primary hover:underline">{EMAIL_DE_SUPORTE}</a></p>
          <nav aria-label="Documentos" className="mt-3 flex gap-4">
            <Link to="/termos" className="text-primary hover:underline">Termos de uso</Link>
            <Link to="/privacidade" className="text-primary hover:underline">Privacidade</Link>
          </nav>
        </footer>
      </main>
    </div>
  );
}

export function Trecho({ id, titulo, children }: { id?: string; titulo: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-8 space-y-3">
      <h2 className="vx-titulo-secao !text-xl">{titulo}</h2>
      {children}
    </section>
  );
}

export const Itens = ({ itens }: { itens: ReactNode[] }) => (
  <ul className="list-disc space-y-1.5 pl-5 marker:text-muted-foreground">{itens.map((x, i) => <li key={i}>{x}</li>)}</ul>
);
