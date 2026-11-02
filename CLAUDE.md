@AGENTS.md

# Vida Viva

Sistema interno da ação social (dia de ação, ex.: 12/12/2026) para cadastrar e acompanhar
famílias atendidas e controlar doações, estoque e entregas por área. Usado por voluntários,
muitas vezes no celular e com pressa — telas simples, em português, sem perder o que foi digitado.

## Stack

- Next.js 16.4 (App Router, `cacheComponents: true`, `partialPrefetching`), React 19.3, Tailwind 4 via `@tailwindcss/turbopack`
- Postgres na Neon (URL "pooled") com Drizzle ORM + `node-postgres` ([src/db/index.ts](src/db/index.ts)); deve funcionar também com Postgres local
- Zod 4 para validação, `jose` para sessão (JWT em cookie), `bcryptjs` para senha

## Comandos

```bash
npm run dev           # servidor local
npm run typecheck     # tsc --noEmit
npm run lint
npm run db:generate   # gera migration a partir de src/db/schema.ts (pasta drizzle/)
npm run db:migrate    # aplica migrations
npm run db:seed       # cria admin (ADMIN_* do .env) e catálogo de categorias; idempotente
npm run db:demo       # dados de demonstração (NUNCA em produção); requer db:seed antes
npm run db:demo:apagar  # remove só a demonstração
```

Demonstração ([scripts/seed-demo.ts](scripts/seed-demo.ts)): tudo fica preso a voluntários `*@demo.vidaviva.local`
(senha `demo1234`) e a eventos com "(demo)" no nome — é por isso que o apagar encontra o que remover.
Sorteio com semente fixa. A demo também monta a escala do evento de novembro. Os mínimos de estoque de Calçado, Agasalho, Brinquedo e Cesta básica são definidos
pela demo e zerados pelo apagar.

Variáveis em [.env.example](.env.example): `DATABASE_URL`, `SESSION_SECRET` (≥ 32 caracteres), `ADMIN_NAME/EMAIL/PASSWORD`.

Banco em desenvolvimento: Postgres 17 local no Docker (container `vidaviva-db`, volume `vidaviva-pgdata`,
`postgresql://vidaviva:vidaviva@localhost:5432/vidaviva`). Depende do Docker Desktop estar aberto
(`systemctl --user start docker-desktop`). A migração para a Neon está planejada para depois: trocar
a `DATABASE_URL` pela URL "pooled", rodar `db:migrate` e `db:seed`.

## Arquitetura e convenções

- **Acesso**: [src/proxy.ts](src/proxy.ts) (o antigo middleware) só faz checagem otimista de sessão. A permissão real
  é checada de novo em toda página e toda action via [src/lib/auth.ts](src/lib/auth.ts):
  `requireUser`, `requireArea(area, { coordinator })`, `requireAdmin`. Sem permissão → `/sem-acesso`.
- **Áreas**: `CADASTRO`, `ROUPAS`, `KIDS`, `CESTAS` (enum `area`); papel por área `COORDENADOR` | `VOLUNTARIO`.
  Admin vê tudo. Novas áreas (SAUDE, BELEZA, JURIDICO) entram no enum depois.
- **Dados**: leituras ficam em `src/lib/data/*.ts` (`server-only`); escritas são Server Actions em `actions.ts`
  ao lado da página (`"use server"`).
- **Formulários**: usar `ActionForm` ([src/components/action-form.tsx](src/components/action-form.tsx)), que não limpa os
  campos quando dá erro. No servidor: `formToObject` ([src/lib/forms.ts](src/lib/forms.ts)) → `schema.safeParse` →
  em erro, retornar `{ errors: fieldErrors(...), message }` (`FormState` em [src/lib/validations.ts](src/lib/validations.ts)).
  Para tratar erros do Postgres, usar `isUniqueViolation(err, "nome_constraint")` e `isForeignKeyViolation`.
- **UI**: componentes base em [src/components/ui.tsx](src/components/ui.tsx) (`Button`, `Field`, `Input`, `Select`, `Card`,
  `PageHeader`, `Badge`, `FormMessage`...). Rótulos dos enums ficam em [src/lib/constants.ts](src/lib/constants.ts) — não espalhar strings.
- **Texto**: `normalizeName` (busca sem acento, coluna `search_name`), `onlyDigits`, `isValidCpf`, `formatCpf/Phone/Date`, `ageFrom` em [src/lib/text.ts](src/lib/text.ts).
- **LGPD**: toda mudança relevante chama `audit(...)` ([src/lib/audit.ts](src/lib/audit.ts)), dentro da mesma transação quando houver.
  O consentimento fica gravado na família (`consentAt`, `consentVersion` = `CONSENT_VERSION`, `consentCollectedBy`).
  `socialNotes` só pode ser visto pela área CADASTRO. CPF inteiro também: para as outras áreas `getFamily` já devolve
  mascarado (`maskCpf`, `***.456.789-**`) e, na edição de pessoa, o CPF gravado fica travado (a action ignora o campo).
  A busca por CPF continua valendo para todos (compara no servidor; o resultado não mostra o CPF)
- **Estoque**: o saldo é sempre a soma de `stock_movements` (+ entrada / − saída). Nunca guardar ou editar saldo.
  O mesmo motor serve ROUPAS, KIDS e CESTAS. Uma entrega (`distributions` + `distribution_lines`) gera
  movimentos `SAIDA_ENTREGA`. `distribution_rules` limita a quantidade por pessoa no evento (com `categoryId` nulo = limite total da área);
  um coordenador pode liberar exceção (`overrideBy`, `overrideReason`). O banco garante uma cesta por família por mês.
- Comentários no código são curtos, em português, e explicam o porquê.

## Estado atual (nov/2026)

Pronto (base commitada na branch `feat/base-cadastro`):
- Login/logout, sessão de 12h, controle por área
- Famílias: busca (nome/CPF/telefone/nº da ficha), cadastro rápido com aviso de duplicados, ficha completa,
  membros, acompanhamentos (visitas/ligações)
- Voluntários (admin): cadastro, edição, áreas e papéis
- Eventos (admin): cadastro e evento ativo (`getActiveEvent`)
- Schema completo + migration `0000_inicial` + seed
- Estoque (`/estoque/[area]`, área = roupas | kids | cestas; leitura em [src/lib/data/stock.ts](src/lib/data/stock.ts),
  actions em `src/app/(app)/estoque/actions.ts`):
  - saldo por categoria e variante + últimas doações
  - `/doacao`: lote com várias linhas. A variante (`items`) é criada ou reativada por upsert na
    primeira doação — não existe tela de cadastro de item. O tamanho é texto livre com sugestões
    (`SIZE_SUGGESTIONS`), gravado em maiúsculas. Categoria `NENHUM` grava tamanho `""`
  - `/categorias` (coordenador): criar e ativar/desativar
  - `/itens/[itemId]`: histórico de movimentos e saída avulsa. Qualquer voluntário da área lança
    `SAIDA_DOACAO` ("Doado"); coordenador também lança `DESCARTE` ou `AJUSTE_CONTAGEM` (informa a contagem
    e o sistema lança a diferença)
  - `/doados`: "Doado" sem destinatário fica pendente. Depois informa uma família (vira `distributions`,
    entra no histórico dela; cesta conta como a do mês) ou um nome livre (`stock_movements.recipient`)
  - `/importar` (coordenador): planilha .xlsx/.csv (até 2 MB, 2000 linhas) → prévia com erros por linha →
    confirma → vira um lote de doação "Planilha: <arquivo>". Leitura em [src/lib/stock-import.ts](src/lib/stock-import.ts)
    (`read-excel-file` fixado em 9.3.12; colunas reconhecidas por apelido, sem acento; linha com quantidade 0
    é ignorada). Modelo CSV em `/importar/modelo`. Com qualquer erro, nada é importado.
    `next.config.ts` sobe `serverActions.bodySizeLimit` para 3 MB por causa disso
  - `saveDonation` (em actions.ts) grava lotes em poucas consultas (upsert em massa) — usado pela doação manual e pela importação
  - `/entrega`: busca a família → tela de caixa (cards de produto → carrinho → finalizar). Em ROUPAS/KIDS
    a pessoa é opcional: sem pessoa, a entrega é da família e o limite vira `maxPerPerson × pessoas da casa`
    contando tudo o que a família levou no evento. CESTAS sempre por família (`referenceMonth`, uma por mês).
    Usa `lockBalances` (advisory lock por item, e pela pessoa ou família) para não deixar o saldo negativo nem
    estourar o limite em entregas simultâneas. Acima do limite, só coordenador libera, com motivo
  - Estoque mínimo por categoria (`categories.min_stock`, editado em `/categorias`): abaixo dele, alerta
    "Acabando" na tela do estoque e no relatório (`getLowStock`)
  - `/limites` (coordenador, não vale para CESTAS): `distribution_rules` do evento ativo. Categoria vazia = total da área.
    Sem evento ativo, a entrega é registrada sem limite

- Relatórios (`/relatorios/[tipo]`, tipo = evento | periodo | estoque | familias; CSV em `/relatorios/[tipo]/csv`).
  Montados em [src/lib/reports.ts](src/lib/reports.ts) como `{ tiles, tables }`, usados pela tela e pelo CSV.
  Acesso: admin vê tudo; coordenador vê as áreas que coordena (`reportAreas`); "por família" só admin ou
  coordenador de CADASTRO. Datas filtradas no fuso de São Paulo
- Visual: shadcn/ui (componentes em `src/components/shadcn`, alias `ui` no [components.json](components.json) — NÃO
  confundir com o nosso `src/components/ui.tsx`), Recharts (via `src/components/shadcn/chart.tsx`) e lucide-react.
  Menu lateral em [src/components/app-sidebar.tsx](src/components/app-sidebar.tsx). Tema em `src/app/globals.css`:
  tokens shadcn em `:root`, marca `brand-*`, destaque `sun-*`, cor por área `area-*` e séries `chart-*`
  (paletas dos gráficos validadas para daltonismo — trocar só revalidando). Use `brand-*`, nunca `emerald-*` direto
- Painel na página inicial (`src/app/(app)/page.tsx`, dados em [src/lib/data/dashboard.ts](src/lib/data/dashboard.ts)):
  indicadores, gráficos (só coordenador/admin, nas áreas que coordena), "Precisa de atenção"; atualiza a cada 5 min (pausa com a aba escondida; ao voltar, só atualiza se já passou o intervalo)
- Atendimentos (`/atendimentos/[area]`, área = saude | juridico | beleza; migration 0004): sem fila e sem vagas,
  o voluntário registra depois de atender — família → pessoa (obrigatória) → tipo de serviço → observação livre.
  Tipos por área em `service_types` (sugeridos no `db:seed`; coordenador edita em `/tipos`). A observação é
  sigilosa: só quem é da área lê (na ficha da família os outros veem "Observação restrita"); não vai para a
  auditoria; relatórios mostram só contagens. Dados em [src/lib/data/services.ts](src/lib/data/services.ts).
  Busca de família compartilhada em [src/components/family-search.tsx](src/components/family-search.tsx)
- Programa de cestas (`/programa-cestas`, sem migration: `basket_enrollments` já existia). Lista por status
  (em avaliação → ativa ⇄ pausada → encerrada) e seção "Programa de cestas" na ficha (`#cestas`). Qualquer um de
  CADASTRO ou CESTAS indica a família; coordenador de CADASTRO ou de CESTAS aprova/recusa/pausa/reativa/encerra
  (`canSeeBasketProgram`/`canDecideBasketProgram` em auth.ts; transições em `ENROLLMENT_TRANSITIONS`). O motivo da
  indicação é dado social: não vai para a auditoria e só CADASTRO/CESTAS veem. Dados em [src/lib/data/baskets.ts](src/lib/data/baskets.ts).
  A entrega de cesta exige inscrição `ATIVA`; sem ela, só coordenador de CESTAS libera, com motivo (`overrideBy`/
  `overrideReason`). A doação avulsa ("Doado") atribuída depois a uma família NÃO checa inscrição — registra um fato
  já ocorrido
- Ficha da família mostra as entregas de todas as áreas (`listFamilyDistributions` em stock.ts, últimas 50) com os
  itens, o evento e quem entregou. Todos veem; o motivo de uma liberação só quem é da área da entrega
- Escala de voluntários (`/escala` e `/escala/[area]`, qualquer área; migration 0005): por evento (`?evento=`, padrão
  o ativo), cada setor tem postos (`volunteer_slots`: nome + quantos precisa) e quem está escalado
  (`volunteer_assignments`: um usuário com login OU só nome/telefone de quem não tem conta). Coordenador da área
  monta (criar/excluir posto, mudar o necessário, escalar/tirar, copiar postos de outro evento sem as pessoas);
  quem é da área só vê. Falta = soma posto a posto (sobra num posto não cobre outro). Avisa quem já está em
  outro posto no mesmo evento. Painel mostra "Escala: faltam N" nas áreas que o usuário coordena.
  Horários (migrations 0006 e 0008): um card por posto; o `needed` é quantas pessoas o posto precisa AO MESMO
  TEMPO, e o horário é de cada pessoa escalada (`volunteer_assignments.start_time/end_time`; sem horário = dia
  todo). `coverage()` calcula quantas pessoas há em cada faixa do dia; a falta do posto é a do horário mais vazio.
  O evento tem horário da ação opcional (`events.start_time/end_time`, editável em /eventos) que fecha as pontas
  do dia (sem ele, só se veem faixas entre turnos escalados). Limitação: com horário da ação, todo posto é
  cobrado do começo ao fim — posto que só funciona parte do dia deve ter as pessoas "dia todo" ou ficar fora.
  A mesma pessoa pode voltar ao posto em outro horário; horários que se cruzam no mesmo posto são barrados, em
  postos diferentes só aparece o aviso. "Sua escala" no painel (turno atual com selo "Agora"). Impressão em
  `/imprimir/escala?evento=&area=` (fora do layout com menu; um setor por folha, por posto: horário | nome, com
  linhas "__:__ às __:__" para as vagas; telefones só com `telefones=1` e só para coordenador)
- Segurança (migration 0007):
  - Sessão com versão: `users.session_version` vai no JWT (`v`) e `getCurrentUser` compara. Trocar senha (mantém
    a sessão atual), reset pelo admin, desativar e "Sair de todos os aparelhos" sobem a versão e derrubam os
    cookies antigos. O proxy NÃO tira ninguém do `/login` (o cookie pode estar revogado); a própria página checa
  - Rate limit no Postgres (`rate_limits`, chave em hash; [src/lib/rate-limit.ts](src/lib/rate-limit.ts)): login por
    e-mail (5 erros/15 min) e por IP (30/15 min, folgado por causa do Wi-Fi da igreja), senha atual errada,
    importação e CSV. Login com e-mail inexistente roda o bcrypt mesmo assim (tempo não denuncia contas)
  - Cabeçalhos em `next.config.ts`: CSP sem nonce (nonce deixaria tudo dinâmico), frame-ancestors none, nosniff, HSTS
  - Actions de estoque/atendimento usam `requireStockArea`/`requireServiceArea` (a área chega do navegador via bind)
  - CSV neutraliza fórmulas (`=`, `+`, `-`, `@`); use `Object.hasOwn` para checar chave vinda da URL
  - O admin criado pelo `db:seed` é obrigado a trocar a senha no primeiro acesso
- Auditoria (`/auditoria`, só admin): linha do tempo legível com filtros (quem, o quê, ação, período) e
  paginação. Textos em [src/lib/audit-labels.ts](src/lib/audit-labels.ts) — ao criar um `audit()` com ação ou
  entidade nova, inclua o rótulo lá. Também registra LOGOUT e LOGIN_FAILED (com o e-mail tentado).
  `audit()` aceita `userId: null` (tentativa com e-mail inexistente). Dados da demo não geram auditoria
- Senhas: o admin não digita senha. O cadastro (e "Gerar nova senha temporária" na edição) cria uma temporária
  ([src/lib/password.ts](src/lib/password.ts), ex.: `casa-verde-427`) mostrada uma vez, e marca
  `users.must_change_password` (migration 0003). Com a marca, `requireUser` redireciona tudo para `/trocar-senha`
  (fora do menu; a action `changePassword` em `src/app/trocar-senha/actions.ts` não pede a atual nesse caso).
  "Alterar minha senha" fica em `/conta/senha` (menu do usuário no rodapé do menu lateral)
- Logo da igreja em `public/brand/` (`semeando-familia.png` azul-marinho para fundo claro, `semeando-familia-branca.png` para o menu,
  `semeando-familia-simbolo*.png` só o símbolo; ao trocar a imagem, troque o nome do arquivo — o Next guarda cache pelo nome); ícone da aba em `src/app/icon.png`. Em `:root` do globals.css use cores
  literais: o Tailwind só emite `--color-*` que aparecem em classes/código, e `var()` de uma não emitida fica vazio
- Dev: se o `next dev` servir algo antigo (export "is not a function" numa rota, ou CSS sem as classes novas),
  é cache do Turbopack — parar o servidor, `rm -rf .next` e subir de novo

Próximo:
1. Deploy: Vercel + Neon (planejado). Checklist: merge na `main` e repositório no GitHub; projeto Neon na região
   São Paulo (sa-east-1) com a URL "pooled"; na Vercel, funções na região `gru1` e variáveis `DATABASE_URL` e
   `SESSION_SECRET` NOVO (não reaproveitar o local); rodar `db:migrate` e `db:seed` contra a Neon (NUNCA
   `db:demo`); ativar regra de rate limit no Firewall da Vercel (proteção geral contra excesso de requisições); trocar a senha do admin no primeiro acesso; conferir o backup/restauração da Neon

Mantenha esta seção atualizada ao terminar cada etapa.
