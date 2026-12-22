import { useEffect, useState, type FormEvent } from "react";
import { LogoUploadField } from "@/components/crm/LogoUploadField";
import { Campo } from "@/components/padrao";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PhoneInput } from "@/components/ui/phone-input";
import { useAuth } from "@/contexts/AuthContext";
import { useAcao } from "@/hooks/useAcao";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { gravar } from "@/lib/erro-supabase";

type Profile = Database["public"]["Tables"]["profiles"]["Row"];

/**
 * Perfil pessoal: visível a QUALQUER papel.
 *
 * `profiles` não tem coluna de telefone; ele fica nos metadados do usuário
 * (auth), que o próprio usuário pode escrever sem migração.
 */
export function ProfileTab({ userId, profile }: { userId?: string; profile: Profile | null }) {
  const agir = useAcao();
  const { user, refreshProfile } = useAuth();
  const [form, setForm] = useState({ name: "", title: "", avatar: "", phone: "" });
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (!profile) return;
    setForm({
      name: profile.name || "", title: profile.title || "", 
      avatar: profile.avatar_url || "", phone: (user?.user_metadata?.phone as string | undefined) ?? "",
    });
  }, [profile, user]);

  const salvar = async (e: FormEvent) => {
    e.preventDefault();
    if (!userId || !form.name.trim()) return;
    setSalvando(true);
    await agir(async () => {
      await gravar(supabase.from("profiles").update({
        name: form.name.trim(), title: form.title.trim(), avatar_url: form.avatar || null,
      }).eq("id", userId));
      const { error } = await supabase.auth.updateUser({ data: { phone: form.phone } });
      if (error) throw error;
      await refreshProfile();
    }, { ok: "Perfil atualizado", erro: "Não foi possível salvar o perfil" });
    setSalvando(false);
  };

  return (
    <Card>
      <CardContent className="pt-[var(--respiro)]">
        <form onSubmit={salvar} className="space-y-5">
          <LogoUploadField value={form.avatar} onChange={(avatar) => setForm({ ...form, avatar })} bucket="email-logos" rotulo="foto" redondo nome={form.name} />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Campo rotulo="Nome" erro={profile && !form.name.trim() ? "Informe o seu nome." : null}>
              <Input autoComplete="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </Campo>
            <Campo rotulo="E-mail" ajuda="É com ele que você entra no sistema.">
              <Input value={user?.email ?? ""} readOnly className="bg-secondary" />
            </Campo>
            <Campo rotulo="Cargo"><Input autoComplete="organization-title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Campo>
            <Campo rotulo="Telefone"><PhoneInput autoComplete="tel" value={form.phone} onChange={(phone) => setForm({ ...form, phone })} /></Campo>
          </div>
          <div className="flex justify-end"><Button type="submit" disabled={salvando || !form.name.trim()}>Salvar</Button></div>
        </form>
      </CardContent>
    </Card>
  );
}
