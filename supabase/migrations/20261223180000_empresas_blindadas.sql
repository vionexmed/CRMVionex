-- Muitas empresas ao mesmo tempo, sem uma alcançar a outra.
--
-- 1. A CONFERÊNCIA DA EMPRESA É FEITA UMA VEZ POR CONSULTA.
-- As políticas chamavam `user_belongs_to_org(auth.uid(), org_id)`, que recebe a coluna e por
-- isso roda em cada LINHA: listar 3.000 contatos eram 3.000 consultas a `profiles`. Com 100
-- empresas usando juntas, o banco passava o tempo nisso. `org_id = (SELECT minha_empresa())`
-- diz a mesma coisa, é calculada uma vez e ainda usa o índice.
CREATE OR REPLACE FUNCTION public.minha_empresa() RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$ SELECT org_id FROM public.profiles WHERE id = auth.uid() $$;

CREATE OR REPLACE FUNCTION public.empresa_que_administro() RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT p.org_id FROM public.profiles p
  WHERE p.id = auth.uid() AND EXISTS (
    SELECT 1 FROM public.user_roles r
    WHERE r.user_id = p.id AND r.org_id = p.org_id AND r.role IN ('owner', 'admin'))
$$;

REVOKE ALL ON FUNCTION public.minha_empresa() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.empresa_que_administro() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.minha_empresa() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.empresa_que_administro() TO authenticated, service_role;

-- Troca as três formas em toda política do CRM. Só o texto da conferência muda; quem pode o
-- quê continua igual. As que citam `auth.uid()` passam a valer só para quem entrou: a chave
-- pública do site nem chega a avaliá-las.
DO $$
DECLARE
  p record;
  usando text;
  gravando text;
  uid constant text := '(?:auth\.uid\(\)|\( SELECT auth\.uid\(\) AS uid\))';
BEGIN
  PERFORM set_config('search_path', 'public', true);
  FOR p IN SELECT * FROM pg_policies WHERE schemaname = 'public' AND coalesce(qual, '') || coalesce(with_check, '') ~ 'auth\.uid\(\)' LOOP
    usando := p.qual;
    gravando := p.with_check;
    SELECT regexp_replace(regexp_replace(regexp_replace(regexp_replace(t,
        'user_belongs_to_org\(' || uid || ', ([a-z_.]+)\)', '(\1 = ( SELECT public.minha_empresa()))', 'g'),
        'is_org_admin\(' || uid || ', ([a-z_.]+)\)', '(\1 = ( SELECT public.empresa_que_administro()))', 'g'),
        '\( SELECT auth\.uid\(\) AS uid\)', 'auth.uid()', 'g'),
        'auth\.uid\(\)', '( SELECT auth.uid())', 'g')
      INTO usando FROM (SELECT p.qual AS t) x;
    SELECT regexp_replace(regexp_replace(regexp_replace(regexp_replace(t,
        'user_belongs_to_org\(' || uid || ', ([a-z_.]+)\)', '(\1 = ( SELECT public.minha_empresa()))', 'g'),
        'is_org_admin\(' || uid || ', ([a-z_.]+)\)', '(\1 = ( SELECT public.empresa_que_administro()))', 'g'),
        '\( SELECT auth\.uid\(\) AS uid\)', 'auth.uid()', 'g'),
        'auth\.uid\(\)', '( SELECT auth.uid())', 'g')
      INTO gravando FROM (SELECT p.with_check AS t) x;
    EXECUTE format('ALTER POLICY %I ON public.%I TO authenticated', p.policyname, p.tablename)
      || CASE WHEN usando IS NOT NULL THEN ' USING (' || usando || ')' ELSE '' END
      || CASE WHEN gravando IS NOT NULL THEN ' WITH CHECK (' || gravando || ')' ELSE '' END;
  END LOOP;
END $$;

-- 2. NINGUÉM ESCREVE NA EMPRESA DOS OUTROS.
-- Estas três só conferiam a PESSOA: dava para gravar a própria linha com o org_id de outra
-- empresa. A regra é restritiva, isto é, soma-se às que já existem.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['email_signatures', 'notification_preferences', 'onboarding_progress'] LOOP
    IF to_regclass('public.' || t) IS NULL THEN CONTINUE; END IF;
    EXECUTE format('DROP POLICY IF EXISTS so_na_minha_empresa ON public.%I', t);
    EXECUTE format('CREATE POLICY so_na_minha_empresa ON public.%I AS RESTRICTIVE FOR ALL TO authenticated
      USING (true) WITH CHECK (org_id IS NULL OR org_id = (SELECT public.minha_empresa()))', t);
  END LOOP;
END $$;

-- Quem administra convida, mas só o proprietário cria outro proprietário. Pela API dava para
-- um administrador convidar o próprio e-mail como `owner` e subir de papel sozinho.
DROP POLICY IF EXISTS convite_de_dono_so_pelo_dono_i ON public.invitations;
CREATE POLICY convite_de_dono_so_pelo_dono_i ON public.invitations AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (role IS DISTINCT FROM 'owner' OR public.has_role((SELECT auth.uid()), org_id, 'owner'));
DROP POLICY IF EXISTS convite_de_dono_so_pelo_dono_u ON public.invitations;
CREATE POLICY convite_de_dono_so_pelo_dono_u ON public.invitations AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (true) WITH CHECK (role IS DISTINCT FROM 'owner' OR public.has_role((SELECT auth.uid()), org_id, 'owner'));

-- `org_secrets` guarda tokens. Quem grava são as funções de borda, que conferem antes; pelo
-- navegador ninguém lê nem escreve.
DO $$
DECLARE p record;
BEGIN
  FOR p IN SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = 'org_secrets' LOOP
    EXECUTE format('DROP POLICY %I ON public.org_secrets', p.policyname);
  END LOOP;
END $$;
REVOKE ALL ON public.org_secrets FROM anon, authenticated;

-- 3. A CHAVE DO FORMULÁRIO DO SITE SÓ CADASTRA LEAD.
-- Ela fica à vista no código da página, e era a mesma que lê, altera e apaga o CRM pela API.
-- As que já existem viram chave de formulário: não dá para saber quais estão num site, e a
-- integração que perder o acesso recebe um erro dizendo para gerar uma chave de sistema.
ALTER TABLE public.api_keys ADD COLUMN IF NOT EXISTS escopo text NOT NULL DEFAULT 'formulario';
ALTER TABLE public.api_keys DROP CONSTRAINT IF EXISTS api_keys_escopo_check;
ALTER TABLE public.api_keys ADD CONSTRAINT api_keys_escopo_check CHECK (escopo IN ('formulario', 'sistema'));
CREATE INDEX IF NOT EXISTS idx_api_keys_hash ON public.api_keys (key_hash);

-- 4. CONVITE NÃO TIRA NINGUÉM DA PRÓPRIA EMPRESA SEM A PESSOA CONFIRMAR.
-- Esta função roda a cada entrada no CRM. Bastava convidar o e-mail de quem tinha acabado de
-- criar a empresa: na entrada seguinte a pessoa era movida e a empresa dela, apagada. E um
-- convite para quem já era da equipe trocava o papel, inclusive o do proprietário.
DROP FUNCTION IF EXISTS public.claim_pending_invitation();
CREATE OR REPLACE FUNCTION public.claim_pending_invitation(_mudar_de_empresa boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_email text;
  v_inv record;
  v_org uuid;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('claimed', false, 'reason', 'not_authenticated');
  END IF;

  v_email := lower(coalesce(auth.jwt() ->> 'email', ''));
  IF v_email = '' THEN
    SELECT lower(email) INTO v_email FROM public.profiles WHERE id = v_uid;
  END IF;
  IF v_email IS NULL OR v_email = '' THEN
    RETURN jsonb_build_object('claimed', false, 'reason', 'no_email');
  END IF;

  SELECT org_id INTO v_org FROM public.profiles WHERE id = v_uid;

  -- Convite pendente OU aceito nas últimas 24h (o gatilho marca no cadastro).
  SELECT * INTO v_inv FROM public.invitations
  WHERE lower(email) = v_email AND (accepted_at IS NULL OR accepted_at > now() - interval '24 hours')
  ORDER BY created_at DESC LIMIT 1;

  IF v_inv.id IS NULL THEN
    IF v_org IS NOT NULL THEN
      UPDATE public.profiles SET onboarding_completed = true
      WHERE id = v_uid AND onboarding_completed IS NOT TRUE
        AND NOT EXISTS (SELECT 1 FROM public.user_roles ur
          WHERE ur.user_id = v_uid AND ur.org_id = v_org AND ur.role IN ('owner', 'admin'));
    END IF;
    RETURN jsonb_build_object('claimed', false, 'reason', 'no_pending_invitation');
  END IF;

  -- Já é da empresa: garante que tenha ALGUM papel e não mexe no que já tem.
  IF v_org = v_inv.org_id THEN
    INSERT INTO public.user_roles (user_id, org_id, role)
    VALUES (v_uid, v_inv.org_id, coalesce(v_inv.role, 'member'))
    ON CONFLICT (user_id, org_id) DO NOTHING;
    UPDATE public.profiles SET onboarding_completed = true WHERE id = v_uid;
    UPDATE public.invitations SET accepted_at = coalesce(accepted_at, now()) WHERE id = v_inv.id;
    RETURN jsonb_build_object('claimed', true, 'org_id', v_inv.org_id, 'role', v_inv.role);
  END IF;

  IF v_org IS NOT NULL THEN
    IF EXISTS (SELECT 1 FROM public.contacts WHERE org_id = v_org)
       OR (SELECT count(*) FROM public.user_roles WHERE org_id = v_org) > 1 THEN
      RETURN jsonb_build_object('claimed', false, 'reason', 'user_already_in_active_org');
    END IF;
    IF NOT coalesce(_mudar_de_empresa, false) THEN
      RETURN jsonb_build_object('claimed', false, 'reason', 'precisa_confirmar',
        'empresa', (SELECT name FROM public.organizations WHERE id = v_inv.org_id));
    END IF;
  END IF;

  UPDATE public.profiles SET org_id = v_inv.org_id, onboarding_completed = true WHERE id = v_uid;
  DELETE FROM public.user_roles WHERE user_id = v_uid AND org_id IS DISTINCT FROM v_inv.org_id;
  INSERT INTO public.user_roles (user_id, org_id, role)
  VALUES (v_uid, v_inv.org_id, coalesce(v_inv.role, 'member'))
  ON CONFLICT (user_id, org_id) DO UPDATE SET role = EXCLUDED.role;
  UPDATE public.invitations SET accepted_at = coalesce(accepted_at, now()) WHERE id = v_inv.id;

  IF v_org IS NOT NULL AND v_org <> v_inv.org_id THEN
    DELETE FROM public.organizations o WHERE o.id = v_org
      AND NOT EXISTS (SELECT 1 FROM public.profiles WHERE org_id = o.id)
      AND NOT EXISTS (SELECT 1 FROM public.contacts WHERE org_id = o.id);
  END IF;
  RETURN jsonb_build_object('claimed', true, 'org_id', v_inv.org_id, 'role', v_inv.role, 'moved', true);
END $$;
REVOKE ALL ON FUNCTION public.claim_pending_invitation(boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_pending_invitation(boolean) TO authenticated;

-- 5. Índices para as ordenações das telas, com a empresa na frente.
CREATE INDEX IF NOT EXISTS idx_activities_org_prazo ON public.activities (org_id, due_date, id);
CREATE INDEX IF NOT EXISTS idx_emails_org_criado ON public.emails (org_id, created_at DESC);

-- "Quantas atrasadas" roda em toda tela, pelo contador do menu.
CREATE INDEX IF NOT EXISTS idx_activities_abertas ON public.activities (org_id, due_date) INCLUDE (user_id) WHERE completed_at IS NULL;

-- As consultas das telas são curtas: compilar cada uma custava mais do que rodá-la (a lista de
-- contatos levava 139 ms com e 71 ms sem).
DO $$ BEGIN
  ALTER ROLE authenticated SET jit = off;
EXCEPTION WHEN insufficient_privilege THEN
  RAISE NOTICE 'jit mantido: sem permissão para alterar o papel';
END $$;

-- Logo e foto de produto abrem pelo endereço direto, que não passa por política. A de leitura
-- pública só servia para LISTAR os arquivos de todas as empresas; fica a de cada um com os seus.
DO $$ BEGIN
  DROP POLICY IF EXISTS email_logos_public_read ON storage.objects;
  DROP POLICY IF EXISTS produtos_leitura_publica ON storage.objects;
  DROP POLICY IF EXISTS imagens_so_as_minhas ON storage.objects;
  CREATE POLICY imagens_so_as_minhas ON storage.objects FOR SELECT TO authenticated
    USING (bucket_id IN ('email-logos', 'produtos') AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);
EXCEPTION WHEN insufficient_privilege THEN
  RAISE NOTICE 'listagem das imagens mantida: sem permissão para alterar o armazenamento';
END $$;

-- 6. A EMPRESA SEMPRE TEM PROPRIETÁRIO.
-- Só ele muda papéis e remove administradores. Sem nenhum, ninguém mais consegue, e nada na tela
-- explicava por quê. Rebaixar o último passa a ser recusado.
CREATE OR REPLACE FUNCTION public.empresa_tem_dono() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  IF OLD.role = 'owner' AND NEW.role IS DISTINCT FROM 'owner' AND NOT EXISTS (
    SELECT 1 FROM public.user_roles WHERE org_id = OLD.org_id AND role = 'owner' AND user_id <> OLD.user_id) THEN
    RAISE EXCEPTION 'A empresa precisa de pelo menos um proprietário. Escolha outro antes de mudar este papel.';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.empresa_tem_dono() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS empresa_tem_dono ON public.user_roles;
CREATE TRIGGER empresa_tem_dono BEFORE UPDATE OF role ON public.user_roles
  FOR EACH ROW EXECUTE FUNCTION public.empresa_tem_dono();

-- Quem cria a conta da empresa já entra como proprietário (`handle_new_user`). As que ficaram
-- sem nenhum recebem o primeiro acesso: o administrador mais antigo ou, sem um, a pessoa mais antiga.
UPDATE public.user_roles r SET role = 'owner'
  FROM (
    SELECT DISTINCT ON (u.org_id) u.org_id, u.user_id
      FROM public.user_roles u JOIN public.profiles p ON p.id = u.user_id AND p.org_id = u.org_id
     WHERE NOT EXISTS (SELECT 1 FROM public.user_roles d WHERE d.org_id = u.org_id AND d.role = 'owner')
     ORDER BY u.org_id, (u.role = 'admin') DESC, p.created_at, p.id
  ) primeiro
 WHERE r.org_id = primeiro.org_id AND r.user_id = primeiro.user_id;

-- Administrador remove quem está abaixo dele; administradores, só o proprietário.
CREATE OR REPLACE FUNCTION public.remove_org_member(_user_id uuid, _transfer_to uuid DEFAULT NULL::uuid, _apagar_conta boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_caller uuid := auth.uid();
  v_org    uuid;
  v_dest   uuid;
  v_contatos int; v_negocios int; v_empresas int; v_tarefas int;
  v_apagada  boolean := false;
BEGIN
  IF v_caller IS NULL THEN
    RAISE EXCEPTION 'Não autenticado';
  END IF;

  SELECT org_id INTO v_org FROM profiles WHERE id = v_caller;
  IF v_org IS NULL THEN
    RAISE EXCEPTION 'Você não pertence a nenhuma organização';
  END IF;

  IF NOT is_org_admin(v_caller, v_org) THEN
    RAISE EXCEPTION 'Só proprietário e administrador removem pessoas';
  END IF;

  -- Cada um remove quem está abaixo: administrador não tira outro nem o proprietário.
  IF NOT has_role(v_caller, v_org, 'owner')
     AND EXISTS (SELECT 1 FROM user_roles WHERE user_id = _user_id AND org_id = v_org AND role IN ('owner', 'admin')) THEN
    RAISE EXCEPTION 'Só o proprietário remove administradores';
  END IF;

  IF _user_id = v_caller THEN
    RAISE EXCEPTION 'Você não pode remover a si mesmo';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM profiles WHERE id = _user_id AND org_id = v_org) THEN
    RAISE EXCEPTION 'Esta pessoa não pertence à sua organização';
  END IF;

  v_dest := COALESCE(_transfer_to, v_caller);

  IF v_dest = _user_id THEN
    RAISE EXCEPTION 'O destino da transferência não pode ser a própria pessoa removida';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM profiles WHERE id = v_dest AND org_id = v_org) THEN
    RAISE EXCEPTION 'O destino da transferência não pertence à sua organização';
  END IF;

  -- 1. Transferir o trabalho. Precisa vir antes do DELETE: as FKs NO ACTION
  --    bloqueariam a exclusão enquanto houvesse registro apontando para ela.
  WITH t AS (UPDATE contacts   SET owner_id = v_dest WHERE owner_id = _user_id AND org_id = v_org RETURNING 1)
  SELECT count(*) INTO v_contatos FROM t;
  WITH t AS (UPDATE deals      SET owner_id = v_dest WHERE owner_id = _user_id AND org_id = v_org RETURNING 1)
  SELECT count(*) INTO v_negocios FROM t;
  WITH t AS (UPDATE companies  SET owner_id = v_dest WHERE owner_id = _user_id AND org_id = v_org RETURNING 1)
  SELECT count(*) INTO v_empresas FROM t;
  WITH t AS (UPDATE activities SET user_id  = v_dest WHERE user_id  = _user_id AND org_id = v_org RETURNING 1)
  SELECT count(*) INTO v_tarefas FROM t;

  -- 2. Cortar o acesso. O que é pessoal não se herda.
  DELETE FROM team_members WHERE user_id = _user_id
    AND team_id IN (SELECT id FROM teams WHERE org_id = v_org);

  UPDATE email_connections SET is_active = false
   WHERE user_id = _user_id AND org_id = v_org;

  IF _apagar_conta THEN
    -- Convites que ELA enviou têm FK NO ACTION e bloqueariam o DELETE. Passam
    -- para quem está removendo: o histórico de convite continua existindo.
    UPDATE invitations SET invited_by = v_caller
     WHERE invited_by = _user_id AND org_id = v_org;

    -- Metas e conexões de e-mail são dela e não sobrevivem à conta.
    DELETE FROM sales_goals       WHERE user_id = _user_id AND org_id = v_org;
    DELETE FROM email_connections WHERE user_id = _user_id AND org_id = v_org;

    -- Convites pendentes para o e-mail dela, para o próximo convite nascer limpo.
    DELETE FROM invitations i
     WHERE i.org_id = v_org
       AND lower(i.email) = (SELECT lower(email) FROM profiles WHERE id = _user_id);

    -- Apaga a conta. profiles e user_roles saem em cascata. Se alguma FK
    -- NO ACTION ainda apontar para ela, o Postgres levanta erro aqui — o que é
    -- proteção, não falha: significa que sobrou trabalho sem transferir.
    DELETE FROM auth.users WHERE id = _user_id;
    v_apagada := true;
  ELSE
    DELETE FROM user_roles WHERE user_id = _user_id AND org_id = v_org;
    UPDATE profiles SET org_id = NULL WHERE id = _user_id;
  END IF;

  RETURN jsonb_build_object(
    'contatos', v_contatos, 'negocios', v_negocios,
    'empresas', v_empresas, 'tarefas',  v_tarefas,
    'conta_apagada', v_apagada
  );
END;
$function$;
REVOKE ALL ON FUNCTION public.remove_org_member(uuid, uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.remove_org_member(uuid, uuid, boolean) TO authenticated;

NOTIFY pgrst, 'reload schema';
