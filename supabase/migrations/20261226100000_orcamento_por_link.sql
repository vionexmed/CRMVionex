-- Orçamento por link: itens que o cliente escolhe, dúvidas na própria página, aceite com
-- comprovante e pagamento depois de aprovar.

-- ---------- 1. O que o orçamento passa a guardar ----------
ALTER TABLE public.orcamentos
  -- A abertura que o cliente lê antes dos itens.
  ADD COLUMN IF NOT EXISTS mensagem         text CHECK (length(mensagem) <= 2000),
  -- Sobe a cada edição: aprovar uma versão que já mudou é recusado.
  ADD COLUMN IF NOT EXISTS revisao          integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS pedir_assinatura boolean NOT NULL DEFAULT false,
  -- {"pix": true, "entrada": 50, "link": "https://…"}
  ADD COLUMN IF NOT EXISTS pagamento        jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(pagamento) = 'object'),
  -- O comprovante da resposta dada no link. Só o servidor escreve.
  ADD COLUMN IF NOT EXISTS resposta         jsonb,
  -- Desde quando há dúvida do cliente sem resposta.
  ADD COLUMN IF NOT EXISTS pergunta_em      timestamptz;

ALTER TABLE public.orcamento_itens
  -- 'alternativa' é "escolha uma": as alternativas de um orçamento formam um grupo só.
  ADD COLUMN IF NOT EXISTS tipo      text NOT NULL DEFAULT 'incluido' CHECK (tipo IN ('incluido', 'opcional', 'alternativa')),
  -- Só o que está escolhido entra na soma, em qualquer conta do CRM.
  ADD COLUMN IF NOT EXISTS escolhido boolean NOT NULL DEFAULT true;

ALTER TABLE public.orcamento_modelos
  ADD COLUMN IF NOT EXISTS mensagem         text CHECK (length(mensagem) <= 2000),
  ADD COLUMN IF NOT EXISTS pedir_assinatura boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS pagamento        jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(pagamento) = 'object');

-- ---------- 2. O que aconteceu com ele, e a conversa ----------
CREATE TABLE IF NOT EXISTS public.orcamento_eventos (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id       uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  orcamento_id uuid NOT NULL REFERENCES public.orcamentos(id) ON DELETE CASCADE,
  tipo         text NOT NULL CHECK (tipo IN ('mensagem', 'visto', 'aprovado', 'recusado', 'pagamento', 'atualizado', 'renovar')),
  autor        text NOT NULL CHECK (autor IN ('cliente', 'equipe')),
  nome         text CHECK (length(nome) <= 120),
  texto        text CHECK (length(texto) <= 2000),
  user_id      uuid,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS orcamento_eventos_do_orcamento ON public.orcamento_eventos (orcamento_id, created_at);
CREATE INDEX IF NOT EXISTS orcamento_eventos_da_empresa ON public.orcamento_eventos (org_id, created_at DESC) WHERE autor = 'cliente';

ALTER TABLE public.orcamento_eventos ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS orcamento_eventos_leitura ON public.orcamento_eventos;
CREATE POLICY orcamento_eventos_leitura ON public.orcamento_eventos FOR SELECT TO authenticated
  USING (org_id = (SELECT public.minha_empresa()));
-- A equipe responde como ela mesma: nada aqui se escreve no nome do cliente.
DROP POLICY IF EXISTS orcamento_eventos_resposta ON public.orcamento_eventos;
CREATE POLICY orcamento_eventos_resposta ON public.orcamento_eventos FOR INSERT TO authenticated
  WITH CHECK (org_id = (SELECT public.minha_empresa()) AND autor = 'equipe' AND tipo IN ('mensagem', 'atualizado')
    AND user_id = (SELECT auth.uid())
    AND EXISTS (SELECT 1 FROM public.orcamentos o WHERE o.id = orcamento_id AND o.org_id = orcamento_eventos.org_id));
REVOKE ALL ON public.orcamento_eventos FROM anon, authenticated;
GRANT SELECT ON public.orcamento_eventos TO authenticated;
GRANT INSERT (org_id, orcamento_id, tipo, autor, nome, texto, user_id) ON public.orcamento_eventos TO authenticated;
GRANT ALL ON public.orcamento_eventos TO service_role;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime')
     AND NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'orcamento_eventos') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.orcamento_eventos;
  END IF;
END $$;

-- Dúvida do cliente abre; resposta da equipe fecha.
CREATE OR REPLACE FUNCTION public.tg_orcamento_pergunta()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.orcamentos
     SET pergunta_em = CASE WHEN NEW.autor = 'cliente' THEN coalesce(pergunta_em, NEW.created_at) END
   WHERE id = NEW.orcamento_id AND org_id = NEW.org_id;
  RETURN NULL;
END;
$$;
DROP TRIGGER IF EXISTS orcamento_pergunta ON public.orcamento_eventos;
CREATE TRIGGER orcamento_pergunta AFTER INSERT ON public.orcamento_eventos
  FOR EACH ROW WHEN (NEW.tipo IN ('mensagem', 'renovar')) EXECUTE FUNCTION public.tg_orcamento_pergunta();

-- ---------- 3. A resposta do cliente não se mexe por fora ----------
-- `current_user` é 'authenticated' quando quem escreve é uma pessoa logada. O servidor e as
-- chaves estrangeiras (excluir o orçamento, excluir um produto) escrevem como outro papel.
CREATE OR REPLACE FUNCTION public.tg_orcamento_resposta_do_cliente()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.resposta := NULL;
    RETURN NEW;
  END IF;
  NEW.resposta := OLD.resposta;
  IF OLD.resposta IS NOT NULL AND (NEW.status, NEW.decidido_em, NEW.decidido_por, NEW.motivo_recusa, NEW.desconto, NEW.moeda, NEW.condicoes, NEW.pagamento)
     IS DISTINCT FROM (OLD.status, OLD.decidido_em, OLD.decidido_por, OLD.motivo_recusa, OLD.desconto, OLD.moeda, OLD.condicoes, OLD.pagamento) THEN
    RAISE EXCEPTION 'Esta resposta foi dada pelo cliente.' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS orcamento_resposta_do_cliente ON public.orcamentos;
CREATE TRIGGER orcamento_resposta_do_cliente BEFORE INSERT OR UPDATE ON public.orcamentos
  FOR EACH ROW EXECUTE FUNCTION public.tg_orcamento_resposta_do_cliente();

CREATE OR REPLACE FUNCTION public.tg_orcamento_itens_respondidos()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE _orc uuid := CASE WHEN TG_OP = 'DELETE' THEN OLD.orcamento_id ELSE NEW.orcamento_id END;
BEGIN
  IF current_user IN ('authenticated', 'anon')
     AND EXISTS (SELECT 1 FROM public.orcamentos o WHERE o.id IN (_orc, CASE WHEN TG_OP = 'UPDATE' THEN OLD.orcamento_id END) AND o.decidido_em IS NOT NULL) THEN
    RAISE EXCEPTION 'O orçamento já foi respondido. Duplique para mudar os itens.' USING ERRCODE = 'P0001';
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END;
$$;
DROP TRIGGER IF EXISTS orcamento_itens_respondidos ON public.orcamento_itens;
CREATE TRIGGER orcamento_itens_respondidos BEFORE INSERT OR UPDATE OR DELETE ON public.orcamento_itens
  FOR EACH ROW EXECUTE FUNCTION public.tg_orcamento_itens_respondidos();

-- ---------- 4. Editar de uma vez só ----------
-- Dados e itens na mesma transação, com a sessão de quem edita: a RLS responde.
CREATE OR REPLACE FUNCTION public.editar_orcamento(_id uuid, _revisao integer, _dados jsonb, _itens jsonb)
RETURNS integer LANGUAGE plpgsql SET search_path = public AS $$
DECLARE _o public.orcamentos; _n public.orcamentos;
BEGIN
  SELECT * INTO _o FROM public.orcamentos WHERE id = _id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Este orçamento não existe mais.'; END IF;
  IF _o.decidido_em IS NOT NULL THEN RAISE EXCEPTION 'O orçamento já foi respondido.'; END IF;
  IF _o.revisao <> _revisao THEN RAISE EXCEPTION 'Alguém da equipe mudou este orçamento agora há pouco. Feche e abra de novo para ver como ficou.'; END IF;
  IF jsonb_typeof(_itens) IS DISTINCT FROM 'array' OR jsonb_array_length(_itens) = 0 THEN RAISE EXCEPTION 'Acrescente ao menos um item.'; END IF;

  _n := jsonb_populate_record(_o, _dados);
  UPDATE public.orcamentos SET
    contact_id = _n.contact_id, company_id = _n.company_id, deal_id = _n.deal_id, titulo = _n.titulo, valido_ate = _n.valido_ate,
    desconto = _n.desconto, moeda = _n.moeda, observacoes = _n.observacoes, condicoes = _n.condicoes, mensagem = _n.mensagem,
    pedir_assinatura = _n.pedir_assinatura, pagamento = _n.pagamento, revisao = _o.revisao + 1, updated_at = now()
  WHERE id = _id;

  DELETE FROM public.orcamento_itens WHERE orcamento_id = _id;
  INSERT INTO public.orcamento_itens (orcamento_id, produto_id, nome, descricao, unidade, preco_unit, quantidade, desconto, tipo, escolhido, ordem)
  SELECT _id, i.produto_id, i.nome, i.descricao, coalesce(i.unidade, 'un'), i.preco_unit, i.quantidade, coalesce(i.desconto, 0),
         coalesce(i.tipo, 'incluido'), coalesce(i.escolhido, true), (row_number() OVER ())::integer - 1
    FROM jsonb_to_recordset(_itens) AS i(produto_id uuid, nome text, descricao text, unidade text, preco_unit numeric, quantidade numeric, desconto numeric, tipo text, escolhido boolean);

  IF _o.enviado_em IS NOT NULL THEN
    INSERT INTO public.orcamento_eventos (org_id, orcamento_id, tipo, autor, user_id) VALUES (_o.org_id, _id, 'atualizado', 'equipe', auth.uid());
  END IF;
  RETURN _o.revisao + 1;
END;
$$;

-- ---------- 5. A resposta do cliente, de uma vez só ----------
-- Só o servidor chama. Devolve 'ok', 'respondido' ou 'mudou'.
CREATE OR REPLACE FUNCTION public.responder_orcamento(_id uuid, _revisao integer, _decisao text, _nome text, _motivo text, _escolhidos uuid[], _resposta jsonb)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _o public.orcamentos;
BEGIN
  IF _decisao NOT IN ('aprovado', 'recusado') THEN RAISE EXCEPTION 'Decisão inválida'; END IF;
  SELECT * INTO _o FROM public.orcamentos WHERE id = _id FOR UPDATE;
  IF NOT FOUND OR _o.decidido_em IS NOT NULL THEN RETURN 'respondido'; END IF;
  IF _o.revisao <> _revisao THEN RETURN 'mudou'; END IF;

  -- Antes da decisão: quem reage a ela (automação, métrica) já encontra os itens certos.
  IF _decisao = 'aprovado' THEN
    UPDATE public.orcamento_itens SET escolhido = (id = ANY (_escolhidos)) WHERE orcamento_id = _id AND tipo <> 'incluido';
  END IF;
  UPDATE public.orcamentos
     SET status = _decisao, decidido_em = now(), decidido_por = _nome, motivo_recusa = _motivo, resposta = _resposta, updated_at = now()
   WHERE id = _id;
  INSERT INTO public.orcamento_eventos (org_id, orcamento_id, tipo, autor, nome, texto) VALUES (_o.org_id, _id, _decisao, 'cliente', _nome, _motivo);
  RETURN 'ok';
END;
$$;

-- ---------- 6. Automação: orçamento aprovado ganha o negócio ----------
ALTER TABLE public.automacoes_prontas DROP CONSTRAINT IF EXISTS automacoes_prontas_chave_check;
ALTER TABLE public.automacoes_prontas ADD CONSTRAINT automacoes_prontas_chave_check
  CHECK (chave IN ('lead_novo', 'negocio_parado', 'negocio_ganho', 'orcamento_aprovado'));

CREATE OR REPLACE FUNCTION public.tg_automacao_orcamento_aprovado()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _a jsonb; _total numeric; _n integer;
BEGIN
  SELECT ajustes INTO _a FROM public.automacoes_prontas WHERE org_id = NEW.org_id AND chave = 'orcamento_aprovado' AND ligada;
  IF _a IS NULL THEN RETURN NULL; END IF;
  BEGIN
    SELECT greatest(0, coalesce(sum(greatest(0, i.preco_unit * i.quantidade - i.desconto)), 0) - NEW.desconto) INTO _total
      FROM public.orcamento_itens i WHERE i.orcamento_id = NEW.id AND i.escolhido;
    UPDATE public.deals d
       SET status = 'won',
           value = CASE WHEN _a ->> 'usar_total' IS DISTINCT FROM 'false' AND coalesce(d.currency, 'BRL') = NEW.moeda THEN _total ELSE d.value END
     WHERE d.id = NEW.deal_id AND d.org_id = NEW.org_id AND coalesce(d.status, 'open') = 'open';
    GET DIAGNOSTICS _n = ROW_COUNT;
    IF _n > 0 THEN PERFORM public.anotar_automacao(NEW.org_id, 'orcamento_aprovado'); END IF;
  EXCEPTION WHEN OTHERS THEN
    PERFORM public.anotar_automacao(NEW.org_id, 'orcamento_aprovado', SQLERRM);
  END;
  RETURN NULL;
END;
$$;
DROP TRIGGER IF EXISTS pronta_orcamento_aprovado ON public.orcamentos;
CREATE TRIGGER pronta_orcamento_aprovado AFTER UPDATE OF status ON public.orcamentos
  FOR EACH ROW WHEN (NEW.status = 'aprovado' AND OLD.status IS DISTINCT FROM 'aprovado' AND NEW.deal_id IS NOT NULL)
  EXECUTE FUNCTION public.tg_automacao_orcamento_aprovado();

-- ---------- 7. Opcional que o cliente não quis não é venda ----------
DO $$
DECLARE _def text := pg_get_functiondef('public.produtos_metricas(uuid, timestamptz)'::regprocedure);
BEGIN
  IF _def NOT LIKE '%i.escolhido%' THEN
    _def := replace(_def, 'AND i.produto_id IS NOT NULL', 'AND i.produto_id IS NOT NULL AND i.escolhido');
    IF _def NOT LIKE '%i.escolhido%' THEN RAISE EXCEPTION 'produtos_metricas mudou de forma: confira o filtro de itens escolhidos'; END IF;
    EXECUTE _def;
  END IF;
END $$;

-- ---------- 8. Quem pode chamar ----------
REVOKE ALL ON FUNCTION public.tg_orcamento_pergunta() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.tg_automacao_orcamento_aprovado() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.editar_orcamento(uuid, integer, jsonb, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.editar_orcamento(uuid, integer, jsonb, jsonb) TO authenticated;
REVOKE ALL ON FUNCTION public.responder_orcamento(uuid, integer, text, text, text, uuid[], jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.responder_orcamento(uuid, integer, text, text, text, uuid[], jsonb) TO service_role;
