-- A ficha cadastral de cada empresa cliente, na página Plataforma: a marca, a moeda, o que ela respondeu
-- nas boas-vindas e os dados que põe nos orçamentos.
--
-- Função à parte, e não coluna nova em `plataforma_empresas`: mudar o retorno de uma função exige apagá-la,
-- e o site publicado antes deste arquivo ficaria sem a lista. Cada pedaço é escolhido pelo nome: o resto de
-- `settings` continua só com a empresa.
CREATE OR REPLACE FUNCTION public.plataforma_cadastros()
RETURNS TABLE (org_id uuid, marca jsonb, moeda text, perfil jsonb, documento jsonb)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.exigir_dono_da_plataforma();
  RETURN QUERY SELECT o.id, o.settings -> 'marca', o.settings ->> 'currency', o.settings -> 'perfil', o.settings -> 'empresa' FROM public.organizations o;
END;
$$;

REVOKE ALL ON FUNCTION public.plataforma_cadastros() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.plataforma_cadastros() TO authenticated;
