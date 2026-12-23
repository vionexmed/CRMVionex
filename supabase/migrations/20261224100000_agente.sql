-- ============================================================================
-- AGENTE DE IA
--
-- A pessoa pergunta, ele lê o CRM com a sessão DELA (RLS) e propõe o que fazer. Só o servidor
-- escreve mensagem: ninguém forja uma proposta que o agente não fez. Cada um vê só as próprias conversas.
-- ============================================================================
ALTER TABLE public.ia_da_empresa
  -- Separado do `limite_mensal` das sugestões: uma pergunta ao agente custa bem mais.
  ADD COLUMN IF NOT EXISTS limite_agente integer NOT NULL DEFAULT 300 CHECK (limite_agente >= 0),
  -- A chave do administrador: quem pode mandar o agente alterar dados. Perguntar, todos podem.
  ADD COLUMN IF NOT EXISTS agente_altera text NOT NULL DEFAULT 'todos' CHECK (agente_altera IN ('todos', 'administradores', 'ninguem'));
ALTER TABLE public.ia_uso ADD COLUMN IF NOT EXISTS agente integer NOT NULL DEFAULT 0 CHECK (agente >= 0);

CREATE TABLE IF NOT EXISTS public.agente_conversas (
  id            uuid PRIMARY KEY,
  org_id        uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id       uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  titulo        text NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  atualizada_em timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS agente_conversas_da_pessoa ON public.agente_conversas (user_id, org_id, atualizada_em DESC);

CREATE TABLE IF NOT EXISTS public.agente_mensagens (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversa_id uuid NOT NULL REFERENCES public.agente_conversas(id) ON DELETE CASCADE,
  quem        text NOT NULL CHECK (quem IN ('pessoa', 'agente')),
  texto       text NOT NULL DEFAULT '',
  -- O que ele propôs, com os botões. `acao_estado` só muda por `decidir_acao_do_agente`.
  acao        jsonb,
  acao_estado text CHECK (acao_estado IN ('aguardando', 'feita', 'cancelada')),
  created_at  timestamptz NOT NULL DEFAULT now(),
  CHECK ((acao IS NULL) = (acao_estado IS NULL))
);
CREATE INDEX IF NOT EXISTS agente_mensagens_da_conversa ON public.agente_mensagens (conversa_id, created_at);

ALTER TABLE public.agente_conversas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agente_mensagens ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS agente_conversas_leitura ON public.agente_conversas;
CREATE POLICY agente_conversas_leitura ON public.agente_conversas FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) AND org_id = (SELECT public.minha_empresa()));
DROP POLICY IF EXISTS agente_conversas_exclusao ON public.agente_conversas;
CREATE POLICY agente_conversas_exclusao ON public.agente_conversas FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()) AND org_id = (SELECT public.minha_empresa()));
DROP POLICY IF EXISTS agente_mensagens_leitura ON public.agente_mensagens;
CREATE POLICY agente_mensagens_leitura ON public.agente_mensagens FOR SELECT TO authenticated
  USING (conversa_id IN (SELECT c.id FROM public.agente_conversas c WHERE c.user_id = (SELECT auth.uid()) AND c.org_id = (SELECT public.minha_empresa())));
REVOKE ALL ON public.agente_conversas, public.agente_mensagens FROM anon, authenticated;
GRANT SELECT, DELETE ON public.agente_conversas TO authenticated;
GRANT SELECT ON public.agente_mensagens TO authenticated;
GRANT ALL ON public.agente_conversas, public.agente_mensagens TO service_role;

-- Como `reservar_ia`: reserva antes e numa instrução só.
CREATE OR REPLACE FUNCTION public.reservar_agente(_org uuid) RETURNS boolean
LANGUAGE sql SET search_path = public AS $$
  WITH r AS (
    INSERT INTO public.ia_uso AS u (org_id, mes, agente)
    SELECT i.org_id, date_trunc('month', now() AT TIME ZONE 'America/Sao_Paulo')::date, 1
      FROM public.ia_da_empresa i WHERE i.org_id = _org AND i.ligada AND i.limite_agente > 0
    ON CONFLICT (org_id, mes) DO UPDATE SET agente = u.agente + 1
     WHERE u.agente < (SELECT i.limite_agente FROM public.ia_da_empresa i WHERE i.org_id = _org)
    RETURNING 1)
  SELECT EXISTS (SELECT 1 FROM r);
$$;
CREATE OR REPLACE FUNCTION public.devolver_agente(_org uuid) RETURNS void
LANGUAGE sql SET search_path = public AS $$
  UPDATE public.ia_uso SET agente = agente - 1
   WHERE org_id = _org AND mes = date_trunc('month', now() AT TIME ZONE 'America/Sao_Paulo')::date AND agente > 0;
$$;
REVOKE ALL ON FUNCTION public.reservar_agente(uuid), public.devolver_agente(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reservar_agente(uuid), public.devolver_agente(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.definir_quem_altera_pelo_agente(_quem text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _org uuid := public.empresa_que_administro();
BEGIN
  IF _org IS NULL THEN RAISE EXCEPTION 'Só quem administra a empresa muda isto.'; END IF;
  UPDATE public.ia_da_empresa SET agente_altera = _quem WHERE org_id = _org;
  IF NOT FOUND THEN RAISE EXCEPTION 'A IA não faz parte do plano da sua empresa.'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.definir_quem_altera_pelo_agente(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.definir_quem_altera_pelo_agente(text) TO authenticated;

-- O clique no cartão. Verdadeiro só para QUEM virou o estado: dois cliques não fazem duas vezes. De
-- 'feita' para 'aguardando' é a tela devolvendo o cartão quando a gravação falhou.
CREATE OR REPLACE FUNCTION public.decidir_acao_do_agente(_mensagem uuid, _estado text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _org uuid := public.minha_empresa(); _tipo text; _altera text;
BEGIN
  SELECT m.acao->>'tipo' INTO _tipo FROM public.agente_mensagens m JOIN public.agente_conversas c ON c.id = m.conversa_id
   WHERE m.id = _mensagem AND c.user_id = auth.uid() AND c.org_id = _org;
  IF _tipo IS NULL THEN RETURN false; END IF;
  -- Preencher uma mensagem para a pessoa enviar não altera nada.
  IF _estado = 'feita' AND _tipo <> 'mensagem' THEN
    SELECT i.agente_altera INTO _altera FROM public.ia_da_empresa i WHERE i.org_id = _org AND i.ligada;
    IF NOT coalesce(_altera = 'todos' OR (_altera = 'administradores' AND public.empresa_que_administro() = _org), false) THEN
      RAISE EXCEPTION 'A administração da empresa não deixa você alterar dados pelo agente.';
    END IF;
  END IF;
  UPDATE public.agente_mensagens SET acao_estado = _estado
   WHERE id = _mensagem AND acao_estado = CASE _estado WHEN 'aguardando' THEN 'feita' ELSE 'aguardando' END;
  RETURN FOUND;
END $$;
REVOKE ALL ON FUNCTION public.decidir_acao_do_agente(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.decidir_acao_do_agente(uuid, text) TO authenticated;
