import type { ReactNode } from "react";
import { BlocoDeDados } from "@/components/crm/Ficha";
import { Building2, DollarSign, MessageCircle, Users, type TipoIcone } from "@/components/icones";
import { ICONES_DO_PERFIL } from "@/components/onboarding/icones-do-perfil";
import { BarraDeMensagem } from "@/components/padrao";
import { Button } from "@/components/ui/button";
import type { Cadastro, EmpresaCliente } from "@/lib/api/plataforma";
import { formatarCnpj } from "@/lib/cnpj";
import { formatarTelefone } from "@/lib/contato-formato";
import { formatarData, formatarDataHora, MOEDAS } from "@/lib/formato";
import { nomeDaOrigem } from "@/lib/origem";
import { cn } from "@/lib/utils";
import { faltaNoCadastro, linksDeContato, nomeDaEquipe, semCadastro, whatsappDe } from "./clientes";

const juntar = (t: string[]) => (t.length < 2 ? t.join("") : `${t.slice(0, -1).join(", ")} e ${t[t.length - 1]}`);

/** A ficha cadastral: o que a empresa respondeu ao entrar, o que falta, os dados dos orçamentos e como ela chegou. */
export function AbaDoCadastro({ empresa: e }: { empresa: EmpresaCliente }) {
  const { cadastro } = e, falta = faltaNoCadastro(e), nada = semCadastro(e);
  return (
    <>
      {falta.length > 0 && !e.bloqueada && <Falta empresa={e} falta={falta} nada={nada} />}
      {cadastro && !nada && <Respostas empresa={e} cadastro={cadastro} />}
      {cadastro && (
        <BlocoDeDados titulo="Dados nos orçamentos" itens={[
          ["Razão social", cadastro.documento.razao_social],
          ["CNPJ", cadastro.documento.cnpj && formatarCnpj(cadastro.documento.cnpj)],
          ["Endereço", cadastro.documento.endereco],
          ["Telefone", cadastro.documento.telefone],
          ["E-mail", cadastro.documento.email],
          ["Site", cadastro.documento.site],
        ]} />
      )}
      <BlocoDeDados titulo="A conta" itens={[
        ["Proprietário", e.dono_nome],
        ["E-mail", e.dono_email && <a href={`mailto:${e.dono_email}`} className="text-primary hover:underline">{e.dono_email}</a>],
        ["Cliente desde", formatarData(e.criada_em)],
        ["Último acesso", e.ultimo_acesso ? formatarDataHora(e.ultimo_acesso) : "Nunca entrou"],
        ["Veio de", nomeDaOrigem(e.origem)],
        ["Campanha", e.origem?.utm_campaign],
        ["Anúncio", e.origem?.utm_content],
      ]} />
    </>
  );
}

function Falta({ empresa, falta, nada }: { empresa: EmpresaCliente; falta: string[]; nada: boolean }) {
  const { whatsapp, email } = linksDeContato(empresa, true), link = whatsapp ?? email;
  return (
    <BarraDeMensagem tom="atencao" acao={link && (
      <Button asChild size="sm" variant="outline" className="mr-1"><a href={link} target={whatsapp ? "_blank" : undefined} rel="noopener noreferrer">{whatsapp ? "Pedir no WhatsApp" : "Pedir por e-mail"}</a></Button>
    )}>
      {nada ? "Esta empresa ainda não preencheu o cadastro." : `Falta responder: ${juntar(falta)}.`}
    </BarraDeMensagem>
  );
}

function Respostas({ empresa, cadastro: { moeda, perfil: p } }: { empresa: EmpresaCliente; cadastro: Cadastro }) {
  const numero = whatsappDe(empresa);
  return (
    <section>
      <h3 className="vx-titulo-secao">O que a empresa contou</h3>
      <dl className="mt-3 grid grid-cols-2 gap-3">
        <Resposta rotulo="Ramo" icone={ICONES_DO_PERFIL[p.ramo] ?? Building2} valor={p.ramo} />
        <Resposta rotulo="Equipe" icone={Users} valor={nomeDaEquipe(p.equipe)} />
        <Resposta rotulo="WhatsApp" icone={MessageCircle} valor={numero && <a href={`https://wa.me/${numero}`} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">{formatarTelefone(p.whatsapp)}</a>} />
        <Resposta rotulo="Moeda" icone={DollarSign} valor={MOEDAS.find(([m]) => m === moeda)?.[1] ?? moeda} />
        <Resposta rotulo="Onde anotava" icone={ICONES_DO_PERFIL[p.anotados]} valor={p.anotados} />
        <Resposta rotulo="O que mais atrapalha" icone={ICONES_DO_PERFIL[p.dor]} valor={p.dor} />
        <Resposta larga rotulo="Por onde os clientes chegam" valor={p.canais.length > 0 && (
          <span className="mt-1 flex flex-wrap gap-2">
            {p.canais.map((c) => { const Icone = ICONES_DO_PERFIL[c]; return <span key={c} className="inline-flex h-8 items-center gap-1.5 rounded-full bg-card px-3 text-sm font-normal shadow-card">{Icone && <Icone aria-hidden="true" className="h-4 w-4 text-primary" />}{c}</span>; })}
          </span>
        )} />
      </dl>
    </section>
  );
}

function Resposta({ rotulo, valor, icone: Icone, larga = false }: { rotulo: string; valor: ReactNode; icone?: TipoIcone; larga?: boolean }) {
  return (
    <div className={cn("flex min-w-0 items-start gap-3 rounded-lg max-sm:flex-col max-sm:gap-1.5 bg-secondary p-3", larga && "col-span-2")}>
      {Icone && valor && <Icone aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-primary" />}
      <div className="min-w-0">
        <dt className="text-xs text-muted-foreground">{rotulo}</dt>
        <dd className={cn("break-words text-sm", valor ? "font-semibold" : "text-muted-foreground")}>{valor || "Não respondeu"}</dd>
      </div>
    </div>
  );
}
