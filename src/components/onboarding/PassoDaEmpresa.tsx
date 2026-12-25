import { useState, type FormEvent } from "react";
import { Campo } from "@/components/padrao";
import { Input } from "@/components/ui/input";
import { isValidPhone, PhoneInput } from "@/components/ui/phone-input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useEnviarLogo } from "@/hooks/useEnviarLogo";
import { MOEDAS } from "@/lib/formato";
import { CampoDaLogo } from "./CampoDaLogo";
import { BotaoDeSeguir, Rodape } from "./Rodape";
import type { PassoProps } from "./rascunho";

/** Quem é a empresa. A logo já veste a tela enquanto a pessoa preenche. */
export function PassoDaEmpresa({ rascunho: r, mudar, seguir, ocupado }: PassoProps) {
  const [tentou, setTentou] = useState(false);
  const { enviar, enviando } = useEnviarLogo((marca) => mudar({ marca }));
  const erros = {
    nome: r.nome.trim() ? null : "Escreva o nome da empresa.",
    whatsapp: !r.whatsapp || isValidPhone(r.whatsapp) ? null : "Confira o número, com DDD.",
  };
  const enviarFormulario = (e: FormEvent) => {
    e.preventDefault();
    setTentou(true);
    if (enviando || Object.values(erros).some(Boolean)) return;
    seguir();
  };

  return (
    <form onSubmit={enviarFormulario} noValidate className="flex flex-1 flex-col">
      <div className="vx-campos-grandes space-y-7">
        <Campo rotulo="Nome da empresa" erro={tentou ? erros.nome : null}>
          <Input autoComplete="organization" maxLength={120} placeholder="Como os clientes conhecem vocês" value={r.nome} onChange={(e) => mudar({ nome: e.target.value })} autoFocus />
        </Campo>
        <div className="grid gap-x-5 gap-y-7 sm:grid-cols-[2fr_3fr]">
          <Campo rotulo="Moeda">
            {(p) => (
              <Select value={r.moeda} onValueChange={(moeda) => mudar({ moeda })}>
                <SelectTrigger {...p}><SelectValue /></SelectTrigger>
                <SelectContent>{MOEDAS.map(([v, nome]) => <SelectItem key={v} value={v}>{nome}</SelectItem>)}</SelectContent>
              </Select>
            )}
          </Campo>
          <Campo rotulo="WhatsApp da empresa (opcional)" erro={tentou ? erros.whatsapp : null} ajuda="Vai nos seus orçamentos, e é por onde falamos com você.">
            <PhoneInput value={r.whatsapp} onChange={(whatsapp) => mudar({ whatsapp })} />
          </Campo>
        </div>
        <CampoDaLogo marca={r.marca} enviar={enviar} enviando={enviando} onChange={(marca) => mudar({ marca })} />
      </div>
      <Rodape><BotaoDeSeguir ocupado={ocupado} desligado={enviando} rotulo="Continuar" enquanto="Salvando…" /></Rodape>
    </form>
  );
}
