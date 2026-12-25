-- Achar o contato pelo telefone usa o índice que já existe.
--
-- `idx_contacts_telefone_canonico` é PARCIAL (`WHERE phone IS NOT NULL`), e o Postgres só o usa se a
-- consulta disser a mesma coisa. Sem isso, cada mensagem de WhatsApp lia todos os contatos da empresa.
-- O resultado é o mesmo: sem telefone, o número canônico é vazio, e as duas recusam menos de 8 dígitos.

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
   WHERE c.org_id = _org_id AND c.phone IS NOT NULL AND public.telefone_canonico(c.phone) = _fone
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

-- O `CASE` que escolhia entre e-mail e telefone também escondia a condição do índice: são duas consultas.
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

  IF _canal = 'email' THEN
    SELECT c.id INTO _id
      FROM public.contacts c
     WHERE c.org_id = _org AND lower(c.email) = _email
     ORDER BY c.created_at
     LIMIT 1;
  ELSE
    SELECT c.id INTO _id
      FROM public.contacts c
     WHERE c.org_id = _org AND c.phone IS NOT NULL AND public.telefone_canonico(c.phone) = _fone
     ORDER BY c.created_at
     LIMIT 1;
  END IF;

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
       AND (e.user_id = auth.uid() OR e.user_id IS NULL)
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
