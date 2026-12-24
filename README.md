# NomNom

**A Ukrainian-language Telegram food diary built with TypeScript, grammY and PostgreSQL.**

Send a photo of lunch or describe it in a message. NomNom estimates calories, protein, fat and carbohydrates. You can adjust the portion before the meal counts toward your daily totals.

## From a message to a meal

1. Open **Записати їжу** (Log food) and send a photo with an optional caption or a description such as `Гречка, курка та салат`.
2. Review the estimate. If the portion looks off, tap **Внести корекцію** (Correct) and add a detail such as `Курки було 150 г`. NomNom uses the original input and the correction to estimate the meal again.
3. Tap **Підтвердити** (Confirm) to save the meal, then choose its type and whether you ate it today or yesterday. You can also discard the draft.

**Статистика** (Statistics) groups meals by type and shows totals for today or yesterday in your time zone. The seven-day view covers today and the six preceding days. If you logged meals on at least five of those days, NomNom divides the totals by seven to show a daily average.

An optional nutrition plan sets daily targets based on your profile, activity level and goal. When you finish logging a meal for today, NomNom shows how much of each target remains or how far you exceeded it.

## Architecture

NomNom runs as a single Node.js process. grammY receives Telegram updates through long polling. OpenAI estimates the nutrition of one meal. TypeScript services calculate targets and reports from the data stored in Supabase Postgres.

```mermaid
flowchart LR
    T[Telegram] <-->|Messages and buttons| B[grammY bot]
    B -->|New meal or correction| U[Usage limits]
    U -->|Allowed| A[Food parser]
    A -->|Text or photo| O[OpenAI]
    O -->|Structured output| A
    A --> Z[Zod validation]
    Z --> D[In-memory draft]
    D -->|Review| B
    B -->|User confirms| M[Meal service]
    M --> P[(PostgreSQL)]
    U -->|Daily counter| P
    B -->|AI usage events| P
    B --> R[Reports and nutrition plan]
    R --> P
```

| Responsibility | Implementation |
| --- | --- |
| Conversation | [Telegram handlers](src/bot/register-handlers.ts) route commands, messages and button presses. [Session state](src/bot/helpers/session-state.ts) tracks the current step per user. |
| Meal estimation | The [food parser](src/modules/ai/food-parser.service.ts) uses the OpenAI Responses API with `gpt-4.1-mini`. A [strict Zod schema](src/modules/ai/food-parser.schema.ts) checks the response before the bot displays a draft. |
| Persistence | The [meal service](src/modules/meals/meal.service.ts) rounds nutrition values and saves the confirmed meal through Prisma. It records the current time on confirmation and updates it if the user selects yesterday. |
| Reports and targets | [Reports](src/modules/reports/report.service.ts) sum completed meals within [local calendar boundaries](src/lib/timezone.ts). The [nutrition plan](src/modules/users/nutrition-plan.service.ts) calculates targets and compares them with today's totals. |
| AI usage | The [usage service](src/modules/usage/usage.service.ts) checks the daily quota before each request, including corrections. [Usage events](src/modules/usage/ai-usage.service.ts) record the model, token counts, estimated cost and outcome. |

The [Prisma schema](prisma/schema.prisma) links each Telegram user to a profile, meals, a daily usage counter and AI usage events. Drafts expire after ten minutes. Restarting the bot clears active conversations and drafts. Confirmed meals persist in PostgreSQL.

## Run locally

Use Node.js 22.12+ on the 22.x line, pnpm 10.17.1, a Telegram bot token, an OpenAI API key and a development PostgreSQL database.

Create `.env` in the project root and replace the placeholders with your development credentials.

```dotenv
BOT_TOKEN=your_telegram_bot_token
OPENAI_API_KEY=your_openai_api_key
DATABASE_URL=postgresql://user:password@localhost:5432/nomnom
```

Set `SENTRY_DSN` to enable error reporting and `NODE_ENV` to label the environment in Sentry. The default environment is `development`.

```sh
pnpm install --frozen-lockfile
pnpm prisma:generate
pnpm prisma:deploy
pnpm dev
```

The migration command applies the [committed migrations](prisma/migrations) to the database in `DATABASE_URL`. Use a separate bot token for local development so only one process polls Telegram for each bot.

### Check the flow in Telegram

Send `/start`, choose your time zone and open **Записати їжу**. Confirm a meal, select **Вчора** (Yesterday) and check that it appears under yesterday's statistics. Use `/menu` to return to the main menu or `/stop` to end the current session.

## Deployment

**Automatic deployment is disabled.** Run [Release preview](.github/workflows/release-preview.yml) manually from GitHub Actions to validate the Prisma schema, build the bot and check that Node.js can load the compiled modules. The preview uses a placeholder database URL and runs entirely on the GitHub runner.

### Example server rollout

On a server with PM2 and a configured `.env`, check out the reviewed revision in the application directory. Run the following commands in Bash to build the release before applying migrations and restarting the bot.

```bash
set -e
pnpm install --frozen-lockfile
pnpm prisma:generate
pnpm build
pnpm prisma:deploy

if pm2 describe nomnom >/dev/null 2>&1; then
  pm2 restart nomnom --update-env
else
  pm2 start dist/index.js --name nomnom
fi
pm2 save
pm2 status nomnom
```
