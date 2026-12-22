/**
 * Texto que a pessoa começou a escrever e ainda não mandou: a resposta de uma conversa, a
 * nota de um negócio. Fica guardado NESTA ABA, para trocar de página ou recarregar não
 * apagar, e sai junto com a sessão: num computador dividido, ninguém herda o texto do outro.
 *
 * `sessionStorage` pode lançar (janela privada, dados bloqueados). Sem ele, o rascunho vale
 * enquanto a página estiver aberta, como sempre foi.
 */
const PREFIXO = "vx:rascunho:";

export function lerRascunho<T>(chave: string, vazio: T): T {
  try {
    const bruto = window.sessionStorage.getItem(PREFIXO + chave);
    return bruto === null ? vazio : (JSON.parse(bruto) as T);
  } catch { return vazio; }
}

/** `null` apaga. */
export function guardarRascunho(chave: string, valor: unknown) {
  try {
    if (valor === null) window.sessionStorage.removeItem(PREFIXO + chave);
    else window.sessionStorage.setItem(PREFIXO + chave, JSON.stringify(valor));
  } catch { /* vale só enquanto a página estiver aberta */ }
}

export function limparRascunhos() {
  try {
    for (const chave of Object.keys(window.sessionStorage)) if (chave.startsWith(PREFIXO)) window.sessionStorage.removeItem(chave);
  } catch { /* nada guardado */ }
}
