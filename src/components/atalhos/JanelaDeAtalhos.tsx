import { useState } from "react";
import { useAgente } from "@/components/agente/agente";
import { getListaDaLateral } from "@/components/layout/navegacao";
import { focarAJanela } from "@/components/crm/vizinhas";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { atalhosDeUmaTecla, COMANDO, LETRA_DA_PAGINA, ligarAtalhosDeUmaTecla, type LinhaDeAtalho } from "./atalhos";

const DO_AGENTE: LinhaDeAtalho = { teclas: ["I"], faz: "Abrir ou fechar o agente ao lado" };
const GERAIS: LinhaDeAtalho[] = [
  { teclas: [COMANDO, "K"], faz: "Buscar" },
  { teclas: [COMANDO, "B"], faz: "Recolher ou expandir o menu" },
  { teclas: ["N"], faz: "Criar um registro" },
  { teclas: ["J"], faz: "Próxima ficha da lista" },
  { teclas: ["K"], faz: "Ficha anterior da lista" },
  { teclas: ["Esc"], faz: "Fechar a janela" },
  { teclas: ["?"], faz: "Mostrar esta lista" },
];

function Lista({ titulo, linhas }: { titulo: string; linhas: LinhaDeAtalho[] }) {
  return (
    <section>
      <h3 className="vx-titulo-secao">{titulo}</h3>
      <dl className="mt-1">
        {linhas.map(({ teclas, faz }) => (
          <div key={faz} className="flex min-h-9 items-center justify-between gap-4 text-sm">
            <dt>{faz}</dt>
            <dd className="flex shrink-0 gap-1">
              {teclas.map((t) => <kbd key={t} className="vx-tecla">{t}</kbd>)}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function JanelaDeAtalhos({ aberta, onFechar, isAdmin }: { aberta: boolean; onFechar: () => void; isAdmin: boolean }) {
  const { ligado } = useAgente();
  const [umaTecla, setUmaTecla] = useState(atalhosDeUmaTecla);
  const paginas = getListaDaLateral(isAdmin, ligado).flatMap((g) => g.itens)
    .map(({ item, rotulo }): LinhaDeAtalho => ({ teclas: ["G", LETRA_DA_PAGINA[item.path]?.toUpperCase()].filter(Boolean), faz: rotulo }));
  return (
    <Dialog open={aberta} onOpenChange={(o) => { if (!o) onFechar(); }}>
      <DialogContent onOpenAutoFocus={focarAJanela} className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Atalhos de teclado</DialogTitle>
          <DialogDescription>Funcionam em qualquer tela, fora dos campos de texto.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-x-10 gap-y-5 sm:grid-cols-2">
          <Lista titulo="Geral" linhas={ligado ? [...GERAIS, DO_AGENTE] : GERAIS} />
          <Lista titulo="Ir para" linhas={paginas} />
        </div>
        <div className="flex items-center justify-between gap-4 border-t border-border pt-4">
          <div>
            <Label htmlFor="atalhos-de-uma-tecla">Atalhos sem {COMANDO}</Label>
            <p className="text-xs text-muted-foreground">Desligue se você usa ditado ou controle por voz.</p>
          </div>
          <Switch id="atalhos-de-uma-tecla" checked={umaTecla} onCheckedChange={(v) => { setUmaTecla(v); ligarAtalhosDeUmaTecla(v); }} />
        </div>
      </DialogContent>
    </Dialog>
  );
}
