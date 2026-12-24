# IA BRAZIL · CRM — o que já morde

Não é visão geral do projeto: é a lista de armadilhas que **já custaram tempo**.
Cada item corresponde a um bug real, com o arquivo onde ele mora. Leia antes de
mexer na área correspondente.

---

## Banco

### `contacts` tem DUAS colunas de estágio, e uma delas é armadilha

- `status` — **LEGADO** (4 valores). Não escreva.
- `lifecycle_stage` — a que vale (6 valores).

Um trigger (`sync_contact_lifecycle`) sincroniza as duas, e **no INSERT o `status`
manda**. Escrever `status: 'prospect'` faz o trigger gravar
`lifecycle_stage = 'qualified'`.

**O que isso causou:** contato cadastrado à mão ou importado por CSV nascia
"qualificado" sem ninguém ter qualificado, e por isso nunca aparecia na tela de
Leads. Escrever `lifecycle_stage: 'lead'` explicitamente é **inócuo** — nesse
ramo do trigger o status vence de todo jeito. O que resolve é **não escrever o
status**.

Use `contactsApi.updateLifecycleStage` ou `useUpdateContactsLifecycle`.

### Chaves estrangeiras sem `ON DELETE` recusam exclusão

| Coluna | Comportamento |
|---|---|
| `deals.contact_id` | NO ACTION — **bloqueia** apagar o contato |
| `activities.contact_id` | NO ACTION — **bloqueia** apagar o contato |
| `activities.deal_id` | NO ACTION — **bloqueia** apagar o negócio |
| `deals.company_id`, `activities.company_id` | NO ACTION — **bloqueiam** apagar a empresa |
| `emails.*`, `whatsapp_messages.*` | SET NULL — não bloqueiam |

Antes de qualquer DELETE, conte os vínculos e diga ao usuário o que vai embora
(`contactsApi.contarVinculos`, `dealsApi.contarVinculos`). O PostgREST **não expõe
transação**: os filhos vão primeiro, e se o pai falhar depois sobra um registro
sem histórico — é o motivo de a tela confirmar nomeando o que será apagado.

A ordem para excluir contatos é atividades (inclusive as que só citam um negócio
dele) → negócios → contatos.

### Exclusão barrada por RLS apaga ZERO linhas e não dá erro

Só `owner` e `admin` excluem contato e negócio. **O que isso causou:** quem era do
papel Comercial clicava em "Excluir negócio", as atividades sumiam, o negócio
ficava e a tela dizia "excluído". Só ofereça a ação a `isAdmin`, e confira com
`.delete().in(…).select("id")` que as linhas voltaram.

### Consulta do supabase-js sem `await` nunca é enviada

O construtor só dispara no `then`. `void supabase.from(…).update(…)` não grava
nada. Use `gravar(…)` dentro de `useAcao()`.

### `""` numa coluna `date` é recusado

Campo de data vazio vira `null` antes de gravar.

### `organizations.settings` é um JSON só, dividido por várias telas

Grave sempre por `useSalvarOrganizacao`, que mescla. Um `update` direto apaga o
que as outras telas guardaram ali.

### `deals.owner_id` aponta para `auth.users`, não para `profiles`

Não existe FK `deals` → `profiles`, e o PostgREST não atravessa `auth.users`
(schema não exposto). Então `owner:profiles!deals_owner_id_fkey(*)` **falha
sempre** com PGRST200.

**O que isso causou:** clicar num negócio girava ~7 segundos (três tentativas com
backoff) e devolvia o usuário para a lista, sem erro em tela. Resolva o
responsável no cliente com `useMembers()`, como `Deals.tsx` já faz.

Há teste conferindo todo embed contra os tipos gerados:
`src/test/api/embed-com-fk.test.ts`. Ele entende embed nas duas direções (a chave
pode estar na tabela pai ou na embutida).

### `CREATE OR REPLACE` não troca o tipo de retorno

Mudar as colunas de um `RETURNS TABLE` exige `DROP` + `CREATE`.

### Em `RETURNS TABLE`, os nomes das colunas são variáveis

Um alias de CTE com o mesmo nome de uma coluna de retorno causa
`ambiguous column reference` **em tempo de execução**, não na criação.

### Corpo de função plpgsql não é validado na criação

Chamar função inexistente passa no `CREATE` e falha ao executar. É o que permite
uma migração referenciar função criada numa migração posterior — funciona por
ordem de nome de arquivo, mas é implícito. Ao reaplicar à mão, respeite a ordem.

---

### Função nova nasce aberta para quem não fez login

No Postgres, `CREATE FUNCTION` dá `EXECUTE` a todo mundo, `anon` incluído, e `SECURITY
DEFINER` passa por cima da RLS. Juntas, deixavam a chave pública do site ler métricas e a
equipe de qualquer empresa. Toda função dessas precisa das duas coisas: conferir
`user_belongs_to_org` no corpo e, na mesma migração, `REVOKE ALL ... FROM PUBLIC, anon`.
`src/test/seguranca/isolamento-entre-empresas.test.ts` cobra a segunda.

### Chave estrangeira não olha para a organização

`deals.contact_id` aceitava o contato de outra empresa, e o gatilho do funil mexia nele. O
gatilho `vinculo_da_mesma_empresa` cobre toda tabela com `org_id` e algum de `contact_id`,
`deal_id` e `company_id`. Tabela nova com esses vínculos precisa dele também.

### Política de RLS usa `minha_empresa()`, e não `user_belongs_to_org(..., org_id)`

A segunda roda uma vez POR LINHA lida: com 100 empresas usando, as telas levavam segundos. Escreva
`org_id = (SELECT public.minha_empresa())`, ou `(SELECT public.empresa_que_administro())` para o que é
de administrador, sempre com o `SELECT` em volta e `TO authenticated`.

### Função de borda: quem chama, para onde vai e de quem é

- Chave de API tem finalidade (`api_keys.escopo`): a do formulário fica à vista no site e só cadastra
  lead; a de sistema lê e grava. Confira por `empresaDaChave` (`_shared/chave-de-api.ts`).
- Endereço digitado pela empresa passa por `destinoPermitido` (`_shared/destino.ts`).
- Volta de OAuth não grava nada no GET: a tela conclui por POST (`lib/api/autorizacao.ts`), e a função
  confere que quem conclui é quem começou.
- Índice único PARCIAL não serve de alvo para `upsert`: procure a linha e atualize ou insira.
- Segredo do projeto nunca é reserva de credencial de empresa.

### Boas-vindas
`OnboardingModal` ocupa a tela toda e só aparece para o proprietário. O que a empresa responde fica em
`organizations.settings.perfil` (`src/lib/perfil-da-empresa.ts`); **cada pergunta muda alguma coisa** (funil sugerido, próximos
passos, ficha na Plataforma), e pergunta que não muda nada não entra. O passo em que abre vem do perfil, nunca da moeda:
toda conta já nasce com `currency`. O nome digitado em Criar conta chega por `user_metadata.empresa`.

### Bloquear uma empresa mora nas funções que dizem quem é de onde
Página `/plataforma`: só abre para quem está em `plataforma_donos` (entra por SQL, nunca por tela nem pelo
repositório; conta que ainda não existe espera em `plataforma_dono_previsto` até confirmar o e-mail) e só mostra
números. `empresa_acesso` guarda o bloqueio e os recursos desligados; sem linha, tudo
ligado. `minha_empresa()`, `empresa_que_administro()`, `get_user_org_id`, `has_role`, `is_org_admin` e
`user_belongs_to_org` respondem "ninguém" para empresa bloqueada, e assim toda política fecha sozinha. **Função
`SECURITY DEFINER` nova pergunta a uma delas, nunca a `profiles` direto.**

Função de borda usa `service_role` e passa por cima disso: descobre a empresa com `empresaDaPessoa`, e antes de
enviar, ligar ou gastar chama `motivoDaTrava(admin, org, recurso)` (`_shared/acesso.ts`). O que CHEGA do cliente
continua sendo guardado. Na tela, `useAcesso()`: `SeDesligado` conta o que houve, e o `AppLayout` troca o CRM
inteiro por `AcessoSuspenso`. `src/test/plataforma/` cobra os dois lados.

### Muitas empresas na mesma fila
O que roda sozinho (e-mail, automações, atendente, resumo diário) usa `_shared/fila.ts`: `enquantoHouver` busca aos
poucos, várias empresas por vez, e para no tempo combinado. A escolha de quem vem primeiro é do banco
(`proximos_eventos`, `caixas_para_sincronizar`): **uma de cada empresa por rodada**, para quem importou 5 mil contatos não
travar os outros. Gatilho que enfileira evento pergunta antes a `alguem_ouve(org, evento)`: sem automação nem
webhook, nada entra na fila. Função agendada nova que lê "todas as empresas" num `select` só está errada.

### Do anúncio até a conta
`/conheca` é `conheca.html` + `src/conheca/`, fora do React, e não pode importar nada além de `lib/medicao` e
`lib/origem` (o CRM pesa perto de 400 kB; anúncio abre no 4G). As imagens dela são capturas reais, com empresa de mentira.
`/criar-conta` é o próprio `Login`. A origem (`lib/origem.ts`) fica no aparelho e vai no cadastro; quem entra com o
Google a manda depois, por `guardar_origem`. **Os códigos da Meta e do Google (`lib/medicao.ts`) só existem antes do
login e depois do "Aceitar"**: quem os ligou entra no CRM com a página trocada por inteiro (`window.location`), nunca por
`navigate`. Os números são cadastrados em Plataforma, Anúncios. Mudou `/termos`? Muda `TERMOS_DE` no `Login`.

### A empresa sempre tem proprietário

É quem criou a conta da empresa. Só ele muda papéis e remove administradores; o administrador remove quem é
do Comercial (`remove_org_member`). O gatilho `empresa_tem_dono` recusa rebaixar o último, e convite não
troca o papel de quem já é da empresa nem tira ninguém da própria sem confirmar.

### Endereço que o cliente copia sai de `enderecoPublico`

`/api/<função>` no domínio do CRM, repassado por `infra/cloudflare/servidor.ts` (e pelo `vercel.json`, enquanto ele existir). Trocar de projeto no Supabase exige trocar
o endereço ali também.

## WhatsApp e Gmail por empresa

- O WhatsApp é UM número da organização (`whatsapp_connections` com `scope_type = 'org'` e
  `user_id` nulo), e a equipe toda atende por ele. Quem escreveu fica em
  `whatsapp_messages.user_id`; quem cuida é `contacts.owner_id`, o mesmo da ficha e das
  metas. Quem responde primeiro a um contato sem responsável assume, no envio.
- O número de saída sai de `escolherConexao`, para a tela e para a automação. O número
  pessoal de um colega nunca é escolhido.
- As telas não escrevem em `whatsapp_*` nem leem segredo: conectar passa por função de
  borda, que confere com o provedor. O webhook da Meta leva `?conta=` para saber com a
  chave de qual empresa conferir a assinatura, e o que chega só entra nela.
- A mesma mensagem existe nas duas empresas quando uma escreve para a outra: o único é
  `(org_id, wa_message_id)`, e todo `onConflict` leva os dois.
- A janela de 24 horas é da API oficial. Por QR code (`whatsapp_livre`) responde-se sempre.
- E-mail da caixa pessoal só aparece para a equipe se estiver ligado a contato, empresa ou
  negócio. Mover, apagar e baixar anexo, só na própria caixa ou na da empresa.

## Frontend

### `.vx-page` anima `transform` — e isso quebra arraste

Um ancestral com `transform` vira **bloco de contenção para `position: fixed`**,
então o `DragOverlay` do dnd-kit passa a se posicionar em relação ao `<main>` e
"foge do cursor" pela largura da sidebar.

**O que isso causou:** três correções erradas antes de a causa aparecer.

Duas proteções, e a primeira é a que importa:
1. renderizar o `DragOverlay` com `createPortal(…, document.body)`, como fazem
   `ContactsKanbanByOwner.tsx` e `DealsKanban.tsx`;
2. `animation-fill-mode: backwards` em vez de `both`.

**Nunca** adicione `transform`, `scale-*`, `rotate-*`, `filter` ou `backdrop-*`
em wrapper de kanban. `scale-105` num realce de drop zone basta para o bug voltar.

### O visual é Fluent 2, e a cor não é a da marca

Neutros e azul padrão do Fluent (`#0F6CBD`), que a empresa troca pela cor dela. Tudo sai de tokens em `src/index.css`:

- rampa `--marca-20 … --marca-160`; `--primary` é texto, ícone e traço, `--primary-fill` é
  fundo de botão e selo (no escuro são passos diferentes);
- raios `rounded-lg` (cartão), `rounded-md` (controle) e `--radius-menu`; altura de
  controle `h-control` (32px; 44px no toque) e de linha `row`;
- o carregamento de uma página é a FOTO dela (`foto-da-tela.ts`, `AreaDaPagina`): não se desenha
  esqueleto por tela. Tudo que espera usa `Skeleton`/`LoadingState`, porque é `.vx-esqueleto` que
  diz "ainda não"; giro ou `null` no lugar faz a página aparecer vazia. O que é fixo leva `data-fiel`;
  título que é dado (nome de pessoa, de negócio) leva `data-traco`, para não ir para o aparelho; vale
  o que estiver mais perto. Sem foto que sirva (primeira visita, versão nova, janela de outro tamanho),
  o `Ensaio` monta a mesma página escondida com `amostra.ts`, fotografa e desmonta. Por isso: consulta
  nova pede uma linha em `amostra.ts`, leitura é por `useQuery` (nunca `useEffect` + `useState`), tempo
  real não se assina com `useEnsaiando()`, e tela ou aba nova entra em `ensaio.test.tsx`;
- o aviso (`toaster.tsx`) é a pílula no alto: título curto e, no `detalhe`, de quem se trata;
- janela no centro anima por `vxJanelaEntra`/`vxJanelaSai`, nunca por `animate-in`, que troca o
  transform que a centraliza; componente baixado depois passa por `lazyChunk`, nunca `lazy`;
- espaço dos cartões igual em toda tela: `vx-respiro` por dentro (`--respiro`, 20px; muda com a
  densidade), `gap-4` entre eles, `pb-4` do título ao conteúdo; número do topo é
  `GradeDeIndicadores`, em cartões soltos;
- títulos por classe: `.vx-titulo-tela`, `-painel`, `-secao`, `-item`;
- ícones só por `src/components/icones.ts`, nunca `lucide-react` direto; o preenchido é a
  prop `filled`;
- cor de etapa vem da **posição** no funil (`--stage-1…6`), não de uma cor gravada.

Peças prontas ficam em `src/components/padrao`. Antes de criar outra, procure lá.

### A cor de destaque é trocável em tempo de execução

`ThemeContext` troca a rampa `--marca-N` conforme a escolha da pessoa
(`src/lib/cores-de-destaque.ts`). Nunca fixe um azul: use `hsl(var(--primary))`.

O login é sempre claro (`.vx-claro` no `AuthShell`), seja qual for o tema salvo: página branca, formulário à
esquerda e um filme na lateral direita (`FilmeDoAcesso`), com o mesmo fundo branco. Ele mostra telas do CRM com dados inventados:
não sugere ramo, chega depois do formulário, tem botão de pausa e não é baixado no celular.

O cumprimento e a frase da entrada saem de `auth/abertura.ts` (hora e dia do aparelho). Antes de entrar não se sabe
quem é: o aparelho guarda só o primeiro nome de quem entrou por último nele. Os botões do Google e da Microsoft
aparecem conforme o que está ligado no Supabase (`lib/api/contas-de-entrada.ts` lê `/auth/v1/settings`), sem nada para mudar aqui.
O Google devolve a pessoa a `/entrar`, no domínio do CRM (`lib/entrar-com-google.ts`), e não ao endereço do Supabase:
domínio novo precisa entrar nos "URIs de redirecionamento" do cliente no Google Cloud.
**Microsoft só com a declaração opcional `xms_edov` no Entra**: sem ela o Supabase aceita como confirmado o e-mail
que o dono de qualquer diretório escrever, e a pessoa entraria na conta, e na empresa, de outra.

### A marca da empresa veste o CRM

`organizations.settings.marca` guarda logo e cor; `marcaDeSettings` (`_shared/marca.ts`) é o único leitor,
na tela, no orçamento público e no e-mail. `VestirDaEmpresa` aplica dentro do `AppLayout` e desfaz ao sair:
o login nunca mostra a empresa de alguém. `rampaDaCor` guarda o matiz e copia a luminância do azul, então
qualquer cor passa no contraste. Havendo cor da empresa, a escolha pessoal em Aparência some.

O nome do produto vem de `PLATAFORMA` (`_shared/plataforma.ts`). "vionex" só sobra em chave técnica
(`vionex-theme`, instância do WhatsApp): trocá-la apagaria o que já está gravado.

### A escala de texto é a do Fluent, não a do Tailwind

Corpo 14/20 (`text-sm`), legenda 12/16 (`text-xs`), e `text-base` é 16/**22**. Os pesos são
dois: 400 e 600 (`medium` e `bold` também valem 600).

`cn()` usa um tailwind-merge estendido em `src/lib/utils.ts`. Classe nova no
`tailwind.config.ts` (como `h-control`) precisa entrar lá, ou `h-10` não a substitui.

### Espalhamento não dispara a checagem de propriedade excedente

`{...filters}` passando para uma API: renomear a chave de um lado só faz o filtro
**parar de filtrar em silêncio**, sem erro de tipo. Já aconteceu com
`ContactFilters.status` → `lifecycleStage`.

### Lista longa se desenha aos poucos, e linha é barata

- `useAosPoucos` mostra o começo e completa ao rolar; menu que se repete por linha é `MenuAoClicar`,
  que só monta no clique.
- `new Intl.*` e `toLocaleString` nunca dentro de componente ou função chamada por linha: o formatador
  é uma constante do arquivo. Refeito a cada vez, era metade do tempo de abrir Contatos.
- A busca da lista mostra a letra na hora e atualiza a lista em `startTransition`.
- `AuthContext` esvazia o cache do react-query ao sair ou trocar de conta.

### Listas sem paginação truncam em 1000 linhas, sem avisar

O PostgREST corta e não sinaliza. `useContacts({ pageSize: 1000 })` faz o
contato simplesmente não aparecer no select. Use `listAll`/`useAllContacts` ou
`listForPicker`, que paginam em blocos. Para consulta nova, `buscarEmBlocos`
(`src/lib/paginar.ts`).

### Lista, filtro e ficha aberta moram na URL

`useParametrosDaUrl` guarda busca, filtro, página e ficha, e `useRolagemGuardada` a posição
(elemento com `data-rolagem`): voltar do navegador devolve a lista como estava.

### Formulário não perde o que foi digitado

`useRascunho` guarda o texto por formulário e `useFechamento` pergunta antes de descartar.
Janela nova com campo usa os dois. Criar de qualquer tela é `useCriar()`, e não uma rota:
o formulário abre por cima e o foco volta para onde estava.

### Número zero não se mostra

Contador de menu, de aba e de bloco some quando é zero. A lista de Atividades abre no que
falta fazer, agrupada por prazo, e as concluídas ficam no seletor.

### A Plataforma lê o cadastro por uma função à parte
`plataforma_cadastros()` entrega marca, moeda, respostas das boas-vindas e dados do documento, escolhidos pelo nome: o resto de
`settings` não sai da empresa. Sem a função no banco, `cadastro` vem `undefined` e a tela NÃO acusa a empresa de não ter
preenchido (`semCadastro` só é verdade quando há resposta do banco). O que falta, quem vale chamar e as somas moram em
`src/components/plataforma/clientes.ts`. Pergunta nova nas boas-vindas entra também em `faltaNoCadastro` e na ficha.

### Erro tem uma tela só, e ela brinca
`ErrorBoundary` e `NotFound` desenham `TelaDeErro` (`src/components/erro/`): a turma cai com física própria (`fisica.ts`, sem
biblioteca, porque a tela aparece justamente quando algo não veio), dá para jogar, e o botão põe tudo no lugar antes de tentar
de novo. Falha pequena, de lista, usa `ErrorState`, com um deles sozinho. **Cada ficha tem o próprio `ErrorBoundary naFicha`**:
cair a ficha não derruba a lista. Os desenhos saem do Blender (`infra/personagens/turma.py`) para `public/personagens`, com nome
fixo: a aba aberta antes do deploy ainda os acha. Personagem novo tem dois olhos, uma boca e cara simpática; nada de chifre,
presa ou cara de mau. Os três primeiros (`DA_CASA`) estão em todo erro.

### `strictNullChecks` está ligado, e fica
A Plataforma caía com uma empresa só: `vizinhasDe` devolve `undefined` com menos de duas, e o TypeScript não avisava. Com ele
ligado, `cond && texto` vira `"" | …`: use ternário. Não troque o aviso por `!`.

### Ação reversível tem "Desfazer"

`useAcao({ desfazer })` em vez de um "tem certeza?" para o que dá para voltar atrás.
Confirmação fica para o que não volta. Atalho de teclado novo entra em
`components/atalhos/atalhos.ts`, e as letras de página saem de `PAGINAS`.

### Funções de formato não vão direto no `.map`

`valores.map(formatarMoeda)` passa o índice como moeda. Escreva `(v) => formatarMoeda(v)`.

### Número digitado e data sem hora têm leitor próprio

"1.500,00" lido com `Number` ou `parseFloat` vira `NaN` ou 1,5: use `CampoDeValor` ou
`lerNumero`. `new Date("2026-12-22")` é meia-noite em UTC e volta um dia no Brasil: use
`lerData`, e `paraCampoDeDataHora` para preencher `datetime-local`.

### Uma chamada de `setSearchParams` por ação

A segunda parte do endereço antigo e desfaz a primeira.

### `e instanceof Error ? e.message : String(e)` produz `[object Object]`

`PostgrestError` é objeto simples, não instância de `Error`. Use
`mensagemErro(e)` de `src/lib/erro-supabase.ts`, que lê `message`/`details`/`hint`
e traduz os códigos que merecem frase própria.

**O que isso causou:** uma violação de chave estrangeira perfeitamente
diagnosticável apareceu como `[object Object]`, em 12 lugares de 6 telas.

### O título da aba do navegador tem um dono só

`TituloDaAba` escreve só o nome da página, a partir do menu e de `secoes.ts`. Página cujo nome é um
dado usa `useTituloDaAba`. Rota nova fora do menu entra em `FORA_DO_MENU` (`lib/titulo-da-aba.ts`).
- **Frases:** curtas, em português de conversa. Sem travessão (—), sem " · " entre pedaços (vírgula resolve),
  "Não deu para…" no lugar de "Não foi possível…". Vazio fica vazio, e indicador sem número diz "Sem dados".
  Inglês do banco vai para o console, por `mensagemErro`. Quem confere é `src/test/frases.test.ts`.

---

## Onde cada coisa mora

Páginas que se repetiam foram juntadas; os endereços antigos redirecionam em `App.tsx`.

| Assunto | Onde |
|---|---|
| Menu, abas do celular e trilha | `src/components/layout/navegacao.ts`, fonte única |
| Configurações, Equipe, Conexões | uma tela só, listada em `src/components/settings/secoes.ts` |
| Leads | Contatos com o filtro `?estagio=lead` |
| Previsão | uma visão do Pipeline |
| Início | `src/pages/Dashboard.tsx` e `components/inicio`: vendas (`vendas.ts`, função pura) e o que fazer hoje. Análise de período livre fica em Relatórios |
| Métricas do período (o antigo painel) | Relatórios, abas Visão geral e Atendimento (`PainelDoPeriodo.tsx`) |
| Marketing | aba de Relatórios, só para `owner` e `admin` |
| WhatsApp e Instagram | Atendimento › Conversas |
| E-mail | Atendimento › Caixa de e-mail (`/inbox`). Não entra nas Conversas |

`/settings/email` e `/settings/integrations` são os retornos do OAuth: não renomeie.

- **Orçamentos:** a escrita da resposta é condicionada a `decidido_em is null`, para a equipe
  e o cliente não se atropelarem. Quem abre o link logado na empresa que mandou é reconhecido
  pela sessão (`ehDaEquipe`): não conta visita e não responde.
- **Orçamento por link:** a regra toda fica em `_shared/orcamento/atender.ts` (a função é só a casca)
  e a conta em `_shared/orcamento/conta.ts`, a mesma da tela, da página do cliente e do comprovante.
  Editar é pela RPC `editar_orcamento` (dados e itens numa transação, com a `revisao` que a tela
  abriu). Item tem `tipo` (incluido, opcional, alternativa) e só soma o que está `escolhido`.
  `pergunta_em` preenchido é cliente esperando resposta. O que acontece no link vai para
  `orcamento_eventos`, que avisa a equipe ao vivo (`AvisosDoOrcamento`). A chave Pix é
  `settings.recebimento`, só o proprietário muda.
- **Prévia do link no WhatsApp:** `infra/cartao-do-link.ts`, servido por `api/cartao.ts` (Vercel) e
  `infra/cloudflare/servidor.ts`. Leitor novo entra em `LEITORES_DE_LINK` e no `vercel.json`.
- **Caixa de e-mail:** a ação vai ao Gmail antes do banco. A lista não traz o corpo.
- **Conexões:** o segredo nunca vai para a configuração que o navegador lê; tela chama função
  por `chamarFuncao`, que devolve o erro real.
- **Rascunho do Atendimento** é por conversa, e a leitura fica em `lida_em`.

---

### Serve a qualquer nicho

Exemplo de campo, segmento de fábrica e modelo de funil não citam ramo nenhum
(`src/test/crm/qualquer-nicho.test.ts`). Os campos de saúde do contato só aparecem para quem
liga em Campos personalizados (`useCamposDeSaude`) ou onde já há dado gravado. O que for
próprio de um ramo é campo personalizado, não coluna nova.

---

## Métricas do painel

Cada tabela guarda **a intenção e a conclusão** em campos separados, e é a
conclusão que conta:

| Tabela | O que diz que aconteceu |
|---|---|
| `activities` | `completed_at IS NOT NULL`, e janela pela **conclusão** |
| `emails` | `status = 'sent'` (nasce `'sending'`), janela por `sent_at` |
| `whatsapp_messages` | `status IN ('sent','delivered','read')` |
| `deals` | oportunidade = **saiu da etapa de entrada** |

Contar por `created_at` faz um mês fechado mudar depois de fechado. Contar sem
filtrar conclusão faz reunião agendada para semana que vem virar abordagem feita
hoje.

A etapa de entrada é identificada pelo **menor `order`**, nunca pelo nome — o
rótulo é editável numa tela de configuração.

Card, gráfico, lista e tabela por responsável contam a mesma coisa em **quatro funções
SQL** (`sdr_metrics`, `sdr_series`, `sdr_metric_leads`, `sdr_by_owner`). Mudar uma exige
mudar as quatro, ou o painel se contradiz. Há testes travando isso.

`deals.oportunidade_em` é gravado pelo trigger `deals_marca_conclusao`: a tela não escreve.
`close_date` é a previsão enquanto o negócio está aberto e o dia do fechamento depois, que o
mesmo trigger preenche. Dia e mês são contados no fuso do Brasil, não em UTC.

O painel só mostra métrica que tem de onde medir, e cada número aparece uma vez.

---

## Fluxo de trabalho

### O lint tem 28 avisos e nenhum erro

Os avisos são quase todos `react-refresh/only-export-components`. O número não pode subir:

```bash
npx eslint src | tail -3
```

### `zsh` não faz word-splitting de variável não citada

`F="a.ts b.ts"; eslint $F` passa a string inteira como **um** argumento. Liste os
arquivos explicitamente ou use array.

### `/tmp` é bloqueado

Use o diretório de scratchpad da sessão.

### Edge function precisa de deploy manual

```bash
npx supabase functions deploy <nome> --project-ref kschuwekbrrwmhzinsrv
```

O frontend sobe pela Cloudflare (`wrangler.jsonc`; a Vercel sai quando o domínio novo estiver no ar); **as duas metades não chegam juntas**. Mudança que
depende das duas precisa de ordem pensada.

Cada função **empacota a própria cópia** de `_shared/*`: mexer em código
compartilhado exige redeployar todos os consumidores.

### Supabase Edge Functions rebaixam `text/html`

O runtime troca por `text/plain` + `nosniff` (anti-phishing no domínio
compartilhado). Página HTML servida por função aparece como código-fonte. JSON e
302 passam.

### Verificação completa

```bash
npm run typecheck && npm test && npm run build
```

---

## Como escrever teste aqui

Muita coisa deste projeto quebra **em silêncio** e não aparece em captura de
tela. Os testes que pegam isso leem arquivo e conferem invariantes:

- embeds contra os tipos gerados (`src/test/api/embed-com-fk.test.ts`)
- o que cada gravação manda ao banco, e em que ordem (`src/test/api/gravacoes.test.ts`,
  com o supabase falso de `banco-de-mentira.ts`)
- critérios de métrica idênticos entre as funções SQL
- o que o dnd-kit precisa: spread de `attributes`/`listeners`, ordem do
  `onPointerDown`, ids `"won-drop"`/`"lost-drop"` (comparados por **string**,
  então renomear não dá erro de tipo)
- nenhuma tela reintroduzindo o padrão do `[object Object]`

**Ignore comentários ao varrer código.** Um teste que proíbe `X` reprova o
comentário que explica por que não usar `X` — e aí fica impossível documentar a
armadilha. Todos os testes de varredura aqui removem comentários antes.

**Prefira lista explícita a varredura genérica.** Uma tentativa de extrair "texto
visível" de `.tsx` por regex reprovou 20 arquivos de uma vez, nenhum por rótulo
errado: pegava nome de tabela em `.from()`, caminho de import e — pior —
genéricos do TypeScript, porque `useState<Stage[]>` tem um `>` e um `<`. Sem
parser de JSX, um scanner desses ou deixa passar o que importa ou grita sem
motivo. Teste que grita sem motivo é teste que alguém desliga.

## Automações prontas e tags

- As três automações de Configurações › Automações (`automacoes_prontas`) rodam NO BANCO,
  por gatilho e `pg_cron`, sem fila nem chave. O motor antigo (`automations`,
  `process-automation`) é outro: ligar a mesma regra nos dois cria a tarefa em dobro.
- Planilha (`metadata.importado_em`) não dispara nada: importar mil contatos criava mil tarefas.
- Cada gatilho engole a própria falha e anota em `ultimo_erro`. Automação quebrada nunca
  impede um cadastro ou um negócio ganho.
- `activities.automacao` diz qual delas criou a tarefa; é por ela que desfazer a venda apaga
  só o que a automação criou, e que a tarefa do lead novo não conta como contato.
- Gatilhos rodam em ordem ALFABÉTICA: `pronta_*` vem depois dos que dão responsável ao lead.
- Os padrões estão no SQL e em `src/lib/automacoes-prontas.ts`; um teste confere que batem.
- `tag_ids` só existe em `contatos_com_ultimo_contato`. Quem recriar a visão leva a coluna.

## Fluxo automático do WhatsApp

- Atendimento › Fluxo automático (`/atendimento/fluxo`, só quem administra). A empresa desenha
  blocos e setas; tudo mora em `atendentes.config`, uma linha por empresa.
- O que cada bloco faz está em `andar`, em `supabase/functions/_shared/atendente/fluxo.ts`. O
  servidor e o "Testar" da tela usam a MESMA função (a tela importa por `src/lib/atendente.ts`).
  Bloco novo entra ali, em `saidasDe`, `problemas` e no `catalogo.ts`, sem Deno, banco ou relógio.
- Mensagem é uma lista de `partes` (texto, imagem, vídeo, áudio, arquivo, pausa); a pergunta tem `texto`
  e, em `partes`, o que vai antes dela. Publicar a tela antes das funções faria o servidor antigo ignorá-las.
- Pergunta com `opcoes` sai por `enviarOpcoes`: botões ou lista na API oficial, numerada no QR code. O
  WhatsApp corta o nome (20 letras com até 3, 24 na lista), e `caminhoPorTexto` entende o nome cortado.
- Arquivo do fluxo fica no bucket privado `fluxo`, em `<org_id>/`. O endereço é assinado na hora do envio,
  e `atender.ts` recusa caminho de outra pasta.
- `base.ts` não importa nada em tempo de execução: `regras.ts` usa `MODELOS` ao carregar, e um
  import circular ali quebra só em produção, conforme a ordem dos arquivos.
- `whatsapp_messages.automatica` diz quem escreveu: nulo é pessoa, `sequencia` é o motor antigo, o
  resto é o tipo do bloco. Todo envio automático novo precisa preenchê-la, ou conta como gente nas
  métricas, muda o lead para "contatado" e cala o fluxo.
- Quem recriar as funções `sdr_*` lê `whatsapp_das_pessoas`, e não `whatsapp_messages`.
- Uma pessoa sempre vence: respondeu ou assumiu, o fluxo se cala por `equipe.pausa_horas`
  (`estaComEquipe`).
- A resposta é reservada no banco (`reservar_atendimento`) e cada texto é anotado ANTES do seu
  envio: é assim que o eco do QR code é reconhecido como automático.
- "Não respondeu" sai de `prazo_em`, pelo `pg_cron` `atendente-prazos`, que chama a função
  `atendente` com a chave de serviço do Vault (a mesma do Gmail). Sem o segredo, não dispara.
- A chave da IA é da empresa (`atendente_secrets`); sem ela, vale a do telefone.
- O quadro é `@xyflow/react`, só no pedaço destas páginas. Quem escuta teclado ao lado dele leva a
  classe `nokey`: sem ela, Backspace num botão do painel apaga o bloco escolhido.

## Fluxos do Instagram

- `/atendimento/fluxo/instagram`: vários por empresa, em `instagram_fluxos`, cada um com um `gatilho` (direct,
  comentário, resposta ao story, marcação, live). O quadro (`Construtor`), `andar` e o teste são os do WhatsApp;
  `canalDo(fluxo)` diz qual é: com gatilho, é Instagram.
- Horário, fuso, IA e equipe moram em `atendentes.config` e valem para os dois canais. Quem grava por aqui
  mescla e não manda `ligado`, senão mexe no fluxo do WhatsApp.
- Quem só comentou recebe UMA mensagem de texto (`numaMensagemSo`) até responder no direct. É regra da Meta: o
  segundo envio volta com erro. `antesDaResposta`, em `problemas`, avisa no quadro o que não vai sair.
- Vários servem: vence o mais específico (`escolherFluxo`), e no empate o mais antigo. `encobertoPor` avisa na lista.
- `instagram_disparos` reserva o evento antes de agir: a Meta repete o aviso, e a pessoa comenta várias vezes.
- O eco do nosso envio chega como mensagem da empresa. É `automatica` preenchida que impede que ele pareça gente.
- Comentário (`message_type` `comment`) nasce lido, não abre a janela de 24 horas e não deixa ninguém "aguardando".
- A conversa automática do Instagram usa a mesma tabela, com a chave `ig:<id da pessoa>` no lugar do telefone.
- Repostar no story sem marcar o @ não gera aviso nenhum da Meta: não há o que automatizar.
- Comentários exigem `instagram_business_manage_comments` (acesso avançado) e os campos `comments` e
  `live_comments`. Conta conectada antes disso fica com `le_comentarios` falso, e a tela pede para reconectar.

## IA para a equipe

- É de plano. `ia_da_empresa.ligada` nasce falso e só a plataforma muda; a tela esconde o botão, mas quem
  barra é `abrirIa` (`_shared/assistente/uso.ts`), por onde toda ajuda da IA à equipe tem de passar.
- A chave é a da plataforma (`ANTHROPIC_API_KEY`), com `limite_mensal` reservado antes da chamada e
  devolvido se falhar. Empresa com chave própria em `atendente_secrets` usa a dela, sem contar.
- A função `assistente` lê a conversa e a ficha com a sessão de quem pediu (RLS), nunca com a do servidor.
  Não envia nem grava: a resposta vai para o campo, e a pessoa revisa.
- `useAjudaDaIa` guarda um estado por conversa: a resposta chega segundos depois, com outra talvez aberta.
  Texto escrito durante a espera nunca é substituído.
- O brilho da caixa (`.vx-ia`) usa `--ia-1…3`, da lista em `brilho-da-ia.ts`; a pessoa escolhe em Aparência.
- O que o cliente escreveu entra no pedido como dado: tire as marcas (`limpo`) antes.

### O agente (`/agente` e o painel ao lado)

- As consultas (`_shared/agente/consultas.ts`) usam a sessão de quem perguntou: ele vê o que a pessoa vê.
  A sessão do servidor só guarda conversa, chave e contagem (`limite_agente`, separado do das sugestões).
- Ele nunca altera nada. Propõe um cartão (`propostas.ts`); o clique marca com `decidir_acao_do_agente`
  (dois cliques contam um) e só então o navegador grava, com a sessão da pessoa. Falhou, o cartão volta a valer.
- Só o servidor escreve em `agente_mensagens`: se o navegador pudesse, daria para forjar um cartão.
- `agente_altera` (todos, administradores, ninguém) vale para tarefa, etapa e orçamento. Preparar mensagem
  é de todos: ela para no campo do Atendimento, e quem envia é a pessoa.
- Link na resposta só abre registro que apareceu numa consulta (`conferirLinks`); o resto vira texto.
- A tela diz o que mostra com `<BotaoDoAgente recorte="…" />`. O registro aberto sai do endereço
  (`registroDaTela`): tela nova com ficha precisa entrar ali.
- `/agente` e a seção das Configurações dependem do plano. `useIaNoPlano` é `undefined` enquanto carrega:
  mandar embora nessa hora tira da página quem tem direito.
- Com uma ficha aberta, a FICHA passa por cima da lista e o agente fica ao lado. O CSS decide (`.vx-agente`),
  e `useListaEstreita` recebe quantos painéis estão ao lado.

## Ligação pelo CRM

- O telefone é da EMPRESA (`telefonia_contas`; chaves em `telefonia_secrets`, que o navegador não
  lê). O navegador manda só o contato: quem escolhe o número a discar é a função `ligacao`.
- `encerrar_ligacao` cria UMA atividade `call` por ligação. Não atendida leva
  `automacao = 'ligacao_sem_resposta'`, e por isso o lead não vira contatado.
- `ligacao-webhook` roda sem JWT: quem prova a origem é a assinatura da Twilio e, na transcrição,
  um selo por ligação. Publicar com `--no-verify-jwt` (já está no `config.toml`).
- O histórico usa a transcrição da GRAVAÇÃO. A conversa ao vivo (`ao-vivo.ts`) é só para a tela e
  não é guardada; se falhar, a ligação segue. Ela só liga em empresa que grava.
- O volume da voz passa por `ref` e variável CSS (`--voz`, `--lado`), nunca por estado: chega 20
  vezes por segundo. O SDK da Twilio tem chunk próprio (`operadora`) e só desce ao ligar.
- A barra (`.vx-ligacao`) fica por cima das gavetas. Todo `Sheet`/`Dialog` passa por
  `foraDaLigacao`, senão desligar fechava a ficha.

## Ficha ao lado da lista

- **Ficha de registro abre por `JanelaDaFicha`** (contato, empresa, orçamento), e não por `Sheet`
  direto: a partir de 1280px ela se encaixa ao lado da página, sem véu, e a lista segue clicável;
  abaixo disso é a gaveta. Formulário e configuração continuam em `Sheet`.
- Com ela ao lado, quem troca de registro ou de página por código passa por `comLicenca`
  (`lib/ficha-aberta.ts`), senão o que está digitado na ficha some. Link comum já está coberto.
- Coluna que pode sair com a ficha aberta leva `vx-col-folga`; a linha aberta, `vx-linha-aberta`.
