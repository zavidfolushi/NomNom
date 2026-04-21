# FoodSnap Project Context

This document is a handoff note for a new agent joining the FoodSnap Telegram bot project.
Read `AGENTS.md` first; it is the source of engineering rules for this repo.

## Product Goal

FoodSnap is a Telegram-first MVP for logging food via:

- text descriptions;
- food photos;
- food photos with an optional caption/clarification.

The bot is now menu-driven. It estimates calories and macros with OpenAI, persists the parsed nutrition result to Supabase Postgres through Prisma, records persistent AI usage events for future analytics/admin dashboards, lets the user tag each meal with a meal type and consumed day through Telegram inline buttons, supports an optional deterministic daily nutrition plan, and exposes a small statistics menu.

The current product direction is intentionally narrow:

- help the user log food quickly;
- return an approximate nutrition estimate in Ukrainian;
- keep storage and architecture ready for a future mobile app.
- optionally show daily remaining/exceeded nutrition feedback after today's saved meals when the user has configured a nutrition plan.

Do not add user-facing analytics, advanced summaries, recommendations, payments, weight tracking, coaching, reminders, or business-heavy features unless explicitly requested. The only analytics currently in scope is backend-only AI usage event persistence for later Metabase/admin reporting.

## Tech Stack

- Node.js
- TypeScript strict mode
- pnpm
- grammY for Telegram
- Prisma ORM
- Supabase Postgres
- OpenAI Node SDK
- Zod for AI output validation

Important package versions are in `package.json`.

## Required Environment Variables

`.env` exists locally and must not be modified by agents unless the user explicitly asks.

Required variables:

- `BOT_TOKEN` - Telegram bot token.
- `DATABASE_URL` - Supabase Postgres connection string.
- `OPENAI_API_KEY` - OpenAI API key.
- `SENTRY_DSN` - Sentry DSN for production-safe error tracking.

## Useful Commands

```bash
pnpm install
pnpm dev
pnpm build
pnpm start
pnpm start:prod
pnpm prisma:deploy
pnpm prisma:generate
pnpm prisma:migrate -- --name migration_name
pnpm prisma:studio
pnpm exec tsc --noEmit
```

Notes:

- `pnpm dev` starts the bot with long polling.
- `pnpm build` compiles TypeScript to `dist` and runs `tsc-alias` so compiled `@/...` imports become Node-compatible relative imports.
- `pnpm start` runs the compiled bot from `dist/index.js`.
- `pnpm start:prod` currently runs the same compiled entrypoint as `pnpm start`.
- There is no webhook setup.
- `pnpm prisma:deploy` applies existing migrations to Supabase.
- `pnpm prisma:migrate` is for creating new development migrations.

## Deployment

Production is deployed to a single Ubuntu VPS over SSH from GitHub Actions.

- Workflow file: `.github/workflows/deploy.yml`.
- Trigger branch: `master`.
- Runner: `ubuntu-latest`.
- Workflow steps:
  - checkout repository with `actions/checkout@v4`;
  - setup Node.js 20 with `actions/setup-node@v4`;
  - connect over SSH with `appleboy/ssh-action@v1.0.3`.
- Required GitHub Actions secrets:
  - `SERVER_HOST`;
  - `SERVER_USER`;
  - `SERVER_SSH_KEY`.
- Remote project directory: `/root/NomNom`.
- Remote deploy command:

```bash
cd /root/NomNom
bash scripts/deploy.sh
```

The server-side deploy script lives at `scripts/deploy.sh`.
It uses `set -e`, prints the deploy start time, changes into `/root/NomNom`, and runs:

```bash
git pull origin main
pnpm install --frozen-lockfile
pnpm prisma:generate
pnpm prisma:deploy
pnpm build
pm2 restart nomnom || pm2 start dist/index.js --name nomnom
pm2 save
```

The production pm2 process name is `nomnom`.
The deploy script must not contain hardcoded secrets.

## TypeScript Path Aliases

Source imports use the `@/...` alias for files under `src`.

Alias configuration lives in `tsconfig.json`:

- `baseUrl` is the repo root.
- `@/*` maps to `src/*`.
- `rootDir` is `src`.
- `outDir` is `dist`.

Development uses `tsx`, which supports the source alias flow.
Production builds use `tsc` followed by `tsc-alias`; do not replace `@/...` imports with relative imports in source files.
Do not add runtime alias hooks or bundlers unless the user explicitly asks.

## Current Folder Structure

```text
src/
  index.ts
  bot/
    create-bot.ts
    register-handlers.ts
    messages.ts
    handlers/
      start-handler.ts
      session-command-handler.ts
      menu-callback-handler.ts
      profile-onboarding-handler.ts
      text-handler.ts
      photo-handler.ts
      meal-callback-handler.ts
    helpers/
      delete-loading-message.ts
      food-input-guard.ts
      get-telegram-file-url.ts
      draft-meal-keyboard.ts
      menu-keyboard.ts
      meal-metadata-keyboard.ts
      process-food-input.ts
      ready-message.ts
      session-state.ts
  lib/
    logger.ts
    monitoring.ts
    timezone.ts
    db/
      prisma.ts
    openai/
      client.ts
  modules/
    users/
      user.service.ts
      profile.service.ts
      profile.formatter.ts
      nutrition-plan.service.ts
      nutrition-plan.formatter.ts
    usage/
      usage.service.ts
      ai-cost.ts
      ai-usage.service.ts
    meals/
      meal.service.ts
    reports/
      report.service.ts
      report.formatter.ts
    ai/
      food-parser.schema.ts
      food-parser.service.ts
      food-parser.types.ts
      food-response.formatter.ts
prisma/
  schema.prisma
  migrations/
```

## Architecture Rules In Practice

Telegram handlers are orchestration only:

1. route command/menu/callback/input updates;
2. validate minimal Telegram state and in-memory mode;
3. send a short loading message where parsing can take time;
4. call AI parser for text/photo input;
5. store parsed result as an in-memory draft until the user confirms;
6. on confirmation, get or create user and persist a completed `Meal`;
7. continue deterministic metadata flow for meal type and consumed day;
8. format deterministic Ukrainian response;
9. reply/edit Telegram messages with menu, draft, or metadata inline buttons.

Business/data access lives in modules:

- `src/modules/users/user.service.ts`
- `src/modules/users/profile.service.ts`
- `src/modules/users/nutrition-plan.service.ts`
- `src/modules/usage/usage.service.ts`
- `src/modules/usage/ai-usage.service.ts`
- `src/modules/meals/meal.service.ts`
- `src/modules/reports/report.service.ts`

AI parsing lives only in:

- `src/modules/ai/food-parser.service.ts`
- `src/modules/ai/food-parser.schema.ts`
- `src/modules/ai/food-parser.types.ts`

Final user-facing AI result formatting is deterministic code in:

- `src/modules/ai/food-response.formatter.ts`

The AI must not generate the final Telegram message.

Telegram-specific metadata keyboard/callback behavior lives in:

- `src/bot/helpers/draft-meal-keyboard.ts`
- `src/bot/helpers/meal-metadata-keyboard.ts`
- `src/bot/handlers/meal-callback-handler.ts`

Telegram-specific menu/session behavior lives in:

- `src/bot/helpers/menu-keyboard.ts`
- `src/bot/helpers/session-state.ts`
- `src/bot/helpers/process-food-input.ts`
- `src/bot/helpers/ready-message.ts`
- `src/bot/handlers/menu-callback-handler.ts`
- `src/bot/handlers/session-command-handler.ts`

Timezone/date helpers live in:

- `src/lib/timezone.ts`

Reports are queried and aggregated in `src/modules/reports/report.service.ts`, then formatted in `src/modules/reports/report.formatter.ts`.

User profile persistence lives in `src/modules/users/profile.service.ts`.
Profile screen formatting lives in `src/modules/users/profile.formatter.ts`.
Daily nutrition plan calculations and today progress aggregation live in `src/modules/users/nutrition-plan.service.ts`.
Nutrition plan and remaining/exceeded feedback formatting lives in `src/modules/users/nutrition-plan.formatter.ts`.
Daily AI usage limits live in `src/modules/usage/usage.service.ts`.
Persistent AI usage event writes live in `src/modules/usage/ai-usage.service.ts`.
AI cost estimation lives in `src/modules/usage/ai-cost.ts`.

AI usage tracking is intentionally narrow:

- track only real OpenAI parser calls;
- track text food parsing, photo food parsing, and correction parsing;
- do not track menu actions, callbacks, profile/settings/stats, metadata actions, confirm/delete, blocked requests, invalid input, or timezone selection;
- persistence failures are best-effort logged/captured and must not break a successful user-facing parse flow.

## Implemented Telegram Behavior

### `/start`, `/menu`, `/stop`

Implemented in `src/bot/handlers/start-handler.ts`.
Global session commands are implemented in `src/bot/handlers/session-command-handler.ts`.

`/start` checks whether the user's profile is completed.

If the profile is incomplete, `/start` shows onboarding intro:

```text
Привіт 👋

Почнемо з короткого профілю — це треба, щоб статистика була точною.
Займе хвилину.
```

Buttons:

- `Почати`
- `Пропустити`

If the profile is completed, `/start` shows the main menu:

```text
Привіт. Що робимо?
```

If the profile is marked completed but `timezone` is missing, `/start` asks the user to choose a timezone instead of opening the main menu:

```text
Спочатку скажи, де ти 🌍
Без цього статистика поїде.
```

Then the timezone region selection opens.

`/menu` always shows the main menu without repeating `Привіт 👋`:

```text
Що робимо?
```

Main menu buttons:

- `➕ Записати їжу`
- `📊 Статистика`
- `⚙️ Налаштування`
- `👤 Профіль`
- `✅ Готово`

`/menu` works from any mode and clears the minimal in-memory session mode.

`/stop` works from any mode, clears the minimal in-memory session mode, deletes stored helper prompt best-effort, and replies:

```text
Готово. Повертайся, коли наїсишся ще.
```

with `▶️ Почати знову`.

### Menu Callbacks

Implemented in `src/bot/handlers/menu-callback-handler.ts`.

Callback prefixes:

- `menu:*` for main menu actions;
- `stats:*` for statistics submenu actions.
- `settings:*` for settings delete actions.

Main actions:

- `ADD_ENTRY` first checks `usageService.checkUsageAvailable(user, profile)` without incrementing usage.
- If the daily AI limit is already reached, it does not set `awaiting_food`, does not show the add-entry helper, and replies with the daily limit message plus the main menu keyboard.
- If usage is available, `ADD_ENTRY` sets the in-memory mode to `awaiting_food` and edits/sends the add-entry helper:

```text
📸 Скидай фото або опиши словами. Порахую і запишу.
```

- `STATS` opens the statistics submenu.
- `SETTINGS` opens the settings submenu.
- `PROFILE` opens the profile screen with partial data support.
- `FINISH` shows the finish session message with `▶️ Почати знову`.

### Minimal Session State

Implemented in `src/bot/helpers/session-state.ts`.

State is intentionally in-memory and keyed by Telegram user id:

- `idle`
- `awaiting_food`
- `awaiting_correction`
- `onboarding`
- `nutrition_plan`

Food text/photo input is accepted only when mode is `awaiting_food`.
Correction text is accepted only when mode is `awaiting_correction` and a draft meal exists.

If the user sends text/photo while idle, the bot replies with the main menu prompt instead of sending anything to AI.

Profile onboarding/editing uses the same in-memory session helper and stores only:

- current onboarding step;
- partial profile draft.

Nutrition plan setup also uses the same in-memory session helper and stores only:

- current nutrition plan step;
- partial nutrition plan draft with selected activity level and goal.

Timezone-only selection and interrupted food input resume also use the in-memory session helper.

Pending food action shape:

```ts
{
  type: "food_input";
  createdAt: number;
  payload:
    | { kind: "text"; text: string }
    | { kind: "photo"; fileId: string; caption?: string };
}
```

Pending actions are intentionally in-memory only, never stored in DB, and expire after 5 minutes. `/menu` and `/stop` clear pending actions through `clearSessionMode`.

Draft meal shape:

```ts
{
  type: "draft_meal";
  data: {
    kind: "text" | "photo";
    text?: string;
    fileId?: string;
    caption?: string;
    parsed: {
      estimatedCalories: number;
      proteinGrams: number;
      fatGrams: number;
      carbGrams: number;
      mealLabel: string;
      items: string[];
      confidence: number;
      notes: string;
    };
    correctionText?: string | null;
    correctionUsed: boolean;
    createdAt: number;
  };
}
```

Draft meals are intentionally in-memory only, never stored in DB, and are cleared by `/menu`, `/stop`, draft delete, successful confirmation, expiry, or bot restart. Draft meals expire after 10 minutes.

The profile draft is also intentionally ephemeral and resets on bot restart.
The nutrition plan draft is also intentionally ephemeral and resets on bot restart. The plan is persisted only after both activity level and goal are selected. `/menu` and `/stop` clear the nutrition plan draft through `clearSessionMode`.

### Profile Onboarding And Editing

Implemented in:

- `src/bot/handlers/profile-onboarding-handler.ts`
- `src/modules/users/profile.service.ts`
- `src/modules/users/profile.formatter.ts`

Profile fields:

- age;
- sex;
- weightKg;
- heightCm;
- timezone;
- activityLevel;
- goal;
- targetCalories;
- targetProteinGrams;
- targetFatGrams;
- targetCarbGrams;
- isProfileCompleted;
- isNutritionPlanCompleted.

Onboarding entry points:

- `/start` for incomplete profiles;
- `👤 Профіль` -> `✏️ Заповнити профіль` for empty profile;
- `👤 Профіль` -> `✏️ Редагувати профіль` for partial/full profile.

The flow is reused for editing and overwrites all values after completion:

1. `Скільки тобі років?`
2. `Стать?` with buttons `Чоловіча`, `Жіноча`
3. `Твоя вага зараз? (у кг)`
4. `Зріст? (у см)`
5. `🌍 Де ти зараз?` with region buttons, then timezone city buttons.

Validation:

- age must be an integer from 10 to 100;
- sex is button-only;
- weight must be a number from 25 to 300, decimals allowed;
- height must be an integer from 100 to 250.
- timezone is button-only and stores an IANA timezone string.

Timezone region buttons:

- `🇪🇺 Європа`
- `🌏 Азія`
- `🌍 Африка / Близький Схід`
- `🇺🇸 Америка`
- `🌊 Океанія`

Timezone options:

- Europe: `Київ`, `Прага`, `Варшава`, `Берлін`, `Лондон`, `Париж`;
- Asia: `Бангкок`, `Балі`, `Джакарта`, `Дубай`, `Делі`, `Сінгапур`;
- Africa / Middle East: `Каїр`, `Йоганнесбург`, `Найробі`, `Ер-Ріяд`, `Тель-Авів`, `Стамбул`;
- America: `Нью-Йорк`, `Чикаго`, `Денвер`, `Лос-Анджелес`, `Сан-Паулу`, `Мехіко`;
- Oceania: `Сідней`, `Мельбурн`, `Перт`, `Окленд`, `Фіджі`, `Гуам`.

Stored timezone values are IANA strings such as `Europe/Prague`, `Europe/Kyiv`, `Asia/Bangkok`, `America/New_York`, etc.

On success:

```text
Порахувати тобі денну норму калорій? 🍽

Будеш бачити:
• скільки калорій тобі потрібно на день
• скільки вже залишилось сьогодні
• чи вкладаєшся ти в свою ціль
```

Buttons:

- `Так, налаштувати`
- `Пропустити`

This nutrition plan prompt appears after the base profile fields are saved. It is optional.

If the user clicks `Пропустити` on the nutrition prompt:

- the bot opens the main menu;
- no nutrition target fields are created;
- `isNutritionPlanCompleted` remains `false`;
- the user can configure nutrition later from Profile.

Skipping onboarding:

- replies `Окей. Налаштуєш потім, коли захочеш.`;
- opens the main menu;
- does not set `isProfileCompleted = true`.

`/menu` and `/stop` interrupt onboarding from any step.

Timezone-only flow:

- starts from Settings `🌍 Часовий пояс` -> `✏️ Змінити часовий пояс`;
- starts automatically when food input is sent before timezone exists;
- reuses the same region -> timezone city buttons;
- if a pending food action exists, selecting timezone saves it and resumes the original food parsing automatically;
- if no pending food action exists, selecting timezone saves it, replies `Часовий пояс оновлено ✅`, and opens the main menu.

### Nutrition Plan Setup

Implemented in:

- `src/bot/handlers/profile-onboarding-handler.ts`
- `src/bot/helpers/menu-keyboard.ts`
- `src/bot/helpers/session-state.ts`
- `src/modules/users/nutrition-plan.service.ts`
- `src/modules/users/nutrition-plan.formatter.ts`

Entry points:

- after successful base profile onboarding/editing;
- Profile screen `🍽 Порахувати норму`;
- Profile screen `🍽 Змінити норму`.

Nutrition setup is optional. Food logging continues normally if the user skips it.

Before starting nutrition setup from Profile, the bot validates actual profile field presence, not only `isProfileCompleted`. Required fields:

- age;
- sex;
- weightKg;
- heightCm.

If any required base field is missing, nutrition setup is blocked and the bot shows:

```text
Для цього треба заповнити профіль: вік, стать, вага, зріст.
```

Buttons:

- `✏️ Заповнити профіль`
- `⬅️ Назад`

Setup steps:

1. Ask activity level:
   - `Низька` - up to 5k steps/day, almost no training;
   - `Помірна` - 5-8k steps/day, 2-3 workouts/week;
   - `Середня` - 8-12k steps/day, 3-5 workouts/week;
   - `Висока` - 12k+ steps/day, 5+ workouts/week or physical work.
2. Ask goal:
   - `Підтримка`;
   - `Схуднення`;
   - `Набір маси`.

After both answers are selected, the bot calculates targets, persists them on `UserProfile`, sets `isNutritionPlanCompleted = true`, shows the completion message, and opens the main menu.

Completion message:

```text
Готово ✅

Твоя денна норма:

🔥 {targetCalories} ккал
Б: {targetProteinGrams} г
Ж: {targetFatGrams} г
В: {targetCarbGrams} г

Це приблизні цифри — змінити можна в профілі.
```

Calculation rules:

- BMR uses Mifflin-St Jeor:
  - male: `10 * weightKg + 6.25 * heightCm - 5 * age + 5`;
  - female: `10 * weightKg + 6.25 * heightCm - 5 * age - 161`.
- activity multipliers:
  - `LOW` / Низька: `1.2`;
  - `MODERATE` / Помірна: `1.375`;
  - `MEDIUM` / Середня: `1.55`;
  - `HIGH` / Висока: `1.725`.
- goal modifiers:
  - `MAINTENANCE` / Підтримка: `1.0`;
  - `WEIGHT_LOSS` / Схуднення: `0.85`;
  - `MUSCLE_GAIN` / Набір маси: `1.1`.
- protein:
  - maintenance: `1.8 g/kg`;
  - weight loss: `2.0 g/kg`;
  - muscle gain: `1.8 g/kg`.
- fat: `0.9 g/kg`.
- carbs use remaining calories after protein and fat.
- calories are stored consistently with rounded macro grams using `4 kcal/g` for protein and carbs, `9 kcal/g` for fat.

Do not add custom plans, macro editing, dieting modes, coaching, reminders, or health advice without a new explicit task.

### Profile Screen

Opened from main menu `👤 Профіль`.

If no profile fields are filled:

```text
👤 Твій профіль

Поки порожньо.
```

Buttons:

- `✏️ Заповнити профіль`
- `🍽 Порахувати норму`
- `⬅️ Назад`

If at least one profile field exists:

```text
👤 Твій профіль

Вік: 25 років
Стать: чоловіча
Вага: 82 кг
Зріст: 178 см
Часовий пояс: Прага (Europe/Prague)

Денна ціль: —
Ціль: —
```

Missing values render as `—`.

Sex labels:

- `MALE` -> `чоловіча`
- `FEMALE` -> `жіноча`

If at least one value is missing, append:

```text
Доповни профіль — статистика буде точніша.
```

Buttons:

- `✏️ Редагувати профіль`
- `🍽 Порахувати норму`
- `⬅️ Назад`

If the nutrition plan is configured, the profile screen additionally shows:

```text
Денна ціль: 2448 ккал
Ціль: Підтримка
Б: 144 г • Ж: 72 г • В: 306 г
```

The nutrition button label becomes:

- `🍽 Змінити норму`

Nutrition setup/editing is intentionally kept in Profile, not Settings.

### Text Messages

Implemented in `src/bot/handlers/text-handler.ts`.
Shared parsing, draft, and confirmation flow lives in `src/bot/helpers/process-food-input.ts`.

Current flow:

1. Read `ctx.message.text`.
2. Read Telegram user id.
3. If mode is not `awaiting_food`, reply with the main menu prompt and return.
4. Validate guardrails:
   - trimmed text must not start with `/`;
   - trimmed text length must be at least 5;
   - trimmed text length must be at most 500 before any AI call.
5. If invalid, reply:

```text
Це не схоже на їжу.
Скинь фото або опиши словами — одну страву.
```

If the text is longer than 500 characters, reply:

```text
Опиши коротше.
Достатньо однієї страви.
```

Do not silently truncate text before sending it to AI.

6. Resolve user and profile.
7. If `profile.timezone` is missing:

```text
Спочатку скажи, де ти 🌍
Без цього статистика поїде.
```

Then:

- save pending text action in memory with 5 minute TTL;
- open timezone region selection;
- do not call AI;
- do not create a `Meal`.

8. If timezone exists, call `processFoodTextInput`.
9. `processFoodTextInput` trims text and checks the 500 character limit again.
10. `processFoodTextInput` calls `usageService.checkAndIncrementUsage(user, profile)` before the AI call.
11. If daily usage is exhausted, reply with the daily limit message and return:

```text
На сьогодні достатньо

Я вже порахував багато прийомів їжі.
Ліміт оновлюється щодня.

Поки можеш подивитись статистику або керувати записами.
```

12. If usage is allowed, the service increments usage before the AI call.
13. `processFoodTextInput` deletes the stored add-entry helper message best-effort.
14. Clear the session mode.
15. Reply with `⏳ Дивлюсь...`.
16. Call `parseFoodFromText(text)`.
17. The parser returns parsed nutrition plus AI usage metadata: model, input tokens, output tokens, and total tokens when available.
18. On success, record one `AiUsageEvent` with `type = TEXT_PARSE`, `wasSuccessful = true`, token metadata when available, and estimated cost when known.
19. Store a `draft_meal` in memory with original text, parsed nutrition, `correctionUsed = false`, and `createdAt`.
20. Delete the loading message if possible.
21. Reply with compact `formatFoodParseResult(parsedFood)` and draft review buttons:
   - `✏️ Внести корекцію`
   - `✅ Підтвердити`
   - `🗑 Видалити`
22. If parsing fails after a real OpenAI request attempt, record one `AiUsageEvent` with `type = TEXT_PARSE`, `wasSuccessful = false`, and null token/cost fields unless metadata is available.
23. If parsing fails, log the error, delete the loading message if possible, and reply with a compact Ukrainian fallback.

Important: text meals are not written to the database during initial parsing. A `Meal` row is created only after the user presses `✅ Підтвердити`.

After timezone selection for a pending text action, the bot replies with:

```text
Готово ✅
⏳ Дивлюсь на їжу...
```

Then it resumes the same `processFoodTextInput` flow automatically. The user does not need to resend text.

### Photo Messages

Implemented in `src/bot/handlers/photo-handler.ts`.
Shared parsing, draft, and confirmation flow lives in `src/bot/helpers/process-food-input.ts`.

Current flow:

1. Validate `ctx.message`.
2. Validate `ctx.message.photo`.
3. Select the largest photo via `photos.at(-1)`.
4. Read optional caption as `string | undefined`.
5. Read Telegram user id.
6. If mode is not `awaiting_food`, reply with the main menu prompt and return.
7. Reject unsupported multi-photo/media-group input before AI processing.
8. Log `telegram.photo.received`.
9. Validate caption guardrails:
   - no caption is allowed;
   - if caption exists, trimmed caption must not start with `/`;
   - if caption exists, trimmed caption length must be at least 5;
   - if caption exists, trimmed caption length must be at most 500 before any AI call.
10. If invalid, reply with the same compact invalid-food message as text input.

If the caption is longer than 500 characters, reply:

```text
Опиши коротше.
Достатньо однієї страви.
```

Do not silently truncate captions before sending them to AI.

11. Resolve user and profile.
12. If `profile.timezone` is missing:

```text
Спочатку скажи, де ти 🌍
Без цього статистика поїде.
```

Then:

- save pending photo action in memory with `fileId` and optional `caption`, with 5 minute TTL;
- open timezone region selection;
- do not resolve Telegram file URL yet;
- do not call AI;
- do not create a `Meal`.

13. If timezone exists, call `processFoodPhotoInput`.
14. `processFoodPhotoInput` trims the optional caption and checks the 500 character limit again.
15. `processFoodPhotoInput` calls `usageService.checkAndIncrementUsage(user, profile)` before resolving/sending the photo to AI.
16. If daily usage is exhausted, reply with the daily limit message and return without resolving Telegram file URL, without calling AI, and without creating a draft.
17. If usage is allowed, the service increments usage before the AI call.
18. `processFoodPhotoInput` deletes the stored add-entry helper message best-effort.
19. Clear the session mode.
20. Reply with `⏳ Дивлюсь...`.
21. Resolve Telegram file URL through `getTelegramFileUrl`.
22. Call `parseFoodFromPhoto({ imageUrl, caption })`.
23. The parser returns parsed nutrition plus AI usage metadata: model, input tokens, output tokens, and total tokens when available.
24. On success, record one `AiUsageEvent` with `type = PHOTO_PARSE`, `wasSuccessful = true`, token metadata when available, and estimated cost when known.
25. Store a `draft_meal` in memory with original `fileId`, optional caption, parsed nutrition, `correctionUsed = false`, and `createdAt`.
26. Delete the loading message if possible.
27. Reply with compact `formatFoodParseResult(parsedFood)` and draft review buttons:
   - `✏️ Внести корекцію`
   - `✅ Підтвердити`
   - `🗑 Видалити`
28. If AI parsing fails after a real OpenAI request attempt, record one `AiUsageEvent` with `type = PHOTO_PARSE`, `wasSuccessful = false`, and null token/cost fields unless metadata is available.
29. If Telegram file resolving or AI parsing fails, log the error, delete the loading message if possible, and reply with a compact Ukrainian fallback.

Multi-photo guard:

- Telegram sends several size variants of one photo in `message.photo`; this is normal and still supported.
- Actual multi-photo album/media-group input is detected through `message.media_group_id`.
- Media groups are not sent to AI.
- The bot replies once per media group using a short in-memory TTL:

```text
Я поки можу обробити лише 1 фото за раз 🙏

Надішли:
• 1 фото
• або текстовий опис
• або 1 фото з описом
```

Important: photo meals are not written to the database during initial parsing. A `Meal` row is created only after the user presses `✅ Підтвердити`.

After timezone selection for a pending photo action, the bot replies with:

```text
Готово ✅
⏳ Дивлюсь на їжу...
```

Then it resumes the same `processFoodPhotoInput` flow automatically. The user does not need to resend the photo.

Important: pending photo actions store only Telegram `fileId`, not a resolved Telegram file URL. On resume, the bot resolves a fresh Telegram file URL via `getTelegramFileUrl`.

### Draft Correction And Confirmation

Implemented in:

- `src/bot/helpers/draft-meal-keyboard.ts`
- `src/bot/helpers/process-food-input.ts`
- `src/bot/handlers/text-handler.ts`
- `src/bot/handlers/meal-callback-handler.ts`
- `src/modules/meals/meal.service.ts`

After successful AI parsing, the result is shown as a draft, not saved as a database meal yet.

Draft review buttons:

- `✏️ Внести корекцію`
- `✅ Підтвердити`
- `🗑 Видалити`

Callback data format:

- `draft_meal:correct`
- `draft_meal:confirm`
- `draft_meal:delete`

Correction flow:

1. User clicks `✏️ Внести корекцію`.
2. Bot checks `usageService.checkUsageAvailable(user, profile)` without incrementing usage.
3. If daily usage is exhausted, bot removes the old draft review keyboard and sends:

```text
Сьогодні вже достатньо підрахунків.

Можеш підтвердити цей запис або видалити його.
```

with only:

   - `✅ Підтвердити`
   - `🗑 Видалити`

The existing draft is kept unchanged, session mode is not moved into `awaiting_correction`, and the user can still confirm or delete the draft.

4. If usage is available, bot sets mode to `awaiting_correction`, removes draft review buttons, and sends:

```text
Що уточнити?

Наприклад:
• не було масла
• страва була запечена
• порція була менша
```

5. User sends correction text.
6. Correction text must be at least 5 characters, must not start with `/`, and must be at most 500 characters.
7. If invalid, bot replies:

```text
Напиши, що уточнити.
```

If correction text is longer than 500 characters, bot replies:

```text
Опиши коротше.
Достатньо однієї страви.
```

8. Before correction AI parsing, bot checks usage availability again. If the limit became exhausted while the user was already in `awaiting_correction`, bot clears only the correction mode, keeps the draft unchanged, and replies with the correction limit message plus only confirm/delete buttons:

```text
Сьогодні вже достатньо підрахунків.

Можеш підтвердити цей запис або видалити його.
```

9. If usage is available, `processFoodCorrectionInput` calls `usageService.checkAndIncrementUsage(user, profile)` before AI parsing.
10. Bot calls AI again using the original input plus correction text.
11. Correction text is treated as high-priority clarification that overrides previous assumptions.
12. On success, record one `AiUsageEvent` with `type = CORRECTION`, `wasSuccessful = true`, token metadata when available, and estimated cost when known.
13. Draft is updated with the new parsed nutrition, `correctionText`, and `correctionUsed = true`.
14. Bot shows:

```text
Оновив ✏️
```

Then it shows the updated compact result with only:
   - `✅ Підтвердити`
   - `🗑 Видалити`

If correction parsing fails after a real OpenAI request attempt, record one `AiUsageEvent` with `type = CORRECTION`, `wasSuccessful = false`, and null token/cost fields unless metadata is available.

Only one correction is allowed for MVP. There is no correction loop or correction history.

For photo drafts, correction re-parsing resolves a fresh Telegram file URL from the stored `fileId`; it does not reuse an old URL.

Confirm flow:

1. User clicks `✅ Підтвердити`.
2. Bot gets or creates the user.
3. Bot creates a completed `Meal` through `createCompletedMeal`.
4. Nutrition fields, `status = COMPLETED`, `consumedAt = now`, and `consumedDayConfirmed = false` are persisted in the same create operation.
5. Draft is cleared.
6. Bot logs `meal.saved`.
7. Bot continues the existing meal metadata flow by showing meal type buttons.

Delete flow:

- user clicks `🗑 Видалити`;
- draft is cleared;
- bot replies:

```text
Скасував.
```

Then it shows the main menu keyboard.

Edge cases:

- if a draft callback arrives but the draft is missing, the bot clears session state and returns to the main menu;
- if correction text arrives without a draft, the bot clears session state and returns to the main menu;
- if a draft is older than 10 minutes, the bot clears it and replies `Це вже старе. Почнемо заново?`;
- `/menu` and `/stop` clear draft meals through `clearSessionMode`;
- stale duplicate Telegram edits that say `message is not modified` are treated as harmless in metadata keyboard updates.

### Meal Metadata Buttons

Implemented in:

- `src/bot/helpers/meal-metadata-keyboard.ts`
- `src/bot/handlers/meal-callback-handler.ts`

After a draft is confirmed and persisted, the final nutrition response first includes only meal type buttons:

- meal type: `🍳 Сніданок`, `🍽 Обід`, `🌙 Вечеря`, `🍎 Перекус`;

Callback data format:

- `meal_type:{mealId}:BREAKFAST`
- `meal_type:{mealId}:LUNCH`
- `meal_type:{mealId}:DINNER`
- `meal_type:{mealId}:SNACK`
- `meal_day:{mealId}:TODAY`
- `meal_day:{mealId}:YESTERDAY`

Ownership rule:

1. Resolve current app user from callback `telegramId`.
2. Load target meal.
3. Only update if `meal.userId === user.id`.

Keyboard UX:

- step 1 shows only meal type while `mealType` is `null`;
- after meal type selection, the same message reply markup changes to step 2 day buttons only: `✅ Сьогодні`, `🌙 Вчора`;
- after day selection, the same result message is edited to append the final confirmation line:

```text
Обід на сьогодні ✅
```

- if the selected day is `TODAY` and the user has a completed nutrition plan, the final message also appends deterministic daily remaining/exceeded feedback;
- if the selected day is `YESTERDAY`, nutrition plan feedback is not shown;
- if the user skipped nutrition setup or the plan is incomplete, food logging behaves as before and no remaining/exceeded block is shown;
- when metadata is complete, the inline keyboard is removed and the bot shows the main menu again.

Daily nutrition feedback:

- uses persisted `Meal` rows for today's totals;
- uses the user's timezone-aware today range from `src/lib/timezone.ts`;
- sums DB fields directly: `estimatedCalories`, `proteinGrams`, `fatGrams`, `carbGrams`;
- does not recompute consumed calories from macros;
- compares consumed totals with `UserProfile` target fields.

If all shown metrics are under target:

```text
Лишилось сьогодні:
🔥 1200 ккал
Б: 80 г
Ж: 35 г
В: 160 г
```

If some metrics remain and some are exceeded:

```text
Лишилось сьогодні:
🔥 300 ккал
Б: 20 г
В: 60 г

Перебір:
Ж: +5 г
```

If there are no useful remaining metrics and at least one metric is exceeded:

```text
Сьогодні перебір:
🔥 +150 ккал
Ж: +8 г
```

Never show both remaining and exceeded values for the same metric.

### Statistics Menu

Implemented in:

- `src/bot/handlers/menu-callback-handler.ts`
- `src/modules/reports/report.service.ts`
- `src/modules/reports/report.formatter.ts`

Statistics submenu buttons:

- `📅 Сьогодні`
- `🌙 Вчора`
- `📊 7 днів`
- `⬅️ Назад`

Today/yesterday reports:

- use only `COMPLETED` meals with persisted nutrition fields;
- use UTC ranges derived from the user's IANA timezone;
- group meals by `mealType`;
- use `Без категорії` when `mealType` is `null`;
- sum calories from `Meal.estimatedCalories`;
- sum macros from DB fields;
- do not recompute calories from macros.

Empty states:

- today: `Поки пусто. Що їв?`;
- yesterday: `Не записав нічого.`.

Seven-day average:

- looks at the last 7 calendar days including today in the user's timezone;
- requires records on at least 5 unique days;
- if fewer than 5 unique days have records, shows:

```text
Треба трохи більше даних для середнього.
Повернись через кілька днів.
```

- when there is enough data, sums calories/macros from DB and divides each total by 7 calendar days.

### Settings Menu

Implemented in:

- `src/bot/handlers/menu-callback-handler.ts`
- `src/bot/helpers/menu-keyboard.ts`
- `src/modules/meals/meal.service.ts`

Settings opens from main menu `⚙️ Налаштування`.

Settings submenu buttons:

- `🗑 Керування записами`
- `🌍 Часовий пояс`
- `⬅️ Назад`

### Meal Management Settings

Opened from Settings `🗑 Керування записами`.

The menu is built dynamically from the current user's meals:

- if the user has at least one meal ever, show `🗑 Видалити останній запис`;
- if the user has meals for today, show `🧹 Очистити сьогодні`;
- if the user has meals for yesterday, show `🧹 Очистити вчора`;
- if the user has no meals at all, show only:

```text
Нема чого видаляти.
```

Buttons always include:

- `⬅️ Назад`

Delete actions:

- `🗑 Видалити останній запис` deletes the latest meal by `createdAt DESC` for the current user and replies:

```text
Видалив останній ✅
```

- `🧹 Очистити сьогодні` first asks:

```text
Точно видалити все за сьогодні?
```

Buttons:

- `Так`
- `Скасувати`

After confirmation, all current user's meals with `consumedAt` in today's timezone-derived UTC range are deleted and the bot replies:

```text
Сьогодні почищено ✅
```

- `🧹 Очистити вчора` uses the same confirmation flow for yesterday and replies:

```text
Вчора почищено ✅
```

Safety rules:

- all delete operations must filter by `userId`;
- if data disappears before deletion or the action cannot be completed, reply:

```text
Не вийшло.
```

Date logic:

- today/yesterday delete ranges use UTC ranges derived from the user's IANA timezone, consistent with statistics.

### Timezone Settings

Opened from Settings `🌍 Часовий пояс`.

Shows:

```text
🌍 Часовий пояс

Прага (Europe/Prague)
```

Buttons:

- `✏️ Змінити часовий пояс`
- `⬅️ Назад`

Changing timezone reuses the same region -> timezone city flow as onboarding.

## Database

Prisma schema is in `prisma/schema.prisma`.

Current models:

```prisma
enum MealStatus {
  PENDING
  COMPLETED
  FAILED
}

enum MealType {
  BREAKFAST
  LUNCH
  DINNER
  SNACK
}

enum Sex {
  MALE
  FEMALE
}

enum ActivityLevel {
  LOW
  MODERATE
  MEDIUM
  HIGH
}

enum NutritionGoal {
  MAINTENANCE
  WEIGHT_LOSS
  MUSCLE_GAIN
}

enum AiUsageEventType {
  TEXT_PARSE
  PHOTO_PARSE
  CORRECTION
}

model User {
  id            String         @id @default(uuid()) @db.Uuid
  telegramId    String         @unique
  createdAt     DateTime       @default(now())
  meals         Meal[]
  profile       UserProfile?
  usage         UserUsage?
  aiUsageEvents AiUsageEvent[]
}

model Meal {
  id                   String     @id @default(uuid()) @db.Uuid
  userId               String     @db.Uuid
  fileId               String?
  text                 String?
  estimatedCalories    Int?
  proteinGrams         Int?
  fatGrams             Int?
  carbGrams            Int?
  mealLabel            String?
  confidence           Float?
  notes                String?
  status               MealStatus @default(PENDING)
  consumedAt           DateTime?
  mealType             MealType?
  consumedDayConfirmed Boolean    @default(false)
  createdAt            DateTime   @default(now())
  user                 User       @relation(fields: [userId], references: [id])
}

model UserProfile {
  id                       String         @id @default(uuid()) @db.Uuid
  userId                   String         @unique @db.Uuid
  plan                     String         @default("pro")
  age                      Int?
  sex                      Sex?
  weightKg                 Float?
  heightCm                 Int?
  timezone                 String?
  activityLevel            ActivityLevel?
  goal                     NutritionGoal?
  targetCalories           Int?
  targetProteinGrams       Int?
  targetFatGrams           Int?
  targetCarbGrams          Int?
  isProfileCompleted       Boolean        @default(false)
  isNutritionPlanCompleted Boolean        @default(false)
  createdAt                DateTime       @default(now())
  updatedAt                DateTime       @updatedAt
  user                     User           @relation(fields: [userId], references: [id])
}

model UserUsage {
  id           String   @id @default(uuid()) @db.Uuid
  userId       String   @unique @db.Uuid
  dailyCount   Int      @default(0)
  lastResetDay String
  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt

  user User @relation(fields: [userId], references: [id])
}

model AiUsageEvent {
  id               String           @id @default(uuid()) @db.Uuid
  userId           String           @db.Uuid
  type             AiUsageEventType
  model            String
  inputTokens      Int?
  outputTokens     Int?
  totalTokens      Int?
  estimatedCostUsd Decimal?         @db.Decimal(12, 6)
  wasSuccessful    Boolean          @default(true)
  createdAt        DateTime         @default(now())

  user User @relation(fields: [userId], references: [id])

  @@index([userId, createdAt])
  @@index([createdAt])
  @@index([type, createdAt])
}
```

Important:

- AI nutrition output is persisted on `Meal` by `createCompletedMeal` after draft confirmation. Existing `completeMeal` remains for lifecycle support but the normal text/photo flow does not create a pending meal before parsing.
- `items` from AI output are not persisted yet.
- `consumedAt` defaults to current time on completion.
- `consumedDayConfirmed` distinguishes default completion time from explicit user choice of Today/Yesterday.
- `mealType` stays `null` until the user chooses a type.
- profile data is stored in `UserProfile`, not directly on `User`.
- `UserProfile.plan` is a string plan with allowed values `free`, `pro`, and `internal`; default is `pro`.
- internal users are configured in `INTERNAL_TELEGRAM_IDS` in `src/modules/users/profile.service.ts` and receive `plan = "internal"`.
- `UserProfile.timezone` stores an IANA timezone string; offsets like `+2` are not used.
- `UserProfile.isProfileCompleted` is set to `true` only after the full onboarding/edit flow completes.
- skipped onboarding keeps `isProfileCompleted = false`.
- `UserProfile.activityLevel`, `goal`, and target fields are nullable because nutrition setup is optional.
- `UserProfile.isNutritionPlanCompleted` is set to `true` only after activity level and goal are both selected and targets are persisted.
- nutrition target calories are stored consistently with rounded macro grams.
- settings delete actions physically delete `Meal` rows and always filter by `userId`.
- deleting the latest meal uses `createdAt DESC`.
- clearing today/yesterday uses timezone-derived UTC ranges over `consumedAt`.
- `AiUsageEvent` persists one row per real AI parse attempt for text, photo, or correction flows.
- `AiUsageEvent.estimatedCostUsd` is an estimated value derived in code from model pricing constants, not a provider-billed source of truth.
- unknown models are still persisted, but estimated cost is stored as `null`.

## Daily AI Usage Limits

Implemented in `src/modules/usage/usage.service.ts`.

The daily usage limit applies only to AI parsing requests:

- text food parsing;
- photo food parsing;
- correction parsing.

Separate from `UserUsage`, persistent `AiUsageEvent` rows are written for analytics after real AI request attempts in those same three flows.

It does not block:

- menu navigation;
- stats;
- profile;
- settings;
- confirming an existing draft;
- deleting an existing draft;
- meal metadata buttons.

Rules:

- `DAILY_AI_REQUEST_LIMIT = 15`;
- reset happens once per day at `00:00 UTC`, using `new Date().toISOString().slice(0, 10)`;
- user timezone is never used for usage reset;
- missing profile is treated as `pro`;
- `internal` users are unlimited;
- usage increments before the AI call.

Service methods:

- `getOrCreateUserUsage(userId)` creates a missing row with `dailyCount = 0` and `lastResetDay = todayUTC`.
- `checkUsageAvailable(user, profile)` resets stale usage if needed and returns whether another AI request can start without incrementing.
- `checkAndIncrementUsage(user, profile)` performs the hard check and increments before the AI request.

UX:

- `ADD_ENTRY` uses `checkUsageAvailable` before setting mode to `awaiting_food`. If exhausted, the bot does not start the food flow and shows the daily limit message with the main menu keyboard.
- Text/photo parsing use `checkAndIncrementUsage` in `processFoodTextInput` and `processFoodPhotoInput`.
- Correction button and correction text use `checkUsageAvailable` to avoid starting or continuing correction when exhausted.
- If correction is blocked by usage, the existing draft remains available and the bot shows only confirm/delete buttons under the correction-limit message.

Analytics tracking rules:

- blocked requests do not create `AiUsageEvent` rows;
- invalid text/caption/correction rejected before AI do not create `AiUsageEvent` rows;
- confirm/delete/menu/stats/profile/settings/timezone/meal metadata actions do not create `AiUsageEvent` rows;
- exactly one `AiUsageEvent` should be recorded per real parser call attempt;
- if event persistence fails, capture/log it best-effort and continue the main flow.

Current migrations create `User`, `Meal`, lifecycle/nutrition fields, meal type/day metadata, `consumedDayConfirmed`, `UserProfile`, `UserProfile.timezone`, optional nutrition plan fields/enums, `UserProfile.plan`, `UserUsage`, and `AiUsageEvent`.

## OpenAI / AI Parsing

OpenAI client:

- `src/lib/openai/client.ts`

Current model:

- `gpt-4.1-mini`

The model is defined as a constant in `src/modules/ai/food-parser.service.ts`.

Parser return shape:

- `parsed` - validated `FoodParseResult`;
- `model` - current model constant used for the request;
- `inputTokens` - from `response.usage.input_tokens` when present, else `null`;
- `outputTokens` - from `response.usage.output_tokens` when present, else `null`;
- `totalTokens` - from `response.usage.total_tokens` when present, else `null`.

The parser still owns only OpenAI calling and response validation. It does not write analytics rows directly. Analytics persistence is orchestrated in `src/bot/helpers/process-food-input.ts` through `src/modules/usage/ai-usage.service.ts`.

Why this model:

- supports text and image inputs;
- works with Responses API structured outputs;
- cheaper than premium top-tier models;
- good enough for an MVP nutrition estimate.

### Structured Output

Zod schema:

```ts
{
  estimatedCalories: number;
  proteinGrams: number;
  fatGrams: number;
  carbGrams: number;
  mealLabel: string;
  items: string[];
  confidence: number; // 0 to 1
  notes: string;
}
```

Validation is strict and mandatory. Do not loosen it casually.

Human-readable AI fields must be Ukrainian:

- `mealLabel`
- `items`
- `notes`

### Prompt Direction

The prompt has been improved to reduce underestimation.

Key behavior:

- decompose the meal into components before estimating;
- include hidden calorie sources such as oil, butter, sauce, dressing, cheese, sugar;
- include desserts, toppings, bread, drinks, creams, jams, sauces;
- use restaurant/cafe bias when food appears restaurant-like;
- respect user caption/text over visual assumptions;
- when correction text is provided, treat it as high-priority clarification that overrides assumptions;
- apply partial consumption like half/third to all relevant visible edible components;
- use realistic-high estimates under uncertainty instead of optimistic undercounting;
- calibrate confidence around portion ambiguity, hidden fats, sauces, mixed dishes, and partial visibility.

### Photo Input

For photo messages, the bot resolves a Telegram file URL on the backend:

- `src/bot/helpers/get-telegram-file-url.ts`

That URL is sent to OpenAI as an `input_image`.

Potential issue: Telegram file URLs include the bot token. Do not log full file URLs. Current code logs only `fileId`.

### AI Usage Cost Estimation

Implemented in `src/modules/usage/ai-cost.ts`.

Current supported pricing constants:

- `gpt-4.1-mini`
- `gpt-4.1`

Rules:

- estimated cost uses model + input tokens + output tokens;
- unknown model returns `null`;
- missing token counts return `null`;
- pricing is isolated in one file and must not be hardcoded inline in orchestration logic.

## Response Formatting

Formatter:

- `src/modules/ai/food-response.formatter.ts`

Current response format:

```text
🍕 Назва
🔥 ~720 ккал
Б: 30 г • Ж: 24 г • В: 90 г

Нотатка: ...
```

Notes:

- confidence is not shown to the user;
- AI `items` are not shown in the compact response;
- note is omitted when empty.

## Logging

Logger:

- `src/lib/logger.ts`

It writes structured JSON with `console.info` / `console.error`.

Current important events:

- `user.created`
- `meal.saved`
- `telegram.photo.received`
- `telegram.photo.url.resolved`
- `ai.request.started`
- `ai.response.parsed`
- `ai.validation.failed`
- `ai.usage_event.persistence.failed`
- `ai.text.parsing.failed`
- `ai.photo.parsing.failed`
- `ai.correction.parsing.failed`
- `photo.processing.failed`
- `telegram.loading_message.delete_failed`
- `draft_meal.callback.failed`
- `meal.metadata.updated`
- `meal.metadata_callback.rejected`
- `meal.metadata_callback.failed`
- `meal.failed_status_update.failed`
- `menu.callback.failed`
- `timezone.invalid`
- `timezone.guard.failed`

Avoid logging secrets, full Telegram file URLs, OpenAI API keys, or full user-sensitive payloads unless explicitly needed for debugging and approved by the user.

## Monitoring / Sentry

Implemented with `@sentry/node`.

Central monitoring helper:

- `src/lib/monitoring.ts`

Initialization:

- `src/index.ts` imports `@sentry/node` at the top before bot creation.
- `Sentry.init` uses:
  - `dsn: process.env.SENTRY_DSN`;
  - `environment: process.env.NODE_ENV || "development"`;
  - `sendDefaultPii: false`.
- Global `unhandledRejection` and `uncaughtException` handlers capture to Sentry.
- startup failures in `main().catch(...)` are captured with `captureException(error)`, then logged through the existing logger, then `process.exit(1)` is preserved.

Monitoring API:

- `captureException(error: unknown)` is the generic capture helper.
- `captureBotException(error, context)` captures grammY bot-level errors with a scoped Sentry context:
  - tag `source = telegram_bot`;
  - extra `updateId`;
  - extra `telegramUserId` only if available.

Bot-level integration:

- `src/bot/create-bot.ts` uses `captureBotException` inside the single `bot.catch(...)` boundary.
- Telegram handlers are not wrapped individually.
- The scoped bot capture must not include raw Telegram update payloads, Telegram file URLs, API keys, or other sensitive data.

Service-level integration:

- AI parsing service captures and rethrows parser errors:
  - `src/modules/ai/food-parser.service.ts`
- AI usage analytics persistence captures and logs best-effort failures without rethrowing:
  - `src/modules/usage/ai-usage.service.ts`
- Meal, report, and profile services wrap DB-facing operations with small local capture/rethrow helpers:
  - `src/modules/meals/meal.service.ts`
  - `src/modules/reports/report.service.ts`
  - `src/modules/users/profile.service.ts`

User context:

- Do not set global Sentry user context from `src/modules/users/user.service.ts`.
- `user.service.ts` is not request/update scoped, so it must not mutate global Sentry user state.
- If a future task needs user context, add it at a request/update boundary with scoped capture, not as global mutable user context.

Verification history:

- A temporary `/sentry_test` Telegram command was added during setup, verified successfully, and then removed.
- There should be no `sentry_test`, `SENTRY_TEST`, `handleSentryTest`, or `isSentryTest` references left in `src`.

## Current User-Facing Language

Bot replies are Ukrainian.

All final visible AI result text should remain Ukrainian.

Avoid letting OpenAI generate final user-facing copy. It should only return structured fields, which code formats.

## Known Risks And Pitfalls

### 1. Nutrition Estimates Are Approximate

AI output is not ground truth. It can be wrong, especially for:

- hidden oils;
- sauces and dressings;
- restaurant meals;
- desserts;
- mixed bowls;
- large portions;
- partially visible plates;
- unclear captions.

The current prompt intentionally biases toward realistic-high estimates to avoid optimistic undercounting.

### 2. AI Output Persistence Is Deliberately Minimal

The database persists top-level nutrition fields on `Meal`:

- calories and macros;
- `mealLabel`;
- `confidence`;
- `notes`.

The AI `items` array is still response-only and is not stored. If asked to persist item/component details, add a focused schema design instead of stuffing JSON into unrelated fields.

### 3. Telegram File URL Security

`getTelegramFileUrl` builds a URL containing the bot token.

Current code does not log the full URL. Preserve that.

Sentry captures must also never include Telegram file URLs, raw Telegram update payloads, bot tokens, API keys, or raw sensitive user payloads.

### 4. OpenAI Failure Should Not Crash The Bot

Handlers wrap AI calls in `try/catch` and reply with a Ukrainian fallback.

Do not move AI calls outside protected handling unless you preserve this behavior.

### 5. Database Failure Handling Is Better But Still Basic

Initial text/photo parsing no longer creates DB rows. Database writes happen only when the user confirms a draft.

If confirmed meal creation fails, there is no partial `Meal` row from initial parsing, but the callback receives a fallback answer. Metadata status updates are still logged and the user flow continues where possible.

### 6. In-Memory Session State Is Ephemeral

Menu add-entry mode, profile onboarding drafts, pending food actions, and draft meals are stored in memory only.

If the bot process restarts while a user is in `awaiting_food`, `awaiting_correction`, profile onboarding, timezone selection, pending food resume, or draft confirmation, the user falls back to `idle` and must restart that flow.

Pending food actions expire after 5 minutes to avoid keeping abandoned file ids/text in memory.

Draft meals expire after 10 minutes and are also cleared by explicit menu/stop/delete/confirm or process restart.

### 7. No Webhook

The bot uses long polling via `bot.start()`.

Do not add webhook setup unless explicitly requested.

### 8. Prisma 7 Uses Driver Adapter

`src/lib/db/prisma.ts` uses `@prisma/adapter-pg`.

Do not replace it with a plain `new PrismaClient()` unless Prisma version/config changes.

### 9. Strict TypeScript Rules

Project rules from `AGENTS.md`:

- use `type`, not `interface`;
- never use `any`;
- keep handlers thin;
- no business logic in Telegram handlers;
- no direct DB calls from bot layer;
- no AI business logic;
- validate AI JSON with Zod.

Note: Third-party generated types may contain `interface`/`any`; do not copy that style into project code.

### 10. Current Model Is Hardcoded

`gpt-4.1-mini` is hardcoded in the AI service.

This is OK for MVP. If asked to make it configurable, use a small env helper and a sensible default.

### 11. AI Usage Event Cost Is Estimated

`AiUsageEvent.estimatedCostUsd` is derived from local pricing constants and token counts.

It is useful for dashboards and directional spend tracking, but it is not a billing-grade source of truth.

### 12. `.env` Is Local

Never print or modify `.env` unless explicitly asked.

### 13. User Timezone Day Handling

Timezone helpers live in `src/lib/timezone.ts`.

The DB stores UTC timestamps only.

Reports and delete today/yesterday compute UTC ranges from the user's IANA timezone.

`markMealAsToday` uses current time as an absolute UTC timestamp.

`markMealAsYesterday` sets `consumedAt` to yesterday at 12:00 in the user's timezone, converted to UTC before saving.

If a stored timezone is invalid, helper logic falls back to `UTC` and logs `timezone.invalid`.

## Suggested Manual Test Plan

### Startup

```bash
pnpm exec tsc --noEmit
pnpm build
pnpm prisma:generate
pnpm prisma:deploy
pnpm dev
pnpm start
```

### Sentry

Expected:

- startup failures are captured to Sentry before process exit;
- unhandled rejections and uncaught exceptions are captured globally;
- grammY update errors are captured through `bot.catch(...)`;
- bot error events include scoped safe context:
  - `source = telegram_bot`;
  - `updateId`;
  - `telegramUserId` when available;
- Sentry events do not include raw Telegram file URLs, raw update payloads, bot token, OpenAI API key, or `.env` values.

Historical note:

- `/sentry_test` was used once to verify Sentry delivery and has been removed. Do not re-add a permanent test command unless the user explicitly asks.

### Telegram Tests

1. `/start`

Expected:

- for incomplete profile, onboarding intro appears with `Почати` and `Пропустити`;
- for completed profile without timezone, timezone selection starts before main menu;
- for completed profile, main menu appears;
- main menu buttons include Add, Stats, Settings, Profile, Finish.

2. Profile onboarding skip.

Expected:

- clicking `Пропустити` replies with the skip confirmation;
- main menu opens;
- `UserProfile.isProfileCompleted` remains `false`.

3. Profile onboarding completion.

Expected:

- clicking `Почати` asks age;
- invalid age shows `Вік — число від 10 до 100.`;
- valid age moves to sex buttons;
- free text during sex step shows `Стать? кнопкою.`;
- sex button moves to weight;
- invalid weight shows `Вага — число в кг.`;
- valid weight moves to height;
- invalid height shows `Зріст — число в см.`;
- valid height moves to timezone region selection;
- selecting region shows city timezone buttons;
- selecting timezone saves profile, sets `isProfileCompleted = true`, stores `UserProfile.timezone`, shows completion message, then opens main menu.

4. Profile screen.

Expected:

- empty profile shows `Поки порожньо.` and `✏️ Заповнити профіль`;
- partial profile shows existing values and `—` for missing values;

5. AI usage analytics persistence.

Expected:

- successful text parsing writes one `AiUsageEvent` with `type = TEXT_PARSE` and `wasSuccessful = true`;
- successful photo parsing writes one `AiUsageEvent` with `type = PHOTO_PARSE` and `wasSuccessful = true`;
- successful correction parsing writes one `AiUsageEvent` with `type = CORRECTION` and `wasSuccessful = true`;
- blocked-by-limit flows do not write `AiUsageEvent` rows;
- invalid text/caption/correction rejected before AI do not write `AiUsageEvent` rows;
- confirm/delete/menu/stats/profile/settings/timezone/meal metadata actions do not write `AiUsageEvent` rows;
- if token usage is present in the OpenAI response, `inputTokens`, `outputTokens`, and `totalTokens` are stored;
- if token usage is absent, token fields are `null`;
- known models produce `estimatedCostUsd`;
- unknown models produce `estimatedCostUsd = null`;
- analytics persistence failure does not break the user-facing parsing flow.
- partial profile includes `Доповни профіль — статистика буде точніша.`;
- full profile shows all values including timezone and no missing-data hint;
- `MALE` renders as `чоловіча`;
- `FEMALE` renders as `жіноча`;
- `✏️ Заповнити профіль` and `✏️ Редагувати профіль` both start the same profile flow;
- `⬅️ Назад` returns to main menu.

5. `/menu` from any mode.

Expected:

- main menu appears;
- any `awaiting_food` mode is cleared;
- any `awaiting_correction` mode is cleared;
- any profile onboarding mode/draft is cleared;
- any pending food action is cleared;
- any draft meal is cleared;
- command is not validated as food and is not sent to AI.

6. `/stop` from any mode.

Expected:

- finish message appears;
- `▶️ Почати знову` appears;
- any `awaiting_food` mode is cleared;
- any `awaiting_correction` mode is cleared;
- any profile onboarding mode/draft is cleared;
- any pending food action is cleared;
- any draft meal is cleared;
- command is not validated as food and is not sent to AI.

7. Text meal through menu:

```text
2 яйця, тост з авокадо, кава з молоком
```

Expected:

- user first clicks `➕ Записати їжу`;
- loading message appears and then disappears if Telegram allows deletion;
- no meal row is created during initial parsing;
- bot replies with compact Ukrainian nutrition estimate and draft buttons: correction, confirm, delete;
- clicking `✅ Підтвердити` creates the user if needed and creates one `COMPLETED` meal row with `text`;
- nutrition fields are stored;
- `consumedAt` is set;
- `consumedDayConfirmed` is `false`;
- bot then replies with compact Ukrainian nutrition estimate and meal type buttons only.

8. Text meal without timezone.

Expected:

- user first clicks `➕ Записати їжу`;
- user sends valid food text;
- bot replies `Спочатку скажи, де ти 🌍\nБез цього статистика поїде.`;
- no meal row is created before timezone selection;
- no AI request is made before timezone selection;
- after selecting timezone, bot replies `Готово ✅\n⏳ Дивлюсь на їжу...`;
- original text is parsed automatically without resending;
- no meal row is created until `✅ Підтвердити`;
- AI is called once.

9. Guardrails.

Expected:

- text shorter than 5 chars is rejected;
- text longer than 500 chars is rejected with `Опиши коротше.\nДостатньо однієї страви.`;
- text starting with `/` is rejected only if it reaches the text handler, but `/menu` and `/stop` are handled globally first;
- photo without caption is accepted;
- photo caption shorter than 5 chars is rejected;
- photo caption longer than 500 chars is rejected with `Опиши коротше.\nДостатньо однієї страви.`;
- photo caption starting with `/` is rejected.

10. Calorie-dense text meal:

```text
бургер з сиром, картопля фрі з соусом, шматок чизкейка
```

Expected:

- estimate includes burger, fries, sauce, dessert;
- confidence likely medium or low;
- notes in Ukrainian.
- compact result is shown.

11. Text correction flow.

Expected:

- after initial text parse, clicking `✏️ Внести корекцію` asks `Що уточнити?`;
- sending valid correction text re-runs AI once using original text plus correction;
- updated result is shown with only `✅ Підтвердити` and `🗑 Видалити`;
- clicking confirm creates exactly one completed meal row;
- `Meal.text` stores the original food text;
- stale correction buttons or repeated correction attempts do not create extra rows.

12. Invalid correction.

Expected:

- correction shorter than 5 characters is rejected;
- correction longer than 500 characters is rejected with `Опиши коротше.\nДостатньо однієї страви.`;
- correction starting with `/` is rejected;
- bot replies `Напиши, що уточнити.`;
- no AI request is made for invalid correction;
- draft remains available for a valid correction.

12a. Correction when daily usage limit is reached.

Expected:

- clicking `✏️ Внести корекцію` does not call AI;
- old draft review buttons are removed from the original estimate message;
- bot replies `Сьогодні вже достатньо підрахунків.\n\nМожеш підтвердити цей запис або видалити його.`;
- only `✅ Підтвердити` and `🗑 Видалити` are shown under that limit message;
- the draft remains unchanged;
- confirm still creates exactly one completed meal row;
- delete still clears the draft;
- the correction limit message is not duplicated.

13. Delete draft.

Expected:

- after initial parse, clicking `🗑 Видалити` clears the draft;
- bot replies `Скасував.`;
- no meal row is created;
- stale confirm/delete callbacks return to menu without writing to DB.

14. Photo without caption.

Expected:

- user first clicks `➕ Записати їжу`;
- bot resolves Telegram file URL;
- loading message appears and then disappears if Telegram allows deletion;
- no meal row is created during initial parsing;
- bot replies with compact Ukrainian nutrition estimate and draft buttons;
- clicking `✅ Підтвердити` creates one completed meal row with `fileId`;
- nutrition fields are stored;
- bot then replies with compact Ukrainian nutrition estimate and meal type buttons only.

15. Photo without timezone.

Expected:

- user first clicks `➕ Записати їжу`;
- user sends photo with or without caption;
- bot saves pending action with `fileId` and optional caption only;
- bot does not resolve Telegram file URL before timezone is selected;
- no meal row is created before timezone selection;
- no AI request is made before timezone selection;
- after selecting timezone, bot replies `Готово ✅\n⏳ Дивлюсь на їжу...`;
- bot resolves a fresh Telegram file URL from `fileId`;
- original photo is parsed automatically without resending;
- no meal row is created until `✅ Підтвердити`;
- AI is called once.

16. Photo with correction.

Expected:

- after initial photo parse, clicking `✏️ Внести корекцію` asks for correction;
- valid correction re-runs AI once;
- bot resolves a fresh Telegram file URL from the stored `fileId` for correction parsing;
- updated result is shown with only confirm/delete buttons;
- clicking confirm creates exactly one completed meal row.

17. Photo with portion caption:

```text
Це велика сирна піца 40 см, я зʼїв половину
```

Expected:

- caption saved as `Meal.text`;
- model applies the half portion;
- output remains Ukrainian.

18. Metadata buttons.

Expected:

- choosing a meal type updates `Meal.mealType`;
- meal type buttons disappear;
- day buttons appear as the only remaining inline buttons;
- choosing Today sets `consumedAt` to now and `consumedDayConfirmed = true`;
- choosing Yesterday sets `consumedAt` to yesterday at 12:00 in the user's timezone, stored as UTC, and `consumedDayConfirmed = true`;
- after day selection, the same result message gets a final line like `Обід на сьогодні ✅`;
- inline keyboard disappears;
- main menu appears again;
- another Telegram user cannot update a meal they do not own.
- repeated/stale Telegram callbacks that would make the same keyboard edit do not log a fatal metadata callback error.

19. Statistics.

Expected:

- `📊 Статистика` opens stats submenu;
- today and yesterday reports group by meal type or `Без категорії`;
- today and yesterday reports use the user's timezone-derived UTC day ranges;
- totals sum DB calories/macros directly;
- empty today shows `Поки пусто. Що їв?`;
- empty yesterday shows `Не записав нічого.`;
- 7-day average requires at least 5 unique days with records;
- if fewer than 5 days have records, insufficient-data message is shown;
- if enough data exists, calories/macros are summed over the user's timezone-aware 7-day window and divided by 7.

20. Settings/Profile/Finish.

Expected:

- settings opens submenu with `🗑 Керування записами`, `🌍 Часовий пояс`, and `⬅️ Назад`;
- meal management with no meals shows `Нема чого видаляти.` and Back;
- meal management with only older past meals shows `🗑 Видалити останній запис` and Back;
- meal management with today meals shows `🗑 Видалити останній запис`, `🧹 Очистити сьогодні`, and Back;
- meal management with today and yesterday meals shows delete last, clear today, clear yesterday, and Back;
- delete last removes only the current user's latest meal by `createdAt DESC` and replies `Видалив останній ✅`;
- clear today asks confirmation, deletes only current user's meals for today's timezone-derived UTC range after `Так`, and replies `Сьогодні почищено ✅`;
- clear yesterday asks confirmation, deletes only current user's meals for yesterday's timezone-derived UTC range after `Так`, and replies `Вчора почищено ✅`;
- if a delete action cannot complete because data disappeared, bot replies `Не вийшло.`;
- timezone settings show current timezone label and allow changing it via the same region/city flow;
- profile shows the real profile screen with partial data support;
- finish shows finish message and `▶️ Почати знову`;
- start again behaves like `/start`.

## Likely Next Steps

Only do these if the user asks:

- add a meal detail/edit flow;
- add daily totals;
- improve database error handling in handlers;
- add tests for services and formatter;
- add tests for metadata callbacks and ownership checks;
- add tests for menu callbacks and report aggregation;
- add tests for profile formatter and onboarding validation;
- persist AI `items` / meal components if product needs detail views;
- add image download/base64 fallback if OpenAI cannot fetch Telegram URLs reliably;
- make AI model configurable through env.
