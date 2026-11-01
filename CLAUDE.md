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
```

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
  `socialNotes` só pode ser visto pela área CADASTRO.
- **Estoque**: o saldo é sempre a soma de `stock_movements` (+ entrada / − saída). Nunca guardar ou editar saldo.
  O mesmo motor serve ROUPAS, KIDS e CESTAS. Uma entrega (`distributions` + `distribution_lines`) gera
  movimentos `SAIDA_ENTREGA`. `distribution_rules` limita a quantidade por pessoa no evento (com `categoryId` nulo = limite total da área);
  um coordenador pode liberar exceção (`overrideBy`, `overrideReason`). O banco garante uma cesta por família por mês.
- Comentários no código são curtos, em português, e explicam o porquê.

## Estado atual (nov/2026)

Pronto (ainda não commitado — só existe o commit inicial do Create Next App):
- Login/logout, sessão de 12h, controle por área
- Famílias: busca (nome/CPF/telefone/nº da ficha), cadastro rápido com aviso de duplicados, ficha completa,
  membros, acompanhamentos (visitas/ligações)
- Voluntários (admin): cadastro, edição, áreas e papéis
- Eventos (admin): cadastro e evento ativo (`getActiveEvent`)
- Schema completo + migration `0000_inicial` + seed

Próximo (schema já existe, falta tela):
1. Catálogo: `categories` / `items` (variantes por gênero, faixa etária e tamanho)
2. Entrada de doações (`donation_batches` → `stock_movements` `ENTRADA_DOACAO`) e consulta de saldo por área
3. Entrega no dia (ROUPAS/KIDS por pessoa, respeitando `distribution_rules`)
4. Programa de cestas: `basket_enrollments` (avaliação → ativa/pausada/encerrada) e entrega mensal

Mantenha esta seção atualizada ao terminar cada etapa.
