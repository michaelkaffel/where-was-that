import { defineConfig } from 'drizzle-kit';

// drizzle-kit writes plain SQL migrations from src/db/schema.ts
// (`pnpm --filter @wwt/api db:generate`); the cf CLI applies them to D1.
export default defineConfig({
    dialect: 'sqlite',
    schema: './src/db/schema.ts',
    out: './migrations',
    casing: 'snake_case',
});
