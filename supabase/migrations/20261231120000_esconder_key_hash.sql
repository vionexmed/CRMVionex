-- Esconder o key_hash das chaves de API.
--
-- A RLS do Postgres é por LINHA, não por coluna: a política api_keys_admin_all
-- deixa o dono/admin ler toda a linha da api_keys da própria empresa, e aí o
-- key_hash vinha junto numa chamada direta à API, mesmo a tela escondendo o
-- campo de propósito. O pentest de 24/12 pegou isso (risco baixo: é o resumo
-- SHA-256, irreversível, de uma chave da própria empresa). Aqui fechamos a
-- coluna no banco: ninguém que faz login lê o key_hash, só o servidor.
--
-- A validação da chave nas funções de borda usa a service_role (empresaDaChave),
-- que NÃO passa por estes grants, então continua lendo o key_hash normalmente.
-- O INSERT da tela (criar chave) grava o key_hash sem lê-lo de volta
-- (return=minimal), então a criação segue funcionando.

-- Tira o SELECT de tabela inteira e devolve só as colunas que não são segredo.
-- Coluna nova precisa ser acrescentada aqui, ou não aparece para quem faz login.
REVOKE SELECT ON public.api_keys FROM anon, authenticated;
GRANT SELECT (
  id, org_id, name, key_prefix, created_by, created_at, last_used_at, is_active, request_count, escopo
) ON public.api_keys TO authenticated;
