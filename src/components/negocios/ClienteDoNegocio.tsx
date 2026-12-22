import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ChevronRight, UserPlus } from "@/components/icones";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Iniciais } from "@/components/layout/ListaV1";
import type { AcaoRapida } from "@/components/negocios/ResumoDoNegocio";
import type { DealWithRelations } from "@/lib/api/deals";
import { formatarTelefone, nomeDoContato } from "@/lib/contato-formato";

/**
 * Com quem se fala neste negócio. A pessoa e a empresa abrem as próprias fichas: antes
 * eram cartões mortos, e ver o histórico dela exigia ir a Contatos e buscar pelo nome.
 */
export function ClienteDoNegocio({ deal, acoes, onAbrirContato, onAbrirEmpresa, onVincular }: {
  deal: DealWithRelations;
  /** E-mail, Ligar e WhatsApp, de `montarAcoesRapidas`: apagados com o motivo quando faltam. */
  acoes: AcaoRapida[];
  onAbrirContato: () => void;
  onAbrirEmpresa: () => void;
  onVincular: () => void;
}) {
  const { contact, company } = deal;
  return (
    <Card>
      <CardHeader><CardTitle>Cliente</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        {contact ? (
          <>
            <Ficha onClick={onAbrirContato} nome={nomeDoContato(contact.first_name, contact.last_name)} forma="pessoa">
              {contact.email && <span className="block truncate">{contact.email}</span>}
              {contact.phone && <span className="block truncate">{formatarTelefone(contact.phone)}</span>}
              {!contact.email && !contact.phone && "Sem e-mail e sem telefone"}
            </Ficha>
            <div className="grid grid-cols-2 gap-2 [&>:last-child:nth-child(odd)]:col-span-2">
              {acoes.map(({ chave, rotulo, Icone, titulo, para, onClick, desabilitado }) => (
                para && !desabilitado
                  ? <Button key={chave} asChild variant="outline" size="sm"><Link to={para} title={titulo}><Icone />{rotulo}</Link></Button>
                  : <Button key={chave} variant="outline" size="sm" title={titulo} disabled={desabilitado} onClick={onClick}><Icone />{rotulo}</Button>
              ))}
            </div>
          </>
        ) : (
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">Nenhum contato ligado a este negócio.</p>
            <Button variant="outline" size="sm" onClick={onVincular}><UserPlus />Escolher</Button>
          </div>
        )}
        {company && (
          <div className="border-t border-border pt-3">
            <Ficha onClick={onAbrirEmpresa} nome={company.name} forma="empresa">
              {[company.industry, company.domain].filter(Boolean).join(" · ") || "Empresa"}
            </Ficha>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function Ficha({ nome, forma, onClick, children }: { nome: string; forma: "pessoa" | "empresa"; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick}
      className="-mx-2 flex w-[calc(100%+1rem)] items-center gap-3 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <Iniciais nome={nome} forma={forma} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">{nome}</span>
        <span className="block text-xs text-muted-foreground">{children}</span>
      </span>
      <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 text-muted-foreground" />
    </button>
  );
}
