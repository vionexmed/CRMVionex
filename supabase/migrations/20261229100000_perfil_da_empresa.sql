-- O nome da empresa escrito em Criar conta já batiza a empresa, e o que ela contou de si nas
-- boas-vindas (`organizations.settings.perfil`) aparece para o dono da plataforma.
-- Pode rodar mais de uma vez.

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_org_id uuid;
  v_user_name text;
  v_invited_org uuid;
  v_invited_role app_role;
  v_slug text;
  -- Vem do navegador: vira uma linha só, curta. Vazio é como se não viesse.
  v_empresa text := NULLIF(left(btrim(regexp_replace(NEW.raw_user_meta_data->>'empresa', '\s+', ' ', 'g')), 120), '');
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
  VALUES (COALESCE(v_empresa, 'Minha Empresa'), v_slug, '{"timezone":"America/Sao_Paulo","currency":"BRL"}'::jsonb)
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

REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.plataforma_empresa(_org uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE _desde timestamptz := now() - interval '30 days';
BEGIN
  PERFORM public.exigir_dono_da_plataforma();
  RETURN jsonb_build_object(
    'perfil', (SELECT o.settings -> 'perfil' FROM public.organizations o WHERE o.id = _org),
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

REVOKE ALL ON FUNCTION public.plataforma_empresa(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.plataforma_empresa(uuid) TO authenticated;
