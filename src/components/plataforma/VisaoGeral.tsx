import { useMemo, useState } from "react";
import { Mail, MessageCircle } from "@/components/icones";
import { Cartao, VazioNoCartao } from "@/components/inicio/Cartao";
import { RankingEmBarras } from "@/components/dashboard/svg/RankingEmBarras";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { nomeDaEmpresa, type EmpresaCliente } from "@/lib/api/plataforma";
import { formatarNumero, pluralizar } from "@/lib/formato";
import { cn } from "@/lib/utils";
import { linksDeContato, novasPorMes, quemPrecisaDeContato, quemSao, RECORTES, semCadastro, type MesDeCadastro, type Recorte } from "./clientes";
import { MarcaDaCliente } from "./MarcaDaCliente";

const NA_LISTA = 4;

/** O que o dono da plataforma precisa saber antes da lista: se está crescendo, quem são e quem chamar hoje. */
export function VisaoGeral({ empresas, aoAbrir, verTodas }: { empresas: EmpresaCliente[]; aoAbrir: (id: string) => void; verTodas: () => void }) {
  const meses = useMemo(() => novasPorMes(empresas), [empresas]);
  const chamar = useMemo(() => quemPrecisaDeContato(empresas), [empresas]);
  return (
    <div className="grid gap-4 sm:grid-cols-2 sm:[&>:first-child]:col-span-2 xl:grid-cols-3 xl:[&>:first-child]:col-span-1 [body:has(.vx-ficha-ao-lado,.vx-agente)_&]:grid-cols-2 [body:has(.vx-ficha-ao-lado,.vx-agente)_&]:[&>:first-child]:col-span-2">
      <Cartao titulo="Empresas novas"><NovasPorMes meses={meses} /></Cartao>
      <QuemSao empresas={empresas} />
      <Cartao titulo="Vale chamar" acao={chamar.length > NA_LISTA && <Button variant="ghost" size="sm" onClick={verTodas}>Ver as {chamar.length}</Button>}>
        {chamar.length === 0
          ? <VazioNoCartao titulo="Tudo em dia">Quem parar de entrar ou não preencher o cadastro aparece aqui.</VazioNoCartao>
          : <ul className="-mx-2 -my-1 flex-1">{chamar.slice(0, NA_LISTA).map(({ empresa, motivo }) => <LinhaDeContato key={empresa.id} empresa={empresa} motivo={motivo} aoAbrir={() => aoAbrir(empresa.id)} />)}</ul>}
      </Cartao>
    </div>
  );
}

/** Uma barra por mês, com o número em cima. O mês corrente é o cheio. */
function NovasPorMes({ meses }: { meses: MesDeCadastro[] }) {
  const maior = Math.max(1, ...meses.map((m) => m.novas));
  return (
    <ul className="flex min-h-48 flex-1 items-stretch gap-2 sm:gap-4">
      {meses.map((m, i) => {
        const atual = i === meses.length - 1;
        return (
          <li key={m.chave} aria-label={`${m.nome}: ${m.novas} ${pluralizar(m.novas, "empresa nova", "empresas novas")}`} title={m.nome} className="flex min-w-0 flex-1 flex-col items-center gap-2">
            <span aria-hidden="true" className="flex w-full min-h-0 flex-1 flex-col items-center justify-end gap-1.5">
              {m.novas > 0 && <span className={cn("text-sm tabular-nums", atual ? "font-semibold" : "text-muted-foreground")}>{formatarNumero(m.novas)}</span>}
              <span className={cn("w-full max-w-12 rounded-t-md", m.novas === 0 ? "h-1 rounded bg-secondary" : atual ? "bg-primary-fill" : "bg-primary/25")} style={m.novas ? { height: `${(m.novas / maior) * 82}%` } : undefined} />
            </span>
            <span aria-hidden="true" className={cn("text-xs", atual ? "font-semibold" : "text-muted-foreground")}>{m.mes}</span>
          </li>
        );
      })}
    </ul>
  );
}

function QuemSao({ empresas }: { empresas: EmpresaCliente[] }) {
  const [recorte, setRecorte] = useState<Recorte>("ramo");
  const itens = useMemo(() => quemSao(empresas, recorte), [empresas, recorte]);
  return (
    <Cartao titulo="Quem são" acao={
      <Select value={recorte} onValueChange={(v) => setRecorte(v as Recorte)}>
        <SelectTrigger aria-label="Quem são por" className="w-auto min-w-0 gap-2"><SelectValue /></SelectTrigger>
        <SelectContent align="end">{Object.entries(RECORTES).map(([v, rotulo]) => <SelectItem key={v} value={v}>{rotulo}</SelectItem>)}</SelectContent>
      </Select>
    }>
      {itens.length ? <RankingEmBarras itens={itens.slice(0, 5)} unidade={["empresa", "empresas"]} /> : <VazioNoCartao titulo="Nenhuma resposta ainda">As respostas do cadastro de cada empresa aparecem somadas aqui.</VazioNoCartao>}
    </Cartao>
  );
}

function LinhaDeContato({ empresa: e, motivo, aoAbrir }: { empresa: EmpresaCliente; motivo: string; aoAbrir: () => void }) {
  const nome = nomeDaEmpresa(e), { whatsapp, email } = linksDeContato(e, semCadastro(e));
  const link = whatsapp ?? email, Icone = whatsapp ? MessageCircle : Mail;
  return (
    <li className="flex items-center gap-2 rounded-md px-2 transition-colors hover:bg-secondary">
      <button type="button" onClick={aoAbrir} className="flex min-w-0 flex-1 items-center gap-3 rounded py-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <MarcaDaCliente empresa={e} tamanho="sm" />
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold">{nome}</span>
          <span className="block text-xs text-muted-foreground">{motivo}</span>
        </span>
      </button>
      {link && (
        <Button asChild variant="ghost" size="icon" className="shrink-0">
          <a href={link} target={whatsapp ? "_blank" : undefined} rel="noopener noreferrer" aria-label={`Chamar ${nome} por ${whatsapp ? "WhatsApp" : "e-mail"}`}><Icone aria-hidden="true" /></a>
        </Button>
      )}
    </li>
  );
}

/** O estado do cadastro numa linha: o que ela é, ou o que falta saber. */
export function ResumoDoCadastro({ empresa: e, className }: { empresa: EmpresaCliente; className?: string }) {
  const p = e.cadastro?.perfil;
  if (semCadastro(e)) return <span className={cn("block truncate text-xs text-warning", className)}>Ainda não preencheu o cadastro</span>;
  return <span className={cn("block truncate text-xs text-muted-foreground", className)}>{(p && [p.ramo, p.equipe && (p.equipe === "Só eu" ? "uma pessoa" : `${p.equipe} pessoas`)].filter(Boolean).join(", ")) || e.dono_email}</span>;
}
