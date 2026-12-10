import type { TestCredentials } from './test-credentials.model';

/**
 * Template for local test credentials.
 *
 *   cp src/environments/test-credentials.example.ts src/environments/test-credentials.local.ts
 *
 * then fill in the values and run `npm run start:local` / `npm run build:local`.
 * `test-credentials.local.ts` is gitignored: never commit a merchant secret key.
 */
export const TEST_CREDENTIALS: TestCredentials = {
  environment: 'UAT',
  merchantId: '120288',
  terminalId: '570480',
  secretKey: '',
  sessionToken: '',
};
