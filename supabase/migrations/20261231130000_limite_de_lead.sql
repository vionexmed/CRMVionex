-- Limite de taxa por chave no formulário público de captação de lead.
--
-- A chave de `formulario` fica à vista no site da empresa (como o pixel do Meta),
-- então qualquer um pode chamar lead-capture com ela. O pentest de 24/12 mostrou
-- 40 chamadas seguidas aceitas sem freio: dava para inundar o CRM de uma empresa
-- com contatos falsos. Aqui cada chave tem uma janela fixa de 1 minuto; passou do
-- teto, a função de borda devolve 429 e não grava. Não é isolamento entre
-- empresas (a chave já é de uma empresa só), é freio de abuso de volume.

ALTER TABLE public.api_keys
  ADD COLUMN IF NOT EXISTS rl_janela_inicio timestamptz,
  ADD COLUMN IF NOT EXISTS rl_contagem integer NOT NULL DEFAULT 0;

-- Conta +1 na janela atual e diz se ainda está dentro do teto, de forma atômica:
-- as duas colunas no SET enxergam o valor ANTIGO da linha, então a virada da
-- janela e a contagem são consistentes mesmo com chamadas concorrentes.
CREATE OR REPLACE FUNCTION public.consumir_limite_chave(
  _key_id uuid, _limite integer DEFAULT 30, _janela interval DEFAULT '1 minute'
) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_ok boolean;
BEGIN
  UPDATE public.api_keys SET
    rl_janela_inicio = CASE WHEN rl_janela_inicio IS NULL OR now() - rl_janela_inicio >= _janela
                            THEN now() ELSE rl_janela_inicio END,
    rl_contagem      = CASE WHEN rl_janela_inicio IS NULL OR now() - rl_janela_inicio >= _janela
                            THEN 1    ELSE rl_contagem + 1 END
  WHERE id = _key_id AND is_active = true
  RETURNING rl_contagem <= _limite INTO v_ok;
  RETURN COALESCE(v_ok, false);
END $$;

-- Função SECURITY DEFINER passa por cima da RLS: nasce fechada para quem não é a
-- service_role (padrão cobrado por isolamento-entre-empresas.test.ts).
REVOKE ALL ON FUNCTION public.consumir_limite_chave(uuid, integer, interval) FROM PUBLIC, anon, authenticated;
