-- ============================================================================
-- FLUXOS DO INSTAGRAM
--
-- Vários por empresa, cada um com o seu gatilho: mensagem no direct, comentário, resposta ou marcação
-- em story e live. O desenho é o mesmo do WhatsApp (`_shared/atendente/fluxo.ts`), e o horário, a IA e
-- a equipe também: continuam em `atendentes.config`.
--
-- O estado da conversa mora em `atendente_conversas`, com `ig:<id da pessoa>` no lugar do telefone.
-- ============================================================================

-- ---------- 1. Os fluxos ----------
CREATE TABLE IF NOT EXISTS public.instagram_fluxos (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id      uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  nome        text NOT NULL CHECK (length(btrim(nome)) BETWEEN 1 AND 80),
  ligado      boolean NOT NULL DEFAULT false,
  -- O desenho e, dentro dele, o gatilho.
  fluxo       jsonb NOT NULL CHECK (jsonb_typeof(fluxo) = 'object' AND pg_column_size(fluxo) < 200000),
  ultimo_erro text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS instagram_fluxos_da_empresa ON public.instagram_fluxos (org_id, created_at);
DROP TRIGGER IF EXISTS instagram_fluxos_updated_at ON public.instagram_fluxos;
CREATE TRIGGER instagram_fluxos_updated_at BEFORE UPDATE OF nome, ligado, fluxo ON public.instagram_fluxos
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.instagram_fluxos ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS instagram_fluxos_admin ON public.instagram_fluxos;
CREATE POLICY instagram_fluxos_admin ON public.instagram_fluxos FOR ALL TO authenticated
  USING (org_id = (SELECT public.empresa_que_administro())) WITH CHECK (org_id = (SELECT public.empresa_que_administro()));
REVOKE ALL ON public.instagram_fluxos FROM anon, authenticated;
GRANT SELECT, DELETE ON public.instagram_fluxos TO authenticated;
GRANT INSERT (org_id, nome, ligado, fluxo), UPDATE (nome, ligado, fluxo) ON public.instagram_fluxos TO authenticated;
GRANT ALL ON public.instagram_fluxos TO service_role;

-- ---------- 2. Cada vez que um começou ----------
-- É a trava contra responder duas vezes e, ao mesmo tempo, o que a lista de fluxos conta.
CREATE TABLE IF NOT EXISTS public.instagram_disparos (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id       uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  fluxo_id     uuid NOT NULL REFERENCES public.instagram_fluxos(id) ON DELETE CASCADE,
  -- O comentário ou a mensagem que o começou, como o Instagram o chama.
  evento_id    text NOT NULL,
  origem       text NOT NULL,
  publicacao   text,
  igsid        text NOT NULL,
  contact_id   uuid REFERENCES public.contacts(id) ON DELETE SET NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  respondeu_em timestamptz,
  erro         text,
  UNIQUE (org_id, evento_id)
);
CREATE INDEX IF NOT EXISTS instagram_disparos_do_fluxo ON public.instagram_disparos (fluxo_id, created_at DESC);
CREATE INDEX IF NOT EXISTS instagram_disparos_sem_resposta ON public.instagram_disparos (org_id, igsid) WHERE respondeu_em IS NULL;
-- Comentar dez vezes no mesmo post recebe um direct, e não dez. O que falhou pode tentar de novo.
CREATE UNIQUE INDEX IF NOT EXISTS instagram_disparos_uma_vez_por_publicacao
  ON public.instagram_disparos (fluxo_id, publicacao, igsid) WHERE publicacao IS NOT NULL AND erro IS NULL;

ALTER TABLE public.instagram_disparos ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS instagram_disparos_leitura ON public.instagram_disparos;
CREATE POLICY instagram_disparos_leitura ON public.instagram_disparos FOR SELECT TO authenticated
  USING (org_id = (SELECT public.empresa_que_administro()));
REVOKE ALL ON public.instagram_disparos FROM anon, authenticated;
GRANT SELECT ON public.instagram_disparos TO authenticated;
GRANT ALL ON public.instagram_disparos TO service_role;
DROP TRIGGER IF EXISTS vinculo_da_mesma_empresa ON public.instagram_disparos;
CREATE TRIGGER vinculo_da_mesma_empresa BEFORE INSERT OR UPDATE OF org_id, contact_id ON public.instagram_disparos
  FOR EACH ROW EXECUTE FUNCTION public.vinculo_da_mesma_empresa();

-- Os últimos 30 dias de cada fluxo. Com a sessão de quem pergunta: a RLS acima é quem responde.
CREATE OR REPLACE FUNCTION public.resumo_dos_fluxos_do_instagram(_org_id uuid)
RETURNS TABLE (fluxo_id uuid, disparos bigint, responderam bigint, ultimo_em timestamptz)
LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT d.fluxo_id, count(*), count(d.respondeu_em), max(d.created_at)
    FROM public.instagram_disparos d
   WHERE d.org_id = _org_id AND d.erro IS NULL AND d.created_at > now() - interval '30 days'
   GROUP BY d.fluxo_id;
$$;
REVOKE ALL ON FUNCTION public.resumo_dos_fluxos_do_instagram(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.resumo_dos_fluxos_do_instagram(uuid) TO authenticated;

-- ---------- 3. A conversa, nos dois canais ----------
CREATE OR REPLACE FUNCTION public.chave_da_conversa(_quem text) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT CASE WHEN _quem LIKE 'ig:%' THEN _quem ELSE public.telefone_canonico(_quem) END;
$$;
REVOKE ALL ON FUNCTION public.chave_da_conversa(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.chave_da_conversa(text) TO authenticated, service_role;

ALTER TABLE public.atendente_conversas ADD COLUMN IF NOT EXISTS fluxo_id uuid REFERENCES public.instagram_fluxos(id) ON DELETE SET NULL;

CREATE OR REPLACE FUNCTION public.reservar_atendimento(_org uuid, _telefone text, _mensagem uuid)
RETURNS SETOF public.atendente_conversas
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO public.atendente_conversas AS c (org_id, telefone, ultima_mensagem)
  VALUES (_org, public.chave_da_conversa(_telefone), _mensagem)
  ON CONFLICT (org_id, telefone) DO UPDATE SET ultima_mensagem = excluded.ultima_mensagem, prazo_em = NULL
   WHERE c.ultima_mensagem IS DISTINCT FROM excluded.ultima_mensagem
  RETURNING c.*;
$$;
CREATE OR REPLACE FUNCTION public.conversa_do_atendente(_org uuid, _telefone text)
RETURNS SETOF public.atendente_conversas
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT * FROM public.atendente_conversas WHERE org_id = _org AND telefone = public.chave_da_conversa(_telefone);
$$;
CREATE OR REPLACE FUNCTION public.anotar_envio_do_atendente(_org uuid, _telefone text, _texto text, _modulo text)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE public.atendente_conversas SET enviando = _texto, enviando_como = _modulo, enviando_em = now()
   WHERE org_id = _org AND telefone = public.chave_da_conversa(_telefone);
$$;

CREATE OR REPLACE FUNCTION public.passar_para_equipe(_org uuid, _telefone text, _contato uuid, _resumo text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _e    jsonb;
  _para uuid;
  _c    record;
BEGIN
  SELECT coalesce(config -> 'equipe', '{}'::jsonb) INTO _e FROM public.atendentes WHERE org_id = _org;
  INSERT INTO public.atendente_conversas AS c (org_id, telefone, pausado_ate)
  VALUES (_org, public.chave_da_conversa(_telefone), now() + make_interval(hours => public.numero_do_ajuste(_e, 'pausa_horas', 24, 1, 720)))
  ON CONFLICT (org_id, telefone) DO UPDATE SET pausado_ate = excluded.pausado_ate, bloco = NULL, erros = 0, prazo_em = NULL, terminou_em = now();

  SELECT id, first_name, last_name, company_id, owner_id INTO _c FROM public.contacts WHERE id = _contato AND org_id = _org;
  IF NOT FOUND THEN RETURN; END IF;

  PERFORM public.acao_do_atendente(_org, _c.id, 'responsavel', _e ->> 'para');
  PERFORM public.acao_do_atendente(_org, _c.id, 'tag', _e ->> 'tag');
  SELECT owner_id INTO _para FROM public.contacts WHERE id = _c.id;

  IF coalesce(_e ->> 'tarefa', 'true') = 'true' AND NOT EXISTS (
    SELECT 1 FROM public.activities WHERE contact_id = _c.id AND automacao = 'atendente' AND completed_at IS NULL) THEN
    INSERT INTO public.activities (org_id, type, title, body, contact_id, company_id, deal_id, user_id, due_date, automacao)
    VALUES (_org, 'task',
      CASE WHEN _telefone LIKE 'ig:%' THEN 'Responder no Instagram: ' ELSE 'Responder no WhatsApp: ' END
        || coalesce(nullif(btrim(concat_ws(' ', _c.first_name, _c.last_name)), ''), 'contato sem nome'),
      nullif(left(btrim(coalesce(_resumo, '')), 4000), ''), _c.id, _c.company_id,
      (SELECT d.id FROM public.deals d WHERE d.contact_id = _c.id AND coalesce(d.status, 'open') = 'open' ORDER BY d.created_at DESC LIMIT 1),
      _para, now() + interval '1 hour', 'atendente');
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.conversa_com_equipe(_telefone text, _equipe boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _org uuid; _horas integer;
BEGIN
  SELECT org_id INTO _org FROM public.profiles WHERE id = auth.uid();
  IF _org IS NULL OR NOT public.user_belongs_to_org(auth.uid(), _org) THEN RAISE EXCEPTION 'Você não pertence a nenhuma organização'; END IF;
  SELECT public.numero_do_ajuste(config -> 'equipe', 'pausa_horas', 24, 1, 720) INTO _horas FROM public.atendentes WHERE org_id = _org;
  INSERT INTO public.atendente_conversas AS c (org_id, telefone, pausado_ate, liberado_em)
  VALUES (_org, public.chave_da_conversa(_telefone),
          CASE WHEN _equipe THEN now() + make_interval(hours => coalesce(_horas, 24)) END,
          CASE WHEN NOT _equipe THEN now() END)
  ON CONFLICT (org_id, telefone) DO UPDATE
    SET pausado_ate = excluded.pausado_ate, liberado_em = coalesce(excluded.liberado_em, c.liberado_em),
        bloco = NULL, erros = 0, prazo_em = NULL, terminou_em = CASE WHEN _equipe THEN now() END;
END;
$$;

-- Há algum fluxo do Instagram ligado? A lista só quem administra lê; isto, a equipe toda.
CREATE OR REPLACE FUNCTION public.tem_fluxo_no_instagram(_org_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.user_belongs_to_org(auth.uid(), _org_id)
     AND EXISTS (SELECT 1 FROM public.instagram_fluxos f WHERE f.org_id = _org_id AND f.ligado);
$$;
REVOKE ALL ON FUNCTION public.tem_fluxo_no_instagram(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.tem_fluxo_no_instagram(uuid) TO authenticated;

-- ---------- 4. O que um bloco faz no contato ----------
CREATE OR REPLACE FUNCTION public.acao_do_atendente(_org uuid, _contato uuid, _tipo text, _valor text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _c record; _id uuid; _etapa record; _negocio record;
BEGIN
  SELECT id, first_name, last_name, email, company_id, owner_id INTO _c FROM public.contacts WHERE id = _contato AND org_id = _org;
  _valor := btrim(coalesce(_valor, ''));
  IF NOT FOUND OR _valor = '' THEN RETURN; END IF;
  IF _tipo = 'tag' THEN
    _valor := left(_valor, 40);
    INSERT INTO public.tags (org_id, name) VALUES (_org, _valor) ON CONFLICT (org_id, name) DO NOTHING;
    SELECT id INTO _id FROM public.tags WHERE org_id = _org AND name = _valor;
    INSERT INTO public.contact_tags (contact_id, tag_id) VALUES (_c.id, _id) ON CONFLICT DO NOTHING;
  ELSIF _tipo = 'responsavel' THEN
    -- Só alguém que ainda é da empresa, e só para quem não tem responsável.
    IF _c.owner_id IS NULL AND _valor ~ '^[0-9a-f-]{36}$' THEN
      UPDATE public.contacts SET owner_id = p.id FROM public.profiles p
       WHERE contacts.id = _c.id AND p.id = _valor::uuid AND p.org_id = _org;
    END IF;
  ELSIF _tipo = 'tarefa' THEN
    INSERT INTO public.activities (org_id, type, title, contact_id, company_id, user_id, due_date)
    VALUES (_org, 'task', left(_valor, 200), _c.id, _c.company_id, _c.owner_id, now() + interval '1 day');
  ELSIF _tipo = 'negocio' THEN
    -- `_valor` é a etapa. Quem já tem negócio aberto neste funil anda até ela, e nunca volta.
    IF _valor !~ '^[0-9a-f-]{36}$' THEN RETURN; END IF;
    SELECT s.id, s.pipeline_id, s."order" AS ordem INTO _etapa FROM public.pipeline_stages s WHERE s.id = _valor::uuid AND s.org_id = _org;
    IF NOT FOUND THEN RETURN; END IF;
    PERFORM 1 FROM public.contacts WHERE id = _c.id FOR UPDATE;
    SELECT d.id, s."order" AS ordem INTO _negocio
      FROM public.deals d JOIN public.pipeline_stages s ON s.id = d.stage_id
     WHERE d.contact_id = _c.id AND d.org_id = _org AND coalesce(d.status, 'open') = 'open' AND s.pipeline_id = _etapa.pipeline_id
     ORDER BY d.created_at DESC LIMIT 1;
    IF NOT FOUND THEN
      INSERT INTO public.deals (org_id, title, contact_id, company_id, stage_id, value, status, owner_id)
      VALUES (_org, public.titulo_de_negocio(_c.id), _c.id, _c.company_id, _etapa.id, 0, 'open', _c.owner_id);
    ELSIF _negocio.ordem < _etapa.ordem THEN
      UPDATE public.deals SET stage_id = _etapa.id WHERE id = _negocio.id;
    END IF;
  ELSIF _tipo = 'email' THEN
    UPDATE public.contacts SET email = lower(left(_valor, 200)) WHERE id = _c.id AND nullif(btrim(coalesce(email, '')), '') IS NULL;
  ELSIF _tipo = 'nome' THEN
    -- Só por cima do nome provisório ("WhatsApp +55…", "@perfil"): o que a equipe escreveu fica.
    IF coalesce(_c.first_name, '') = '' OR _c.first_name ~ '[0-9]|^@' OR lower(_c.first_name) = 'whatsapp' THEN
      UPDATE public.contacts SET first_name = split_part(left(_valor, 80), ' ', 1),
             last_name = coalesce(nullif(btrim(substr(left(_valor, 80), length(split_part(_valor, ' ', 1)) + 1)), ''), CASE WHEN _c.last_name ~ '[0-9]' THEN '' ELSE _c.last_name END)
       WHERE id = _c.id;
    END IF;
  END IF;
END;
$$;

-- ---------- 5. As mensagens ----------
-- Nulo = uma pessoa; senão, o tipo do bloco que a escreveu. Como em `whatsapp_messages`.
ALTER TABLE public.instagram_messages ADD COLUMN IF NOT EXISTS automatica text;

-- O aviso do próprio envio às vezes chega antes de quem enviou gravar. Arquivo e botão voltam sem texto.
CREATE OR REPLACE FUNCTION public.tg_marcar_automatica_no_instagram()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  SELECT c.enviando_como INTO NEW.automatica
    FROM public.atendente_conversas c
   WHERE c.org_id = NEW.org_id AND c.telefone = 'ig:' || NEW.to_igsid
     AND c.enviando_em > now() - interval '2 minutes'
     AND btrim(c.enviando) = btrim(coalesce(nullif(NEW.body, ''), '[' || NEW.message_type || ']'));
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.tg_marcar_automatica_no_instagram() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS marcar_automatica ON public.instagram_messages;
CREATE TRIGGER marcar_automatica BEFORE INSERT ON public.instagram_messages
  FOR EACH ROW WHEN (NEW.direction = 'outbound' AND NEW.user_id IS NULL AND NEW.automatica IS NULL)
  EXECUTE FUNCTION public.tg_marcar_automatica_no_instagram();
DROP TRIGGER IF EXISTS equipe_respondeu ON public.instagram_messages;
CREATE TRIGGER equipe_respondeu AFTER INSERT ON public.instagram_messages
  FOR EACH ROW WHEN (NEW.direction = 'outbound' AND NEW.automatica IS NULL AND NEW.status <> 'failed' AND NEW.contact_id IS NOT NULL)
  EXECUTE FUNCTION public.tg_equipe_respondeu();

CREATE OR REPLACE VIEW public.mensagens_do_atendimento
WITH (security_invoker = on) AS
  SELECT
    'whatsapp'::text  AS canal,
    m.id, m.org_id, m.connection_id, m.user_id, m.contact_id, m.deal_id,
    m.direction, m.body, m.message_type, m.status, m.error_message, m.created_at,
    m.from_number     AS de,
    m.to_number       AS para,
    m.wa_message_id   AS id_externo,
    m.lida_em,
    m.automatica
  FROM public.whatsapp_messages m
  UNION ALL
  SELECT
    'instagram'::text AS canal,
    m.id, m.org_id, m.connection_id, m.user_id, m.contact_id, m.deal_id,
    m.direction, m.body, m.message_type, m.status, m.error_message, m.created_at,
    m.from_igsid      AS de,
    m.to_igsid        AS para,
    m.ig_message_id   AS id_externo,
    m.lida_em,
    m.automatica
  FROM public.instagram_messages m;

-- Comentar não abre a janela do direct: só escrever para a empresa abre.
CREATE OR REPLACE FUNCTION public.instagram_janela(_contact_id uuid)
RETURNS TABLE (ultima_entrada timestamptz, livre_ate timestamptz, humano_ate timestamptz, pode_responder boolean, precisa_etiqueta boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH ultima AS (
    SELECT max(created_at) AS quando FROM public.instagram_messages
     WHERE contact_id = _contact_id AND direction = 'inbound' AND message_type <> 'comment'
  )
  SELECT u.quando, u.quando + interval '24 hours', u.quando + interval '7 days',
         u.quando IS NOT NULL AND now() < u.quando + interval '7 days',
         u.quando IS NOT NULL AND now() >= u.quando + interval '24 hours'
    FROM ultima u;
$$;

-- ---------- 6. A conta ----------
ALTER TABLE public.instagram_connections
  -- A conta autorizou ler e responder comentários. As conectadas antes disto precisam reconectar.
  ADD COLUMN IF NOT EXISTS le_comentarios boolean NOT NULL DEFAULT false,
  -- Por que parou de funcionar, para quem administra.
  ADD COLUMN IF NOT EXISTS ultimo_erro text;

REVOKE ALL ON FUNCTION public.reservar_atendimento(uuid, text, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.conversa_do_atendente(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.anotar_envio_do_atendente(uuid, text, text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.passar_para_equipe(uuid, text, uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.acao_do_atendente(uuid, uuid, text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.instagram_janela(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.conversa_com_equipe(text, boolean) FROM PUBLIC, anon;

-- O acesso do Instagram vence em 60 dias. Uma vez por dia, a função renova o que está perto de vencer.
DO $do$
BEGIN
  PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'instagram-acessos';
  PERFORM cron.schedule('instagram-acessos', '17 6 * * *', $job$
    SELECT net.http_post(
      url := 'https://kschuwekbrrwmhzinsrv.supabase.co/functions/v1/atendente',
      headers := jsonb_build_object('Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'service_role_key' LIMIT 1)),
      body := '{"acao":"renovar_instagram"}'::jsonb)
    WHERE EXISTS (SELECT 1 FROM public.instagram_secrets WHERE expires_at < now() + interval '20 days')
      AND EXISTS (SELECT 1 FROM vault.decrypted_secrets WHERE name = 'service_role_key');
  $job$);
EXCEPTION WHEN undefined_table OR undefined_function OR invalid_schema_name THEN
  RAISE NOTICE 'Sem pg_cron: o acesso do Instagram não se renova sozinho.';
END $do$;
