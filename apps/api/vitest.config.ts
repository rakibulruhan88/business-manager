import { config } from 'dotenv';
import { requireVersityDatabase } from './src/prisma/database-safety.js';
config({ path: '../../.env', quiet: true });
requireVersityDatabase(process.env.DATABASE_URL);
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    tsconfigPaths: true,
  },
  test: {
    globals: true,
    root: './',
    include: ['**/*.spec.ts'],
  },
});
