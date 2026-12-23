// @vitest-environment jsdom
import { useState } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Resposta } from "@/components/atendimento/Resposta";
import { useAjudaDaIa } from "@/components/atendimento/useAjudaDaIa";
import { brilhosPara, lerBrilho } from "@/lib/brilho-da-ia";
import type { Conversa } from "@/components/atendimento/conversas";

const { pedirAjuda, iaLigada } = vi.hoisted(() => ({ pedirAjuda: vi.fn(), iaLigada: vi.fn() }));
vi.mock("@/lib/api/assistente", () => ({ pedirAjuda, iaLigada }));
vi.mock("@/hooks/useOrg", () => ({ useOrg: () => ({ orgId: "a" }) }));

const conversa = (nome: string): Conversa => {
  const m = { id: `m-${nome}`, canal: "whatsapp" as const, contact_id: nome, deal_id: null as string | null, direction: "inbound" as const, identidade: "5511", texto: "Quanto custa?", message_type: "text", status: "delivered", created_at: new Date().toISOString(), lido: true, user_id: null as string | null };
  return { key: `whatsapp:${nome}`, canal: "whatsapp", contact_id: nome, identidade: "5511", contato: null, mensagens: [m], ultima: m, ultima_entrada_em: m.created_at, deal_id: null, nao_lidas: 0, aguardando: true };
};
const ANA = conversa("ana"), BIA = conversa("bia");
const ajuda = (resposta: string) => ({ resposta, resumo: "Quer saber o preço.", proximo_passo: "", confirmar: ["prazo"] });

function Tela() {
  const [aberta, setAberta] = useState(ANA);
  const [r, setR] = useState<Record<string, string>>({});
  const ia = useAjudaDaIa(r, (k, t) => setR((x) => ({ ...x, [k]: t })));
  return <>
    <button onClick={() => setAberta(aberta === ANA ? BIA : ANA)}>trocar</button>
    <Resposta conversa={aberta} whatsappLivre rascunho={r[aberta.key] ?? ""} onRascunho={(v) => setR((x) => ({ ...x, [aberta.key]: v }))} enviando={false} erro={null} onEnviar={() => {}} onEnviarModelo={async () => {}} ajuda={ia.da(aberta)} />
  </>;
}
const abrir = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><Tela /></QueryClientProvider>);
const campo = () => screen.getByRole("textbox") as HTMLTextAreaElement;
const botao = (name: string) => screen.findByRole("button", { name });

describe("as cores do brilho", () => {
  it("escolha desconhecida cai no padrão, e a última opção acompanha a cor em uso", () => {
    expect(lerBrilho("sumiu")).toBe("verde-azul");
    expect(lerBrilho(null)).toBe("verde-azul");
    for (const b of brilhosPara("blue")) expect(lerBrilho(b.value)).toBe(b.value);
    expect(brilhosPara("#f26b21").at(-1)!.cores).not.toEqual(brilhosPara("blue").at(-1)!.cores);
  });
});

describe("a IA no campo de resposta", () => {
  beforeEach(() => { pedirAjuda.mockReset(); iaLigada.mockReset().mockResolvedValue(true); });
  afterEach(cleanup);

  it("fora do plano, o botão não existe", async () => {
    iaLigada.mockResolvedValue(false);
    abrir();
    await waitFor(() => expect(iaLigada).toHaveBeenCalled());
    expect(screen.queryByRole("button", { name: "Sugerir resposta" })).toBeNull();
  });
  it("a sugestão vai para o campo sem enviar, avisa o que conferir, e desfazer devolve o texto da pessoa", async () => {
    pedirAjuda.mockResolvedValue(ajuda("Olá! Vou verificar o preço."));
    abrir();
    fireEvent.change(campo(), { target: { value: "oi" } });
    fireEvent.click(await botao("Melhorar texto"));
    await waitFor(() => expect(campo().value).toBe("Olá! Vou verificar o preço."));
    expect(screen.getByText("Confira antes:")).toBeTruthy();
    fireEvent.click(await botao("Mais curta"));
    await waitFor(() => expect(pedirAjuda).toHaveBeenLastCalledWith(expect.objectContaining({ jeito: "curta", rascunho: "Olá! Vou verificar o preço." })));
    await waitFor(() => expect((screen.getByRole("button", { name: "Desfazer" }) as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(await botao("Desfazer"));
    expect(campo().value).toBe("oi");
  });
  it("chegou depois de trocar de conversa: fica na conversa DELA", async () => {
    let chegar!: (v: unknown) => void;
    pedirAjuda.mockReturnValue(new Promise((ok) => { chegar = ok; }));
    abrir();
    fireEvent.click(await botao("Sugerir resposta"));
    fireEvent.click(screen.getByText("trocar"));
    chegar(ajuda("Para a Ana"));
    await waitFor(() => { fireEvent.click(screen.getByText("trocar")); expect(campo().value).toBe("Para a Ana"); });
    fireEvent.click(screen.getByText("trocar"));
    expect(campo().value).toBe("");
  });
  it("quem escreveu enquanto esperava não perde o que escreveu", async () => {
    let chegar!: (v: unknown) => void;
    pedirAjuda.mockReturnValue(new Promise((ok) => { chegar = ok; }));
    abrir();
    fireEvent.click(await botao("Sugerir resposta"));
    fireEvent.change(campo(), { target: { value: "já respondo" } });
    chegar(ajuda("Da IA"));
    fireEvent.click(await botao("Usar a resposta da IA"));
    expect(campo().value).toBe("Da IA");
    fireEvent.click(await botao("Desfazer"));
    expect(campo().value).toBe("já respondo");
  });
});
