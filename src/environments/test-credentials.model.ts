/**
 * Optional local defaults for the example form. Every field is optional; the
 * form falls back to the public UAT test merchant (120288 / 570480).
 *
 * Never put a real merchant secret key in a committed file. Put it in
 * `test-credentials.local.ts` (gitignored) and build with the `local`
 * configuration (`npm run start:local`, `npm run build:local`).
 */
export interface TestCredentials {
  environment?: 'SIT' | 'UAT' | 'PROD';
  merchantId?: string;
  terminalId?: string;
  /** Merchant secret key (hex), used only by the "Secret key (test only)" auth mode. */
  secretKey?: string;
  /** A session token created on your server, pre-filled in the "Session token" auth mode. */
  sessionToken?: string;
}
