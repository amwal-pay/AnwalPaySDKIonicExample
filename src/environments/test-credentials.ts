import type { TestCredentials } from './test-credentials.model';

/**
 * Committed defaults: empty on purpose, so a fresh clone builds without any
 * secret. `ng build --configuration production,local` (npm run build:local)
 * swaps this file for `test-credentials.local.ts` via fileReplacements.
 */
export const TEST_CREDENTIALS: TestCredentials = {};
