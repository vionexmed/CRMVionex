/** O jeito de escrever do CRM: frase curta, sem travessão nem ponto no meio, como uma pessoa escreveria. */
import { readdirSync, readFileSync } from "node:fs";
import ts from "typescript";
import { expect, it } from "vitest";

const PROIBIDO = /—|\s–\s|\s·\s|[Nn]ão foi possível|[Tt]ente novamente|não pode ser desfeita/;

function frases(caminho: string): string[] {
  const texto = readFileSync(caminho, "utf8"), achadas: string[] = [];
  if (!PROIBIDO.test(texto)) return achadas;
  const arvore = ts.createSourceFile(caminho, texto, ts.ScriptTarget.Latest, true, caminho.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const andar = (n: ts.Node) => {
    if ((ts.isStringLiteralLike(n) || ts.isJsxText(n) || n.kind === ts.SyntaxKind.TemplateHead || n.kind === ts.SyntaxKind.TemplateMiddle || n.kind === ts.SyntaxKind.TemplateTail)
      && PROIBIDO.test((n as ts.LiteralLikeNode).text)) {
      // O console é para quem programa.
      let pai: ts.Node | undefined = n.parent;
      while (pai && !ts.isCallExpression(pai)) pai = pai.parent;
      if (!(pai && /^console\./.test(pai.getText()))) achadas.push(`${caminho}:${arvore.getLineAndCharacterOfPosition(n.getStart()).line + 1} ${(n as ts.LiteralLikeNode).text.trim()}`);
    }
    ts.forEachChild(n, andar);
  };
  andar(arvore);
  return achadas;
}

it.each(["src", "supabase/functions", "api", "infra"])("nenhuma frase de %s tem travessão, ponto no meio ou “não foi possível”", (pasta) => {
  const arquivos = (readdirSync(pasta, { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f) && !f.startsWith("test/"));
  expect(arquivos.flatMap((f) => frases(`${pasta}/${f}`))).toEqual([]);
});
