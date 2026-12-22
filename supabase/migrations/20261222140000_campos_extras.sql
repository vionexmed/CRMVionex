-- Onde ficam os valores dos campos personalizados de empresas e negócios.
--
-- Os campos podiam ser criados em Configurações, mas nenhuma ficha os mostrava e não havia
-- coluna para guardar o que se preenchesse. Contatos já têm lugar: `contacts.metadata`, onde a
-- captação de leads grava os `custom_fields` com a mesma chave (`field_key`).
ALTER TABLE public.companies ADD COLUMN IF NOT EXISTS campos_extras jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.deals ADD COLUMN IF NOT EXISTS campos_extras jsonb NOT NULL DEFAULT '{}'::jsonb;

COMMENT ON COLUMN public.companies.campos_extras IS 'Valores dos campos personalizados, por custom_field_definitions.field_key.';
COMMENT ON COLUMN public.deals.campos_extras IS 'Valores dos campos personalizados, por custom_field_definitions.field_key.';

NOTIFY pgrst, 'reload schema';
