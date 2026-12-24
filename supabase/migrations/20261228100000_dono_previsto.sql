-- Dono da plataforma antes de a conta existir: o e-mail fica guardado aqui e, quando a conta é criada e o
-- e-mail confirmado, ela entra em `plataforma_donos` sozinha. Vale uma vez: usou, a linha some.
-- O e-mail entra por SQL e nunca fica escrito no repositório, que é público.
CREATE TABLE IF NOT EXISTS public.plataforma_dono_previsto (
  email text PRIMARY KEY CHECK (email = lower(btrim(email)) AND email LIKE '%_@_%'),
  criado_em timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.plataforma_dono_previsto ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.plataforma_dono_previsto FROM anon, authenticated;
GRANT ALL ON public.plataforma_dono_previsto TO service_role;

CREATE OR REPLACE FUNCTION public.tg_dono_previsto() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  -- Só com o e-mail confirmado: sem isto, bastaria digitar o e-mail do dono no cadastro para mandar em tudo.
  IF NEW.email_confirmed_at IS NULL THEN RETURN NULL; END IF;
  -- Este gatilho roda no cadastro de todo mundo: um erro aqui nunca pode impedir alguém de criar conta.
  BEGIN
    DELETE FROM public.plataforma_dono_previsto WHERE email = lower(NEW.email);
    IF FOUND THEN
      INSERT INTO public.plataforma_donos (user_id) VALUES (NEW.id) ON CONFLICT DO NOTHING;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'dono previsto: %', SQLERRM;
  END;
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION public.tg_dono_previsto() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS on_auth_user_dono_previsto ON auth.users;
CREATE TRIGGER on_auth_user_dono_previsto
  AFTER INSERT OR UPDATE OF email_confirmed_at ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.tg_dono_previsto();
