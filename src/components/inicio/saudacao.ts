export function saudacao(hora: number): "Bom dia" | "Boa tarde" | "Boa noite" {
  if (hora < 5) return "Boa noite";
  if (hora < 12) return "Bom dia";
  return hora < 18 ? "Boa tarde" : "Boa noite";
}

/** O título e a data do Início. O esqueleto usa os mesmos: a primeira coisa lida não muda na chegada. */
export function aberturaDoInicio(agora: Date, nome?: string | null) {
  const primeiro = nome?.trim().split(/\s+/)[0];
  const data = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long" }).format(agora);
  return {
    titulo: `${saudacao(agora.getHours())}${primeiro ? `, ${primeiro}` : ""}`,
    subtitulo: data.charAt(0).toUpperCase() + data.slice(1),
  };
}
