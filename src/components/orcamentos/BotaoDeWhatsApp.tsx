import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { colocarNoAtendimento } from "@/components/atendimento/rascunho-de-fora";
import { MessageCircle } from "@/components/icones";
import { Button, type ButtonProps } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { useRecursoDesligado } from "@/hooks/queries/useAcesso";
import { useCanaisConectados } from "@/hooks/queries/useAtendimento";
import { supabase } from "@/integrations/supabase/client";
import type { OrcamentoComRelacoes } from "@/lib/api/orcamentos";
import { chaveDeTelefone } from "@/lib/contato-formato";
import { linkDoOrcamento } from "@/lib/orcamento-resumo";

/**
 * Leva o link até o WhatsApp do cliente, com o texto pronto e quem envia sendo a pessoa. Se já há
 * conversa com ele no Atendimento, abre lá e fica no histórico; senão, abre o WhatsApp do aparelho.
 */
export function BotaoDeWhatsApp({ orcamento: o, texto, children, variant = "outline" }: {
  orcamento: OrcamentoComRelacoes;
  /** `nome` já vem com o espaço, ou vazio. */
  texto: (nome: string, link: string) => string;
  children: ReactNode;
  variant?: ButtonProps["variant"];
}) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { data: canais } = useCanaisConectados();
  const semLink = useRecursoDesligado("orcamento");
  const contato = o.contact;
  const { data: conversa } = useQuery({
    queryKey: ["orcamentos", "tem-conversa", contato?.id],
    enabled: !!contato && !!canais?.whatsapp,
    staleTime: 60_000,
    queryFn: async () => ((await supabase.from("whatsapp_messages").select("id").eq("contact_id", contato!.id).limit(1).throwOnError()).data ?? []).length > 0,
  });
  const digitos = String(contato?.phone ?? "").replace(/\D/g, "");
  if (semLink || !contato || !chaveDeTelefone(contato.phone)) return null;

  const nome = contato.first_name?.trim() ? ` ${contato.first_name.trim().split(/\s+/)[0]}` : "";
  const pronto = texto(nome && `,${nome}`, linkDoOrcamento(o.token));
  if (canais?.whatsapp && conversa) {
    const thread = `whatsapp:${contato.id}`;
    return (
      <Button variant={variant} onClick={() => { colocarNoAtendimento(user?.id, { conversa: thread, texto: pronto }); navigate(`/atendimento?thread=${encodeURIComponent(thread)}`); }}>
        <MessageCircle aria-hidden="true" />{children}
      </Button>
    );
  }
  const numero = digitos.startsWith("55") && digitos.length >= 12 ? digitos : `55${digitos}`;
  return (
    <Button variant={variant} asChild>
      <a href={`https://wa.me/${numero}?text=${encodeURIComponent(pronto)}`} target="_blank" rel="noopener noreferrer"><MessageCircle aria-hidden="true" />{children}</a>
    </Button>
  );
}
