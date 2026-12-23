import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Moon, Sun, Monitor, type TipoIcone } from "@/components/icones";
import { useTheme } from "@/contexts/ThemeContext";
import { useIaLigada } from "@/hooks/queries/useIaLigada";
import { brilhosPara, tokensDoBrilho } from "@/lib/brilho-da-ia";
import { CORES_DE_DESTAQUE } from "@/lib/cores-de-destaque";
import { cn } from "@/lib/utils";

const TEMAS: { value: "light" | "dark" | "system"; label: string; icon: TipoIcone }[] = [
  { value: "light", label: "Claro", icon: Sun },
  { value: "dark", label: "Escuro", icon: Moon },
  { value: "system", label: "Automático", icon: Monitor },
];

const DENSIDADES = [
  { value: "compact" as const, label: "Compacta", desc: "Mais linhas na tela" },
  { value: "normal" as const, label: "Normal", desc: "O padrão" },
  { value: "comfortable" as const, label: "Confortável", desc: "Mais respiro, leitura mais fácil" },
];

const opcao = (ativa: boolean) =>
  cn(
    "rounded-lg border bg-card text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
    ativa ? "border-primary ring-1 ring-primary" : "border-border hover:bg-secondary",
  );

export function AppearanceTab() {
  const { theme, setTheme, density, setDensity, accentColor, setAccentColor, corDaEmpresa, brilho, setBrilho } = useTheme();
  const temIa = useIaLigada();

  return (
    <>
      {/* Com a cor da empresa em uso, a de cada um não teria efeito. */}
      {!corDaEmpresa && <Card>
        <CardHeader>
          <CardTitle>Cor de destaque</CardTitle>
          <CardDescription>Botões, links e o que está selecionado</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {CORES_DE_DESTAQUE.map((c) => {
              const ativa = accentColor === c.value;
              return (
                <button key={c.value} type="button" aria-pressed={ativa} onClick={() => setAccentColor(c.value)}
                  className={cn(opcao(ativa), "flex items-center gap-3 p-3")}>
                  {/* Metade no tom do tema claro, metade no do escuro. Mostra uma cor que NÃO é a
                      atual, então vem da rampa, e não de `--primary`. */}
                  <span aria-hidden="true" className="flex h-10 w-10 shrink-0 overflow-hidden rounded-full">
                    <span className="w-1/2" style={{ backgroundColor: `hsl(${c.rampa[80]})` }} />
                    <span className="w-1/2" style={{ backgroundColor: `hsl(${c.rampa[100]})` }} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold">{c.nome}</span>
                    <span className="block text-xs text-muted-foreground">{c.desc}</span>
                  </span>
                  {ativa && <Badge variant="success" className="shrink-0">Em uso</Badge>}
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>}

      <Card>
        <CardHeader>
          <CardTitle>Tema</CardTitle>
          <CardDescription>No automático, acompanha o aparelho</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-3 gap-3">
            {TEMAS.map((t) => {
              const Icon = t.icon;
              const ativa = theme === t.value;
              return (
                <button key={t.value} type="button" aria-pressed={ativa} onClick={() => setTheme(t.value)}
                  className={cn(opcao(ativa), "flex flex-col items-center gap-2 p-4")}>
                  <Icon filled={ativa} className={cn("h-5 w-5", ativa && "text-primary")} aria-hidden="true" />
                  <span className="text-sm">{t.label}</span>
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Densidade</CardTitle>
          <CardDescription>Espaço entre as linhas de tabelas e listas</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {DENSIDADES.map((d) => (
              <button key={d.value} type="button" aria-pressed={density === d.value} onClick={() => setDensity(d.value)}
                className={cn(opcao(density === d.value), "p-3")}>
                <p className="text-sm font-semibold">{d.label}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">{d.desc}</p>
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      {temIa && <Card>
        <CardHeader>
          <CardTitle>Brilho da IA</CardTitle>
          <CardDescription>As cores em volta da caixa da IA</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
            {brilhosPara(corDaEmpresa ?? accentColor).map((b) => (
              <button key={b.value} type="button" aria-pressed={brilho === b.value} onClick={() => setBrilho(b.value)}
                className={cn(opcao(brilho === b.value), "flex flex-col items-center gap-3 p-4")}>
                <span aria-hidden="true" data-lendo className="vx-ia m-1 block h-9 w-4/5 max-w-40 rounded-lg" style={tokensDoBrilho(b.cores)}>
                  <span className="vx-ia-miolo block h-full" />
                </span>
                <span className="text-sm">{b.nome}</span>
              </button>
            ))}
          </div>
        </CardContent>
      </Card>}
    </>
  );
}
