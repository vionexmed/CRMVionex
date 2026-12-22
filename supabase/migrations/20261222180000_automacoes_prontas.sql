-- ============================================================================
-- AUTOMAÇÕES PRONTAS E TAGS
--
-- Lead novo, negócio parado e negócio ganho, ligadas por empresa em Configurações.
-- Rodam no banco, no mesmo instante do acontecimento: não dependem da fila de 5 em 5
-- minutos nem da chave guardada no Vault, que ninguém percebe quando falta.
--
-- Uma automação que falha NUNCA derruba o cadastro nem a venda que a disparou: o erro
-- fica em `ultimo_erro`, que a tela mostra.
-- ============================================================================

-- ---------- 1. O que cada empresa ligou ----------
CREATE TABLE IF NOT EXISTS public.automacoes_prontas (
  org_id        uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  chave         text NOT NULL CHECK (chave IN ('lead_novo', 'negocio_parado', 'negocio_ganho')),
  ligada        boolean NOT NULL DEFAULT false,
  ajustes       jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(ajustes) = 'object'),
  execucoes     integer NOT NULL DEFAULT 0,
  ultima_em     timestamptz,
  ultimo_erro   text,
  PRIMARY KEY (org_id, chave)
);
ALTER TABLE public.automacoes_prontas ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "automacoes_prontas_admin" ON public.automacoes_prontas;
CREATE POLICY "automacoes_prontas_admin" ON public.automacoes_prontas FOR ALL TO authenticated
  USING (public.user_belongs_to_org(auth.uid(), org_id) AND public.is_org_admin(auth.uid(), org_id))
  WITH CHECK (public.user_belongs_to_org(auth.uid(), org_id) AND public.is_org_admin(auth.uid(), org_id));

-- O contador e o erro são do banco: a tela só liga, desliga e ajusta.
REVOKE ALL ON public.automacoes_prontas FROM anon, authenticated;
GRANT SELECT ON public.automacoes_prontas TO authenticated;
GRANT INSERT (org_id, chave, ligada, ajustes), UPDATE (org_id, chave, ligada, ajustes) ON public.automacoes_prontas TO authenticated;
GRANT ALL ON public.automacoes_prontas TO service_role;

-- Qual automação criou a tarefa: é o que permite não repetir e desfazer junto.
ALTER TABLE public.activities ADD COLUMN IF NOT EXISTS automacao text;
CREATE INDEX IF NOT EXISTS idx_activities_automacao_aberta
  ON public.activities (org_id, automacao, user_id) WHERE automacao IS NOT NULL AND completed_at IS NULL;

-- ---------- 2. Peças ----------
CREATE OR REPLACE FUNCTION public.numero_do_ajuste(_ajustes jsonb, _chave text, _padrao integer, _min integer, _max integer)
RETURNS integer LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT least(_max, greatest(_min, CASE WHEN _ajustes ->> _chave ~ '^\d{1,6}$' THEN (_ajustes ->> _chave)::integer ELSE _padrao END));
$$;

-- Prazo que cai no fim de semana vai para segunda, no mesmo horário.
CREATE OR REPLACE FUNCTION public.prazo_em_dia_util(_quando timestamptz)
RETURNS timestamptz LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT _quando + make_interval(days => CASE extract(isodow FROM _quando AT TIME ZONE 'America/Sao_Paulo') WHEN 6 THEN 2 WHEN 7 THEN 1 ELSE 0 END);
$$;

CREATE OR REPLACE FUNCTION public.anotar_automacao(_org uuid, _chave text, _erro text DEFAULT NULL, _vezes integer DEFAULT 1)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE public.automacoes_prontas
     SET execucoes   = execucoes + CASE WHEN _erro IS NULL THEN _vezes ELSE 0 END,
         ultima_em   = CASE WHEN _erro IS NULL THEN now() ELSE ultima_em END,
         ultimo_erro = left(_erro, 300)
   WHERE org_id = _org AND chave = _chave;
$$;

-- ---------- 3. Lead novo: tag e tarefa de primeiro contato ----------
-- Vale para todos os caminhos (site, WhatsApp, Instagram, API, cadastro à mão), menos a
-- importação de planilha: 800 linhas viravam 800 tarefas.
CREATE OR REPLACE FUNCTION public.tg_automacao_lead_novo()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _a    jsonb;
  _tag  text;
  _id   uuid;
  _nome text;
BEGIN
  IF NEW.lifecycle_stage IS DISTINCT FROM 'lead' OR NEW.metadata ->> 'importado_em' IS NOT NULL THEN
    RETURN NULL;
  END IF;
  SELECT ajustes INTO _a FROM public.automacoes_prontas WHERE org_id = NEW.org_id AND chave = 'lead_novo' AND ligada;
  IF _a IS NULL THEN RETURN NULL; END IF;

  BEGIN
    _tag := left(btrim(coalesce(_a ->> 'tag', 'Lead novo')), 40);
    IF _tag <> '' THEN
      INSERT INTO public.tags (org_id, name) VALUES (NEW.org_id, _tag) ON CONFLICT (org_id, name) DO NOTHING;
      SELECT id INTO _id FROM public.tags WHERE org_id = NEW.org_id AND name = _tag;
      INSERT INTO public.contact_tags (contact_id, tag_id) VALUES (NEW.id, _id) ON CONFLICT DO NOTHING;
    END IF;

    IF coalesce(_a ->> 'criar_tarefa', 'true') = 'true' THEN
      _nome := nullif(btrim(concat_ws(' ', NEW.first_name, NEW.last_name)), '');
      INSERT INTO public.activities (org_id, type, title, contact_id, company_id, deal_id, user_id, due_date, automacao)
      VALUES (
        NEW.org_id, 'task',
        coalesce(nullif(left(btrim(_a ->> 'tarefa'), 120), ''), 'Fazer o primeiro contato') || coalesce(' com ' || _nome, ''),
        NEW.id, NEW.company_id,
        (SELECT d.id FROM public.deals d WHERE d.contact_id = NEW.id ORDER BY d.created_at LIMIT 1),
        NEW.owner_id,
        public.prazo_em_dia_util(now() + make_interval(hours => public.numero_do_ajuste(_a, 'prazo_horas', 24, 1, 720))),
        'lead_novo');
    END IF;
    PERFORM public.anotar_automacao(NEW.org_id, 'lead_novo');
  EXCEPTION WHEN OTHERS THEN
    PERFORM public.anotar_automacao(NEW.org_id, 'lead_novo', SQLERRM);
  END;
  RETURN NULL;
END;
$$;

-- O nome importa: gatilhos rodam em ordem alfabética, e `contato_entra_no_funil` precisa
-- criar o negócio antes, para a tarefa já nascer ligada a ele.
DROP TRIGGER IF EXISTS pronta_lead_novo ON public.contacts;
CREATE TRIGGER pronta_lead_novo AFTER INSERT ON public.contacts
  FOR EACH ROW EXECUTE FUNCTION public.tg_automacao_lead_novo();

-- Falou com a pessoa: a tag de novo sai e a tarefa de primeiro contato se conclui sozinha.
CREATE OR REPLACE FUNCTION public.tg_automacao_lead_contatado()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _a jsonb;
BEGIN
  SELECT ajustes INTO _a FROM public.automacoes_prontas WHERE org_id = NEW.org_id AND chave = 'lead_novo' AND ligada;
  IF _a IS NULL THEN RETURN NULL; END IF;
  BEGIN
    IF coalesce(_a ->> 'tirar_tag', 'true') = 'true' THEN
      DELETE FROM public.contact_tags ct USING public.tags t
       WHERE ct.contact_id = NEW.id AND t.id = ct.tag_id AND t.org_id = NEW.org_id
         AND t.name = left(btrim(coalesce(_a ->> 'tag', 'Lead novo')), 40);
    END IF;
    IF NEW.lifecycle_stage = 'disqualified' THEN
      DELETE FROM public.activities WHERE contact_id = NEW.id AND automacao = 'lead_novo' AND completed_at IS NULL;
    ELSE
      UPDATE public.activities SET completed_at = now() WHERE contact_id = NEW.id AND automacao = 'lead_novo' AND completed_at IS NULL;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    PERFORM public.anotar_automacao(NEW.org_id, 'lead_novo', SQLERRM);
  END;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS pronta_lead_contatado ON public.contacts;
CREATE TRIGGER pronta_lead_contatado AFTER UPDATE ON public.contacts
  FOR EACH ROW WHEN (OLD.lifecycle_stage = 'lead' AND NEW.lifecycle_stage IS DISTINCT FROM 'lead')
  EXECUTE FUNCTION public.tg_automacao_lead_contatado();

-- E o contrário: concluir a tarefa à mão é dizer que o primeiro contato foi feito.
CREATE OR REPLACE FUNCTION public.tg_automacao_primeiro_contato_feito()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.promover_lead_para_contatado(NEW.contact_id);
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS pronta_primeiro_contato_feito ON public.activities;
CREATE TRIGGER pronta_primeiro_contato_feito AFTER UPDATE OF completed_at ON public.activities
  FOR EACH ROW WHEN (NEW.automacao = 'lead_novo' AND OLD.completed_at IS NULL AND NEW.completed_at IS NOT NULL AND NEW.contact_id IS NOT NULL)
  EXECUTE FUNCTION public.tg_automacao_primeiro_contato_feito();

-- ---------- 4. Negócio ganho: tarefas de pós-venda ----------
CREATE OR REPLACE FUNCTION public.tg_automacao_negocio_ganho()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _a jsonb; _n integer;
BEGIN
  -- "Desfazer" ou reabrir: as tarefas que a venda criou saem junto.
  IF OLD.status = 'won' THEN
    DELETE FROM public.activities WHERE deal_id = NEW.id AND automacao = 'negocio_ganho' AND completed_at IS NULL;
    RETURN NULL;
  END IF;

  SELECT ajustes INTO _a FROM public.automacoes_prontas WHERE org_id = NEW.org_id AND chave = 'negocio_ganho' AND ligada;
  IF _a IS NULL THEN RETURN NULL; END IF;
  BEGIN
    IF jsonb_typeof(_a -> 'tarefas') IS DISTINCT FROM 'array' THEN
      _a := '{"tarefas":[{"titulo":"Agradecer e combinar os próximos passos","dias":1},{"titulo":"Conferir se está tudo certo com o cliente","dias":15},{"titulo":"Pedir indicação","dias":30}]}'::jsonb;
    END IF;
    INSERT INTO public.activities (org_id, type, title, contact_id, company_id, deal_id, user_id, due_date, automacao)
    SELECT NEW.org_id, 'task', left(btrim(t ->> 'titulo'), 120), NEW.contact_id, NEW.company_id, NEW.id, NEW.owner_id,
           public.prazo_em_dia_util(now() + make_interval(days => public.numero_do_ajuste(t, 'dias', 1, 0, 730))), 'negocio_ganho'
      FROM (SELECT t FROM jsonb_array_elements(_a -> 'tarefas') t WHERE btrim(coalesce(t ->> 'titulo', '')) <> '' LIMIT 10) x;
    GET DIAGNOSTICS _n = ROW_COUNT;
    IF _n > 0 THEN PERFORM public.anotar_automacao(NEW.org_id, 'negocio_ganho'); END IF;
  EXCEPTION WHEN OTHERS THEN
    PERFORM public.anotar_automacao(NEW.org_id, 'negocio_ganho', SQLERRM);
  END;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS pronta_negocio_ganho ON public.deals;
CREATE TRIGGER pronta_negocio_ganho AFTER UPDATE ON public.deals
  FOR EACH ROW WHEN (OLD.status IS DISTINCT FROM NEW.status AND 'won' IN (OLD.status, NEW.status))
  EXECUTE FUNCTION public.tg_automacao_negocio_ganho();

-- ---------- 5. Negócio parado: tarefa de retomar ----------
-- Parado = aberto, sem nada marcado para frente e sem contato há X dias. Cada pessoa fica
-- com no máximo N destas tarefas em aberto, das maiores vendas para as menores: ligar isto
-- numa base antiga não pode criar 800 tarefas de uma vez.
CREATE OR REPLACE FUNCTION public.verificar_negocios_parados()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _r record; _n integer; _total integer := 0;
BEGIN
  FOR _r IN SELECT org_id, ajustes FROM public.automacoes_prontas WHERE chave = 'negocio_parado' AND ligada LOOP
    BEGIN
      WITH candidatos AS (
        SELECT d.id, d.title, d.contact_id, d.company_id, d.owner_id,
               row_number() OVER (PARTITION BY d.owner_id ORDER BY coalesce(d.value, 0) DESC, d.created_at, d.id) AS ordem
          FROM public.deals d
         WHERE d.org_id = _r.org_id AND coalesce(d.status, 'open') = 'open'
           AND NOT EXISTS (SELECT 1 FROM public.activities a WHERE a.deal_id = d.id AND a.completed_at IS NULL AND (a.due_date IS NOT NULL OR a.type = 'task'))
           AND greatest(
                 d.created_at,
                 (SELECT max(greatest(a.created_at, a.completed_at)) FROM public.activities a WHERE a.deal_id = d.id),
                 (SELECT max(m.created_at) FROM public.whatsapp_messages m WHERE m.contact_id = d.contact_id),
                 (SELECT max(e.sent_at) FROM public.emails e WHERE e.contact_id = d.contact_id AND e.status = 'sent')
               ) < now() - make_interval(days => public.numero_do_ajuste(_r.ajustes, 'dias', 7, 1, 365))
      ), vagas AS (
        SELECT c.*, public.numero_do_ajuste(_r.ajustes, 'por_pessoa', 5, 1, 50)
                    - (SELECT count(*) FROM public.activities a
                        WHERE a.org_id = _r.org_id AND a.automacao = 'negocio_parado' AND a.completed_at IS NULL
                          AND a.user_id IS NOT DISTINCT FROM c.owner_id) AS livres
          FROM candidatos c
      )
      INSERT INTO public.activities (org_id, type, title, contact_id, company_id, deal_id, user_id, due_date, automacao)
      SELECT _r.org_id, 'task',
             coalesce(nullif(left(btrim(_r.ajustes ->> 'tarefa'), 120), ''), 'Retomar o contato') || ': ' || left(v.title, 120),
             v.contact_id, v.company_id, v.id, v.owner_id, public.prazo_em_dia_util(now() + interval '8 hours'), 'negocio_parado'
        FROM vagas v WHERE v.ordem <= v.livres;
      GET DIAGNOSTICS _n = ROW_COUNT;
      _total := _total + _n;
      IF _n > 0 THEN PERFORM public.anotar_automacao(_r.org_id, 'negocio_parado', NULL, _n); END IF;
    EXCEPTION WHEN OTHERS THEN
      PERFORM public.anotar_automacao(_r.org_id, 'negocio_parado', SQLERRM);
    END;
  END LOOP;
  RETURN _total;
END;
$$;

-- Segunda a sexta, às 7h de Brasília.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'negocios-parados';
    PERFORM cron.schedule('negocios-parados', '0 10 * * 1-5', 'SELECT public.verificar_negocios_parados()');
  ELSE
    RAISE NOTICE 'pg_cron não está ligado: "negócio parado" não vai rodar sozinho.';
  END IF;
END $$;

-- ---------- 6. Nada disso é chamável pelo navegador ----------
REVOKE ALL ON FUNCTION public.anotar_automacao(uuid, text, text, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.verificar_negocios_parados() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.tg_automacao_lead_novo() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.tg_automacao_lead_contatado() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.tg_automacao_primeiro_contato_feito() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.tg_automacao_negocio_ganho() FROM PUBLIC, anon, authenticated;

-- ---------- 7. As regras do motor antigo eram editáveis por qualquer pessoa da empresa ----------
-- Políticas somam: basta sobrar uma antiga, com qualquer nome, para a nova não valer nada.
DO $$
DECLARE _p record;
BEGIN
  FOR _p IN SELECT policyname, tablename FROM pg_policies
             WHERE schemaname = 'public'
               AND ((tablename = 'automations' AND cmd <> 'SELECT')
                 OR (tablename = 'tags' AND cmd IN ('UPDATE', 'DELETE', 'ALL'))
                 OR (tablename = 'contact_tags' AND cmd IN ('INSERT', 'UPDATE', 'ALL'))) LOOP
    EXECUTE format('DROP POLICY %I ON public.%I', _p.policyname, _p.tablename);
  END LOOP;
END $$;
CREATE POLICY "automations_admin_write" ON public.automations FOR ALL TO authenticated
  USING (public.user_belongs_to_org(auth.uid(), org_id) AND public.is_org_admin(auth.uid(), org_id))
  WITH CHECK (public.user_belongs_to_org(auth.uid(), org_id) AND public.is_org_admin(auth.uid(), org_id));

-- ---------- 8. Tags ----------
-- A política conferia só o contato: dava para pendurar nele a tag de outra empresa.
CREATE POLICY "Org members can insert contact tags" ON public.contact_tags FOR INSERT TO authenticated
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.contacts c JOIN public.tags t ON t.org_id = c.org_id
     WHERE c.id = contact_id AND t.id = tag_id AND public.user_belongs_to_org(auth.uid(), c.org_id)));

-- Todos criam e usam tags; renomear e apagar mexe na ficha de todo mundo.
CREATE POLICY "tags_admin_update" ON public.tags FOR UPDATE TO authenticated
  USING (public.user_belongs_to_org(auth.uid(), org_id) AND public.is_org_admin(auth.uid(), org_id))
  WITH CHECK (public.user_belongs_to_org(auth.uid(), org_id) AND public.is_org_admin(auth.uid(), org_id));
CREATE POLICY "tags_admin_delete" ON public.tags FOR DELETE TO authenticated
  USING (public.user_belongs_to_org(auth.uid(), org_id) AND public.is_org_admin(auth.uid(), org_id));

CREATE INDEX IF NOT EXISTS idx_contact_tags_tag ON public.contact_tags (tag_id);

-- A lista de Contatos mostra e filtra por tag na mesma consulta. `c.*` é expandido na
-- criação, então a visão é recriada inteira.
DROP VIEW IF EXISTS public.contatos_com_ultimo_contato;
CREATE VIEW public.contatos_com_ultimo_contato
WITH (security_invoker = true) AS
SELECT
  c.*,
  ult.ultimo_contato,
  ARRAY(SELECT ct.tag_id FROM public.contact_tags ct WHERE ct.contact_id = c.id) AS tag_ids
FROM public.contacts c
LEFT JOIN LATERAL (
  SELECT max(t.quando) AS ultimo_contato
  FROM (
    SELECT max(a.completed_at) AS quando FROM public.activities a WHERE a.contact_id = c.id AND a.completed_at IS NOT NULL
      -- A tarefa de primeiro contato se conclui sozinha quando o estágio muda: não é conversa.
      AND a.automacao IS DISTINCT FROM 'lead_novo'
    UNION ALL
    SELECT max(m.created_at) FROM public.whatsapp_messages m WHERE m.contact_id = c.id
    UNION ALL
    SELECT max(e.sent_at) FROM public.emails e WHERE e.contact_id = c.id AND e.status = 'sent'
  ) t
) ult ON true;
GRANT SELECT ON public.contatos_com_ultimo_contato TO authenticated;
COMMENT ON VIEW public.contatos_com_ultimo_contato IS
  'contacts + ultimo_contato (maior entre atividade concluída, mensagem de WhatsApp e e-mail enviado) + tag_ids.';
