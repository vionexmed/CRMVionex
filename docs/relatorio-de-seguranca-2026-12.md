# Relatório de segurança — ataque simulado (dezembro de 2026)

O que foi tentado para ver se uma empresa cliente consegue ler, alterar ou apagar dado de
outra, hackear pelo F12 ou escalar privilégio dentro da plataforma. Tudo rodado num banco
e ambiente **de teste**, isolado, cópia da estrutura de produção, nunca no banco real.

Resumo: **0 brechas encontradas** nos vetores testados até aqui. Seguem os detalhes.

## 1. Isolamento entre empresas (banco de dados)

Criadas duas empresas: uma "atacante" (A) e uma "vítima" (B, com dado marcado
`SEGREDO-B` em 77 tabelas diferentes). A empresa A tentou, contra a organização de B:

- **Leitura**: GET em toda tabela com `org_id`, filtrando pela org de B e também sem
  filtro nenhum (buscando o texto `SEGREDO-B` em qualquer linha visível).
- **Escrita**: PATCH e DELETE direto, mirando a organização de B.
- **Criação**: POST tentando gravar com `org_id` de B.
- **RPCs** (`plataforma_*`, `sdr_*`, `remove_org_member`, `revoke_user_sessions`,
  `is_org_admin`, `has_role`, `user_belongs_to_org` etc.) chamadas apontando para a org
  de B.
- **Escalonamento de privilégio**: tentar virar admin/owner da própria empresa sem
  permissão, promover um membro de B, alterar o próprio `profiles.org_id` para entrar
  em B, ler `organizations`/`user_roles` de B.
- **Segredos**: tentar ler chave de API, segredo de conexão e token de B.

**Resultado: 409 tentativas, 0 vazamentos.** Toda política de RLS fechou sozinha porque
as funções `minha_empresa()`, `empresa_que_administro()`, `has_role`, `is_org_admin` e
`user_belongs_to_org` nunca respondem "sim" para outra organização.

Dois achados que pareciam brecha e não eram, confirmados e descartados:

- `api_keys` "vazando": era a própria linha da empresa atacante, não da vítima — o
  teste filtrava errado.
- `medicao_da_plataforma` devolvendo dado sem autenticação: é o pixel de medição de
  anúncios, público por desenho (fica embutido no HTML de antes do login).

## 2. Funções de borda e links públicos

Atacados, com a chave de API e o link legítimo da empresa A tentando alcançar a
empresa B:

- **Orçamento por link**: abrir pelo `id`, pelo `numero` e por token adivinhado/
  truncado/variado, sem o token certo; responder um orçamento de outra empresa.
- **`public-api`**: ler, alterar, apagar e criar contato de B usando a chave de A;
  injetar `org_id` de B no corpo da requisição; usar a chave de "formulário" (só
  cadastra lead) para ler e escrever como se fosse chave de "sistema".
- **`lead-capture`**: injetar `org_id` de B no corpo; usar a chave do escopo errado.
- **`invite-member`**: convidar alguém para a organização de B; um membro comum se
  autopromover a `owner` pelo convite.

**Resultado: 17 ataques, 0 brechas.** (Um defeito do próprio script de ataque fazia o
link legítimo do orçamento parecer fechado por engano — corrigido o roteamento do
ambiente de teste, e confirmado que o link legítimo abre normalmente para quem tem o
token, e só para quem tem.)

## 3. Código malicioso em campo de texto (XSS armazenado)

Plantado `<img src=x onerror="...">`, `<script>...</script>` e `"><svg/onload="...">`
em: nome da empresa, nome e sobrenome de contato, nome de empresa (companhia), título
de negócio, mensagem de WhatsApp e **dentro de um SVG usado como logo da empresa**.

Testado, navegando de verdade (login real, não localStorage forjado), como:

- A própria empresa atacante, abrindo Contatos, Empresas, Negócios, Atendimento,
  Início e tentando a Plataforma/Painel.
- Um membro comum da empresa atacante.
- O dono da Plataforma/Painel, abrindo a tela dele.

**Resultado: nenhum payload executou.** O texto malicioso aparece sempre como texto
puro na tela (por exemplo, o nome da empresa virou literalmente
`ACME <img src=x onerror="...">` na lista, sem rodar nada) — React escapa por padrão e
não há `dangerouslySetInnerHTML` nesses campos. Conferido também que a assinatura de
e-mail (único lugar do código que usa `dangerouslySetInnerHTML`) escapa `<`, `>`, `&`,
`"` e `'` antes de montar o HTML.

Confirmado também, no mesmo teste: só o dono da Plataforma abre `/plataforma` — a
empresa atacante e o membro comum caem para `/dashboard` ao tentar.

## 4. Acesso à Plataforma/Painel

Antes: só entrava quem tinha o e-mail colocado por SQL direto no banco
(`plataforma_donos` / `plataforma_dono_previsto`), sem tela nenhuma.

Agora existe a área **Acessos**, dentro do Painel, só para quem já é dono:

- `plataforma_acessos()` lista quem tem acesso (com conta) e quem foi convidado (sem
  conta ainda).
- `plataforma_dar_acesso(email)` dá acesso: se a conta já existe e o e-mail está
  confirmado, vira dono na hora; senão fica como convite e só vira dono quando a
  pessoa criar a conta **e confirmar o e-mail** (nunca antes — do contrário bastaria
  digitar o e-mail de alguém no cadastro para herdar acesso).
- `plataforma_tirar_acesso(email)` tira o acesso.

Testado e confirmado:

- Quem não é dono recebe erro `42501` ("Só o dono da plataforma pode fazer isso.") em
  qualquer uma das três funções — listar, dar ou tirar acesso.
- O dono **não consegue remover o próprio acesso** (trava explícita).
- **Não é possível remover o último dono** com conta — sempre sobra pelo menos um.
- E-mail inválido é recusado antes de gravar.
- Na tela: dar acesso a um e-mail com conta promove na hora; a um e-mail sem conta
  cria convite; a própria linha do dono mostra "Você" e não tem botão de remover.

## O que ainda falta testar

- Login/sessão/JWT forjado ou adulterado.
- Upload de arquivo malicioso (storage).
- Limite de taxa (rate-limit) contra força bruta em login e em links públicos.

## Ambiente usado

Tudo rodado num Postgres de teste local (porta 5544), com um "Supabase de mentira"
(`porta.mjs`) reproduzindo REST, Edge Functions (Deno) e autenticação, e o build do
CRM apontando para esse ambiente. Nenhum teste tocou o banco de produção real.
