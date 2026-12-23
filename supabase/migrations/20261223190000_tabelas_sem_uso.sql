-- Sobras da base antiga: nenhuma tela, função de borda ou função do banco lê estas tabelas.
-- As linhas que existiam em produção (papéis, regras de pontuação e um passo de cadastro) eram
-- valores de fábrica. Trava: com mais do que isso, não apaga nada.
DO $$
DECLARE
  t record;
  n bigint;
BEGIN
  FOR t IN SELECT * FROM (VALUES
      ('role_permissions', 24), ('lead_scoring_rules', 6), ('onboarding_progress', 1), ('lead_score_history', 0),
      ('notification_preferences', 0), ('meta_ads', 0), ('meta_adsets', 0), ('gmail_sync_log', 0)) AS v(nome, conferidas)
  LOOP
    IF to_regclass('public.' || t.nome) IS NOT NULL THEN
      EXECUTE format('SELECT count(*) FROM public.%I', t.nome) INTO n;
      IF n > t.conferidas THEN
        RAISE EXCEPTION 'A tabela % tem % linhas, e foram conferidas %. Nada foi apagado.', t.nome, n, t.conferidas;
      END IF;
    END IF;
  END LOOP;
END $$;

-- Sem CASCADE: se algo ainda depender de uma delas, o banco recusa.
DROP TABLE IF EXISTS public.lead_score_history;
DROP TABLE IF EXISTS public.lead_scoring_rules;
DROP TABLE IF EXISTS public.notification_preferences;
DROP TABLE IF EXISTS public.onboarding_progress;
DROP TABLE IF EXISTS public.role_permissions;
DROP TABLE IF EXISTS public.meta_ads;
DROP TABLE IF EXISTS public.meta_adsets;
DROP TABLE IF EXISTS public.gmail_sync_log;

NOTIFY pgrst, 'reload schema';
