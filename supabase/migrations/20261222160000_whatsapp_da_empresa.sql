-- ============================================================================
-- O WHATSAPP É DA EMPRESA
--
-- A conexão era de uma pessoa: cada um pareava o próprio aparelho e só ele
-- respondia por ali. Com equipe não funciona -- o cliente conhece UM número, e quem
-- estava de folga levava as conversas junto.
--
-- Agora o número é da empresa e toda a equipe atende por ele. Quem responde fica
-- gravado em cada mensagem (`whatsapp_messages.user_id`), e o responsável pela
-- conversa é o dono do contato (`contacts.owner_id`).
--
-- Quem já tinha conectado não perde nada: o número mais usado de cada empresa vira o
-- da empresa, e os demais continuam enviando para o dono deles até alguém desligar.
-- ============================================================================

-- Vai ao ar JUNTO com as funções whatsapp-*: as antigas procuram o número pela pessoa e
-- gravam a mensagem apoiadas no único que sai aqui.
ALTER TABLE public.whatsapp_messages DROP CONSTRAINT IF EXISTS whatsapp_messages_wa_message_id_key;

-- ---------- a conexão deixa de precisar de uma pessoa ----------
ALTER TABLE public.whatsapp_connections ALTER COLUMN user_id DROP NOT NULL;
ALTER TABLE public.whatsapp_connections ALTER COLUMN scope_type SET DEFAULT 'org';
ALTER TABLE public.whatsapp_connections ALTER COLUMN label SET DEFAULT 'WhatsApp da empresa';
-- SET NULL, e não CASCADE: quem conectou pode sair da equipe sem levar o número.
ALTER TABLE public.whatsapp_connections
  ADD COLUMN IF NOT EXISTS connected_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;

-- Antes de haver a regra, `scope_type = 'org'` podia ter pessoa: cabe uma por empresa.
UPDATE public.whatsapp_connections SET connected_by = user_id WHERE connected_by IS NULL;

WITH uso AS (
  SELECT c.id, c.org_id,
         row_number() OVER (
           PARTITION BY c.org_id
           ORDER BY (c.scope_type = 'org') DESC,
                    (SELECT count(*) FROM public.whatsapp_messages m WHERE m.connection_id = c.id) DESC,
                    c.connected_at, c.id
         ) AS ordem
    FROM public.whatsapp_connections c
   WHERE c.is_active
)
UPDATE public.whatsapp_connections c
   SET scope_type = 'org', user_id = NULL, label = 'WhatsApp da empresa'
  FROM uso
 WHERE uso.id = c.id AND uso.ordem = 1;

-- O que sobrou de "da empresa" com pessoa (inativo, ou o segundo) volta a ser dela.
UPDATE public.whatsapp_connections SET scope_type = 'user' WHERE scope_type = 'org' AND user_id IS NOT NULL;

ALTER TABLE public.whatsapp_connections DROP CONSTRAINT IF EXISTS whatsapp_connections_dono_check;
ALTER TABLE public.whatsapp_connections
  ADD CONSTRAINT whatsapp_connections_dono_check CHECK ((scope_type = 'user') = (user_id IS NOT NULL));

CREATE UNIQUE INDEX IF NOT EXISTS whatsapp_connections_org_key
  ON public.whatsapp_connections (org_id) WHERE is_active AND scope_type = 'org';

-- Toda a equipe enxerga o número da empresa; o pessoal continua só do dono e da administração.
DROP POLICY IF EXISTS "whatsapp_connections_select" ON public.whatsapp_connections;
CREATE POLICY "whatsapp_connections_select" ON public.whatsapp_connections FOR SELECT
  USING (
    public.user_belongs_to_org(auth.uid(), org_id)
    AND (scope_type = 'org' OR user_id = auth.uid() OR public.is_org_admin(auth.uid(), org_id))
  );

-- ---------- cada empresa com o próprio app da Meta ----------
-- O recebimento é assinado com o segredo do APP. Um segredo só, no ambiente, obrigava
-- todas as empresas a usarem o mesmo app. A tabela não tem política: só o servidor lê.
ALTER TABLE public.whatsapp_secrets ADD COLUMN IF NOT EXISTS app_secret text;

-- ---------- o mesmo celular, escrito de qualquer jeito ----------
-- O WhatsApp manda `5511987654321`; o cadastro tem `(11) 98765-4321`. Sem completar o 55
-- a mesma pessoa virava dois contatos: o digitado e o que a mensagem criava.
-- É a mesma regra de `identidadeCanonica`, em src/components/atendimento/conversas.ts.
CREATE OR REPLACE FUNCTION public.telefone_canonico(_fone text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT CASE
    WHEN c ~ '^55[1-9][0-9][6-9][0-9]{7}$' THEN left(c, 4) || '9' || substr(c, 5)
    ELSE c
  END
  FROM (
    SELECT CASE WHEN d ~ '^[1-9][1-9](9[0-9]{8}|[2-9][0-9]{7})$' THEN '55' || d ELSE d END AS c
      FROM (SELECT regexp_replace(coalesce(_fone, ''), '\D', '', 'g') AS d) x
  ) y;
$$;

CREATE INDEX IF NOT EXISTS idx_contacts_telefone_canonico
  ON public.contacts (org_id, public.telefone_canonico(phone)) WHERE phone IS NOT NULL;

-- Quem escreveu, pelo telefone. `_nome` nulo só procura: mensagem que a própria equipe
-- mandou do celular para um número desconhecido não é alguém se apresentando.
CREATE OR REPLACE FUNCTION public.contato_do_whatsapp(_org_id uuid, _telefone text, _nome text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _fone text := public.telefone_canonico(_telefone);
  _limpo text := btrim(regexp_replace(coalesce(_nome, ''), '\s+', ' ', 'g'));
  _id uuid;
BEGIN
  IF length(_fone) < 8 THEN RETURN NULL; END IF;

  -- Duas mensagens da mesma pessoa chegam juntas, e as duas procurariam antes de qualquer
  -- uma criar. A trava é por número e solta no fim da transação.
  PERFORM pg_advisory_xact_lock(hashtextextended(_org_id::text || _fone, 0));

  SELECT c.id INTO _id
    FROM public.contacts c
   WHERE c.org_id = _org_id AND public.telefone_canonico(c.phone) = _fone
   ORDER BY c.created_at, c.id
   LIMIT 1;

  IF _id IS NULL AND _nome IS NOT NULL THEN
    INSERT INTO public.contacts (org_id, first_name, last_name, phone, lifecycle_stage)
    VALUES (
      _org_id,
      CASE WHEN _limpo = '' THEN 'WhatsApp +' || _fone ELSE split_part(_limpo, ' ', 1) END,
      nullif(btrim(substr(_limpo, length(split_part(_limpo, ' ', 1)) + 1)), ''),
      '+' || _fone, 'lead'
    )
    RETURNING id INTO _id;
  END IF;
  RETURN _id;
END;
$$;
REVOKE ALL ON FUNCTION public.contato_do_whatsapp(uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.contato_do_whatsapp(uuid, text, text) TO service_role;

-- ---------- o que está conectado, para quem atende ----------
-- Olhava só `whatsapp_config`, a forma antiga: quem conectava por QR code lia "ainda não
-- está conectado" com o número funcionando. `whatsapp_livre` é o QR code, que não tem a
-- janela de 24 horas nem modelo aprovado: sem saber disso a tela travava a resposta.
DROP FUNCTION IF EXISTS public.canais_do_atendimento(uuid);
CREATE FUNCTION public.canais_do_atendimento(_org_id uuid)
RETURNS TABLE (whatsapp boolean, instagram boolean, whatsapp_livre boolean)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH minhas AS (
    SELECT c.provider
      FROM public.whatsapp_connections c
     WHERE c.org_id = _org_id AND c.is_active
       AND (c.scope_type = 'org' OR c.user_id = auth.uid())
     ORDER BY (c.scope_type = 'org') DESC
     LIMIT 1
  )
  SELECT
    EXISTS (SELECT 1 FROM minhas)
      OR EXISTS (SELECT 1 FROM public.whatsapp_config w WHERE w.org_id = _org_id AND w.is_active),
    EXISTS (SELECT 1 FROM public.instagram_connections i WHERE i.org_id = _org_id AND i.is_active),
    coalesce((SELECT provider = 'evolution' FROM minhas), false)
  -- Sem linha para quem é de fora: SECURITY DEFINER não passa por RLS, então a fronteira
  -- da organização precisa estar escrita aqui.
  WHERE public.user_belongs_to_org(auth.uid(), _org_id);
$$;
REVOKE ALL ON FUNCTION public.canais_do_atendimento(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.canais_do_atendimento(uuid) TO authenticated;
