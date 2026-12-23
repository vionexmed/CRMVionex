-- ============================================================================
-- ATENDENTE DO WHATSAPP
--
-- Cada empresa monta o seu: boas-vindas, horário, menu, respostas prontas, IA e quando
-- passar para a equipe. A configuração é um jsonb só, lido por
-- `supabase/functions/_shared/atendente/regras.ts`, que a tela também usa para testar.
--
-- Quem responde é o `whatsapp-webhook`. Aqui ficam a configuração, o estado de cada
-- conversa e o que precisa ser verdade em qualquer caminho: a resposta de um robô não é
-- abordagem da equipe, não conta em métrica e não tira ninguém de "lead".
-- ============================================================================

-- ---------- 1. A configuração ----------
CREATE TABLE IF NOT EXISTS public.atendentes (
  org_id        uuid PRIMARY KEY REFERENCES public.organizations(id) ON DELETE CASCADE,
  ligado        boolean NOT NULL DEFAULT false,
  config        jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(config) = 'object' AND pg_column_size(config) < 200000),
  respostas     integer NOT NULL DEFAULT 0,
  ultima_em     timestamptz,
  ultimo_erro   text
);
ALTER TABLE public.atendentes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS atendentes_admin ON public.atendentes;
CREATE POLICY atendentes_admin ON public.atendentes FOR ALL TO authenticated
  USING (public.user_belongs_to_org(auth.uid(), org_id) AND public.is_org_admin(auth.uid(), org_id))
  WITH CHECK (public.user_belongs_to_org(auth.uid(), org_id) AND public.is_org_admin(auth.uid(), org_id));
REVOKE ALL ON public.atendentes FROM anon, authenticated;
GRANT SELECT ON public.atendentes TO authenticated;
GRANT INSERT (org_id, ligado, config), UPDATE (org_id, ligado, config) ON public.atendentes TO authenticated;
GRANT ALL ON public.atendentes TO service_role;

-- A chave da IA é da empresa. Sem política: só o servidor lê.
CREATE TABLE IF NOT EXISTS public.atendente_secrets (
  org_id        uuid PRIMARY KEY REFERENCES public.organizations(id) ON DELETE CASCADE,
  anthropic_key text NOT NULL
);
ALTER TABLE public.atendente_secrets ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.atendente_secrets FROM anon, authenticated;
GRANT ALL ON public.atendente_secrets TO service_role;

-- ---------- 2. Em que pé está cada conversa ----------
CREATE TABLE IF NOT EXISTS public.atendente_conversas (
  org_id          uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  telefone        text NOT NULL,
  -- Até quando o atendente fica calado porque a conversa é da equipe.
  pausado_ate     timestamptz,
  -- Devolvida ao atendente: o que a equipe escreveu antes disto não o cala mais.
  liberado_em     timestamptz,
  -- O bloco do fluxo que espera a pessoa. Nulo: não começou, ou terminou em `terminou_em`.
  bloco           text,
  erros           integer NOT NULL DEFAULT 0,
  dados           jsonb NOT NULL DEFAULT '{}'::jsonb,
  terminou_em     timestamptz,
  -- Quando seguir por "Não respondeu", e para quem.
  prazo_em        timestamptz,
  numero          text,
  contact_id      uuid REFERENCES public.contacts(id) ON DELETE SET NULL,
  ultima_mensagem uuid,
  enviando        text,
  enviando_como   text,
  enviando_em     timestamptz,
  PRIMARY KEY (org_id, telefone)
);
CREATE INDEX IF NOT EXISTS atendente_conversas_prazo ON public.atendente_conversas (prazo_em) WHERE prazo_em IS NOT NULL;
ALTER TABLE public.atendente_conversas ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS atendente_conversas_equipe ON public.atendente_conversas;
CREATE POLICY atendente_conversas_equipe ON public.atendente_conversas FOR SELECT TO authenticated
  USING (public.user_belongs_to_org(auth.uid(), org_id));
REVOKE ALL ON public.atendente_conversas FROM anon, authenticated;
GRANT SELECT ON public.atendente_conversas TO authenticated;
GRANT ALL ON public.atendente_conversas TO service_role;

-- ---------- 3. Qual módulo escreveu a mensagem ----------
-- Nulo = uma pessoa. 'sequencia' = motor de automações, que já contava como abordagem.
ALTER TABLE public.whatsapp_messages ADD COLUMN IF NOT EXISTS automatica text;

-- O aviso do próprio envio chega pelo webhook às vezes ANTES de quem enviou gravar, e sem
-- autor parecia resposta dada no celular: calava o atendente e tirava a pessoa de "lead".
CREATE OR REPLACE FUNCTION public.tg_marcar_automatica()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  SELECT c.enviando_como INTO NEW.automatica
    FROM public.atendente_conversas c
   WHERE c.org_id = NEW.org_id AND c.telefone = public.telefone_canonico(NEW.to_number)
     AND c.enviando_em > now() - interval '2 minutes' AND btrim(c.enviando) = btrim(NEW.body);
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.tg_marcar_automatica() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS marcar_automatica ON public.whatsapp_messages;
CREATE TRIGGER marcar_automatica BEFORE INSERT ON public.whatsapp_messages
  FOR EACH ROW WHEN (NEW.direction = 'outbound' AND NEW.user_id IS NULL AND NEW.automatica IS NULL)
  EXECUTE FUNCTION public.tg_marcar_automatica();

-- Resposta de robô não é a equipe falando com a pessoa.
CREATE OR REPLACE FUNCTION public.tg_whatsapp_contatou()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.contact_id IS NOT NULL
     AND NEW.direction = 'outbound'
     AND NEW.status IN ('sent', 'delivered', 'read')
     AND coalesce(NEW.automatica, 'sequencia') = 'sequencia' THEN
    PERFORM public.promover_lead_para_contatado(NEW.contact_id);
  END IF;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.tg_whatsapp_contatou() FROM PUBLIC, anon, authenticated;

-- As métricas da equipe leem daqui, e não da tabela: "abordagens" e "tempo de resposta"
-- mediriam o robô.
CREATE OR REPLACE VIEW public.whatsapp_das_pessoas WITH (security_invoker = true) AS
  SELECT * FROM public.whatsapp_messages
   WHERE direction = 'inbound' OR coalesce(automatica, 'sequencia') = 'sequencia';
REVOKE ALL ON public.whatsapp_das_pessoas FROM anon, authenticated;

DO $$
DECLARE _f record; _novo text;
BEGIN
  FOR _f IN SELECT p.oid, p.proname FROM pg_proc p
             WHERE p.pronamespace = 'public'::regnamespace
               AND p.proname IN ('sdr_metrics', 'sdr_metric_leads', 'sdr_series', 'sdr_by_owner')
               AND p.prosrc LIKE '%FROM public.whatsapp_messages w%' LOOP
    _novo := replace(pg_get_functiondef(_f.oid), 'FROM public.whatsapp_messages w', 'FROM public.whatsapp_das_pessoas w');
    EXECUTE _novo;
  END LOOP;
END $$;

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
    NULL::text        AS automatica
  FROM public.instagram_messages m;

-- ---------- 4. O que o servidor chama ----------
-- Uma resposta por mensagem: o provedor repete o aviso, e duas execuções responderiam duas vezes.
CREATE OR REPLACE FUNCTION public.reservar_atendimento(_org uuid, _telefone text, _mensagem uuid)
RETURNS SETOF public.atendente_conversas
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO public.atendente_conversas AS c (org_id, telefone, ultima_mensagem)
  VALUES (_org, public.telefone_canonico(_telefone), _mensagem)
  ON CONFLICT (org_id, telefone) DO UPDATE SET ultima_mensagem = excluded.ultima_mensagem, prazo_em = NULL
   WHERE c.ultima_mensagem IS DISTINCT FROM excluded.ultima_mensagem
  RETURNING c.*;
$$;

CREATE OR REPLACE FUNCTION public.conversa_do_atendente(_org uuid, _telefone text)
RETURNS SETOF public.atendente_conversas
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT * FROM public.atendente_conversas WHERE org_id = _org AND telefone = public.telefone_canonico(_telefone);
$$;

-- As conversas em que o prazo de "Não respondeu" venceu. Tira o prazo ao entregar: a rodada
-- seguinte do relógio não pode pegar a mesma.
CREATE OR REPLACE FUNCTION public.vencidas_do_atendente()
RETURNS TABLE (org_id uuid, numero text, contact_id uuid)
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE public.atendente_conversas AS c SET prazo_em = NULL
    FROM (SELECT v.org_id, v.telefone FROM public.atendente_conversas v
           WHERE v.prazo_em <= now() AND v.numero IS NOT NULL
           ORDER BY v.prazo_em LIMIT 30 FOR UPDATE SKIP LOCKED) x
   WHERE c.org_id = x.org_id AND c.telefone = x.telefone
  RETURNING c.org_id, c.numero, c.contact_id;
$$;

-- O que um bloco faz no contato. Contato, pessoa e tag são sempre conferidos contra a empresa.
CREATE OR REPLACE FUNCTION public.acao_do_atendente(_org uuid, _contato uuid, _tipo text, _valor text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _c record; _id uuid;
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
  ELSIF _tipo = 'email' THEN
    UPDATE public.contacts SET email = lower(left(_valor, 200)) WHERE id = _c.id AND nullif(btrim(coalesce(email, '')), '') IS NULL;
  ELSIF _tipo = 'nome' THEN
    -- Só por cima do nome provisório ("WhatsApp +55…"): o que a equipe escreveu fica.
    IF coalesce(_c.first_name, '') = '' OR _c.first_name ~ '[0-9]' OR lower(_c.first_name) = 'whatsapp' THEN
      UPDATE public.contacts SET first_name = split_part(left(_valor, 80), ' ', 1),
             last_name = coalesce(nullif(btrim(substr(left(_valor, 80), length(split_part(_valor, ' ', 1)) + 1)), ''), CASE WHEN _c.last_name ~ '[0-9]' THEN '' ELSE _c.last_name END)
       WHERE id = _c.id;
    END IF;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.anotar_envio_do_atendente(_org uuid, _telefone text, _texto text, _modulo text)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE public.atendente_conversas SET enviando = _texto, enviando_como = _modulo, enviando_em = now()
   WHERE org_id = _org AND telefone = public.telefone_canonico(_telefone);
$$;

CREATE OR REPLACE FUNCTION public.anotar_atendente(_org uuid, _erro text DEFAULT NULL)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE public.atendentes
     SET respostas   = respostas + CASE WHEN _erro IS NULL THEN 1 ELSE 0 END,
         ultima_em   = CASE WHEN _erro IS NULL THEN now() ELSE ultima_em END,
         ultimo_erro = left(_erro, 300)
   WHERE org_id = _org;
$$;

-- A conversa passa a ser da equipe: o atendente se cala, o contato ganha responsável e tag, e
-- alguém ganha a tarefa de responder.
CREATE OR REPLACE FUNCTION public.passar_para_equipe(_org uuid, _telefone text, _contato uuid, _resumo text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _e    jsonb;
  _para uuid;
  _c    record;
BEGIN
  SELECT coalesce(config -> 'equipe', '{}'::jsonb) INTO _e FROM public.atendentes WHERE org_id = _org;
  INSERT INTO public.atendente_conversas AS c (org_id, telefone, pausado_ate)
  VALUES (_org, public.telefone_canonico(_telefone), now() + make_interval(hours => public.numero_do_ajuste(_e, 'pausa_horas', 24, 1, 720)))
  ON CONFLICT (org_id, telefone) DO UPDATE SET pausado_ate = excluded.pausado_ate, bloco = NULL, erros = 0, prazo_em = NULL, terminou_em = now();

  SELECT id, first_name, last_name, company_id, owner_id INTO _c FROM public.contacts WHERE id = _contato AND org_id = _org;
  IF NOT FOUND THEN RETURN; END IF;

  PERFORM public.acao_do_atendente(_org, _c.id, 'responsavel', _e ->> 'para');
  PERFORM public.acao_do_atendente(_org, _c.id, 'tag', _e ->> 'tag');
  SELECT owner_id INTO _para FROM public.contacts WHERE id = _c.id;

  IF coalesce(_e ->> 'tarefa', 'true') = 'true' AND NOT EXISTS (
    SELECT 1 FROM public.activities WHERE contact_id = _c.id AND automacao = 'atendente' AND completed_at IS NULL) THEN
    INSERT INTO public.activities (org_id, type, title, body, contact_id, company_id, deal_id, user_id, due_date, automacao)
    VALUES (_org, 'task', 'Responder no WhatsApp: ' || coalesce(nullif(btrim(concat_ws(' ', _c.first_name, _c.last_name)), ''), 'contato sem nome'),
      nullif(left(btrim(coalesce(_resumo, '')), 4000), ''), _c.id, _c.company_id,
      (SELECT d.id FROM public.deals d WHERE d.contact_id = _c.id AND coalesce(d.status, 'open') = 'open' ORDER BY d.created_at DESC LIMIT 1),
      _para, now() + interval '1 hour', 'atendente');
  END IF;
END;
$$;

-- Alguém da equipe respondeu: a tarefa que o atendente abriu está feita.
CREATE OR REPLACE FUNCTION public.tg_equipe_respondeu()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.activities SET completed_at = now()
   WHERE contact_id = NEW.contact_id AND automacao = 'atendente' AND completed_at IS NULL;
  RETURN NULL;
END;
$$;
DROP TRIGGER IF EXISTS equipe_respondeu ON public.whatsapp_messages;
CREATE TRIGGER equipe_respondeu AFTER INSERT ON public.whatsapp_messages
  FOR EACH ROW WHEN (NEW.direction = 'outbound' AND NEW.automatica IS NULL AND NEW.status <> 'failed' AND NEW.contact_id IS NOT NULL)
  EXECUTE FUNCTION public.tg_equipe_respondeu();

-- ---------- 5. O que a tela chama ----------
-- "Assumir" e "Devolver ao atendente", na conversa. Vale para qualquer pessoa da equipe.
CREATE OR REPLACE FUNCTION public.conversa_com_equipe(_telefone text, _equipe boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _org uuid; _horas integer;
BEGIN
  SELECT org_id INTO _org FROM public.profiles WHERE id = auth.uid();
  IF _org IS NULL OR NOT public.user_belongs_to_org(auth.uid(), _org) THEN RAISE EXCEPTION 'Você não pertence a nenhuma organização'; END IF;
  SELECT public.numero_do_ajuste(config -> 'equipe', 'pausa_horas', 24, 1, 720) INTO _horas FROM public.atendentes WHERE org_id = _org;
  INSERT INTO public.atendente_conversas AS c (org_id, telefone, pausado_ate, liberado_em)
  VALUES (_org, public.telefone_canonico(_telefone),
          CASE WHEN _equipe THEN now() + make_interval(hours => coalesce(_horas, 24)) END,
          CASE WHEN NOT _equipe THEN now() END)
  ON CONFLICT (org_id, telefone) DO UPDATE
    SET pausado_ate = excluded.pausado_ate, liberado_em = coalesce(excluded.liberado_em, c.liberado_em),
        bloco = NULL, erros = 0, prazo_em = NULL, terminou_em = CASE WHEN _equipe THEN now() END;
END;
$$;

-- Sem abrir a configuração nem a chave para quem não administra.
CREATE OR REPLACE FUNCTION public.estado_do_atendente(_org_id uuid)
RETURNS TABLE (ligado boolean, pausa_horas integer, chave text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce((SELECT a.ligado FROM public.atendentes a WHERE a.org_id = _org_id), false),
         coalesce((SELECT public.numero_do_ajuste(a.config -> 'equipe', 'pausa_horas', 24, 1, 720) FROM public.atendentes a WHERE a.org_id = _org_id), 24),
         CASE WHEN EXISTS (SELECT 1 FROM public.atendente_secrets s WHERE s.org_id = _org_id) THEN 'propria'
              WHEN EXISTS (SELECT 1 FROM public.telefonia_secrets s WHERE s.org_id = _org_id AND s.anthropic_key IS NOT NULL) THEN 'telefone' END
   WHERE public.user_belongs_to_org(auth.uid(), _org_id);
$$;

REVOKE ALL ON FUNCTION public.reservar_atendimento(uuid, text, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.anotar_envio_do_atendente(uuid, text, text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.anotar_atendente(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.passar_para_equipe(uuid, text, uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.tg_equipe_respondeu() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.conversa_com_equipe(text, boolean) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.estado_do_atendente(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.conversa_do_atendente(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.vencidas_do_atendente() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.acao_do_atendente(uuid, uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.conversa_do_atendente(uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.vencidas_do_atendente() TO service_role;
GRANT EXECUTE ON FUNCTION public.acao_do_atendente(uuid, uuid, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.reservar_atendimento(uuid, text, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.anotar_envio_do_atendente(uuid, text, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.anotar_atendente(uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.passar_para_equipe(uuid, text, uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.conversa_com_equipe(text, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.estado_do_atendente(uuid) TO authenticated;

-- ---------- 6. O relógio do "Não respondeu" ----------
-- Chama a função só quando há prazo vencido. Usa o mesmo segredo do Vault que o Gmail e as
-- automações; sem ele, não faz nada.
DO $do$
BEGIN
  PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'atendente-prazos';
  PERFORM cron.schedule('atendente-prazos', '* * * * *', $job$
    SELECT net.http_post(
      url := 'https://kschuwekbrrwmhzinsrv.supabase.co/functions/v1/atendente',
      headers := jsonb_build_object('Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'service_role_key' LIMIT 1)),
      body := '{}'::jsonb)
    WHERE EXISTS (SELECT 1 FROM public.atendente_conversas WHERE prazo_em <= now())
      AND EXISTS (SELECT 1 FROM vault.decrypted_secrets WHERE name = 'service_role_key');
  $job$);
EXCEPTION WHEN undefined_table OR undefined_function OR invalid_schema_name THEN
  RAISE NOTICE 'Sem pg_cron: a saída "Não respondeu" não dispara.';
END $do$;
