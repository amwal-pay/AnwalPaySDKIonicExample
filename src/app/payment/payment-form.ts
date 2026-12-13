import {
  AmwalPayError,
  Currency,
  Environment,
  TransactionType,
  getAmwalPayResult,
  isAmwalPayCancelled,
} from 'capacitor-amwal-pay';
import type {
  AmwalPayAdditionValues,
  AmwalPayConfig,
  AmwalPayInitiateOptions,
  AmwalPayResult,
} from 'capacitor-amwal-pay';

import type { TestCredentials } from '../../environments/test-credentials.model';

/** How the app gets the SDK session token. */
export type AuthMode = 'sessionToken' | 'secretKey';

/**
 * Which plugin API runs the payment:
 * - `startPayment`: `AmwalPaySDK.getInstance().startPayment(config)` (React Native style, one call).
 * - `initiate`: `getSessionToken(...)` (when needed) + `AmwalPay.initiate(options)` (low level).
 */
export type ApiPath = 'startPayment' | 'initiate';

export type Locale = 'en' | 'ar';

/** Everything the form edits. The customer ID lives in {@link CustomerIdStore}. */
export interface PaymentFormValue {
  environment: Environment;
  merchantId: string;
  terminalId: string;
  amount: string;
  currency: Currency;
  transactionType: TransactionType;
  locale: Locale;
  merchantReference: string;
  splitProfileId: string;
  useBottomSheetDesign: boolean;
  ignoreReceipt: boolean;
  primaryColor: string;
  secondaryColor: string;
  /** Apple Pay merchant ID (iOS only). Must be in App.entitlements. */
  merchantIdentifier: string;
  /** Optional Google Pay merchant ID (Android PROD only; blank uses Amwal default). */
  googlePayMerchantId: string;
  authMode: AuthMode;
  sessionToken: string;
  secretKey: string;
  apiPath: ApiPath;
}

export interface SelectOption<T extends string = string> {
  value: T;
  label: string;
}

export const ENVIRONMENT_OPTIONS: SelectOption<Environment>[] = [
  { value: Environment.SIT, label: 'SIT' },
  { value: Environment.UAT, label: 'UAT' },
  { value: Environment.PROD, label: 'PROD' },
];

export const CURRENCY_OPTIONS: SelectOption<Currency>[] = [{ value: Currency.OMR, label: 'OMR' }];

export const LOCALE_OPTIONS: SelectOption<Locale>[] = [
  { value: 'en', label: 'English' },
  { value: 'ar', label: 'العربية (Arabic)' },
];

/**
 * Apple Pay merchant ID the example sends on iOS (`additionValues.merchantIdentifier`). Same as
 * the native iOS, Flutter and React Native SDK examples: `merchant.shahd.test` is the merchant ID
 * set up with an Apple Pay Payment Processing certificate for the SIT/UAT backends. The SDK's
 * built-in default, `merchant.applepay.amwalpay`, is the production identifier. Both are listed in
 * ios/App/App/App.entitlements.
 */
export const DEFAULT_APPLE_PAY_MERCHANT_ID = 'merchant.shahd.test';

/**
 * Transaction types for the platform the app runs on. Like the React Native
 * example, only the wallets this platform can pay with are listed: Apple Pay
 * on iOS, Google Pay and Samsung Pay on Android (the native bridges treat
 * APPLE_PAY and GOOGLE_PAY alike as "digital wallet", so listing Apple Pay on
 * Android would silently open Google Pay).
 */
export function transactionTypeOptions(platform: string): SelectOption<TransactionType>[] {
  const wallets: SelectOption<TransactionType>[] =
    platform === 'ios'
      ? [{ value: TransactionType.APPLE_PAY, label: 'Apple Pay' }]
      : platform === 'android'
        ? [
            { value: TransactionType.GOOGLE_PAY, label: 'Google Pay' },
            { value: TransactionType.SAMSUNG_PAY, label: 'Samsung Pay' },
          ]
        : [];
  return [
    { value: TransactionType.CARD_WALLET, label: 'Card' },
    ...wallets,
    { value: TransactionType.NFC, label: 'NFC (tap to pay)' },
  ];
}

/** Initial form value: the public UAT test merchant, overridden by local test credentials. */
export function createDefaultForm(credentials: TestCredentials = {}): PaymentFormValue {
  const secretKey = credentials.secretKey?.trim() ?? '';
  const sessionToken = credentials.sessionToken?.trim() ?? '';
  return {
    environment: (credentials.environment as Environment | undefined) ?? Environment.UAT,
    merchantId: credentials.merchantId ?? '120288',
    terminalId: credentials.terminalId ?? '570480',
    amount: '1.000',
    currency: Currency.OMR,
    transactionType: TransactionType.CARD_WALLET,
    locale: 'en',
    merchantReference: '',
    splitProfileId: '',
    useBottomSheetDesign: false,
    ignoreReceipt: false,
    primaryColor: '#1E88E5',
    secondaryColor: '#FFC107',
    merchantIdentifier: DEFAULT_APPLE_PAY_MERCHANT_ID,
    googlePayMerchantId: '',
    // A pasted server token is the production flow; fall back to the in-app
    // secret key only when the local credentials provide one and no token.
    authMode: secretKey && !sessionToken ? 'secretKey' : 'sessionToken',
    sessionToken,
    secretKey,
    apiPath: 'startPayment',
  };
}

const HEX_COLOR = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

/** Problems that stop the payment from starting. Empty when the form is valid. */
export function validateForm(form: PaymentFormValue): string[] {
  const errors: string[] = [];
  if (!form.merchantId.trim()) errors.push('Merchant ID is required');
  if (!form.terminalId.trim()) errors.push('Terminal ID is required');
  const amount = form.amount.trim();
  if (!/^\d+(\.\d+)?$/.test(amount) || Number(amount) <= 0)
    errors.push('Amount must be a positive number');
  if (form.authMode === 'sessionToken' && !form.sessionToken.trim()) {
    errors.push('Paste a session token from your server, or switch to "Secret key (test only)"');
  }
  if (form.authMode === 'secretKey' && !form.secretKey.trim())
    errors.push('Secret key is required');
  if (form.primaryColor && !HEX_COLOR.test(form.primaryColor))
    errors.push('Primary colour must be a hex colour');
  if (form.secondaryColor && !HEX_COLOR.test(form.secondaryColor)) {
    errors.push('Secondary colour must be a hex colour');
  }
  return errors;
}

/** `additionValues` sent to the SDK. The Apple Pay merchant ID is sent on iOS only. */
export function buildAdditionValues(
  form: PaymentFormValue,
  platform: string,
): AmwalPayAdditionValues {
  const values: AmwalPayAdditionValues = {
    useBottomSheetDesign: form.useBottomSheetDesign ? 'true' : 'false',
    ignoreReceipt: form.ignoreReceipt ? 'true' : 'false',
  };
  if (form.primaryColor.trim()) values.primaryColor = form.primaryColor.trim();
  if (form.secondaryColor.trim()) values.secondaryColor = form.secondaryColor.trim();
  if (platform === 'ios' && form.merchantIdentifier.trim()) {
    values.merchantIdentifier = form.merchantIdentifier.trim();
  }
  if (platform === 'android' && form.googlePayMerchantId.trim()) {
    values['googlePayMerchantId'] = form.googlePayMerchantId.trim();
  }
  return values;
}

/** Fields shared by both API paths (no auth, no callbacks). */
function baseOptions(
  form: PaymentFormValue,
  customerId: string | null,
  platform: string,
): Omit<AmwalPayInitiateOptions, 'sessionToken'> {
  const options: Omit<AmwalPayInitiateOptions, 'sessionToken'> = {
    environment: form.environment,
    currency: form.currency,
    amount: form.amount.trim(),
    merchantId: form.merchantId.trim(),
    terminalId: form.terminalId.trim(),
    locale: form.locale,
    customerId: customerId?.trim() ? customerId.trim() : null,
    transactionType: form.transactionType,
    additionValues: buildAdditionValues(form, platform),
  };
  if (form.merchantReference.trim()) options.merchantReference = form.merchantReference.trim();
  if (form.splitProfileId.trim()) options.splitProfileId = form.splitProfileId.trim();
  return options;
}

/**
 * Config for `AmwalPaySDK.getInstance().startPayment(...)`: either the pasted
 * `sessionToken` or the `secureHash` (secret key) so the plugin creates one.
 * Callbacks are added by the caller.
 */
export function buildStartPaymentConfig(
  form: PaymentFormValue,
  customerId: string | null,
  platform: string,
): AmwalPayConfig {
  const config: AmwalPayConfig = baseOptions(form, customerId, platform);
  if (form.authMode === 'sessionToken') config.sessionToken = form.sessionToken.trim();
  else config.secureHash = form.secretKey.trim();
  return config;
}

/** Options for `AmwalPay.initiate(...)` once the session token is known. */
export function buildInitiateOptions(
  form: PaymentFormValue,
  customerId: string | null,
  platform: string,
  sessionToken: string,
): AmwalPayInitiateOptions {
  return { ...baseOptions(form, customerId, platform), sessionToken };
}

export type PaymentStatus = 'success' | 'failed' | 'cancelled' | 'unknown';

const SUCCESS_WORDS = ['success', 'succeeded', 'approved', 'paid', 'captured'];
const FAILURE_WORDS = ['failed', 'failure', 'fail', 'error', 'declined', 'rejected', 'denied'];

/**
 * Maps an SDK result to a status chip. Cancelled comes from the plugin
 * (`isAmwalPayCancelled`); otherwise the usual Amwal fields are checked:
 * `status`, `success` / `isSuccess`, `responseCode` ("00" = approved), and a
 * transaction ID with a non-failure message (the card SDK's purchase data).
 */
export function resultStatus(response: unknown): PaymentStatus {
  if (isAmwalPayCancelled(response)) return 'cancelled';
  const result = getAmwalPayResult(response) as AmwalPayResult & Record<string, unknown>;
  const status = typeof result.status === 'string' ? result.status.toLowerCase() : '';
  if (SUCCESS_WORDS.includes(status)) return 'success';
  if (FAILURE_WORDS.includes(status)) return 'failed';
  if (status === 'unknown') return 'unknown';
  for (const key of ['success', 'isSuccess']) {
    if (result[key] === true) return 'success';
    if (result[key] === false) return 'failed';
  }
  if (typeof result['error'] === 'string' && result['error']) return 'failed';
  const responseCode = result['responseCode'];
  if (typeof responseCode === 'string' && responseCode)
    return responseCode === '00' ? 'success' : 'failed';
  const message = typeof result.message === 'string' ? result.message.toLowerCase() : '';
  if (FAILURE_WORDS.some((word) => message.includes(word))) return 'failed';
  if (result['transactionId']) return 'success';
  return 'unknown';
}

/** Code + message of a rejected plugin call (any thrown value). */
export function describeError(error: unknown): { code: string; message: string } {
  if (error instanceof AmwalPayError) return { code: error.code, message: error.message };
  const source = (error ?? {}) as { code?: unknown; message?: unknown };
  return {
    code: typeof source.code === 'string' && source.code ? source.code : 'UNKNOWN_ERROR',
    message: typeof source.message === 'string' && source.message ? source.message : String(error),
  };
}
