-- O motor das métricas, conferido número a número contra um banco real
--
-- Card, gráfico, lista e desempenho por pessoa foram rodados sobre os mesmos
-- dados e NÃO batiam. O que esta migração corrige:
--
--   1. VENDA CONTAVA NO MÊS DA PREVISÃO. `close_date` é o campo "Previsão de
--      fechamento", e nada o atualizava quando o negócio era ganho: ganho hoje
--      com previsão para janeiro era venda de janeiro, e ganho sem previsão não
--      era venda nunca. Agora fechar o negócio grava o dia em que ele fechou.
--   2. OPORTUNIDADE CONTAVA PELA CRIAÇÃO do negócio. Lead de novembro que avança
--      em dezembro mudava o número de novembro, já fechado. `oportunidade_em`
--      guarda quando o negócio saiu da etapa de entrada.
--   3. O DIA DO GRÁFICO ERA O DIA UTC: tudo que acontecia depois das 21h aparecia
--      no dia seguinte, e a soma das barras divergia do card.
--   4. O GRÁFICO POR PESSOA omitia o que não tem responsável na equipe de hoje, e
--      somava menos que o card.
--   5. A LISTA parava em 200 linhas enquanto a tela pedia 1000, e o "R$" das
--      oportunidades saía parcial sem avisar.
--   6. O FUNIL começava em "Recebidos" sem os descartados -- menos gente que o
--      card "Leads recebidos" do mesmo período.
--   7. ENVIO QUE FALHOU tirava o lead da fila de "aguardando atendimento".
--   8. NEGÓCIO PARADO ignorava a conclusão de uma atividade antiga.
--
-- As quatro funções do painel viajam juntas porque contam a mesma coisa: ver
-- "Métricas do painel" no CLAUDE.md. `CREATE OR REPLACE`: as colunas de retorno
-- não mudam.

-- ---------- 1 e 2. As datas da conclusão ----------

ALTER TABLE public.deals ADD COLUMN IF NOT EXISTS oportunidade_em timestamptz;

COMMENT ON COLUMN public.deals.oportunidade_em IS
  'Quando o negócio saiu da etapa de entrada pela primeira vez. Mantido pelo gatilho deals_marca_conclusao.';
COMMENT ON COLUMN public.deals.close_date IS
  'Em aberto: previsão de fechamento. Ganho ou perdido: o dia em que fechou (gatilho deals_marca_conclusao).';

-- Os gatilhos dormem durante o acerto do estoque: acesos, `updated_at` viraria
-- hoje (e é dele que sai a data do segundo UPDATE) e cada linha entraria na fila
-- de automações como se alguém tivesse mexido no negócio.
ALTER TABLE public.deals DISABLE TRIGGER USER;

-- Estoque: o que já avançou fica na data de criação, que é onde era contado --
-- não existe registro melhor, e assim nenhum mês fechado muda de número.
UPDATE public.deals d SET oportunidade_em = d.created_at
 WHERE d.oportunidade_em IS NULL
   AND (d.stage_id IS NULL
        OR d.stage_id <> public.etapa_de_entrada(
             (SELECT s.pipeline_id FROM public.pipeline_stages s WHERE s.id = d.stage_id)));

-- Fechado sem data, ou com data que ainda não chegou: vale a última alteração.
UPDATE public.deals d
   SET close_date = (coalesce(d.updated_at, d.created_at, now()) AT TIME ZONE 'America/Sao_Paulo')::date
 WHERE d.status IN ('won', 'lost')
   AND (d.close_date IS NULL OR d.close_date > (now() AT TIME ZONE 'America/Sao_Paulo')::date);

ALTER TABLE public.deals ENABLE TRIGGER USER;

CREATE OR REPLACE FUNCTION public.deals_marca_conclusao()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.status IN ('won', 'lost') THEN
    IF TG_OP = 'INSERT' THEN
      NEW.close_date := coalesce(NEW.close_date, (now() AT TIME ZONE 'America/Sao_Paulo')::date);
    -- Só na VIRADA, e só se a mesma gravação não trouxe a data: corrigir o dia de
    -- um negócio já fechado continua valendo.
    ELSIF OLD.status IS DISTINCT FROM NEW.status
      AND NEW.close_date IS NOT DISTINCT FROM OLD.close_date THEN
      NEW.close_date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
    END IF;
  END IF;

  IF NEW.oportunidade_em IS NULL
     AND (NEW.stage_id IS NULL
          OR NEW.stage_id <> public.etapa_de_entrada(
               (SELECT s.pipeline_id FROM public.pipeline_stages s WHERE s.id = NEW.stage_id))) THEN
    NEW.oportunidade_em := CASE WHEN TG_OP = 'INSERT' THEN coalesce(NEW.created_at, now()) ELSE now() END;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS deals_marca_conclusao ON public.deals;
CREATE TRIGGER deals_marca_conclusao
  BEFORE INSERT OR UPDATE OF status, stage_id, close_date ON public.deals
  FOR EACH ROW EXECUTE FUNCTION public.deals_marca_conclusao();

REVOKE ALL ON FUNCTION public.deals_marca_conclusao() FROM PUBLIC, anon, authenticated;

CREATE INDEX IF NOT EXISTS idx_deals_org_oportunidade_em ON public.deals (org_id, oportunidade_em DESC);

-- ---------- As quatro funções do painel ----------

CREATE OR REPLACE FUNCTION public.sdr_by_owner(
  _org_id uuid,
  _from   timestamptz DEFAULT NULL,
  _to     timestamptz DEFAULT NULL
)
RETURNS TABLE (pessoa text, leads int, abordagens int, reunioes int, vendas int)
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
BEGIN
  -- A CHECAGEM DE ORGANIZAÇÃO, e ela é nova aqui.
  --
  -- Esta função nunca teve uma: quem barrava org alheia era o próprio teste de
  -- admin (`is_org_admin(quem, _org_id)` é falso para a org do vizinho), e ele
  -- fazia dois trabalhos ao mesmo tempo. Tirar o recorte de papel sem repor a
  -- fronteira deixaria qualquer usuário autenticado ler o desempenho de outra
  -- organização passando o _org_id dela -- SECURITY DEFINER não passa por RLS.
  --
  -- Mesma forma das outras três funções do painel: `auth.uid() IS NOT NULL AND
  -- NOT ...`, que recusa o usuário de fora e continua deixando o service_role
  -- (uid nulo) passar.
  IF auth.uid() IS NOT NULL AND NOT public.user_belongs_to_org(auth.uid(), _org_id) THEN
    RAISE EXCEPTION 'Sem permissão nesta organização';
  END IF;

  -- Uma passada agregada por tabela, em vez de 4 subconsultas correlacionadas
  -- por pessoa. Com N pessoas aquilo era 4N varreduras.
  RETURN QUERY
  WITH pessoas AS (
    SELECT p.id, coalesce(p.name, p.email, 'Sem nome')::text AS nome
    FROM public.profiles p WHERE p.org_id = _org_id
    UNION ALL
    -- O que não tem dono na equipe de hoje: lead sem responsável, e-mail de
    -- automação, atividade de quem já saiu. Sem esta linha a soma do gráfico
    -- ficava MENOR que o card, sem explicação na tela.
    SELECT NULL::uuid, 'Sem responsável'::text
  ),
  -- Id de quem não está mais na equipe vira NULL, que é a linha acima.
  da_equipe AS (
    SELECT p.id FROM public.profiles p WHERE p.org_id = _org_id
  ),
  leads AS (
    SELECT eq.id AS id, count(*) AS n
    FROM public.contacts c
    LEFT JOIN da_equipe eq ON eq.id = c.owner_id
    WHERE c.org_id = _org_id
      AND (_from IS NULL OR c.created_at >= _from)
      AND (_to   IS NULL OR c.created_at <  _to)
    GROUP BY 1
  ),
  -- Atividade CONCLUÍDA, janelada pela conclusão. Mesmo critério de
  -- sdr_metrics; era `created_at` sem filtro de conclusão.
  atos AS (
    SELECT eq.id AS id,
           count(*) FILTER (WHERE a.type IN ('call', 'email')
                              AND a.contact_id IS NOT NULL)      AS abordagens,
           count(*) FILTER (WHERE a.type = 'meeting')                     AS reunioes
    FROM public.activities a
    LEFT JOIN da_equipe eq ON eq.id = a.user_id
    WHERE a.org_id = _org_id
      AND a.completed_at IS NOT NULL
      AND (_from IS NULL OR a.completed_at >= _from)
      AND (_to   IS NULL OR a.completed_at <  _to)
    GROUP BY 1
  ),
  -- E-mail e WhatsApp entram no total por pessoa. Sem eles, o gráfico somava
  -- menos que o card e a diferença não tinha explicação na tela.
  correios AS (
    SELECT eq.id AS id, count(*) AS n
    FROM public.emails e
    LEFT JOIN da_equipe eq ON eq.id = e.user_id
    WHERE e.org_id = _org_id AND e.direction = 'outbound' AND e.status = 'sent'
      AND e.contact_id IS NOT NULL
      AND (_from IS NULL OR coalesce(e.sent_at, e.created_at) >= _from)
      AND (_to   IS NULL OR coalesce(e.sent_at, e.created_at) <  _to)
    GROUP BY 1
  ),
  zaps AS (
    SELECT eq.id AS id, count(*) AS n
    FROM public.whatsapp_messages w
    LEFT JOIN da_equipe eq ON eq.id = w.user_id
    WHERE w.org_id = _org_id AND w.direction = 'outbound'
      AND w.status IN ('sent', 'delivered', 'read')
      AND w.contact_id IS NOT NULL
      AND (_from IS NULL OR w.created_at >= _from)
      AND (_to   IS NULL OR w.created_at <  _to)
    GROUP BY 1
  ),
  ganhos AS (
    SELECT eq.id AS id, count(*) AS n
    FROM public.deals d
    LEFT JOIN da_equipe eq ON eq.id = d.owner_id
    -- A LINHA QUE MUDA: `d.contact_id IS NOT NULL`, o mesmo critério de
    -- `sdr_metrics.vendas_sdr`. Sem ele, negócio ganho sem contato entrava
    -- neste gráfico e não entrava no card acima.
    WHERE d.org_id = _org_id AND d.status = 'won' AND d.contact_id IS NOT NULL
      AND (_from IS NULL OR d.close_date >= (_from AT TIME ZONE 'America/Sao_Paulo')::date)
      AND (_to   IS NULL OR d.close_date <= ((_to - interval '1 microsecond') AT TIME ZONE 'America/Sao_Paulo')::date)
    GROUP BY 1
  )
  SELECT pe.nome,
         coalesce(l.n, 0)::int,
         (coalesce(a.abordagens, 0) + coalesce(co.n, 0) + coalesce(z.n, 0))::int,
         coalesce(a.reunioes, 0)::int,
         coalesce(g.n, 0)::int
  FROM pessoas pe
  LEFT JOIN leads    l  ON l.id IS NOT DISTINCT FROM pe.id
  LEFT JOIN atos     a  ON a.id IS NOT DISTINCT FROM pe.id
  LEFT JOIN correios co ON co.id IS NOT DISTINCT FROM pe.id
  LEFT JOIN zaps     z  ON z.id IS NOT DISTINCT FROM pe.id
  LEFT JOIN ganhos   g  ON g.id IS NOT DISTINCT FROM pe.id
  WHERE pe.id IS NOT NULL
     OR coalesce(l.n, 0) + coalesce(a.abordagens, 0) + coalesce(co.n, 0)
        + coalesce(z.n, 0) + coalesce(a.reunioes, 0) + coalesce(g.n, 0) > 0
  ORDER BY (pe.id IS NULL), 2 DESC, 3 DESC, 1;
END;
$$;

-- ---------- sdr_series ----------

CREATE OR REPLACE FUNCTION public.sdr_series(
  _org_id uuid,
  _from   timestamptz DEFAULT NULL,
  _to     timestamptz DEFAULT NULL
)
RETURNS TABLE (dia date, leads int, abordagens int, respostas int)
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
DECLARE
  v_fuso   constant text := 'America/Sao_Paulo';
  v_ini    date;
  v_fim    date;
  v_ini_ts timestamptz;
  v_fim_ts timestamptz;  -- exclusivo
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.user_belongs_to_org(auth.uid(), _org_id) THEN
    RAISE EXCEPTION 'Sem permissão nesta organização';
  END IF;

  -- Sem período, mostra os últimos 30 dias — série longa demais vira ruído.
  v_ini := (coalesce(_from, now() - interval '29 days') AT TIME ZONE v_fuso)::date;
  v_fim := ((coalesce(_to, now()) - interval '1 microsecond') AT TIME ZONE v_fuso)::date;
  IF v_fim < v_ini THEN v_fim := v_ini; END IF;

  -- A janela é a que o card recebe, sem arredondar: foi o arredondamento para a
  -- meia-noite UTC que fazia a soma das barras divergir do número acima delas.
  -- Os limites ficam em timestamptz cru para os índices valerem; a conversão de
  -- fuso só aparece no agrupamento por dia.
  v_ini_ts := coalesce(_from, v_ini::timestamp AT TIME ZONE v_fuso);
  v_fim_ts := coalesce(_to, now());

  RETURN QUERY
  WITH eixo AS (
    SELECT generate_series(v_ini, v_fim, interval '1 day')::date AS d
  ),
  novos AS (
    SELECT (c.created_at AT TIME ZONE v_fuso)::date AS d, count(*) AS n
    FROM public.contacts c
    WHERE c.org_id = _org_id
      AND c.created_at >= v_ini_ts AND c.created_at < v_fim_ts
    GROUP BY 1
  ),
  saidas AS (
    SELECT d, sum(n) AS n FROM (
      -- Mesmo critério do sdr_metrics: concluída, e pela data da conclusão.
      -- Divergir aqui faria o gráfico contradizer o card logo acima dele.
      SELECT (a.completed_at AT TIME ZONE v_fuso)::date AS d, count(*) AS n
        FROM public.activities a
       WHERE a.org_id = _org_id AND a.type IN ('call', 'email')
         AND a.contact_id IS NOT NULL
         AND a.completed_at IS NOT NULL
         AND a.completed_at >= v_ini_ts AND a.completed_at < v_fim_ts
       GROUP BY 1
      UNION ALL
      -- Enviado de fato, e pela hora do envio. Igual ao sdr_metrics.
      SELECT (coalesce(e.sent_at, e.created_at) AT TIME ZONE v_fuso)::date, count(*)
        FROM public.emails e
       WHERE e.org_id = _org_id AND e.direction = 'outbound'
         AND e.status = 'sent'
         AND e.contact_id IS NOT NULL
         AND coalesce(e.sent_at, e.created_at) >= v_ini_ts
         AND coalesce(e.sent_at, e.created_at) <  v_fim_ts
       GROUP BY 1
      UNION ALL
      SELECT (w.created_at AT TIME ZONE v_fuso)::date, count(*)
        FROM public.whatsapp_messages w
       WHERE w.org_id = _org_id AND w.direction = 'outbound'
         AND w.status IN ('sent', 'delivered', 'read')
         AND w.contact_id IS NOT NULL
         AND w.created_at >= v_ini_ts AND w.created_at < v_fim_ts
       GROUP BY 1
    ) t GROUP BY d
  ),
  entradas AS (
    SELECT (w.created_at AT TIME ZONE v_fuso)::date AS d, count(*) AS n
    FROM public.whatsapp_messages w
    WHERE w.org_id = _org_id AND w.direction = 'inbound'
      AND w.created_at >= v_ini_ts AND w.created_at < v_fim_ts
    GROUP BY 1
  )
  SELECT eixo.d,
         coalesce(novos.n, 0)::int,
         coalesce(saidas.n, 0)::int,
         coalesce(entradas.n, 0)::int
  FROM eixo
  LEFT JOIN novos    ON novos.d = eixo.d
  LEFT JOIN saidas   ON saidas.d = eixo.d
  LEFT JOIN entradas ON entradas.d = eixo.d
  ORDER BY eixo.d;
END;
$$;

-- ---------- sdr_metric_leads ----------
--
-- `CREATE OR REPLACE` e não `DROP` + `CREATE`: aqui só muda o FILTRO, não as
-- colunas de retorno. `CREATE OR REPLACE` não trocaria o tipo de retorno -- é a
-- armadilha registrada no CLAUDE.md -- mas para mudar o corpo ele serve, e
-- preserva as concessões que um DROP levaria junto.

CREATE OR REPLACE FUNCTION public.sdr_metric_leads(
  _org_id uuid,
  _metric text,
  _from   timestamptz DEFAULT NULL,
  _to     timestamptz DEFAULT NULL,
  _limite int DEFAULT 5
)
RETURNS TABLE (
  id        uuid,        -- contact_id ou deal_id, para a interface navegar
  tipo      text,        -- 'contact' | 'deal'
  titulo    text,        -- nome do lead / título do negócio
  subtitulo text,        -- empresa / contato do negócio
  detalhe   text,        -- estágio, composição de canais, etc.
  quando    timestamptz,
  toques    int,         -- eventos que a linha representa
  respondeu boolean,     -- só taxaResposta
  valor     numeric,     -- só oportunidades
  -- ---- rastreabilidade, só em abordagens ----
  autor     text,        -- QUEM fez a abordagem
  canal     text,        -- ligacao | reuniao | email_manual | e-mail | whatsapp
  conteudo  text         -- O QUE foi enviado: assunto, título ou trecho
)
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
DECLARE
  v_limite int;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Requer usuário autenticado';
  END IF;

  IF NOT public.user_belongs_to_org(auth.uid(), _org_id) THEN
    RAISE EXCEPTION 'Sem permissão nesta organização';
  END IF;

  IF _metric NOT IN ('leadsRecebidos', 'abordagens', 'taxaResposta', 'oportunidades') THEN
    RAISE EXCEPTION 'Métrica sem drill-down: %', _metric;
  END IF;

  v_limite := least(greatest(coalesce(_limite, 5), 1), 1000);

  -- ---------- Leads recebidos ----------
  IF _metric = 'leadsRecebidos' THEN
    RETURN QUERY
    SELECT c.id, 'contact'::text,
           coalesce(nullif(trim(concat_ws(' ', c.first_name, c.last_name)), ''), c.email, 'Sem nome')::text,
           co.name::text, c.lifecycle_stage::text, c.created_at, 1,
           NULL::boolean, NULL::numeric, NULL::text, NULL::text, NULL::text
    FROM public.contacts c
    LEFT JOIN public.companies co ON co.id = c.company_id
    WHERE c.org_id = _org_id
      AND (_from IS NULL OR c.created_at >= _from)
      AND (_to   IS NULL OR c.created_at <  _to)
    ORDER BY c.created_at DESC
    LIMIT v_limite;

  -- ---------- Abordagens: UM EVENTO POR LINHA ----------
  -- Sem agrupar e sem exigir contact_id. É o que faz a contagem do card e a
  -- quantidade de linhas baterem, e o que traz à tona a abordagem que não está
  -- vinculada a lead nenhum — antes ela sumia da lista e virava só um número.
  --
  -- Os filtros de fonte, tipo e período são cópia fiel de sdr_metrics: se um
  -- lado mudar, o outro tem de mudar junto.
  ELSIF _metric = 'abordagens' THEN
    RETURN QUERY
    WITH evento AS (
      -- Atividade registrada por alguém do time.
      -- Concluída, e pela data da conclusão — mesmo critério de sdr_metrics e
      -- sdr_series. Se a lista contasse diferente do card, voltaríamos ao
      -- problema que este drill-down existe para resolver.
      -- O TIPO da atividade, não "atividade".
      --
      -- Dizer só "atividade" descarta a informação que a tabela já tem: quem lê
      -- a lista precisa saber se foi ligação ou reunião, porque isso muda
      -- completamente o que aconteceu com aquele lead.
      --
      -- 'email_manual' distingue e-mail REGISTRADO à mão de e-mail que o CRM
      -- enviou de verdade. Os dois são abordagem, mas só um tem conteúdo que o
      -- sistema conhece — e confundi-los faria alguém procurar no Gmail uma
      -- mensagem que nunca saiu de lá.
      SELECT a.contact_id,
             a.user_id,
             (CASE a.type
                WHEN 'call'    THEN 'ligacao'
                WHEN 'meeting' THEN 'reuniao'
                ELSE 'email_manual'
              END)::text       AS canal_ev,
             a.completed_at    AS quando_ev,
             coalesce(nullif(trim(a.title), ''), a.type::text) AS conteudo_ev
      FROM public.activities a
      WHERE a.org_id = _org_id
        AND a.type IN ('call', 'email')
        AND a.contact_id IS NOT NULL
        AND a.completed_at IS NOT NULL
        AND (_from IS NULL OR a.completed_at >= _from)
        AND (_to   IS NULL OR a.completed_at <  _to)

      UNION ALL

      -- E-mail enviado. O assunto é o que identifica a abordagem.
      SELECT e.contact_id,
             e.user_id,
             'e-mail',
             coalesce(e.sent_at, e.created_at),
             coalesce(nullif(trim(e.subject), ''), '(sem assunto)')
      FROM public.emails e
      WHERE e.org_id = _org_id
        AND e.direction = 'outbound'
        -- Só o que saiu. 'sending' é pré-registro do gmail-send que ficou órfão
        -- porque a função morreu antes de o Google responder.
        AND e.status = 'sent'
        AND e.contact_id IS NOT NULL
        AND (_from IS NULL OR coalesce(e.sent_at, e.created_at) >= _from)
        AND (_to   IS NULL OR coalesce(e.sent_at, e.created_at) <  _to)

      UNION ALL

      -- WhatsApp enviado. Trecho do corpo, porque mensagem não tem assunto.
      SELECT w.contact_id,
             w.user_id,
             'whatsapp',
             w.created_at,
             coalesce(nullif(trim(left(w.body, 120)), ''), '(sem texto)')
      FROM public.whatsapp_messages w
      WHERE w.org_id = _org_id
        AND w.direction = 'outbound'
        -- Recusada pela Meta não é abordagem.
        AND w.status IN ('sent', 'delivered', 'read')
        AND w.contact_id IS NOT NULL
        AND (_from IS NULL OR w.created_at >= _from)
        AND (_to   IS NULL OR w.created_at <  _to)
    )
    SELECT ev.contact_id,
           'contact'::text,
           -- Sem contato vinculado a linha ainda aparece, dizendo isso.
           coalesce(
             nullif(trim(concat_ws(' ', c.first_name, c.last_name)), ''),
             c.email,
             'Sem lead vinculado'
           )::text,
           co.name::text,
           NULL::text,
           ev.quando_ev,
           1,
           NULL::boolean,
           NULL::numeric,
           -- Quem fez. Sem user_id não há a quem atribuir, e dizer isso é
           -- melhor que deixar em branco: e-mail de automação cai aqui.
           coalesce(p.name, p.email, 'Não atribuído')::text,
           ev.canal_ev,
           ev.conteudo_ev
    FROM evento ev
    LEFT JOIN public.contacts c ON c.id = ev.contact_id
    LEFT JOIN public.companies co ON co.id = c.company_id
    LEFT JOIN public.profiles p ON p.id = ev.user_id
    ORDER BY ev.quando_ev DESC
    LIMIT v_limite;

  -- ---------- Taxa de resposta ----------
  ELSIF _metric = 'taxaResposta' THEN
    RETURN QUERY
    WITH wa AS (
      SELECT w.contact_id, w.direction, w.created_at
      FROM public.whatsapp_messages w
      WHERE w.org_id = _org_id
        AND (_from IS NULL OR w.created_at >= _from)
        AND (_to   IS NULL OR w.created_at <  _to)
    ),
    wa_contato AS (
      SELECT contact_id,
             min(created_at) FILTER (WHERE direction = 'outbound') AS primeiro_envio
      FROM wa WHERE contact_id IS NOT NULL GROUP BY contact_id
    ),
    abordado AS (
      SELECT k.contact_id, k.primeiro_envio,
             (SELECT min(w.created_at) FROM wa w
               WHERE w.contact_id = k.contact_id
                 AND w.direction = 'inbound'
                 AND w.created_at > k.primeiro_envio) AS lead_respondeu
      FROM wa_contato k WHERE k.primeiro_envio IS NOT NULL
    )
    SELECT c.id, 'contact'::text,
           coalesce(nullif(trim(concat_ws(' ', c.first_name, c.last_name)), ''), c.email, 'Sem nome')::text,
           co.name::text, NULL::text, a.primeiro_envio, 1,
           (a.lead_respondeu IS NOT NULL), NULL::numeric,
           NULL::text, NULL::text, NULL::text
    FROM abordado a
    JOIN public.contacts c ON c.id = a.contact_id
    LEFT JOIN public.companies co ON co.id = c.company_id
    ORDER BY (a.lead_respondeu IS NOT NULL) ASC, a.primeiro_envio DESC
    LIMIT v_limite;

  -- ---------- Oportunidades geradas ----------
  ELSE
    RETURN QUERY
    SELECT d.id, 'deal'::text, d.title::text,
           coalesce(nullif(trim(concat_ws(' ', c.first_name, c.last_name)), ''), c.email, 'Sem contato')::text,
           NULL::text, coalesce(d.oportunidade_em, d.created_at), 1,
           NULL::boolean, d.value, NULL::text, NULL::text, NULL::text
    FROM public.deals d
    LEFT JOIN public.contacts c ON c.id = d.contact_id
    WHERE d.org_id = _org_id
      -- Mesmo recorte de sdr_metrics: só negócio que saiu da etapa de entrada.
      -- Divergir faria o card contar uma coisa e a lista mostrar outra, que é o
      -- problema que este drill-down existe para resolver.
      AND (d.stage_id IS NULL
           OR d.stage_id <> public.etapa_de_entrada(
                (SELECT s.pipeline_id FROM public.pipeline_stages s WHERE s.id = d.stage_id)))
      AND (_from IS NULL OR coalesce(d.oportunidade_em, d.created_at) >= _from)
      AND (_to   IS NULL OR coalesce(d.oportunidade_em, d.created_at) <  _to)
    ORDER BY coalesce(d.oportunidade_em, d.created_at) DESC
    LIMIT v_limite;
  END IF;
END;
$$;

-- ---------- sdr_metrics ----------

CREATE OR REPLACE FUNCTION public.sdr_metrics(
  _org_id uuid,
  _from   timestamptz DEFAULT NULL,
  _to     timestamptz DEFAULT NULL
)
RETURNS TABLE (
  leads_recebidos     int,
  abordagens          int,
  pessoas_abordadas   int,
  taxa_entrega        int,
  taxa_resposta       int,
  conversas_iniciadas int,
  reunioes            int,
  oportunidades       int,
  vendas_sdr          int,
  tempo_resposta_min  int,
  aguardando_humano   int,
  leads_whatsapp      int
)
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
BEGIN
  -- Sem esta checagem, SECURITY DEFINER vazaria números de outra empresa.
  IF auth.uid() IS NOT NULL AND NOT public.user_belongs_to_org(auth.uid(), _org_id) THEN
    RAISE EXCEPTION 'Sem permissão nesta organização';
  END IF;

  RETURN QUERY
  WITH wa AS (
    SELECT w.contact_id, w.direction, w.status, w.created_at
    FROM public.whatsapp_messages w
    WHERE w.org_id = _org_id
      AND (_from IS NULL OR w.created_at >= _from)
      AND (_to   IS NULL OR w.created_at <  _to)
  ),
  wa_contato AS (
    SELECT contact_id,
           min(created_at) FILTER (WHERE direction = 'outbound') AS primeiro_envio,
           min(created_at) FILTER (WHERE direction = 'inbound')  AS primeiro_recebido
    FROM wa
    WHERE contact_id IS NOT NULL
    GROUP BY contact_id
  ),
  wa_pares AS (
    SELECT k.contact_id,
           k.primeiro_envio,
           k.primeiro_recebido,
           (SELECT min(w.created_at) FROM wa w
             WHERE w.contact_id = k.contact_id
               AND w.direction = 'inbound'
               AND w.created_at > k.primeiro_envio)     AS lead_respondeu,
           (SELECT min(w.created_at) FROM wa w
             WHERE w.contact_id = k.contact_id
               AND w.direction = 'outbound'
               AND w.created_at > k.primeiro_recebido)  AS nos_respondemos
    FROM wa_contato k
  ),
  envio AS (
    -- `total` é o denominador da taxa de entrega e continua contando toda
    -- tentativa. `enviado` é o que vale como abordagem: whatsapp-send grava
    -- 'failed' quando a Meta recusa, e mensagem recusada não é abordagem.
    -- São dois números diferentes de propósito -- juntá-los faria a taxa de
    -- entrega esconder as recusas em vez de mostrá-las.
    SELECT count(*) AS total,
           count(*) FILTER (WHERE status IN ('sent', 'delivered', 'read')
                              AND contact_id IS NOT NULL)                  AS enviado,
           count(*) FILTER (WHERE status IN ('delivered', 'read')) AS entregue
    FROM wa WHERE direction = 'outbound'
  ),
  resposta AS (
    SELECT count(*) FILTER (WHERE primeiro_envio IS NOT NULL)  AS abordados,
           count(*) FILTER (WHERE lead_respondeu IS NOT NULL)  AS responderam,
           avg(EXTRACT(EPOCH FROM (nos_respondemos - primeiro_recebido)) / 60.0)
             FILTER (WHERE nos_respondemos IS NOT NULL)        AS minutos
    FROM wa_pares
  )
  SELECT
    -- Leads recebidos: por created_at. lifecycle_stage não serve como filtro
    -- histórico porque avança com o tempo.
    (SELECT count(*)::int FROM public.contacts c
      WHERE c.org_id = _org_id
        AND (_from IS NULL OR c.created_at >= _from)
        AND (_to   IS NULL OR c.created_at <  _to)),

    -- Abordagens: atividade de contato + e-mail enviado + WhatsApp enviado.
    (
      (SELECT count(*) FROM public.activities a
        WHERE a.org_id = _org_id AND a.type IN ('call', 'email')
          -- Sem lead vinculado não é abordagem: ver o cabeçalho.
          AND a.contact_id IS NOT NULL
          -- REALIZADA, não registrada: sem esta linha uma reunião agendada para
          -- semana que vem contava como abordagem feita hoje.
          AND a.completed_at IS NOT NULL
          -- E pela data da CONCLUSÃO. Por created_at, ligação criada em julho e
          -- feita em agosto apareceria no mês errado.
          AND (_from IS NULL OR a.completed_at >= _from)
          AND (_to   IS NULL OR a.completed_at <  _to))
      -- Mesmo princípio no e-mail. gmail-send grava a linha com status
      -- 'sending' ANTES de falar com o Google, para ter id de rastreio. Se a
      -- função morrer no meio -- timeout, cold start, rede -- a linha fica em
      -- 'sending' para sempre e contava como abordagem. Nunca saiu e-mail.
      -- 'draft', 'failed' e 'bounced' entravam pelo mesmo buraco.
      + (SELECT count(*) FROM public.emails e
          WHERE e.org_id = _org_id AND e.direction = 'outbound'
            AND e.status = 'sent'
            AND e.contact_id IS NOT NULL
            -- Pela hora do ENVIO. coalesce porque importação futura pode trazer
            -- sent_at do Gmail sem passar pelo gmail-send.
            AND (_from IS NULL OR coalesce(e.sent_at, e.created_at) >= _from)
            AND (_to   IS NULL OR coalesce(e.sent_at, e.created_at) <  _to))
      + (SELECT enviado FROM envio)
    )::int,

    -- PESSOAS abordadas, somando os três canais.
    --
    -- `abordagens` conta eventos: 1 ligação + 1 e-mail para a mesma pessoa dão 2.
    -- Isso mede volume de trabalho, e está certo -- mas lido sozinho parece
    -- contagem de gente, e foi exatamente o que confundiu.
    --
    -- Até aqui NÃO existia nenhuma métrica de pessoas somando os três canais: o
    -- único denominador em pessoas era WhatsApp puro (`conversas_iniciadas`),
    -- então uma operação de e-mail não tinha como saber quantas portas bateu.
    --
    -- `contact_id IS NOT NULL` é obrigatório e muda o número: e-mail para
    -- destinatário que não casa com contato nenhum conta como toque e não conta
    -- como pessoa. É a leitura honesta -- não dá para afirmar que uma pessoa foi
    -- abordada sem saber quem ela é.
    (SELECT count(DISTINCT alvo)::int FROM (
       SELECT a.contact_id AS alvo
       FROM public.activities a
       WHERE a.org_id = _org_id AND a.type IN ('call', 'email')
         AND a.contact_id IS NOT NULL
         AND a.completed_at IS NOT NULL
         AND (_from IS NULL OR a.completed_at >= _from)
         AND (_to   IS NULL OR a.completed_at <  _to)
       UNION ALL
       SELECT e.contact_id
       FROM public.emails e
       WHERE e.org_id = _org_id AND e.direction = 'outbound' AND e.status = 'sent'
         AND e.contact_id IS NOT NULL
         AND (_from IS NULL OR coalesce(e.sent_at, e.created_at) >= _from)
         AND (_to   IS NULL OR coalesce(e.sent_at, e.created_at) <  _to)
       UNION ALL
       SELECT w.contact_id
       FROM public.whatsapp_messages w
       WHERE w.org_id = _org_id AND w.direction = 'outbound'
         AND w.status IN ('sent', 'delivered', 'read')
         AND w.contact_id IS NOT NULL
         AND (_from IS NULL OR w.created_at >= _from)
         AND (_to   IS NULL OR w.created_at <  _to)
     ) toques),

    (SELECT CASE WHEN total > 0 THEN round(entregue * 100.0 / total)::int END FROM envio),
    (SELECT CASE WHEN abordados > 0 THEN round(responderam * 100.0 / abordados)::int END FROM resposta),
    (SELECT count(*)::int FROM wa_contato),

    -- Reunião REALIZADA, pela data da conclusão.
    --
    -- Ficou de fora quando realinhei as outras métricas, e o efeito era visível
    -- na tela: reunião agendada para setembro contava em "Reuniões geradas" de
    -- agosto e NÃO contava em "Abordagens realizadas" -- dois cards vizinhos com
    -- critérios diferentes para o mesmo evento.
    (SELECT count(*)::int FROM public.activities a
      WHERE a.org_id = _org_id AND a.type = 'meeting'
        AND a.completed_at IS NOT NULL
        AND (_from IS NULL OR a.completed_at >= _from)
        AND (_to   IS NULL OR a.completed_at <  _to)),

    -- Oportunidade = negócio que SAIU da etapa de entrada.
    --
    -- Todo contato passou a entrar no funil (20260826170000), então
    -- `count(*) FROM deals` viraria contagem de cadastro: importar 500 pessoas
    -- anunciaria 500 oportunidades geradas, sem ninguém ter avaliado nenhuma.
    -- Estar no funil é o padrão; ter avançado é que é o feito.
    --
    -- A etapa de entrada é a de menor `order`, nunca o nome -- rótulo é
    -- editável numa tela de configuração, e número de painel não pode depender
    -- disso. Negócio sem etapa conta: foi criado à mão, fora do fluxo.
    (SELECT count(*)::int FROM public.deals d
      WHERE d.org_id = _org_id
        AND (d.stage_id IS NULL
             OR d.stage_id <> public.etapa_de_entrada(
                  (SELECT s.pipeline_id FROM public.pipeline_stages s WHERE s.id = d.stage_id)))
        AND (_from IS NULL OR coalesce(d.oportunidade_em, d.created_at) >= _from)
        AND (_to   IS NULL OR coalesce(d.oportunidade_em, d.created_at) <  _to)),

    -- Venda originada pelo SDR = ganho com contato vinculado, por close_date.
    -- Aproximação: o negócio não guarda quem o originou.
    (SELECT count(*)::int FROM public.deals d
      WHERE d.org_id = _org_id AND d.status = 'won' AND d.contact_id IS NOT NULL
        AND (_from IS NULL OR d.close_date >= (_from AT TIME ZONE 'America/Sao_Paulo')::date)
        AND (_to   IS NULL OR d.close_date <= ((_to - interval '1 microsecond') AT TIME ZONE 'America/Sao_Paulo')::date)),

    (SELECT round(minutos)::int FROM resposta),

    -- Fila do momento, não recorte de período: lead sem nenhuma abordagem.
    (SELECT count(*)::int FROM public.contacts c
      WHERE c.org_id = _org_id
        AND c.lifecycle_stage IN ('lead', 'contacted')
        AND NOT EXISTS (SELECT 1 FROM public.activities a WHERE a.contact_id = c.id)
        AND NOT EXISTS (SELECT 1 FROM public.emails e
                         WHERE e.contact_id = c.id AND e.direction = 'outbound'
                           AND e.status = 'sent')
        AND NOT EXISTS (SELECT 1 FROM public.whatsapp_messages w
                         WHERE w.contact_id = c.id AND w.direction = 'outbound'
                           AND w.status IN ('sent', 'delivered', 'read'))),

    (SELECT count(*)::int FROM public.contacts c
      WHERE c.org_id = _org_id
        AND (_from IS NULL OR c.created_at >= _from)
        AND (_to   IS NULL OR c.created_at <  _to)
        AND EXISTS (SELECT 1 FROM public.whatsapp_messages w
                     WHERE w.contact_id = c.id AND w.direction = 'inbound'));
END;
$$;

-- ---------- Permissões ----------
--
-- `CREATE OR REPLACE` preserva as concessões; `DROP` + `CREATE` não. Como
-- `sdr_metrics` já foi recriada com DROP numa migração anterior, repetir os
-- GRANT aqui é barato e evita depender de qual caminho cada função tomou.

GRANT EXECUTE ON FUNCTION public.sdr_metrics(uuid, timestamptz, timestamptz)  TO authenticated;
GRANT EXECUTE ON FUNCTION public.sdr_by_owner(uuid, timestamptz, timestamptz) TO authenticated;
GRANT EXECUTE ON FUNCTION public.sdr_series(uuid, timestamptz, timestamptz)   TO authenticated;
-- O drill-down nasceu em outra migração; a concessão vem junto para a função
-- não depender de quem a criou primeiro.
GRANT EXECUTE ON FUNCTION public.sdr_metric_leads(uuid, text, timestamptz, timestamptz, int) TO authenticated;

COMMENT ON FUNCTION public.sdr_metric_leads(uuid, text, timestamptz, timestamptz, int) IS
  'Linhas por trás de um KPI do painel. Conta a organização inteira, igual ao card -- não há mais recorte por carteira. Filtros espelham sdr_metrics.';

-- ---------- 6. O funil ----------

CREATE OR REPLACE FUNCTION public.sdr_funnel(
  _org_id uuid,
  _from   timestamptz DEFAULT NULL,
  _to     timestamptz DEFAULT NULL
)
RETURNS TABLE (etapa text, ordem int, total int)
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.user_belongs_to_org(auth.uid(), _org_id) THEN
    RAISE EXCEPTION 'Sem permissão nesta organização';
  END IF;

  RETURN QUERY
  WITH base AS (
    SELECT
      -- O estágio ALCANÇADO até o fim da janela, não o atual. É isso que faz o
      -- funil de julho continuar sendo o funil de julho em outubro.
      --
      -- Sem `_to`, a janela é aberta e a foto é agora -- que é o mesmo
      -- comportamento de antes, e o certo para "todo o período".
      CASE
        WHEN _to IS NULL THEN c.lifecycle_stage
        ELSE public.estagio_do_contato_em(c.id, _to)
      END AS s
    FROM public.contacts c
    WHERE c.org_id = _org_id
      AND (_from IS NULL OR c.created_at >= _from)
      AND (_to   IS NULL OR c.created_at <  _to)
  ),
  vivos AS (
    -- Descartado não é etapa do funil: é saída. Filtrado DEPOIS de resolver o
    -- estágio na data, porque quem foi descartado em setembro ainda contava no
    -- funil de julho.
    SELECT s FROM base WHERE s IS DISTINCT FROM 'disqualified'
  )
  -- TODOS os que chegaram, inclusive os descartados depois: é o mesmo número do
  -- card "Leads recebidos", e descartado é justamente quem entrou e não avançou.
  SELECT 'Recebidos'::text, 1, count(*)::int FROM base
  UNION ALL
  SELECT 'Contatados', 2, count(*)::int FROM vivos
    WHERE s IN ('contacted', 'qualified', 'opportunity', 'customer')
  UNION ALL
  -- "Qualificados" e "Em negociação" davam SEMPRE o mesmo número, porque
  -- qualify_lead grava 'opportunity' e pula 'qualified'.
  SELECT 'Em negociação', 3, count(*)::int FROM vivos
    WHERE s IN ('qualified', 'opportunity', 'customer')
  UNION ALL
  SELECT 'Clientes', 4, count(*)::int FROM vivos
    WHERE s = 'customer'
  ORDER BY 2;
END;
$$;

-- ---------- 8. Negócios parados ----------

CREATE OR REPLACE FUNCTION public.deals_parados(
  _org_id uuid,
  _dias   int DEFAULT 7,
  _limite int DEFAULT 5
)
RETURNS TABLE (
  titulo      text,
  contato     text,
  responsavel text,
  valor       numeric,
  dias_parado int
)
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.user_belongs_to_org(auth.uid(), _org_id) THEN
    RAISE EXCEPTION 'Sem permissão nesta organização';
  END IF;

  RETURN QUERY
  WITH ultimo_toque AS (
    SELECT d.id,
           d.title,
           d.value,
           d.contact_id,
           d.owner_id,
           greatest(
             d.created_at,
             coalesce((SELECT max(greatest(a.created_at, a.completed_at)) FROM public.activities a WHERE a.deal_id = d.id), d.created_at)
           ) AS visto_em
    FROM public.deals d
    WHERE d.org_id = _org_id
      -- Ganho e perdido não estão parados: acabaram.
      AND coalesce(d.status, 'open') NOT IN ('won', 'lost')
  )
  SELECT u.title::text,
         coalesce(nullif(trim(concat_ws(' ', c.first_name, c.last_name)), ''), c.email, 'Sem contato')::text,
         coalesce(p.name, p.email, 'Sem responsável')::text,
         coalesce(u.value, 0),
         extract(day FROM (now() - u.visto_em))::int
  FROM ultimo_toque u
  LEFT JOIN public.contacts c ON c.id = u.contact_id
  LEFT JOIN public.profiles p ON p.id = u.owner_id
  WHERE u.visto_em < now() - make_interval(days => _dias)
  ORDER BY u.visto_em ASC
  LIMIT _limite;
END;
$$;
