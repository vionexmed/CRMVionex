import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";

export type Tag = Database["public"]["Tables"]["tags"]["Row"];

export const tagsApi = {
  listar: async (orgId: string): Promise<Tag[]> => {
    const { data } = await supabase.from("tags").select("*").eq("org_id", orgId).order("name").limit(500).throwOnError();
    return data ?? [];
  },

  doContato: async (contactId: string): Promise<string[]> => {
    const { data } = await supabase.from("contact_tags").select("tag_id").eq("contact_id", contactId).limit(100).throwOnError();
    return (data ?? []).map((t) => t.tag_id);
  },

  criar: async (orgId: string, nome: string): Promise<Tag> => {
    const { data } = await supabase.from("tags").insert({ org_id: orgId, name: nome }).select().single().throwOnError();
    return data!;
  },

  /** `ignoreDuplicates`: quem já tem a tag continua com ela, sem erro. */
  por: async (contatos: string[], tagId: string) => {
    await supabase.from("contact_tags")
      .upsert(contatos.map((contact_id) => ({ contact_id, tag_id: tagId })), { onConflict: "contact_id,tag_id", ignoreDuplicates: true })
      .throwOnError();
  },

  tirar: async (contatos: string[], tagId: string) => {
    await supabase.from("contact_tags").delete().eq("tag_id", tagId).in("contact_id", contatos).throwOnError();
  },

  /** A RLS recusa em silêncio (zero linhas): por isso o `select` confere que voltou alguma. */
  mudar: async (id: string, mudanca: { name?: string; color?: string | null }) => {
    const { data } = await supabase.from("tags").update(mudanca).eq("id", id).select("id").throwOnError();
    if (!data?.length) throw { message: "Só administradores podem mudar uma tag." };
  },

  excluir: async (id: string) => {
    const { data } = await supabase.from("tags").delete().eq("id", id).select("id").throwOnError();
    if (!data?.length) throw { message: "Só administradores podem excluir uma tag." };
  },
};
