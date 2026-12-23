-- O painel de quem opera a plataforma: ver cada empresa em números e bloquear a empresa inteira ou um recurso.
--
-- A TRAVA DA EMPRESA MORA NAS FUNÇÕES QUE DIZEM QUEM É DE ONDE. Toda política e toda função
-- `SECURITY DEFINER` perguntam a elas; empresa bloqueada responde "ninguém", e o CRM inteiro fecha
-- na próxima consulta, sem depender de tela. Nada é apagado: desbloquear devolve tudo.

-- Quem manda na plataforma. Sem política: ninguém lê nem escreve pela API. Entra por SQL.
CREATE TABLE IF NOT EXISTS public.plataforma_donos (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  criado_em timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.plataforma_donos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.plataforma_donos FROM anon, authenticated;

-- Sem linha, a empresa tem tudo ligado.
CREATE TABLE IF NOT EXISTS public.empresa_acesso (
  org_id uuid PRIMARY KEY REFERENCES public.organizations(id) ON DELETE CASCADE,
  bloqueada boolean NOT NULL DEFAULT false,
  -- Aparece na tela de quem foi bloqueado.
  recado text CHECK (length(recado) <= 500),
  desligados text[] NOT NULL DEFAULT '{}' CHECK (desligados <@ ARRAY['whatsapp', 'instagram', 'email', 'ligacao', 'orcamento', 'api']),
  atualizado_em timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.empresa_acesso ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.empresa_acesso FROM anon, authenticated;
GRANT SELECT ON public.empresa_acesso TO authenticated;
-- Lê o perfil direto, e não `minha_empresa()`: a empresa bloqueada precisa ouvir que foi bloqueada.
DROP POLICY IF EXISTS empresa_acesso_leitura ON public.empresa_acesso;
CREATE POLICY empresa_acesso_leitura ON public.empresa_acesso FOR SELECT TO authenticated
  USING (org_id = (SELECT p.org_id FROM public.profiles p WHERE p.id = (SELECT auth.uid())));

CREATE TABLE IF NOT EXISTS public.plataforma_registro (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  org_id uuid REFERENCES public.organizations(id) ON DELETE SET NULL,
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  empresa text NOT NULL,
  acao text NOT NULL,
  em timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS plataforma_registro_da_empresa ON public.plataforma_registro (org_id, em DESC);
ALTER TABLE public.plataforma_registro ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.plataforma_registro FROM anon, authenticated;
GRANT ALL ON public.plataforma_donos, public.empresa_acesso, public.plataforma_registro TO service_role;

DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.empresa_acesso;
EXCEPTION WHEN duplicate_object OR undefined_object THEN NULL;
END $$;

-- ---------------------------------------------------------------- a trava da empresa

CREATE OR REPLACE FUNCTION public.empresa_bloqueada(_org uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$ SELECT EXISTS (SELECT 1 FROM public.empresa_acesso WHERE org_id = _org AND bloqueada) $$;

CREATE OR REPLACE FUNCTION public.minha_empresa() RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$ SELECT p.org_id FROM public.profiles p WHERE p.id = auth.uid() AND NOT public.empresa_bloqueada(p.org_id) $$;

CREATE OR REPLACE FUNCTION public.empresa_que_administro() RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT p.org_id FROM public.profiles p
  WHERE p.id = auth.uid() AND NOT public.empresa_bloqueada(p.org_id) AND EXISTS (
    SELECT 1 FROM public.user_roles r
    WHERE r.user_id = p.id AND r.org_id = p.org_id AND r.role IN ('owner', 'admin'))
$$;

CREATE OR REPLACE FUNCTION public.get_user_org_id(_user_id uuid) RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$ SELECT p.org_id FROM public.profiles p WHERE p.id = _user_id AND NOT public.empresa_bloqueada(p.org_id) $$;

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _org_id uuid, _role app_role) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND org_id = _org_id AND role = _role)
        AND NOT public.empresa_bloqueada(_org_id) $$;

CREATE OR REPLACE FUNCTION public.is_org_admin(_user_id uuid, _org_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND org_id = _org_id AND role IN ('owner', 'admin'))
        AND NOT public.empresa_bloqueada(_org_id) $$;

CREATE OR REPLACE FUNCTION public.user_belongs_to_org(_user_id uuid, _org_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$ SELECT EXISTS (SELECT 1 FROM public.profiles WHERE id = _user_id AND org_id = _org_id)
        AND NOT public.empresa_bloqueada(_org_id) $$;

-- O que as funções de borda perguntam antes de gastar ou enviar. Nulo: pode seguir.
CREATE OR REPLACE FUNCTION public.trava_da_empresa(_org uuid, _recurso text DEFAULT NULL) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT CASE
    WHEN public.empresa_bloqueada(_org) THEN 'empresa'
    WHEN _recurso = 'ia' AND NOT EXISTS (SELECT 1 FROM public.ia_da_empresa WHERE org_id = _org AND ligada) THEN 'recurso'
    WHEN EXISTS (SELECT 1 FROM public.empresa_acesso WHERE org_id = _org AND _recurso = ANY (desligados)) THEN 'recurso'
  END
$$;

-- ---------------------------------------------------------------- o que cada pessoa pode saber de si

CREATE OR REPLACE FUNCTION public.sou_dono_da_plataforma() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$ SELECT EXISTS (SELECT 1 FROM public.plataforma_donos WHERE user_id = auth.uid()) $$;

CREATE OR REPLACE FUNCTION public.meu_acesso() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT jsonb_build_object(
    'bloqueada', coalesce(a.bloqueada, false),
    'recado', CASE WHEN a.bloqueada THEN a.recado END,
    'desligados', to_jsonb(coalesce(a.desligados, '{}')),
    'plataforma', public.sou_dono_da_plataforma())
  FROM (SELECT auth.uid() AS eu) x
  LEFT JOIN public.profiles p ON p.id = x.eu
  LEFT JOIN public.empresa_acesso a ON a.org_id = p.org_id
$$;

-- ---------------------------------------------------------------- o painel

CREATE OR REPLACE FUNCTION public.exigir_dono_da_plataforma() RETURNS void
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$ BEGIN
  IF NOT public.sou_dono_da_plataforma() THEN
    RAISE EXCEPTION 'Só o dono da plataforma pode fazer isso.' USING ERRCODE = '42501';
  END IF;
END $$;

-- Só números e a conta de quem usa. Conversa, contato e negócio de cliente não saem daqui.
CREATE OR REPLACE FUNCTION public.plataforma_empresas() RETURNS TABLE (
  id uuid, nome text, criada_em timestamptz, dono_nome text, dono_email text, pessoas integer, ultimo_acesso timestamptz,
  contatos integer, negocios integer, mensagens integer, conexoes text[], bloqueada boolean, recado text, desligados text[],
  ia boolean, limite_sugestoes integer, limite_agente integer, usou_sugestoes integer, usou_agente integer)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
#variable_conflict use_column
BEGIN
  PERFORM public.exigir_dono_da_plataforma();
  RETURN QUERY
  WITH gente AS (
    SELECT p.org_id, count(*)::integer AS n,
           max(greatest(u.last_sign_in_at, (SELECT max(s.updated_at) FROM auth.sessions s WHERE s.user_id = p.id))) AS visto
      FROM public.profiles p JOIN auth.users u ON u.id = p.id WHERE p.org_id IS NOT NULL GROUP BY p.org_id
  ), dono AS (
    SELECT DISTINCT ON (r.org_id) r.org_id, p.name, p.email
      FROM public.user_roles r JOIN public.profiles p ON p.id = r.user_id AND p.org_id = r.org_id
     WHERE r.role = 'owner' ORDER BY r.org_id, p.created_at
  ), msgs AS (
    SELECT m.org_id, count(*)::integer AS n FROM (
      SELECT w.org_id FROM public.whatsapp_messages w WHERE w.created_at > now() - interval '30 days'
      UNION ALL SELECT i.org_id FROM public.instagram_messages i WHERE i.created_at > now() - interval '30 days') m GROUP BY m.org_id
  )
  SELECT o.id, o.name, o.created_at, d.name, d.email, coalesce(g.n, 0), g.visto,
         (SELECT count(*)::integer FROM public.contacts c WHERE c.org_id = o.id),
         (SELECT count(*)::integer FROM public.deals n WHERE n.org_id = o.id),
         coalesce(m.n, 0),
         array_remove(ARRAY[
           CASE WHEN EXISTS (SELECT 1 FROM public.whatsapp_connections w WHERE w.org_id = o.id AND w.is_active) THEN 'whatsapp' END,
           CASE WHEN EXISTS (SELECT 1 FROM public.instagram_connections i WHERE i.org_id = o.id AND i.is_active) THEN 'instagram' END,
           CASE WHEN EXISTS (SELECT 1 FROM public.email_connections e WHERE e.org_id = o.id AND e.is_active) THEN 'email' END,
           CASE WHEN EXISTS (SELECT 1 FROM public.telefonia_contas t WHERE t.org_id = o.id AND t.ligada) THEN 'ligacao' END], NULL),
         coalesce(a.bloqueada, false), a.recado, coalesce(a.desligados, '{}'),
         coalesce(ia.ligada, false), coalesce(ia.limite_mensal, 1000), coalesce(ia.limite_agente, 300), coalesce(uso.usos, 0), coalesce(uso.agente, 0)
    FROM public.organizations o
    LEFT JOIN gente g ON g.org_id = o.id
    LEFT JOIN dono d ON d.org_id = o.id
    LEFT JOIN msgs m ON m.org_id = o.id
    LEFT JOIN public.empresa_acesso a ON a.org_id = o.id
    LEFT JOIN public.ia_da_empresa ia ON ia.org_id = o.id
    LEFT JOIN public.ia_uso uso ON uso.org_id = o.id AND uso.mes = date_trunc('month', now() AT TIME ZONE 'America/Sao_Paulo')::date
   -- Quem aceitou um convite deixa para trás a empresa vazia do próprio cadastro.
   WHERE g.n > 0 OR EXISTS (SELECT 1 FROM public.contacts c WHERE c.org_id = o.id)
   ORDER BY o.created_at DESC;
END $$;

CREATE OR REPLACE FUNCTION public.plataforma_empresa(_org uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE _desde timestamptz := now() - interval '30 days';
BEGIN
  PERFORM public.exigir_dono_da_plataforma();
  RETURN jsonb_build_object(
    'pessoas', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'nome', p.name, 'email', p.email, 'papel', r.role,
                  'ultimo_acesso', greatest(u.last_sign_in_at, (SELECT max(s.updated_at) FROM auth.sessions s WHERE s.user_id = p.id)))
                  ORDER BY r.role, p.created_at), '[]')
                  FROM public.profiles p JOIN auth.users u ON u.id = p.id LEFT JOIN public.user_roles r ON r.user_id = p.id AND r.org_id = p.org_id WHERE p.org_id = _org),
    'uso', jsonb_build_object(
      'whatsapp', (SELECT count(*) FROM public.whatsapp_messages WHERE org_id = _org AND created_at > _desde),
      'instagram', (SELECT count(*) FROM public.instagram_messages WHERE org_id = _org AND created_at > _desde),
      'email', (SELECT count(*) FROM public.emails WHERE org_id = _org AND created_at > _desde),
      'ligacao', (SELECT count(*) FROM public.ligacoes WHERE org_id = _org AND created_at > _desde),
      'orcamento', (SELECT count(*) FROM public.orcamentos WHERE org_id = _org AND created_at > _desde)),
    'registro', (SELECT coalesce(jsonb_agg(jsonb_build_object('acao', x.acao, 'em', x.em) ORDER BY x.em DESC, x.id DESC), '[]')
                   FROM (SELECT * FROM public.plataforma_registro WHERE org_id = _org ORDER BY em DESC, id DESC LIMIT 20) x));
END $$;

-- Quanto o banco inteiro ocupa, para saber a hora de aumentar o plano.
CREATE OR REPLACE FUNCTION public.plataforma_banco() RETURNS bigint
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$ BEGIN
  PERFORM public.exigir_dono_da_plataforma();
  RETURN pg_database_size(current_database());
END $$;

CREATE OR REPLACE FUNCTION public.plataforma_anotar(_org uuid, _acao text) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path TO 'public'
AS $$ INSERT INTO public.plataforma_registro (org_id, user_id, empresa, acao)
      SELECT o.id, auth.uid(), o.name, _acao FROM public.organizations o WHERE o.id = _org $$;

CREATE OR REPLACE FUNCTION public.plataforma_bloquear(_org uuid, _bloqueada boolean, _recado text DEFAULT NULL) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$ BEGIN
  PERFORM public.exigir_dono_da_plataforma();
  -- Ninguém se tranca do lado de fora.
  IF _bloqueada AND EXISTS (SELECT 1 FROM public.plataforma_donos d JOIN public.profiles p ON p.id = d.user_id WHERE p.org_id = _org) THEN
    RAISE EXCEPTION 'Esta é a sua própria empresa. Ela não pode ser bloqueada.' USING ERRCODE = 'P0001';
  END IF;
  INSERT INTO public.empresa_acesso AS a (org_id, bloqueada, recado) VALUES (_org, _bloqueada, nullif(btrim(_recado), ''))
  ON CONFLICT (org_id) DO UPDATE SET bloqueada = excluded.bloqueada, recado = excluded.recado, atualizado_em = now();
  PERFORM public.plataforma_anotar(_org, CASE WHEN _bloqueada THEN 'Bloqueou a empresa' ELSE 'Desbloqueou a empresa' END);
END $$;

CREATE OR REPLACE FUNCTION public.plataforma_recurso(_org uuid, _recurso text, _ligado boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$ BEGIN
  PERFORM public.exigir_dono_da_plataforma();
  INSERT INTO public.empresa_acesso AS a (org_id, desligados) VALUES (_org, CASE WHEN _ligado THEN '{}' ELSE ARRAY[_recurso] END)
  ON CONFLICT (org_id) DO UPDATE SET atualizado_em = now(),
    desligados = CASE WHEN _ligado THEN array_remove(a.desligados, _recurso) ELSE array_append(array_remove(a.desligados, _recurso), _recurso) END;
  PERFORM public.plataforma_anotar(_org, (CASE WHEN _ligado THEN 'Ligou ' ELSE 'Desligou ' END) || CASE _recurso
    WHEN 'whatsapp' THEN 'o WhatsApp' WHEN 'instagram' THEN 'o Instagram' WHEN 'email' THEN 'o e-mail'
    WHEN 'ligacao' THEN 'as ligações' WHEN 'orcamento' THEN 'o orçamento por link' ELSE 'a API' END);
END $$;

CREATE OR REPLACE FUNCTION public.plataforma_ia(_org uuid, _ligada boolean, _sugestoes integer, _agente integer) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE _antes boolean;
BEGIN
  PERFORM public.exigir_dono_da_plataforma();
  SELECT ligada INTO _antes FROM public.ia_da_empresa WHERE org_id = _org;
  INSERT INTO public.ia_da_empresa (org_id, ligada, limite_mensal, limite_agente) VALUES (_org, _ligada, _sugestoes, _agente)
  ON CONFLICT (org_id) DO UPDATE SET ligada = excluded.ligada, limite_mensal = excluded.limite_mensal, limite_agente = excluded.limite_agente;
  -- É por esta linha que as telas abertas da empresa ficam sabendo.
  INSERT INTO public.empresa_acesso (org_id) VALUES (_org) ON CONFLICT (org_id) DO UPDATE SET atualizado_em = now();
  PERFORM public.plataforma_anotar(_org, CASE
    WHEN _ligada IS DISTINCT FROM coalesce(_antes, false) THEN CASE WHEN _ligada THEN 'Ligou a IA' ELSE 'Desligou a IA' END
    ELSE 'Mudou o limite da IA' END);
END $$;

REVOKE ALL ON FUNCTION public.empresa_bloqueada(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.trava_da_empresa(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.exigir_dono_da_plataforma() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.plataforma_anotar(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.sou_dono_da_plataforma() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.meu_acesso() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.plataforma_empresas() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.plataforma_empresa(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.plataforma_banco() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.plataforma_bloquear(uuid, boolean, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.plataforma_recurso(uuid, text, boolean) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.plataforma_ia(uuid, boolean, integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.trava_da_empresa(uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.meu_acesso() TO authenticated;
GRANT EXECUTE ON FUNCTION public.plataforma_empresas() TO authenticated;
GRANT EXECUTE ON FUNCTION public.plataforma_empresa(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.plataforma_banco() TO authenticated;
GRANT EXECUTE ON FUNCTION public.plataforma_bloquear(uuid, boolean, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.plataforma_recurso(uuid, text, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.plataforma_ia(uuid, boolean, integer, integer) TO authenticated;
