-- ============================================================================
-- ATENDIMENTO: LEITURA NOS TRÊS CANAIS, TEMPO REAL E CADASTRO DE QUEM ESCREVEU
--
--   1. `instagram_messages.lida_em`: só o WhatsApp sabia o que ninguém abriu.
--   2. A view passa a trazer `lida_em`. Sem ela a tela tratava toda mensagem
--      como lida, e o número da lateral não baixava nunca.
--   3. `marcar_atendimento_lido`: por contato OU por número, porque conversa de
--      quem ainda não é contato também precisa sair de "não lida".
--   4. `instagram_messages` e `emails` entram na publicação do tempo real. A tela
--      assinava o Instagram desde o começo, e nenhum evento chegava.
--   5. `cadastrar_da_conversa`: transforma quem escreveu em contato e liga a ele
--      as mensagens que já existem.
-- ============================================================================

ALTER TABLE public.instagram_messages ADD COLUMN IF NOT EXISTS lida_em timestamptz;

-- O histórico entra como lido, pelo mesmo motivo do WhatsApp em 20261021120000.
UPDATE public.instagram_messages SET lida_em = created_at
 WHERE lida_em IS NULL AND direction = 'inbound';

CREATE INDEX IF NOT EXISTS idx_instagram_nao_lidas
  ON public.instagram_messages (org_id, contact_id)
  WHERE lida_em IS NULL AND direction = 'inbound';

-- `CREATE OR REPLACE VIEW` só aceita coluna nova no FIM.
CREATE OR REPLACE VIEW public.mensagens_do_atendimento
WITH (security_invoker = on) AS
  SELECT
    'whatsapp'::text  AS canal,
    m.id, m.org_id, m.connection_id, m.user_id, m.contact_id, m.deal_id,
    m.direction, m.body, m.message_type, m.status, m.error_message, m.created_at,
    m.from_number     AS de,
    m.to_number       AS para,
    m.wa_message_id   AS id_externo,
    m.lida_em
  FROM public.whatsapp_messages m
  UNION ALL
  SELECT
    'instagram'::text AS canal,
    m.id, m.org_id, m.connection_id, m.user_id, m.contact_id, m.deal_id,
    m.direction, m.body, m.message_type, m.status, m.error_message, m.created_at,
    m.from_igsid      AS de,
    m.to_igsid        AS para,
    m.ig_message_id   AS id_externo,
    m.lida_em
  FROM public.instagram_messages m;

-- Só os dígitos, com o nono dígito dos celulares do Brasil. O provedor manda ora
-- 55 11 9XXXX-XXXX, ora 55 11 XXXX-XXXX, para a mesma pessoa.
CREATE OR REPLACE FUNCTION public.telefone_canonico(_fone text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT CASE
    WHEN d ~ '^55[1-9][0-9][6-9][0-9]{7}$' THEN left(d, 4) || '9' || substr(d, 5)
    ELSE d
  END
  FROM (SELECT regexp_replace(coalesce(_fone, ''), '\D', '', 'g') AS d) x;
$$;

CREATE OR REPLACE FUNCTION public.marcar_atendimento_lido(
  _canal text, _contact_id uuid, _identidade text
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _org uuid := public.get_user_org_id(auth.uid());
  _n integer := 0;
BEGIN
  IF _org IS NULL THEN
    RAISE EXCEPTION 'Sem organização' USING ERRCODE = '42501';
  END IF;

  IF _canal = 'whatsapp' THEN
    UPDATE public.whatsapp_messages m
       SET lida_em = now()
     WHERE m.org_id = _org AND m.direction = 'inbound' AND m.lida_em IS NULL
       AND (m.contact_id = _contact_id
            OR (m.contact_id IS NULL AND coalesce(_identidade, '') <> ''
                AND public.telefone_canonico(m.from_number) = public.telefone_canonico(_identidade)));
    GET DIAGNOSTICS _n = ROW_COUNT;
  ELSIF _canal = 'instagram' THEN
    UPDATE public.instagram_messages m
       SET lida_em = now()
     WHERE m.org_id = _org AND m.direction = 'inbound' AND m.lida_em IS NULL
       AND (m.contact_id = _contact_id
            OR (m.contact_id IS NULL AND m.from_igsid = _identidade));
    GET DIAGNOSTICS _n = ROW_COUNT;
  END IF;
  RETURN _n;
END;
$$;

REVOKE ALL ON FUNCTION public.marcar_atendimento_lido(text, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.marcar_atendimento_lido(text, uuid, text) TO authenticated;

-- Quem já existe na base (mesmo e-mail ou mesmo telefone) é aproveitado: criar de
-- novo daria dois contatos da mesma pessoa.
CREATE OR REPLACE FUNCTION public.cadastrar_da_conversa(
  _canal text, _identidade text, _nome text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _org uuid := public.get_user_org_id(auth.uid());
  _limpo text := btrim(regexp_replace(coalesce(_nome, ''), '\s+', ' ', 'g'));
  _fone text := public.telefone_canonico(_identidade);
  _email text := lower(btrim(coalesce(_identidade, '')));
  _id uuid;
BEGIN
  IF _org IS NULL THEN
    RAISE EXCEPTION 'Sem organização' USING ERRCODE = '42501';
  END IF;
  IF _canal NOT IN ('email', 'whatsapp') THEN
    RAISE EXCEPTION 'Canal sem cadastro pela conversa' USING ERRCODE = '22023';
  END IF;
  IF _limpo = '' THEN
    RAISE EXCEPTION 'Informe o nome' USING ERRCODE = '22023';
  END IF;
  IF (_canal = 'email' AND position('@' IN _email) = 0) OR (_canal = 'whatsapp' AND length(_fone) < 8) THEN
    RAISE EXCEPTION 'Conversa sem endereço para cadastrar' USING ERRCODE = '22023';
  END IF;

  SELECT c.id INTO _id
    FROM public.contacts c
   WHERE c.org_id = _org
     AND CASE WHEN _canal = 'email' THEN lower(c.email) = _email
              ELSE public.telefone_canonico(c.phone) = _fone END
   ORDER BY c.created_at
   LIMIT 1;

  IF _id IS NULL THEN
    INSERT INTO public.contacts (org_id, owner_id, first_name, last_name, email, phone)
    VALUES (
      _org, auth.uid(), split_part(_limpo, ' ', 1),
      nullif(btrim(substr(_limpo, length(split_part(_limpo, ' ', 1)) + 1)), ''),
      CASE WHEN _canal = 'email' THEN _email END,
      CASE WHEN _canal = 'whatsapp' THEN _identidade END
    )
    RETURNING id INTO _id;
  END IF;

  IF _canal = 'email' THEN
    UPDATE public.emails e
       SET contact_id = _id
     WHERE e.org_id = _org AND e.contact_id IS NULL
       AND (lower(e.from_email) = _email
            OR (e.direction = 'outbound' AND lower(e.to_emails ->> 0) = _email));
  ELSE
    UPDATE public.whatsapp_messages m
       SET contact_id = _id
     WHERE m.org_id = _org AND m.contact_id IS NULL
       AND _fone IN (public.telefone_canonico(m.from_number), public.telefone_canonico(m.to_number));
  END IF;
  RETURN _id;
END;
$$;

REVOKE ALL ON FUNCTION public.cadastrar_da_conversa(text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cadastrar_da_conversa(text, text, text) TO authenticated;

DO $$
DECLARE _t text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN RETURN; END IF;
  FOREACH _t IN ARRAY ARRAY['whatsapp_messages', 'instagram_messages', 'emails'] LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
       WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = _t
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', _t);
    END IF;
  END LOOP;
END $$;
