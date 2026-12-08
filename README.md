# Vida Viva

Sistema interno da **Ação Social Vida Viva** (Igreja Semeando Família) para cadastrar e acompanhar as famílias
atendidas e controlar doações, estoque e entregas no dia de ação.

Quem usa são voluntários, quase sempre no celular e com pressa. Por isso as telas são simples, em português, e
nenhum formulário perde o que foi digitado quando dá erro ou a internet cai.

## O que o sistema faz

- **Famílias**: busca por nome, CPF, RG, telefone ou nº da ficha; cadastro rápido ou completo com aviso de cadastro
  repetido; ficha da família com pessoas da casa e histórico de entregas e atendimentos.
- **Recepção**: marca a presença da família no evento (também é marcada sozinha no cadastro, na entrega e no
  atendimento).
- **Estoque** (Roupas, Kids e Cestas): doações, importação de planilha, saldo por categoria e tamanho, entregas
  com limite por pessoa, saídas avulsas, ajuste de contagem e barracas de brindes do Kids.
- **Atendimentos** (Saúde, Jurídico, Espaço Beleza e Espaço Social): registro do atendimento feito, com observação
  sigilosa da área.
- **Acompanhamento**: visitas, ligações, situação social e programa de cestas.
- **Escala de voluntários** por evento, com postos e horários.
- **Pesquisa de satisfação** anônima.
- **Relatórios** na tela, para imprimir e em planilha (.xlsx).
- **Administração**: voluntários e permissões por área, eventos e auditoria de tudo o que muda.

Cada voluntário tem papel por área (`COORDENADOR` ou `VOLUNTARIO`) e só vê o que a sua área precisa.

## Tecnologias

- [Next.js](https://nextjs.org) 16 (App Router, Server Actions, Cache Components) e React 19
- Tailwind CSS 4, shadcn/ui, Recharts e lucide-react
- PostgreSQL com [Drizzle ORM](https://orm.drizzle.team) (`node-postgres`)
- Zod para validação, `jose` para a sessão (JWT em cookie) e `bcryptjs` para senhas
- Hospedagem na Vercel (região São Paulo) e banco na Neon

> Esta versão do Next.js tem mudanças em relação às anteriores. Antes de mexer no código, consulte a documentação
> instalada em `node_modules/next/dist/docs/`.

## Como rodar no computador

Requisitos: Node.js 24 e Docker (para o Postgres local).

```bash
# 1. Dependências
npm install

# 2. Banco local
docker run -d --name vidaviva-db \
  -e POSTGRES_USER=vidaviva -e POSTGRES_PASSWORD=vidaviva -e POSTGRES_DB=vidaviva \
  -p 5432:5432 -v vidaviva-pgdata:/var/lib/postgresql/data postgres:17

# 3. Variáveis de ambiente
cp .env.example .env
# edite o .env: DATABASE_URL, SESSION_SECRET e ADMIN_*

# 4. Tabelas, administrador e catálogo de categorias
npm run db:migrate
npm run db:seed

# 5. (Opcional) dados de demonstração, só em banco local
npm run db:demo

# 6. Servidor
npm run dev
```

Abra http://localhost:3000 e entre com o `ADMIN_EMAIL` e o `ADMIN_PASSWORD` do `.env`. No primeiro acesso, o
sistema pede para trocar a senha.

### Variáveis de ambiente

| Variável           | Para quê                                                                                   |
| ------------------ | ------------------------------------------------------------------------------------------ |
| `DATABASE_URL`     | Conexão com o Postgres. Na Neon, use a URL "pooled" no app.                                 |
| `SESSION_SECRET`   | Segredo que assina a sessão (mínimo 32 caracteres): `openssl rand -base64 48`.             |
| `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Primeiro administrador, usado só pelo `db:seed`.                 |
| `SUPPORT_WHATSAPP` | Opcional. Número que recebe dúvidas pelo botão flutuante (só dígitos, com 55 e DDD).       |

Nunca envie o `.env` para o repositório.

## Comandos

| Comando                  | O que faz                                                                    |
| ------------------------ | ---------------------------------------------------------------------------- |
| `npm run dev`            | Servidor de desenvolvimento                                                  |
| `npm run build`          | Build de produção                                                            |
| `npm run typecheck`      | Checagem de tipos                                                            |
| `npm run lint`           | ESLint                                                                       |
| `npm run db:generate`    | Gera uma migration a partir de `src/db/schema.ts` (pasta `drizzle/`)          |
| `npm run db:migrate`     | Aplica as migrations                                                         |
| `npm run db:seed`        | Cria o administrador e o catálogo de categorias (pode rodar de novo)         |
| `npm run db:demo`        | Dados de demonstração (recusa banco que não seja `localhost`)                |
| `npm run db:demo:apagar` | Remove só os dados de demonstração                                           |
| `npm run db:backup`      | Cópia do banco do `.env` em `backups/`                                       |

Os comandos com final `:neon` (`db:migrate:neon`, `db:seed:neon`, `db:backup:neon`) leem apenas o arquivo
`.env.neon`, com a URL **direta** da Neon (sem `-pooler`), e servem para o banco de produção.

### Backup automático

`scripts/backup-auto-instalar.sh` agenda o backup da produção no computador de quem administra (timer do systemd,
sem sudo): todo dia às 07:00 e às 22:00 e, se o computador estiver desligado no horário, assim que ele voltar. O
registro fica em `backups/auto.log` e aparece um aviso na tela quando termina ou falha. Para desligar:
`scripts/backup-auto-instalar.sh --remover`.

O backup precisa do `pg_dump` 18 ou mais novo. Sem ele, o script liga o Docker Desktop, usa a imagem `postgres:18`
e desliga o Docker no fim.

## Organização do código

```
src/
  app/            páginas (App Router); actions.ts ao lado de cada página faz as gravações
    (app)/        telas com o menu lateral
    imprimir/     páginas para impressão
  components/     componentes; ui.tsx tem os componentes básicos (Button, Field, Card...)
  db/             schema do Drizzle e conexão
  hooks/          hooks de cliente (useSafeActionState)
  lib/            regras e utilitários
    data/         leituras do banco (server-only)
  proxy.ts        checagem rápida de sessão em toda requisição
drizzle/          migrations SQL
scripts/          seed, demonstração, importação e backup
```

## Regras do projeto

- **Permissão**: o `proxy.ts` só confere se há sessão. A permissão de verdade é checada de novo em toda página e
  toda action com `requireUser`, `requireArea` ou `requireAdmin` (`src/lib/auth.ts`).
- **Leituras e gravações**: leituras ficam em `src/lib/data/*.ts`; gravações são Server Actions em `actions.ts`.
- **Formulários**: use `ActionForm` com `useSafeActionState` (no lugar do `useActionState`). Com eles, um erro de
  validação, do servidor ou de rede não apaga o que foi digitado.
- **Estoque**: o saldo é sempre a soma dos movimentos (`stock_movements`). Nunca se grava nem se edita saldo.
- **Textos dos enums** ficam em `src/lib/constants.ts`, não espalhados pelo código.
- **Comentários** curtos, em português, explicando o porquê.

## Privacidade (LGPD)

O sistema guarda dados pessoais de famílias em situação de vulnerabilidade. Por isso:

- O consentimento é registrado no cadastro, com a versão do termo e quem colheu.
- Toda mudança relevante fica na auditoria.
- CPF e RG completos só aparecem para a área de Cadastro. A situação social só aparece para o Acompanhamento e o
  Espaço Social. As observações de atendimento só aparecem para a área que atendeu.
- O administrador pode atender a um pedido de exclusão apagando os dados pessoais da ficha. Os números dos
  relatórios continuam valendo.
- Backups contêm dados pessoais: guarde-os em local seguro e nunca no repositório.

Nunca use dados reais em testes, issues ou capturas de tela. Para isso existe a demonstração (`npm run db:demo`).

## Publicação

Cada push na `main` publica a produção na Vercel. Perto de um dia de ação, envie só o que já foi testado, e nunca
publique durante o evento: quem estiver com a tela aberta precisaria recarregar a página.

Ao mudar o banco: `npm run db:generate`, confira o SQL gerado em `drizzle/`, aplique primeiro num banco de teste e
depois na produção com `npm run db:migrate:neon`.
