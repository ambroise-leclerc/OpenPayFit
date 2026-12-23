import { defineProject } from 'vitest/config';

export default defineProject({
  test: { name: 'paie', include: ['src/**/*.test.ts'] },
});
