/** O carregamento de quem ainda não esteve na tela: o desenho dela, com quantidades típicas. Da segunda visita em diante vale a foto. */
import type { ReactNode } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { aberturaDoInicio } from "@/components/inicio/saudacao";
import { secaoAberta } from "@/components/settings/secoes";
import { contar, largura } from "./medidas";
import { Abas, Barra, Forma, Grafico, Indicadores, Linhas, Moldura, Tabela, Titulo, Traco } from "./pecas";

const Tela = ({ titulo, apoio, botoes = [128], children }: { titulo: ReactNode; apoio?: string; botoes?: number[]; children: ReactNode }) => (
  <div className="flex h-full min-h-0 flex-col gap-4">
    <header className="mb-2 flex shrink-0 flex-wrap items-start justify-between gap-3">
      <div className="min-w-0"><h1 className="vx-titulo-tela">{titulo}</h1>{apoio && <p className="text-sm text-muted-foreground">{apoio}</p>}</div>
      {botoes.length > 0 && <div className="flex items-center gap-2">{botoes.map((w, i) => <Forma key={i} className="h-control max-md:h-11" w={w} />)}</div>}
    </header>
    {children}
  </div>
);

const Inicio = () => {
  const { profile } = useAuth();
  const { titulo, subtitulo } = aberturaDoInicio(new Date(), profile?.name);
  return (
    <Tela titulo={titulo} apoio={subtitulo} botoes={[160, 240]}>
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        {contar(4).map((i) => (
          <Moldura key={i} className="max-sm:p-4">
            <span className="text-sm"><Traco w={largura(i)} /></span>
            <span className="mt-2 text-2xl max-sm:text-xl"><Traco w={largura(i, 1)} /></span>
            <span className="mt-1 text-xs"><Traco w={largura(i, 2)} /></span>
          </Moldura>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Moldura titulo="Receita por mês" className="xl:col-span-8"><Grafico altura={272} /></Moldura>
        <Moldura titulo="Meta do mês" className="xl:col-span-4">
          <svg viewBox="0 0 200 110" className="mx-auto block w-full max-w-60"><path d="M 12 100 A 88 88 0 0 1 188 100" fill="none" strokeWidth="16" strokeLinecap="round" stroke="hsl(var(--esqueleto))" /></svg>
          <div className="mt-5 divide-y divide-border/60 text-sm">{contar(3).map((i) => <div key={i} className="flex items-center justify-between py-2"><Traco w={76} /><Traco w={84} /></div>)}</div>
        </Moldura>
        <Moldura titulo="Funil de vendas" className="xl:col-span-7"><div className="space-y-4">{[100, 72, 88, 46, 60].map((w) => <Forma key={w} className="h-7" w={`${w}%`} />)}</div></Moldura>
        <Moldura titulo="Maiores negócios" className="xl:col-span-5"><Linhas figura="quadrado" /></Moldura>
      </div>
    </Tela>
  );
};

const Funil = () => (
  <Tela titulo="Pipeline">
    <Barra inicio />
    <div className="flex min-h-0 flex-1 gap-4 overflow-hidden">
      {[4, 3, 4, 2, 3].map((cartoes, c) => (
        <div key={c} className="flex w-[312px] shrink-0 flex-col rounded-lg bg-coluna px-3 pt-3">
          <div className="px-1 pb-2"><span className="block text-sm"><Traco w={largura(c)} /></span><span className="mt-1 flex justify-between text-xs"><Traco w={84} /><Traco w={64} /></span></div>
          <div className="space-y-2.5">
            {contar(cartoes).map((i) => (
              <div key={i} className="vx-deal-card p-4">
                <Titulo i={i} k={c} />
                <span className="mt-1 block text-sm"><Traco w={84} /></span>
                <span className="mt-2 flex h-6 items-center justify-between text-xs"><Traco w="52%" /><Forma className="h-6 w-6 rounded-full" /></span>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  </Tela>
);

const Negocio = () => (
  <Tela titulo={<Traco w={280} />} botoes={[96, 96, 40]}>
    <Moldura className="shrink-0"><div className="grid grid-cols-2 gap-4 sm:grid-cols-4">{contar(4).map((i) => <Titulo key={i} i={i} />)}</div><Forma className="mt-6 h-9 w-full" /></Moldura>
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="space-y-4"><Moldura><Abas /><Forma className="mt-4 h-28 w-full" /></Moldura><Moldura titulo="Histórico"><Linhas /></Moldura></div>
      <div className="space-y-4"><Moldura titulo="Cliente"><Linhas linhas={2} /></Moldura><Moldura titulo="Detalhes"><Linhas linhas={3} figura={null} /></Moldura></div>
    </div>
  </Tela>
);

const Relatorios = () => (
  <Tela titulo="Relatórios" botoes={[160, 200, 140]}>
    <Abas quantas={7} />
    <Indicadores quantos={5} />
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <Moldura><Grafico altura={320} /></Moldura><Moldura><Linhas figura={null} /></Moldura>
      <Moldura><Linhas figura={null} linhas={4} /></Moldura><Moldura><Linhas figura={null} linhas={4} /></Moldura>
    </div>
  </Tela>
);

const Conversas = ({ email }: { email: boolean }) => (
  <div className="flex h-full min-h-0 flex-col">
    <header className="flex h-14 shrink-0 items-center gap-6 border-b border-border bg-card px-4 text-sm md:px-5">
      <span className="vx-titulo-painel max-md:hidden">Atendimento</span><span>Conversas</span><span>Caixa de e-mail</span>{email && <Forma className="ml-auto h-control w-32" />}
    </header>
    <div className="flex min-h-0 flex-1">
      <div className="w-full shrink-0 overflow-hidden border-r border-border bg-card p-4 md:w-[340px]"><Forma className="mb-3 h-control w-full" /><Linhas linhas={10} linha="min-h-[72px]" /></div>
      <div className="flex-1 max-md:hidden" />
    </div>
  </div>
);

const DoAgente = () => (
  <div className="flex h-full min-h-0 flex-1">
    <div className="w-64 shrink-0 border-r border-border bg-card p-4 max-md:hidden"><p className="vx-titulo-tela mb-4">Agente</p><Forma className="mb-5 h-control w-full" /><Linhas linhas={6} figura={null} linha="min-h-9" /></div>
    <div className="flex flex-1 flex-col"><div className="h-14 shrink-0 border-b border-border bg-card" /></div>
  </div>
);

/** O quadro do fluxo: a barra, os blocos da esquerda e o começo do desenho. */
const Fluxo = () => (
  <div className="flex h-full min-h-0 flex-1 flex-col">
    <div className="flex min-h-14 shrink-0 items-center gap-2 border-b border-border bg-card px-4 py-2 md:px-5">
      <Forma className="h-5 w-10" /><span className="mr-auto text-sm"><Traco w={56} /></span>
      {[112, 106, 98, 80].map((w) => <Forma key={w} className="h-control max-md:h-11 max-sm:max-w-12" w={w} />)}
    </div>
    <div className="flex min-h-0 flex-1">
      <div className="w-52 shrink-0 space-y-1.5 border-r border-border bg-card p-3 max-lg:hidden"><span className="text-xs"><Traco w={120} /></span>{contar(6).map((i) => <Forma key={i} className="h-[50px] w-full" />)}</div>
      <div className="flex flex-1 items-center gap-16 overflow-hidden bg-background px-8">{[64, 168, 136].map((h) => <div key={h} className="w-52 shrink-0 rounded-lg border border-border bg-card" style={{ height: h }} />)}</div>
    </div>
  </div>
);

function Secao({ rota, aba }: { rota: string; aba: string | null }) {
  const { isAdmin } = useAuth();
  // Durante a sessão ainda não se sabe o papel; o título da seção pedida é o mais provável.
  const secao = secaoAberta(rota, aba, isAdmin || rota !== "/settings/integrations");
  return (
    <div className="lg:grid lg:grid-cols-[14rem_minmax(0,60rem)] lg:gap-10">
      <div className="max-lg:hidden">
        <p className="vx-titulo-tela mb-3 px-3 text-xl">Configurações</p>
        {[3, 5, 5, 2].map((n, g) => <div key={g} className="mb-4 px-3"><span className="text-xs"><Traco w={64} /></span>{contar(n).map((i) => <div key={i} className="flex min-h-8 items-center gap-3 text-sm"><Forma className="h-4 w-4" /><Traco w={largura(i, g)} /></div>)}</div>)}
      </div>
      <Tela titulo={secao?.rotulo} apoio={secao?.descricao} botoes={[]}><Moldura><Linhas linhas={5} /></Moldura><Moldura><Linhas linhas={3} figura={null} /></Moldura></Tela>
    </div>
  );
}

export function EsqueletoPadrao({ pathname, busca }: { pathname: string; busca: string }) {
  const params = new URLSearchParams(busca);
  const rota = pathname.replace(/\/+$/, "");
  if (rota === "/dashboard") return <Inicio />;
  if (rota === "/contacts") return <Tela titulo="Contatos"><Barra controles={4} /><Tabela colunas={["Contato", "Estágio", "Empresa", "Origem", "Pontuação", "Responsável", "Criado"]} /></Tela>;
  if (rota === "/companies") return <Tela titulo="Empresas"><Barra /><Tabela colunas={["Empresa", "Domínio", "Segmento", "Tamanho", "Receita", "Responsável", "Criado em"]} /></Tela>;
  if (rota === "/activities") return <Tela titulo="Atividades"><Barra controles={4} /><Tabela figura={false} colunas={["Atividade", "Contato", "Negócio", "Prazo", "Responsável"]} /></Tela>;
  if (rota === "/orcamentos") return <Tela titulo="Orçamentos" botoes={[104, 152]}><Indicadores /><Abas quantas={6} /><Barra controles={0} /><Tabela figura={false} colunas={["Cliente", "Situação", "Validade", "Responsável", "Valor"]} /></Tela>;
  if (rota === "/produtos") return (
    <Tela titulo="Produtos" botoes={[104, 144]}><Indicadores /><Abas /><Barra controles={0} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 min-[1400px]:grid-cols-4">{contar(8).map((i) => <div key={i} className="vx-card flex min-h-40 flex-col gap-3 rounded-lg bg-card p-4"><Titulo i={i} /><span className="mt-auto text-xl"><Traco w="46%" /></span><span className="text-xs"><Traco w="64%" /></span></div>)}</div>
    </Tela>
  );
  if (rota === "/deals") return params.get("visao") === "list" ? <Tela titulo="Pipeline"><Barra inicio /><Tabela colunas={["Negócio", "Valor", "Etapa", "Chance", "Fechamento", "Situação", "Responsável"]} /></Tela> : <Funil />;
  if (rota.startsWith("/deals/")) return <Negocio />;
  if (rota === "/reports") return <Relatorios />;
  if (rota === "/agente") return <DoAgente />;
  if (rota === "/atendimento/fluxo") return <Fluxo />;
  if (rota === "/atendimento" || rota === "/inbox") return <Conversas email={rota === "/inbox"} />;
  if (rota === "/team" || rota.startsWith("/settings")) return <Secao rota={rota} aba={params.get("aba")} />;
  return <Tela titulo={<Traco w={200} />}><Barra /><Tabela colunas={["Nome"]} /></Tela>;
}
