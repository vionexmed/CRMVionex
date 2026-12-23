-- ============================================================================
-- MUITAS EMPRESAS AO MESMO TEMPO
--
-- O que roda sozinho (fila de avisos, leitura do Gmail) atendia as empresas em fila
-- única, sempre na mesma ordem: uma importação de 5 mil contatos ocupava a fila de todo
-- mundo por horas, e as últimas caixas de e-mail nunca eram lidas. Agora cada rodada pega
-- um pouco de cada empresa, e só entra na fila o que alguém vai ouvir.
-- ============================================================================

-- ---------- 1. Só entra na fila o que alguém ouve ----------
CREATE INDEX IF NOT EXISTS idx_automations_ativas ON public.automations (org_id) WHERE is_active;

CREATE OR REPLACE FUNCTION public.alguem_ouve(_org uuid, _evento text)
RETURNS boolean LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.automations a WHERE a.org_id = _org AND a.is_active)
      OR (_evento LIKE 'deal.%' AND EXISTS (SELECT 1 FROM public.webhooks w WHERE w.org_id = _org AND w.is_active AND w.events @> ARRAY[_evento]));
$$;

CREATE OR REPLACE FUNCTION public.enqueue_contact_event()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND ROW(NEW.*) IS NOT DISTINCT FROM ROW(OLD.*) THEN RETURN NEW; END IF;
  IF NOT public.alguem_ouve(NEW.org_id, 'contact') THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.automation_events (org_id, event_type, payload)
    VALUES (NEW.org_id, 'contact.created', jsonb_build_object(
      'contact_id', NEW.id, 'status', NEW.status, 'first_name', NEW.first_name,
      'email', NEW.email, 'owner_id', NEW.owner_id, 'lead_score', NEW.lead_score,
      'source', NEW.metadata->>'source'
    ));
  ELSE
    INSERT INTO public.automation_events (org_id, event_type, payload)
    VALUES (NEW.org_id, 'contact.updated', jsonb_build_object(
      'contact_id', NEW.id, 'status', NEW.status, 'old_status', OLD.status,
      'email', NEW.email, 'owner_id', NEW.owner_id,
      'lead_score', NEW.lead_score, 'old_lead_score', OLD.lead_score,
      'changed_fields', (
        SELECT jsonb_agg(key) FROM jsonb_each(to_jsonb(NEW)) AS n(key, value)
        WHERE to_jsonb(OLD) -> key IS DISTINCT FROM value
      )
    ));
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.enqueue_deal_event()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _quais text[] := '{}'; _q text;
BEGIN
  IF TG_OP <> 'UPDATE' THEN RETURN NEW; END IF;
  IF NEW.stage_id IS DISTINCT FROM OLD.stage_id THEN _quais := _quais || 'deal.stage_changed'::text; END IF;
  IF NEW.status IS DISTINCT FROM OLD.status AND NEW.status IN ('won', 'lost') THEN _quais := _quais || ('deal.' || NEW.status); END IF;
  FOREACH _q IN ARRAY _quais LOOP
    IF NOT public.alguem_ouve(NEW.org_id, _q) THEN CONTINUE; END IF;
    INSERT INTO public.automation_events (org_id, event_type, payload)
    VALUES (NEW.org_id, _q, jsonb_build_object('deal_id', NEW.id, 'contact_id', NEW.contact_id, 'company_id', NEW.company_id, 'value', NEW.value)
      || CASE _q
           WHEN 'deal.stage_changed' THEN jsonb_build_object('from_stage', OLD.stage_id, 'to_stage', NEW.stage_id)
           WHEN 'deal.lost' THEN jsonb_build_object('title', NEW.title, 'loss_reason', NEW.loss_reason)
           ELSE jsonb_build_object('title', NEW.title) END);
  END LOOP;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.enqueue_activity_event()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF public.alguem_ouve(NEW.org_id, 'activity') THEN
    INSERT INTO public.automation_events (org_id, event_type, payload)
    VALUES (NEW.org_id, 'activity.created', jsonb_build_object(
      'activity_id', NEW.id, 'activity_type', NEW.type,
      'contact_id', NEW.contact_id, 'deal_id', NEW.deal_id
    ));
  END IF;
  RETURN NEW;
END;
$$;

-- O que já estava na fila sem ninguém para ouvir sai agora.
DELETE FROM public.automation_events e WHERE e.processed_at IS NULL AND NOT public.alguem_ouve(e.org_id, e.event_type);

-- ---------- 2. Um pouco de cada empresa por vez ----------
-- Já entrega marcado como feito: duas rodadas ao mesmo tempo não repetem o aviso.
CREATE OR REPLACE FUNCTION public.proximos_eventos(_limite integer DEFAULT 40)
RETURNS SETOF public.automation_events
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  WITH fila AS (
    SELECT id, created_at, row_number() OVER (PARTITION BY org_id ORDER BY created_at, id) AS vez
      FROM public.automation_events WHERE processed_at IS NULL
  ), escolhidos AS (
    SELECT id FROM fila ORDER BY vez, created_at LIMIT least(greatest(_limite, 1), 200)
  )
  UPDATE public.automation_events e SET processed_at = now()
   WHERE e.id IN (SELECT id FROM escolhidos) AND e.processed_at IS NULL
  RETURNING e.*;
$$;

-- ---------- 3. Gmail: primeiro a caixa que espera há mais tempo ----------
ALTER TABLE public.email_connections ADD COLUMN IF NOT EXISTS tentativa_em timestamptz;
CREATE INDEX IF NOT EXISTS idx_email_connections_vez ON public.email_connections (tentativa_em NULLS FIRST) WHERE is_active AND provider = 'gmail';

-- A caixa que perdeu a permissão só volta a ser tentada de 6 em 6 horas: depende da pessoa reconectar.
CREATE OR REPLACE FUNCTION public.caixas_para_sincronizar(_limite integer DEFAULT 20)
RETURNS SETOF public.email_connections
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE public.email_connections c SET tentativa_em = now()
   WHERE c.id IN (
     SELECT x.id FROM public.email_connections x
      WHERE x.provider = 'gmail' AND x.is_active
        AND (x.tentativa_em IS NULL OR x.tentativa_em < now() - CASE WHEN x.invalid_since IS NULL THEN interval '100 seconds' ELSE interval '6 hours' END)
        AND public.trava_da_empresa(x.org_id, 'email') IS NULL
      ORDER BY x.tentativa_em NULLS FIRST
      LIMIT least(greatest(_limite, 1), 200)
      FOR UPDATE SKIP LOCKED)
  RETURNING c.*;
$$;

REVOKE ALL ON FUNCTION public.proximos_eventos(integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.caixas_para_sincronizar(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.proximos_eventos(integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.caixas_para_sincronizar(integer) TO service_role;

-- ---------- 4. Empresa nova só nasce com a conta ----------
-- Qualquer pessoa com login podia criar empresas à vontade direto no banco. Quem cria é o cadastro.
DROP POLICY IF EXISTS "Authenticated can create org" ON public.organizations;

-- ---------- 5. De onde veio cada empresa ----------
-- Fora de `organizations.settings`, que a própria empresa lê e muda.
CREATE TABLE IF NOT EXISTS public.empresa_origem (
  org_id    uuid PRIMARY KEY REFERENCES public.organizations(id) ON DELETE CASCADE,
  origem    jsonb NOT NULL,
  criada_em timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.empresa_origem ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.empresa_origem FROM anon, authenticated;
GRANT ALL ON public.empresa_origem TO service_role;

-- O navegador é quem conta, então só entram os campos conhecidos, em texto curto. Nulo: nada a guardar.
CREATE OR REPLACE FUNCTION public.origem_limpa(_origem jsonb)
RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT jsonb_object_agg(k, left(btrim(_origem ->> k), 200))
    FROM unnest(ARRAY['utm_source','utm_medium','utm_campaign','utm_content','utm_term','gclid','gbraid','wbraid','fbclid','site','pagina']) k
   WHERE jsonb_typeof(_origem) = 'object' AND jsonb_typeof(_origem -> k) = 'string' AND btrim(_origem ->> k) <> '';
$$;

-- Quem entra com o Google não passa pelo formulário: a tela conta a origem logo depois. Uma vez só, e só de empresa recém-criada.
CREATE OR REPLACE FUNCTION public.guardar_origem(_origem jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _org uuid := public.minha_empresa();
BEGIN
  IF _org IS NULL OR public.origem_limpa(_origem) IS NULL THEN RETURN; END IF;
  IF NOT public.has_role(auth.uid(), _org, 'owner') THEN RETURN; END IF;
  INSERT INTO public.empresa_origem (org_id, origem)
  SELECT o.id, public.origem_limpa(_origem) FROM public.organizations o WHERE o.id = _org AND o.created_at > now() - interval '1 day'
  ON CONFLICT (org_id) DO NOTHING;
END;
$$;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_org_id uuid;
  v_user_name text;
  v_invited_org uuid;
  v_invited_role app_role;
  v_slug text;
BEGIN
  v_user_name := COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', split_part(NEW.email, '@', 1));

  -- Convite pendente é a fonte da verdade: o que vem do navegador não diz de qual empresa a pessoa é.
  SELECT i.org_id, i.role INTO v_invited_org, v_invited_role
    FROM public.invitations i
   WHERE lower(i.email) = lower(NEW.email) AND i.accepted_at IS NULL
   ORDER BY i.created_at DESC LIMIT 1;

  IF v_invited_org IS NOT NULL THEN
    INSERT INTO public.profiles (id, email, name, avatar_url, org_id, onboarding_completed, onboarding_step)
    VALUES (NEW.id, NEW.email, v_user_name, NEW.raw_user_meta_data->>'avatar_url', v_invited_org, true, 1)
    ON CONFLICT (id) DO NOTHING;
    UPDATE public.profiles SET org_id = v_invited_org WHERE id = NEW.id AND org_id IS NULL;
    INSERT INTO public.user_roles (user_id, org_id, role)
    VALUES (NEW.id, v_invited_org, COALESCE(v_invited_role, 'member'))
    ON CONFLICT (user_id, org_id) DO UPDATE SET role = EXCLUDED.role;
    RETURN NEW;
  END IF;

  -- Cadastro espontâneo: a pessoa nasce dona da própria empresa.
  INSERT INTO public.profiles (id, email, name, avatar_url, onboarding_completed, onboarding_step)
  VALUES (NEW.id, NEW.email, v_user_name, NEW.raw_user_meta_data->>'avatar_url', false, 1)
  ON CONFLICT (id) DO NOTHING;

  -- O id inteiro: com 13 letras dele, dois cadastros podiam cair na MESMA empresa.
  v_slug := 'empresa-' || replace(NEW.id::text, '-', '');
  INSERT INTO public.organizations (name, slug, settings)
  VALUES ('Minha Empresa', v_slug, '{"timezone":"America/Sao_Paulo","currency":"BRL"}'::jsonb)
  ON CONFLICT (slug) DO NOTHING;
  SELECT id INTO v_org_id FROM public.organizations WHERE slug = v_slug;

  INSERT INTO public.user_roles (user_id, org_id, role) VALUES (NEW.id, v_org_id, 'owner')
  ON CONFLICT (user_id, org_id) DO UPDATE SET role = 'owner';
  UPDATE public.profiles SET org_id = v_org_id WHERE id = NEW.id AND org_id IS NULL;

  -- Saber de onde veio nunca impede o cadastro.
  BEGIN
    INSERT INTO public.empresa_origem (org_id, origem)
    SELECT v_org_id, public.origem_limpa(NEW.raw_user_meta_data -> 'origem')
     WHERE public.origem_limpa(NEW.raw_user_meta_data -> 'origem') IS NOT NULL
    ON CONFLICT (org_id) DO NOTHING;
  EXCEPTION WHEN OTHERS THEN NULL;
  END;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.plataforma_origens()
RETURNS TABLE (org_id uuid, origem jsonb) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.exigir_dono_da_plataforma();
  RETURN QUERY SELECT e.org_id, e.origem FROM public.empresa_origem e;
END;
$$;

-- ---------- 6. A medição dos anúncios da plataforma ----------
-- Uma linha só. São números públicos: vão no código de qualquer site que mede anúncio.
CREATE TABLE IF NOT EXISTS public.plataforma_medicao (
  unica           boolean PRIMARY KEY DEFAULT true CHECK (unica),
  meta_pixel      text CHECK (meta_pixel ~ '^\d{8,20}$'),
  google_tag      text CHECK (google_tag ~ '^(AW|G|GT)-[A-Z0-9]{4,20}$'),
  google_cadastro text CHECK (google_cadastro ~ '^AW-\d{4,20}/[A-Za-z0-9_-]{4,60}$'),
  atualizada_em   timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.plataforma_medicao ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.plataforma_medicao FROM anon, authenticated;
GRANT ALL ON public.plataforma_medicao TO service_role;

-- Quem lê é a página do anúncio, antes de qualquer login.
CREATE OR REPLACE FUNCTION public.medicao_da_plataforma()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce((SELECT jsonb_strip_nulls(jsonb_build_object('meta', meta_pixel, 'google', google_tag, 'cadastro', google_cadastro)) FROM public.plataforma_medicao), '{}');
$$;

CREATE OR REPLACE FUNCTION public.plataforma_medir(_meta text, _google text, _cadastro text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.exigir_dono_da_plataforma();
  INSERT INTO public.plataforma_medicao AS m (unica, meta_pixel, google_tag, google_cadastro, atualizada_em)
  VALUES (true, nullif(btrim(_meta), ''), nullif(btrim(_google), ''), nullif(btrim(_cadastro), ''), now())
  ON CONFLICT (unica) DO UPDATE SET meta_pixel = excluded.meta_pixel, google_tag = excluded.google_tag, google_cadastro = excluded.google_cadastro, atualizada_em = now();
END;
$$;

REVOKE ALL ON FUNCTION public.guardar_origem(jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.plataforma_origens() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.medicao_da_plataforma() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.plataforma_medir(text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.guardar_origem(jsonb), public.plataforma_origens(), public.plataforma_medir(text, text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.medicao_da_plataforma() TO anon, authenticated, service_role;

-- 7. RELATÓRIO DE CLIENTE GRANDE -----------------------------------------------------------------------
-- O tempo de resposta relia todas as mensagens do período para cada contato: com 4 mil contatos e 40 mil
-- mensagens, levava 20 segundos, e o Supabase corta em 8. Agora é uma passada só, com o mesmo resultado.
-- Troca só esse trecho: as regras do relatório continuam todas em 20261222120000_motor_das_metricas.sql.
DO $relatorio$
DECLARE
  f regprocedure;
  antes text;
  depois text;
BEGIN
  FOR f IN SELECT p.oid::regprocedure FROM pg_proc p
            WHERE p.pronamespace = 'public'::regnamespace AND p.proname IN ('sdr_metrics', 'sdr_metric_leads') LOOP
    antes := pg_get_functiondef(f);
    CONTINUE WHEN antes !~ 'SELECT min\(w\.created_at\) FROM wa w';
    depois := regexp_replace(antes,
      '\(SELECT min\(w\.created_at\) FROM wa w\s+WHERE w\.contact_id = k\.contact_id\s+AND w\.direction = ''(\w+)''\s+AND w\.created_at > (k\.\w+)\)',
      'min(w.created_at) FILTER (WHERE w.direction = ''\1'' AND w.created_at > \2)', 'g');
    depois := regexp_replace(depois, 'FROM wa_contato k WHERE k\.primeiro_envio IS NOT NULL\s*\n',
      E'FROM wa_contato k JOIN wa w ON w.contact_id = k.contact_id\n      WHERE k.primeiro_envio IS NOT NULL GROUP BY 1, 2\n');
    depois := regexp_replace(depois, 'FROM wa_contato k\s*\n(\s*\))',
      E'FROM wa_contato k JOIN wa w ON w.contact_id = k.contact_id\n    GROUP BY 1, 2, 3\n\\1');
    IF depois ~ 'SELECT min\(w\.created_at\) FROM wa w' OR depois !~ 'JOIN wa w ON w\.contact_id = k\.contact_id' THEN
      RAISE WARNING 'O relatório % não foi acelerado: o texto da função é outro.', f;
      CONTINUE;
    END IF;
    EXECUTE depois;
  END LOOP;
END
$relatorio$;
