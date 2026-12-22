import { useId, useState, type KeyboardEvent } from "react";
import { Input } from "@/components/ui/input";
import { normalizarBusca } from "@/lib/formato";
import { cn } from "@/lib/utils";

export type EnderecoConhecido = { email: string; name?: string };

/** Um ou mais endereços separados por vírgula, sugerindo contatos e quem já apareceu nas conversas. */
export function EnderecosDeEmail({ value, onChange, suggestions, placeholder, id, ...aria }: {
  value: string;
  onChange: (v: string) => void;
  suggestions: EnderecoConhecido[];
  placeholder?: string;
  id?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: true;
}) {
  const [aberta, setAberta] = useState(false);
  const [ativa, setAtiva] = useState(0);
  const lista = useId();

  const partes = value.split(",");
  const termo = normalizarBusca(partes[partes.length - 1].trim());
  const usados = new Set(partes.slice(0, -1).map((t) => t.trim().toLowerCase()));
  // Só depois de digitar: abrir com oito nomes quaisquer cobria os campos de baixo.
  const achadas = termo === "" ? [] : suggestions
    .filter((s) => !usados.has(s.email.toLowerCase()) && s.email.toLowerCase() !== termo && normalizarBusca(`${s.email} ${s.name ?? ""}`).includes(termo))
    .slice(0, 8);
  const mostrar = aberta && achadas.length > 0;

  const escolher = (email: string) => {
    onChange([...partes.slice(0, -1).map((t) => t.trim()).filter(Boolean), email].join(", "));
    setAberta(false);
  };
  const tecla = (e: KeyboardEvent) => {
    if (!mostrar) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setAtiva((h) => (h + (e.key === "ArrowDown" ? 1 : achadas.length - 1)) % achadas.length);
    } else if (e.key === "Enter" || e.key === "Tab") {
      e.preventDefault();
      escolher(achadas[Math.min(ativa, achadas.length - 1)].email);
    } else if (e.key === "Escape") {
      // Fecha a lista, e não o e-mail que está sendo escrito.
      e.preventDefault();
      e.stopPropagation();
      setAberta(false);
    }
  };

  return (
    <div className="relative">
      <Input id={id} {...aria} role="combobox" aria-expanded={mostrar} aria-controls={lista} aria-autocomplete="list" autoComplete="off"
        aria-activedescendant={mostrar ? `${lista}-${ativa}` : undefined}
        value={value} placeholder={placeholder} onKeyDown={tecla} onBlur={() => setAberta(false)}
        onChange={(e) => { onChange(e.target.value); setAtiva(0); setAberta(true); }} />
      {mostrar && (
        <ul id={lista} role="listbox" className="absolute inset-x-0 z-50 mt-1 max-h-56 overflow-y-auto rounded-menu bg-popover p-1 shadow-pop">
          {achadas.map((s, i) => (
            // `mousedown`, e não `click`: o clique tira o foco do campo antes, e a lista some.
            <li key={s.email} id={`${lista}-${i}`} role="option" aria-selected={i === ativa}
              onMouseDown={(e) => { e.preventDefault(); escolher(s.email); }} onMouseEnter={() => setAtiva(i)}
              className={cn("cursor-pointer rounded px-2 py-1.5 text-sm", i === ativa && "bg-secondary")}>
              {s.name && <span className="block truncate">{s.name}</span>}
              <span className={cn("block truncate", s.name && "text-xs text-muted-foreground")}>{s.email}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
