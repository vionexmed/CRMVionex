import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * O produto é IA BRAZIL de ponta a ponta, e cada empresa vê a própria marca. Nenhum arquivo versionado
 * cita a base de onde ele saiu, e nada do que aparece na tela cita a empresa em que ele nasceu.
 */
const PROIBIDO = new RegExp(["lova" + "ble", "flow" + "crm", "viver ?de ?ia", "gpt-?" + "eng", "viverde" + "ia"].join("|"), "i");

describe("uma marca só", () => {
  it("nenhum arquivo cita a plataforma ou o modelo de origem", () => {
    const arquivos = execSync("git ls-files -co --exclude-standard", { encoding: "utf8" })
      .split("\n")
      .filter((f) => f && !/\.(png|jpe?g|webp|ico|woff2?|ttf|pdf)$/i.test(f));
    const achados = arquivos.filter((f) => {
      if (PROIBIDO.test(f)) return true;
      try { return PROIBIDO.test(readFileSync(f, "utf8")); } catch { return false; }
    });
    expect(achados).toEqual([]);
  });

  it("nome antigo não aparece na tela, no e-mail nem na prévia do link", () => {
    const arquivos = execSync("git ls-files -co --exclude-standard src supabase/functions index.html public", { encoding: "utf8" }).split("\n").filter((f) => f && !f.startsWith("src/test/"));
    const achados = arquivos.filter((f) => {
      if (/vionex/i.test(f)) return true;
      if (!/\.(tsx?|html|css|js)$/.test(f)) return false;
      try {
        const codigo = readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->/g, "").replace(/(^|\s)\/\/.*$/gm, "");
        // Ficam: chaves que só a máquina lê (trocá-las apagaria a preferência de quem já usa) e, até haver outros, o domínio e o e-mail de suporte.
        return /vionex/i.test(codigo.replace(/vionex[-:_][a-z$]|suporte@vionex\.com|crmvionex\.vercel\.app/g, ""));
      } catch { return false; }
    });
    expect(achados).toEqual([]);
  });
});
