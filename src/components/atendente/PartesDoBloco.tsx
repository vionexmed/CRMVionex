import { useRef, useState } from "react";
import { ArrowDown, ArrowUp, Loader2, Plus, Trash2, Upload } from "@/components/icones";
import { BotaoDeIcone, Campo } from "@/components/padrao";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { useAcao } from "@/hooks/useAcao";
import { useOrg } from "@/hooks/useOrg";
import { aceitos, guardarArquivoDoFluxo, type TipoDeArquivo } from "@/lib/api/arquivos-do-fluxo";
import { LIMITES, novaParte, PARTES, PAUSA_MAXIMA, temConteudo, type Canal, type Parte, type TipoDeParte } from "@/lib/atendente";
import { ArquivoDaParte } from "./ArquivoDaParte";
import { CampoDeTexto } from "./CampoDeTexto";
import { TIPOS_DE_PARTE } from "./catalogo";
import { Escolher } from "./campos";
import { novoId } from "./operacoes";

const PAUSAS = [1, 2, 3, 5, 7, PAUSA_MAXIMA];

/** Tudo o que o bloco manda, na ordem em que a pessoa recebe. `mudar(fn)` refaz a lista a partir da atual. */
export function PartesDoBloco({ partes, mudar, guardados, minimo, compacto, canal }: {
  partes: Parte[]; mudar: (fn: (atuais: Parte[]) => Parte[], campo?: string) => void; guardados: string[];
  /** Quantas partes precisam ficar: uma mensagem sem nenhuma não existe. */
  minimo: number; compacto?: boolean; canal: Canal;
}) {
  const trocar = (id: string, m: Partial<Parte>, campo?: string) => mudar((ps) => ps.map((p) => (p.id === id ? { ...p, ...m } : p)), campo && `${id}:${campo}`);
  const mover = (i: number, para: number) => mudar((ps) => { const x = [...ps]; const [p] = x.splice(i, 1); x.splice(para, 0, p); return x; });
  const acrescentar = (tipo: TipoDeParte) => mudar((ps) => [...ps, novaParte(tipo, novoId())]);
  const cheio = partes.length >= LIMITES.partes;
  return (
    <div className="space-y-3">
      {partes.length > 0 && <ol className="space-y-3">
        {partes.map((p, i) => {
          const { nome, icone: Icone } = TIPOS_DE_PARTE[p.tipo];
          return (
            <li key={p.id} className="rounded-lg border border-border">
              <div className="flex items-center gap-1 border-b border-border py-1 pl-3 pr-1">
                <Icone aria-hidden="true" className="mr-1 h-4 w-4 text-muted-foreground" />
                <span className="flex-1 text-sm font-medium">{nome}</span>
                {partes.length > 1 && <>
                  <BotaoDeIcone aria-label={`Subir ${nome}, parte ${i + 1}`} icone={<ArrowUp aria-hidden="true" />} disabled={i === 0} onClick={() => mover(i, i - 1)} />
                  <BotaoDeIcone aria-label={`Descer ${nome}, parte ${i + 1}`} icone={<ArrowDown aria-hidden="true" />} disabled={i === partes.length - 1} onClick={() => mover(i, i + 1)} />
                </>}
                {partes.length > minimo && <BotaoDeIcone aria-label={`Tirar ${nome}, parte ${i + 1}`} icone={<Trash2 aria-hidden="true" />} onClick={() => mudar((ps) => ps.filter((x) => x.id !== p.id))} />}
              </div>
              <div className="space-y-3 p-3">
                {p.tipo === "texto" ? <CampoDeTexto rotulo="Mensagem" valor={p.texto} guardados={guardados} mudar={(texto) => trocar(p.id, { texto }, "texto")} />
                  : p.tipo === "espera" ? <Escolher rotulo="Esperar antes de continuar" valor={String(p.segundos)} mudar={(s) => trocar(p.id, { segundos: Number(s) })}
                    opcoes={[...new Set([...PAUSAS, p.segundos])].sort((a, b) => a - b).map((s) => [String(s), `${s} s`] as const)} />
                  : p.tipo === "link" ? <CampoDeLink parte={p} guardados={guardados} mudar={(m, campo) => trocar(p.id, m, campo)} />
                  : <CampoDeArquivo parte={p} tipo={p.tipo} canal={canal} mudar={(m) => trocar(p.id, m)} />}
                {(p.tipo === "imagem" || p.tipo === "video" || p.tipo === "arquivo") && <CampoDeTexto rotulo={canal === "instagram" ? "Texto em seguida" : "Legenda"} linhas={2} valor={p.texto} variaveis={false} mudar={(texto) => trocar(p.id, { texto }, "texto")} />}
              </div>
            </li>
          );
        })}
      </ol>}
      {!cheio && (compacto ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild><Button type="button" variant="outline" size="sm"><Plus aria-hidden="true" />Mandar algo antes</Button></DropdownMenuTrigger>
          <DropdownMenuContent align="start">{PARTES.map((t) => { const { nome, icone: Icone } = TIPOS_DE_PARTE[t]; return <DropdownMenuItem key={t} onSelect={() => acrescentar(t)}><Icone aria-hidden="true" />{nome}</DropdownMenuItem>; })}</DropdownMenuContent>
        </DropdownMenu>
      ) : (
        <div role="group" aria-label="Acrescentar à mensagem" className="grid grid-cols-4 gap-2">
          {PARTES.map((t) => {
            const { nome, icone: Icone } = TIPOS_DE_PARTE[t];
            return (
              <button key={t} type="button" onClick={() => acrescentar(t)}
                className="flex flex-col items-center gap-1 rounded-lg border border-dashed border-border py-2.5 text-xs font-medium outline-none transition-colors hover:border-solid hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring">
                <Icone aria-hidden="true" className="h-5 w-5 text-muted-foreground" />{nome}
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}

function CampoDeLink({ parte, guardados, mudar }: { parte: Parte; guardados: string[]; mudar: (m: Partial<Parte>, campo?: string) => void }) {
  /** Quem cola "loja.com.br" quer dizer o endereço inteiro. */
  const completar = () => { const url = parte.caminho.trim(); if (url !== parte.caminho || (url && !/^https?:\/\//i.test(url))) mudar({ caminho: url && !/^https?:\/\//i.test(url) ? `https://${url}` : url }); };
  return (
    <>
      <CampoDeTexto rotulo="Texto acima do botão" linhas={2} valor={parte.texto} guardados={guardados} mudar={(texto) => mudar({ texto }, "texto")} />
      <Campo rotulo="Nome do botão"><Input value={parte.nome} maxLength={20} placeholder="Abrir" onChange={(e) => mudar({ nome: e.target.value }, "nome")} /></Campo>
      <Campo rotulo="Endereço" erro={parte.caminho.trim() && !temConteudo({ ...parte, caminho: parte.caminho.replace(/^(?!https?:\/\/)/i, "https://") }) ? "Confira o endereço." : undefined}>
        <Input type="url" inputMode="url" value={parte.caminho} maxLength={1000} placeholder="https://" onChange={(e) => mudar({ caminho: e.target.value }, "endereco")} onBlur={completar} />
      </Campo>
    </>
  );
}

function CampoDeArquivo({ parte, tipo, canal, mudar }: { parte: Parte; tipo: TipoDeArquivo; canal: Canal; mudar: (m: Partial<Parte>) => void }) {
  const { orgId } = useOrg();
  const agir = useAcao();
  const campo = useRef<HTMLInputElement>(null);
  const [enviando, setEnviando] = useState(false);
  const { tipos, ajuda } = aceitos(tipo, canal);
  const enviar = async (arquivo: File) => {
    setEnviando(true);
    await agir(async () => mudar(await guardarArquivoDoFluxo(orgId!, tipo, canal, arquivo)), { erro: "Não foi possível enviar o arquivo" });
    setEnviando(false);
  };
  return (
    <div className="space-y-2">
      {parte.caminho && <ArquivoDaParte tipo={tipo} caminho={parte.caminho} nome={parte.nome} tocar className="text-sm" />}
      <input ref={campo} type="file" aria-label={`Escolher ${TIPOS_DE_PARTE[tipo].nome}`} accept={tipos.join()} className="hidden" onChange={(e) => { const a = e.target.files?.[0]; if (a) void enviar(a); e.target.value = ""; }} />
      <Button type="button" variant="outline" size="sm" disabled={enviando || !orgId} onClick={() => campo.current?.click()}>
        {enviando ? <Loader2 aria-hidden="true" className="animate-spin" /> : <Upload aria-hidden="true" />}{enviando ? "Enviando…" : parte.caminho ? "Trocar" : "Enviar do computador"}
      </Button>
      <p className="text-xs text-muted-foreground">{ajuda}</p>
    </div>
  );
}
