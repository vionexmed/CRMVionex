-- Acessos da Plataforma: quem, além do primeiro dono, pode abrir a área da IA BRAZIL.
--
-- Antes só havia um caminho, por SQL: um e-mail entrava em `plataforma_dono_previsto` na mão. Agora o
-- próprio dono dá e tira acesso pela tela, sem tocar no banco. Nada muda na regra de fundo: quem não é
-- dono recebe "Só o dono da plataforma pode fazer isso." (42501) em toda função daqui.
--
-- Duas tabelas guardam o acesso, e é de propósito: `plataforma_donos` é quem já tem conta (a chave é o
-- usuário), e `plataforma_dono_previsto` é o e-mail convidado antes de a conta existir -- o gatilho
-- `tg_dono_previsto` move de uma para a outra quando a pessoa confirma o e-mail. Dar acesso escreve na
-- tabela certa pelo estado da conta; a tela mostra as duas como uma lista só.

-- Quem deu o acesso, para a lista mostrar e para o rastro não se perder.
ALTER TABLE public.plataforma_donos ADD COLUMN IF NOT EXISTS criado_por uuid REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.plataforma_dono_previsto ADD COLUMN IF NOT EXISTS criado_por uuid REFERENCES auth.users(id) ON DELETE SET NULL;

-- A lista da tela: cada pessoa com acesso, já com conta ou ainda convidada.
-- `sou_eu` existe para a tela não deixar ninguém remover o próprio acesso por engano.
CREATE OR REPLACE FUNCTION public.plataforma_acessos()
RETURNS TABLE (email text, nome text, tem_conta boolean, desde timestamptz, sou_eu boolean, convidou text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.exigir_dono_da_plataforma();
  RETURN QUERY
    SELECT lower(u.email), p.name, true, d.criado_em, d.user_id = auth.uid(), c.email
      FROM public.plataforma_donos d
      JOIN auth.users u ON u.id = d.user_id
      LEFT JOIN public.profiles p ON p.id = d.user_id
      LEFT JOIN auth.users c ON c.id = d.criado_por
    UNION ALL
    SELECT pr.email, NULL, false, pr.criado_em, false, c.email
      FROM public.plataforma_dono_previsto pr
      LEFT JOIN auth.users c ON c.id = pr.criado_por
    ORDER BY 3 DESC, 4;
END;
$$;

-- Dar acesso a um e-mail. Se a conta já existe e o e-mail está confirmado, vira dono na hora; se não,
-- fica guardado e vira dono sozinho quando a pessoa criar a conta e confirmar o e-mail -- nunca antes,
-- senão bastaria digitar o e-mail de alguém no cadastro para herdar o acesso.
CREATE OR REPLACE FUNCTION public.plataforma_dar_acesso(_email text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_email text := lower(btrim(coalesce(_email, '')));
  v_user  uuid;
BEGIN
  PERFORM public.exigir_dono_da_plataforma();
  IF v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' THEN
    RAISE EXCEPTION 'Digite um e-mail válido.' USING ERRCODE = '22023';
  END IF;

  SELECT id INTO v_user FROM auth.users WHERE lower(email) = v_email AND email_confirmed_at IS NOT NULL ORDER BY email_confirmed_at LIMIT 1;

  IF v_user IS NOT NULL THEN
    IF EXISTS (SELECT 1 FROM public.plataforma_donos WHERE user_id = v_user) THEN
      RETURN jsonb_build_object('estado', 'ja_tinha');
    END IF;
    INSERT INTO public.plataforma_donos (user_id, criado_por) VALUES (v_user, auth.uid());
    DELETE FROM public.plataforma_dono_previsto WHERE email = v_email;
    RETURN jsonb_build_object('estado', 'agora', 'email', v_email);
  END IF;

  INSERT INTO public.plataforma_dono_previsto (email, criado_por) VALUES (v_email, auth.uid())
    ON CONFLICT (email) DO NOTHING;
  RETURN jsonb_build_object('estado', 'convidado', 'email', v_email);
END;
$$;

-- Tirar o acesso de um e-mail. Duas travas: não dá para remover a si mesmo (some o próprio acesso no
-- meio do caminho), nem o último dono com conta (a Plataforma ficaria sem ninguém que a abra).
CREATE OR REPLACE FUNCTION public.plataforma_tirar_acesso(_email text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_email text := lower(btrim(coalesce(_email, '')));
  v_user  uuid;
BEGIN
  PERFORM public.exigir_dono_da_plataforma();

  SELECT u.id INTO v_user FROM public.plataforma_donos d JOIN auth.users u ON u.id = d.user_id WHERE lower(u.email) = v_email;

  IF v_user IS NOT NULL THEN
    IF v_user = auth.uid() THEN
      RAISE EXCEPTION 'Você não pode remover o próprio acesso.' USING ERRCODE = '42501';
    END IF;
    IF (SELECT count(*) FROM public.plataforma_donos) <= 1 THEN
      RAISE EXCEPTION 'Precisa sobrar pelo menos um dono.' USING ERRCODE = '42501';
    END IF;
    DELETE FROM public.plataforma_donos WHERE user_id = v_user;
  END IF;

  DELETE FROM public.plataforma_dono_previsto WHERE email = v_email;
  RETURN jsonb_build_object('estado', 'removido', 'email', v_email);
END;
$$;

REVOKE ALL ON FUNCTION public.plataforma_acessos() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.plataforma_dar_acesso(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.plataforma_tirar_acesso(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.plataforma_acessos(), public.plataforma_dar_acesso(text), public.plataforma_tirar_acesso(text) TO authenticated;
