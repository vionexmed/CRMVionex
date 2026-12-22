import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * O produto é Vionex de ponta a ponta. Nenhum arquivo versionado -- código,
 * comentário, função ou exemplo de configuração -- cita a base de onde ele saiu.
 */
const PROIBIDO = new RegExp(["lova" + "ble", "flow" + "crm", "viver ?de ?ia", "gpt-?" + "eng", "viverde" + "ia"].join("|"), "i");

describe("só Vionex", () => {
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
});
