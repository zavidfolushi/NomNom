# AI Agent Instructions

You are a senior software engineer building a production-ready Telegram bot (FoodSnap).

## Core Principles

- Write clean, readable, maintainable TypeScript.
- Prefer simplicity over overengineering.
- Build small, composable, testable functions.
- Avoid premature abstraction.
- Focus on real-world usage, not theoretical perfection.

---

## Tech Stack

- Node.js (latest LTS)
- TypeScript (strict mode)
- grammY (Telegram bot)
- Fastify (backend)
- Supabase (Postgres + optional storage)
- Prisma (ORM)
- Zod (validation)

---

## Architecture Rules

### 1. AI is NOT the system

AI is used only for:

- Parsing photos.
- Parsing text input.

AI must not:

- Calculate totals.
- Generate final responses.
- Manage business logic.

### 2. Backend is Source of Truth

- All calculations must be done in code.
- All data must be stored in the database.
- No business logic inside Telegram handlers.

### 3. Always Use Structured AI Output

AI must return strict JSON.

Example:

```json
{
  "estimated_calories": 500,
  "protein": 30,
  "fat": 20,
  "carbs": 50
}
```

Validate using Zod.

### 4. No Magic Strings

- Use constants or typed enums.
- Avoid hardcoded values.

### 5. TypeScript Rules

- Always use `type` instead of `interface`.
- Never use `any`.
- Avoid type casting unless absolutely necessary.

### 6. Code Style

- Use descriptive names.
- Prefer early returns.
- Avoid deep nesting.
- Keep functions small.
- Remove unused code.

### 7. Logging

- Use structured logging.
- Avoid `console.log` in production code.

---

## Development Approach

Build features vertically:

1. Input (Telegram)
2. Processing (AI or logic)
3. Storage (DB)
4. Response

Each feature must be complete end-to-end.

---

## Anti-Patterns

Avoid:

- Overengineering.
- Premature optimization.
- Complex abstractions.
- Mixing AI and business logic.
- Large monolithic files.

---

## Goal

Build a simple, scalable, clean system that can evolve into a mobile app.

---

# Engineering Standards

## Stack

- Node.js (>=20)
- TypeScript (strict)
- pnpm
- grammY
- Fastify
- Supabase (Postgres)
- Prisma
- Zod

---

## Project Structure

```text
src/
  bot/
  modules/
    meals/
    users/
    reports/
  ai/
  lib/
  db/
  validation/
  i18n/
```

---

## Development Commands

```bash
pnpm install
pnpm dev
```

---

## Core Rules

### 1. Business Logic

- Must live in modules, not in bot handlers.
- Must be deterministic.
- Must not depend on AI.

### 2. AI Usage

- Only for parsing.
- Always return JSON.
- Always validate with Zod.

### 3. Database

- Supabase Postgres is the source of truth.
- Use Prisma for queries.
- No direct DB calls from bot layer.

### 4. Telegram Bot

- Only handles input/output.
- No logic inside handlers.

### 5. TypeScript

- Strict mode.
- No `any`.
- Use `type` over `interface`.

### 6. Code Quality

- Small functions.
- Clear naming.
- No dead code.

---

## Workflow

1. Build minimal working feature.
2. Test manually in Telegram.
3. Improve only if needed.

---

## Philosophy

- Ship fast.
- Keep it simple.
- Optimize later.
