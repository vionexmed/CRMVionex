-- ============================================================================
-- IA PARA A EQUIPE: QUEM TEM E QUANTO USA
--
-- Faz parte de plano: a empresa sem linha aqui, ou com `ligada` falso, não tem. Só a plataforma
-- liga (SQL Editor ou o servidor); nem o proprietário da empresa escreve nesta tabela.
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.ia_da_empresa (
  org_id        uuid PRIMARY KEY REFERENCES public.organizations(id) ON DELETE CASCADE,
  ligada        boolean NOT NULL DEFAULT false,
  limite_mensal integer NOT NULL DEFAULT 1000 CHECK (limite_mensal >= 0)
);
ALTER TABLE public.ia_da_empresa ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS ia_da_empresa_leitura ON public.ia_da_empresa;
CREATE POLICY ia_da_empresa_leitura ON public.ia_da_empresa FOR SELECT TO authenticated
  USING (org_id = (SELECT public.minha_empresa()));
REVOKE ALL ON public.ia_da_empresa FROM anon, authenticated;
GRANT SELECT ON public.ia_da_empresa TO authenticated;
GRANT ALL ON public.ia_da_empresa TO service_role;

-- O uso do mês, na chave da plataforma. Só o servidor lê e escreve.
CREATE TABLE IF NOT EXISTS public.ia_uso (
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  mes    date NOT NULL,
  usos   integer NOT NULL DEFAULT 0 CHECK (usos >= 0),
  PRIMARY KEY (org_id, mes)
);
ALTER TABLE public.ia_uso ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ia_uso FROM anon, authenticated;
GRANT ALL ON public.ia_uso TO service_role;

-- Reserva ANTES de chamar a IA e numa instrução só: dois cliques no último uso não passam os dois.
CREATE OR REPLACE FUNCTION public.reservar_ia(_org uuid) RETURNS boolean
LANGUAGE sql SET search_path = public AS $$
  WITH r AS (
    INSERT INTO public.ia_uso AS u (org_id, mes, usos)
    SELECT i.org_id, date_trunc('month', now() AT TIME ZONE 'America/Sao_Paulo')::date, 1
      FROM public.ia_da_empresa i WHERE i.org_id = _org AND i.ligada AND i.limite_mensal > 0
    ON CONFLICT (org_id, mes) DO UPDATE SET usos = u.usos + 1
     WHERE u.usos < (SELECT i.limite_mensal FROM public.ia_da_empresa i WHERE i.org_id = _org)
    RETURNING 1)
  SELECT EXISTS (SELECT 1 FROM r);
$$;

-- A IA falhou: o uso volta.
CREATE OR REPLACE FUNCTION public.devolver_ia(_org uuid) RETURNS void
LANGUAGE sql SET search_path = public AS $$
  UPDATE public.ia_uso SET usos = usos - 1
   WHERE org_id = _org AND mes = date_trunc('month', now() AT TIME ZONE 'America/Sao_Paulo')::date AND usos > 0;
$$;

REVOKE ALL ON FUNCTION public.reservar_ia(uuid), public.devolver_ia(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reservar_ia(uuid), public.devolver_ia(uuid) TO service_role;
