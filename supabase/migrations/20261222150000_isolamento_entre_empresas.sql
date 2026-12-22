-- ============================================================================
-- ISOLAMENTO ENTRE EMPRESAS
--
-- Cada empresa entra com o próprio WhatsApp e o próprio Gmail, e nenhuma pode
-- alcançar nada da outra. A leitura já era separada por organização; o que
-- faltava era impedir que alguém MUDASSE de lado ou gravasse por cima do outro:
--
--   1. qualquer pessoa logada trocava o próprio `profiles.org_id` e passava a ler
--      a outra empresa inteira;
--   2. `initialize_org_owner` e `create_organization_for_user` aceitavam chamada de
--      qualquer logado: viravam dono de qualquer empresa;
--   3. funções internas (invalidar contas do Gmail, contar abertura, promover
--      contato) atendiam qualquer id, de qualquer empresa -- e as métricas
--      respondiam até a quem nem entrou, com a chave pública do site;
--   4. o navegador gravava direto nas conexões: dava para cadastrar o número ou a
--      instância de outra empresa e passar a receber as mensagens dela;
--   5. o id da mensagem era único no banco inteiro. O WhatsApp usa o MESMO id dos
--      dois lados: quando duas empresas do CRM conversavam entre si, a mensagem da
--      primeira era tomada pela segunda;
--   6. a caixa pessoal era sincronizada inteira e aberta à equipe, com o que não é
--      do CRM junto. Agora a equipe vê o que é de contato, empresa ou negócio.
-- ============================================================================

-- ---------- 1. Ninguém muda de empresa pelo próprio perfil ----------
-- `current_user` e não `auth.uid()`: a função é INVOKER, então só o pedido que vem do
-- navegador chega como `authenticated`. Convite, cadastro e remoção de membro rodam
-- como dono da função ou como service_role e continuam funcionando.
CREATE OR REPLACE FUNCTION public.perfil_nao_troca_de_empresa()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF current_user NOT IN ('anon', 'authenticated') THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.org_id IS NOT NULL THEN
      RAISE EXCEPTION 'A empresa do perfil é definida pelo convite' USING ERRCODE = '42501';
    END IF;
  ELSIF NEW.org_id IS DISTINCT FROM OLD.org_id THEN
    RAISE EXCEPTION 'A empresa do perfil é definida pelo convite' USING ERRCODE = '42501';
  -- O convite é casado pelo e-mail: trocar o do perfil seria aceitar o convite de outra pessoa.
  ELSIF NEW.email IS DISTINCT FROM OLD.email THEN
    RAISE EXCEPTION 'O e-mail do perfil acompanha o do acesso' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS perfil_nao_troca_de_empresa ON public.profiles;
CREATE TRIGGER perfil_nao_troca_de_empresa
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.perfil_nao_troca_de_empresa();

-- ---------- 2 e 3. Funções internas saem do alcance do navegador ----------
-- O Supabase concede EXECUTE a `anon` e `authenticated` por padrão, e
-- `REVOKE ... FROM public` não desfaz concessão feita ao papel: por isso os três nomes.
DO $$
DECLARE
  _f text;
BEGIN
  FOREACH _f IN ARRAY ARRAY[
    'public.initialize_org_owner(uuid, uuid)',
    'public.create_organization_for_user(uuid, text, text, jsonb)',
    'public.get_user_org_id(uuid)',
    'public.gmail_invalidar_conexoes(uuid, text)',
    'public.gmail_tomar_sync(uuid, text)',
    'public.gmail_liberar_sync_travado(integer)',
    'public.cleanup_automation_events()',
    'public.track_email_event(uuid, text)',
    'public.promover_lead_para_contatado(uuid)',
    'public.estagio_do_contato_em(uuid, timestamptz)',
    'public.reserve_instagram_send(uuid)',
    'public.reserve_whatsapp_send(uuid)',
    'public.instagram_janela(uuid)',
    'public.avancar_ciclo_do_contato(uuid, public.lifecycle_stage)',
    'public.criar_negocio_de_entrada(uuid)'
  ] LOOP
    -- O banco remoto pode estar numa versão diferente da do repositório.
    IF to_regprocedure(_f) IS NULL THEN
      RAISE NOTICE 'Função % não existe neste banco: pulando', _f;
      CONTINUE;
    END IF;
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', _f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', _f);
  END LOOP;
END $$;

-- Esta é chamada por `qualify_lead`, que roda com os direitos de quem clicou: em vez de
-- fechar, passa a responder só pela própria empresa.
CREATE OR REPLACE FUNCTION public.titulo_de_negocio(_contact_id uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT coalesce(nullif(trim(concat_ws(' ', c.first_name, c.last_name)), ''), c.email, 'Sem nome')
    FROM public.contacts c
   WHERE c.id = _contact_id
     AND (auth.uid() IS NULL OR public.user_belongs_to_org(auth.uid(), c.org_id));
$$;
REVOKE ALL ON FUNCTION public.titulo_de_negocio(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.titulo_de_negocio(uuid) TO authenticated, service_role;

-- SEM LOGIN NENHUM: a chave `anon` vai dentro do site, qualquer pessoa a tem. As métricas
-- tratavam "sem usuário" como "é o servidor" e respondiam números e nomes da equipe de
-- qualquer empresa. Ficam de fora as três que as políticas de RLS consultam: sem elas, uma
-- leitura anônima daria erro no lugar de vir vazia.
DO $$
DECLARE _f record;
BEGIN
  FOR _f IN
    SELECT p.oid::regprocedure AS assinatura,
           has_function_privilege('authenticated', p.oid, 'EXECUTE') AS app
      FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public' AND p.prosecdef AND p.prokind = 'f'
       AND has_function_privilege('anon', p.oid, 'EXECUTE')
       AND p.proname NOT IN ('user_belongs_to_org', 'is_org_admin', 'has_role')
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon', _f.assinatura);
    IF _f.app THEN EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', _f.assinatura); END IF;
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', _f.assinatura);
  END LOOP;
END $$;

-- Registro só aponta para contato, empresa e negócio da MESMA organização. O vínculo é uma
-- chave estrangeira, e chave estrangeira não olha para a organização: um negócio da empresa B
-- criado com o contato da empresa A fazia o gatilho do funil mudar o contato da A.
CREATE OR REPLACE FUNCTION public.vinculo_da_mesma_empresa()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _linha jsonb := to_jsonb(NEW);
  _org uuid := (to_jsonb(NEW) ->> 'org_id')::uuid;
  _contato uuid := nullif(_linha ->> 'contact_id', '')::uuid;
  _negocio uuid := nullif(_linha ->> 'deal_id', '')::uuid;
  _empresa uuid := nullif(_linha ->> 'company_id', '')::uuid;
BEGIN
  IF _contato IS NOT NULL AND EXISTS (SELECT 1 FROM public.contacts c WHERE c.id = _contato AND c.org_id <> _org) THEN
    RAISE EXCEPTION 'O contato é de outra organização' USING ERRCODE = '42501';
  END IF;
  IF _negocio IS NOT NULL AND EXISTS (SELECT 1 FROM public.deals d WHERE d.id = _negocio AND d.org_id <> _org) THEN
    RAISE EXCEPTION 'O negócio é de outra organização' USING ERRCODE = '42501';
  END IF;
  IF _empresa IS NOT NULL AND EXISTS (SELECT 1 FROM public.companies e WHERE e.id = _empresa AND e.org_id <> _org) THEN
    RAISE EXCEPTION 'A empresa é de outra organização' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.vinculo_da_mesma_empresa() FROM PUBLIC, anon, authenticated;

-- Toda tabela com organização e algum desses vínculos, e só quando um deles muda.
DO $$
DECLARE _t record;
BEGIN
  FOR _t IN
    SELECT c.relname AS tabela,
           string_agg(quote_ident(a.attname), ', ') AS colunas
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace AND n.nspname = 'public'
      JOIN pg_attribute a ON a.attrelid = c.oid AND NOT a.attisdropped
                         AND a.attname IN ('org_id', 'contact_id', 'deal_id', 'company_id')
     WHERE c.relkind = 'r'
     GROUP BY c.relname
    HAVING bool_or(a.attname = 'org_id') AND count(*) > 1
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS vinculo_da_mesma_empresa ON public.%I', _t.tabela);
    EXECUTE format(
      'CREATE TRIGGER vinculo_da_mesma_empresa BEFORE INSERT OR UPDATE OF %s ON public.%I '
      'FOR EACH ROW EXECUTE FUNCTION public.vinculo_da_mesma_empresa()', _t.colunas, _t.tabela);
  END LOOP;
END $$;

-- ---------- 4. Conexão é gravada pelo servidor, nunca pelo navegador ----------
-- Quem grava é a função de borda, que confere com o provedor que o número É da empresa.
DROP POLICY IF EXISTS "whatsapp_connections_write" ON public.whatsapp_connections;
DROP POLICY IF EXISTS "whatsapp_business_accounts_write" ON public.whatsapp_business_accounts;
DROP POLICY IF EXISTS "whatsapp_config_admin_all" ON public.whatsapp_config;
DROP POLICY IF EXISTS "Owners/admins manage whatsapp config" ON public.whatsapp_config;
DROP POLICY IF EXISTS "whatsapp_config_select" ON public.whatsapp_config;
CREATE POLICY "whatsapp_config_select" ON public.whatsapp_config FOR SELECT
  USING (public.user_belongs_to_org(auth.uid(), org_id) AND public.is_org_admin(auth.uid(), org_id));

REVOKE INSERT, UPDATE, DELETE ON public.whatsapp_connections, public.whatsapp_business_accounts, public.whatsapp_config
  FROM anon, authenticated;

-- Do Instagram o navegador só desliga a conta; quem liga é o retorno da Meta.
DROP POLICY IF EXISTS "instagram_connections_write" ON public.instagram_connections;
DROP POLICY IF EXISTS "instagram_connections_update" ON public.instagram_connections;
CREATE POLICY "instagram_connections_update" ON public.instagram_connections FOR UPDATE
  USING (public.user_belongs_to_org(auth.uid(), org_id) AND public.is_org_admin(auth.uid(), org_id))
  WITH CHECK (public.user_belongs_to_org(auth.uid(), org_id) AND public.is_org_admin(auth.uid(), org_id));
REVOKE INSERT, UPDATE, DELETE ON public.instagram_connections FROM anon, authenticated;
GRANT UPDATE (is_active) ON public.instagram_connections TO authenticated;

-- Do Gmail o navegador só edita a assinatura. Endereço, dono e empresa vêm do Google.
DROP POLICY IF EXISTS "email_connections_write" ON public.email_connections;
DROP POLICY IF EXISTS "email_connections_insert" ON public.email_connections;
DROP POLICY IF EXISTS "email_connections_delete" ON public.email_connections;
DROP POLICY IF EXISTS "email_connections_update" ON public.email_connections;
CREATE POLICY "email_connections_update" ON public.email_connections FOR UPDATE
  USING (
    public.user_belongs_to_org(auth.uid(), org_id)
    AND (user_id = auth.uid() OR (scope_type = 'org' AND public.is_org_admin(auth.uid(), org_id)))
  )
  WITH CHECK (
    public.user_belongs_to_org(auth.uid(), org_id)
    AND (user_id = auth.uid() OR (scope_type = 'org' AND public.is_org_admin(auth.uid(), org_id)))
  );
REVOKE INSERT, UPDATE, DELETE ON public.email_connections FROM anon, authenticated;
GRANT UPDATE (signature_html, signature_fields, from_name, label) ON public.email_connections TO authenticated;

-- O token da URL decide de que empresa é o evento: repetido, viraria de ninguém. Quem
-- copiou fica com um novo; o cadastro mais antigo mantém o dele.
UPDATE public.whatsapp_business_accounts w
   SET webhook_verify_token = replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')
 WHERE EXISTS (
   SELECT 1 FROM public.whatsapp_business_accounts o
    WHERE o.webhook_verify_token = w.webhook_verify_token
      AND (o.created_at, o.id) < (w.created_at, w.id)
 );
CREATE UNIQUE INDEX IF NOT EXISTS whatsapp_business_accounts_token_key
  ON public.whatsapp_business_accounts (webhook_verify_token);

-- ---------- 5. O id da mensagem é único DENTRO da empresa ----------
CREATE UNIQUE INDEX IF NOT EXISTS whatsapp_messages_org_mensagem_key
  ON public.whatsapp_messages (org_id, wa_message_id);
-- O único antigo, só por `wa_message_id`, sai na migração seguinte. A função de recebimento
-- que está no ar ainda se apoia nele: sem ele, ela deixa de gravar mensagem.

-- No Instagram havia um segundo defeito: o índice era parcial, e `ON CONFLICT` sem o
-- mesmo WHERE não o reconhece. Toda mensagem recebida era recusada pelo banco.
CREATE UNIQUE INDEX IF NOT EXISTS instagram_messages_org_mensagem_key
  ON public.instagram_messages (org_id, ig_message_id);
DROP INDEX IF EXISTS public.instagram_messages_mid_key;

-- ---------- 6. E-mail: a equipe vê o que é do CRM ----------
-- Mensagem de caixa pessoal que ficou sem dono voltaria a aparecer para todos.
UPDATE public.emails e
   SET user_id = c.user_id
  FROM public.email_connections c
 WHERE e.user_id IS NULL
   AND c.scope_type = 'user'
   AND c.org_id = e.org_id
   AND (e.connection_id = c.id OR (e.connection_id IS NULL AND lower(e.synced_from) = lower(c.email_address)));

-- Vale também para quem administra: o que não é de contato, empresa nem negócio é da pessoa.
DROP POLICY IF EXISTS "emails_select" ON public.emails;
CREATE POLICY "emails_select" ON public.emails FOR SELECT
  USING (
    public.user_belongs_to_org(auth.uid(), org_id)
    AND (
      user_id = auth.uid()
      OR user_id IS NULL
      OR contact_id IS NOT NULL
      OR company_id IS NOT NULL
      OR deal_id IS NOT NULL
    )
  );
-- A caixa da empresa não é de ninguém em particular, e quem abria uma mensagem dela não
-- conseguia nem marcar como lida.
DROP POLICY IF EXISTS "emails_update" ON public.emails;
CREATE POLICY "emails_update" ON public.emails FOR UPDATE
  USING (
    public.user_belongs_to_org((SELECT auth.uid()), org_id)
    AND (user_id = (SELECT auth.uid()) OR user_id IS NULL OR public.is_org_admin((SELECT auth.uid()), org_id))
  );

COMMENT ON POLICY "emails_select" ON public.emails IS
  'A equipe lê o que está ligado a contato, empresa ou negócio e a caixa da empresa (sem dono). O resto da caixa pessoal é só de quem a conectou.';

-- Cadastrar alguém não pode puxar para a equipe mensagem da caixa de outra pessoa: só
-- entram as que quem cadastra já enxerga.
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
