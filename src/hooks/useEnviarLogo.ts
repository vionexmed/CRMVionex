import { useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useAcao } from "@/hooks/useAcao";
import { supabase } from "@/integrations/supabase/client";
import { prepararLogo, type Marca } from "@/lib/marca-da-empresa";

export const MB_DA_LOGO = 5;
export const TIPOS_DE_LOGO = "image/png,image/jpeg,image/webp,image/svg+xml";

/** Recorta a logo, acha as cores dela e guarda o arquivo. Quem chama decide quando gravar na empresa. */
export function useEnviarLogo(aoEnviar: (marca: Marca) => void) {
  const agir = useAcao();
  const { user } = useAuth();
  const [enviando, setEnviando] = useState(false);
  const enviar = async (arquivo: File) => {
    setEnviando(true);
    await agir(async () => {
      if (arquivo.size > MB_DA_LOGO * 1024 * 1024) throw { message: `O máximo é ${MB_DA_LOGO} MB.` };
      const { imagem, marca } = await prepararLogo(arquivo);
      const caminho = `${user!.id}/marca-${crypto.randomUUID()}.png`;
      const { error } = await supabase.storage.from("email-logos").upload(caminho, imagem, { contentType: "image/png" });
      if (error) throw error;
      aoEnviar({ ...marca, logo: supabase.storage.from("email-logos").getPublicUrl(caminho).data.publicUrl });
    }, { erro: "Não deu para usar esta logo" });
    setEnviando(false);
  };
  return { enviar, enviando };
}
