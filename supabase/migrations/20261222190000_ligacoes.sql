-- Ligar pelo CRM: a conta de telefonia da empresa, cada ligação com gravação, transcrição e
-- resumo, e o áudio num bucket fechado. Pode rodar mais de uma vez.

-- ---------- 1. A conta da empresa ----------
CREATE TABLE IF NOT EXISTS public.telefonia_contas (
  org_id        uuid PRIMARY KEY REFERENCES public.organizations(id) ON DELETE CASCADE,
  provedor      text NOT NULL DEFAULT 'twilio' CHECK (provedor IN ('twilio')),
  ligada        boolean NOT NULL DEFAULT true,
  numero        text NOT NULL,
  conta         text NOT NULL,
  app           text NOT NULL,
  gravar        boolean NOT NULL DEFAULT true,
  avisar        boolean NOT NULL DEFAULT true,
  transcreve    boolean NOT NULL DEFAULT false,
  resume        boolean NOT NULL DEFAULT false,
  atualizada_em timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.telefonia_contas ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS telefonia_contas_equipe_le ON public.telefonia_contas;
CREATE POLICY telefonia_contas_equipe_le ON public.telefonia_contas FOR SELECT TO authenticated
  USING (public.user_belongs_to_org((SELECT auth.uid()), org_id));
REVOKE ALL ON public.telefonia_contas FROM anon, authenticated;
GRANT SELECT (org_id, provedor, ligada, numero, gravar, avisar, transcreve, resume) ON public.telefonia_contas TO authenticated;
GRANT ALL ON public.telefonia_contas TO service_role;

-- As chaves: RLS ligada e nenhuma política. Só função de borda lê.
CREATE TABLE IF NOT EXISTS public.telefonia_secrets (
  org_id         uuid PRIMARY KEY REFERENCES public.organizations(id) ON DELETE CASCADE,
  auth_token     text NOT NULL,
  api_key_sid    text NOT NULL,
  api_key_secret text NOT NULL,
  deepgram_key   text,
  anthropic_key  text
);
ALTER TABLE public.telefonia_secrets ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.telefonia_secrets FROM anon, authenticated;
GRANT ALL ON public.telefonia_secrets TO service_role;

-- ---------- 2. Cada ligação ----------
CREATE TABLE IF NOT EXISTS public.ligacoes (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id       uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id      uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  contact_id   uuid NOT NULL REFERENCES public.contacts(id) ON DELETE CASCADE,
  deal_id      uuid REFERENCES public.deals(id) ON DELETE SET NULL,
  activity_id  uuid UNIQUE REFERENCES public.activities(id) ON DELETE CASCADE,
  numero       text NOT NULL,
  chamada      text UNIQUE,
  estado       text NOT NULL DEFAULT 'chamando'
               CHECK (estado IN ('chamando', 'em_andamento', 'concluida', 'nao_atendida', 'ocupado', 'falhou')),
  duracao_s    integer,
  -- O que falta fazer com o áudio. 'pronta' = nada mais a fazer, mesmo sem transcrição.
  etapa        text NOT NULL DEFAULT 'pronta' CHECK (etapa IN ('pronta', 'gravando', 'transcrevendo', 'resumindo', 'falhou')),
  etapa_em     timestamptz NOT NULL DEFAULT now(),
  erro         text,
  gravacao     text,
  transcricao  jsonb,
  resumo       jsonb,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ligacoes_do_contato ON public.ligacoes (org_id, contact_id, created_at DESC);
CREATE INDEX IF NOT EXISTS ligacoes_do_negocio ON public.ligacoes (deal_id) WHERE deal_id IS NOT NULL;
ALTER TABLE public.ligacoes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS ligacoes_equipe_le ON public.ligacoes;
CREATE POLICY ligacoes_equipe_le ON public.ligacoes FOR SELECT TO authenticated
  USING (public.user_belongs_to_org((SELECT auth.uid()), org_id));
REVOKE ALL ON public.ligacoes FROM anon, authenticated;
GRANT SELECT ON public.ligacoes TO authenticated;
GRANT ALL ON public.ligacoes TO service_role;

DROP TRIGGER IF EXISTS vinculo_da_mesma_empresa ON public.ligacoes;
CREATE TRIGGER vinculo_da_mesma_empresa BEFORE INSERT OR UPDATE OF org_id, contact_id, deal_id ON public.ligacoes
  FOR EACH ROW EXECUTE FUNCTION public.vinculo_da_mesma_empresa();

-- ---------- 3. Terminou: vira histórico do contato e do negócio, uma vez só ----------
CREATE OR REPLACE FUNCTION public.encerrar_ligacao(_id uuid, _estado text, _duracao integer)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  _l public.ligacoes;
  _nome text;
  _atividade uuid;
BEGIN
  -- O provedor repete o aviso quando a resposta demora: só o primeiro muda a linha.
  UPDATE public.ligacoes
     SET estado = _estado, duracao_s = _duracao,
         etapa = CASE WHEN _estado = 'concluida' THEN etapa ELSE 'pronta' END
   WHERE id = _id AND activity_id IS NULL AND estado IN ('chamando', 'em_andamento')
  RETURNING * INTO _l;
  IF NOT FOUND THEN RETURN NULL; END IF;

  SELECT nullif(trim(concat_ws(' ', first_name, last_name)), '') INTO _nome FROM public.contacts WHERE id = _l.contact_id;
  INSERT INTO public.activities (org_id, user_id, contact_id, deal_id, type, title, completed_at, automacao)
  VALUES (_l.org_id, _l.user_id, _l.contact_id, _l.deal_id, 'call',
          CASE _estado
            WHEN 'concluida' THEN 'Ligação com ' || coalesce(_nome, 'o contato')
            WHEN 'ocupado' THEN 'Ligação: deu ocupado'
            WHEN 'falhou' THEN 'Ligação não completada'
            ELSE 'Ligação não atendida' END,
          now(), CASE WHEN _estado = 'concluida' THEN 'ligacao' ELSE 'ligacao_sem_resposta' END)
  RETURNING id INTO _atividade;
  UPDATE public.ligacoes SET activity_id = _atividade WHERE id = _id;
  RETURN _atividade;
END;
$$;
REVOKE ALL ON FUNCTION public.encerrar_ligacao(uuid, text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.encerrar_ligacao(uuid, text, integer) TO service_role;

-- Chamar e ninguém atender não é falar com a pessoa: o lead continua lead, com a tag e a
-- tarefa de primeiro contato de pé.
CREATE OR REPLACE FUNCTION public.tg_atividade_contatou()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  -- 'note' e 'task' não são abordagem: anotar algo sobre alguém não é falar com
  -- essa pessoa. Mesma lista de tipos que sdr_metrics usa.
  IF NEW.contact_id IS NOT NULL
     AND NEW.type IN ('call', 'email', 'meeting')
     AND NEW.completed_at IS NOT NULL
     AND NEW.automacao IS DISTINCT FROM 'ligacao_sem_resposta' THEN
    PERFORM public.promover_lead_para_contatado(NEW.contact_id);
  END IF;
  RETURN NULL; -- AFTER trigger: o retorno é ignorado
END;
$$;
REVOKE ALL ON FUNCTION public.tg_atividade_contatou() FROM PUBLIC, anon, authenticated;

-- ---------- 4. O áudio ----------
INSERT INTO storage.buckets (id, name, public) VALUES ('ligacoes', 'ligacoes', false)
ON CONFLICT (id) DO UPDATE SET public = false;
DROP POLICY IF EXISTS ligacoes_audio_equipe_ouve ON storage.objects;
CREATE POLICY ligacoes_audio_equipe_ouve ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'ligacoes' AND public.user_belongs_to_org((SELECT auth.uid()), ((storage.foldername(name))[1])::uuid));

-- Excluir a atividade ou o contato exclui a ligação, e o arquivo de áudio vai junto. O banco
-- não apaga arquivo do Storage: anota aqui, e a função de borda apaga.
CREATE TABLE IF NOT EXISTS public.gravacoes_a_apagar (
  caminho text PRIMARY KEY,
  desde   timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.gravacoes_a_apagar ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.gravacoes_a_apagar FROM anon, authenticated;
GRANT ALL ON public.gravacoes_a_apagar TO service_role;

CREATE OR REPLACE FUNCTION public.tg_apagar_gravacao()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  INSERT INTO public.gravacoes_a_apagar (caminho) VALUES (OLD.gravacao) ON CONFLICT DO NOTHING;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.tg_apagar_gravacao() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS apagar_gravacao ON public.ligacoes;
CREATE TRIGGER apagar_gravacao AFTER DELETE ON public.ligacoes
  FOR EACH ROW WHEN (OLD.gravacao IS NOT NULL) EXECUTE FUNCTION public.tg_apagar_gravacao();
