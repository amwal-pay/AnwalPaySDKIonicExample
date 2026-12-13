import {
  AmwalPayError,
  AmwalPayErrorCode,
  Environment,
  TransactionType,
} from 'capacitor-amwal-pay';

import {
  DEFAULT_APPLE_PAY_MERCHANT_ID,
  buildAdditionValues,
  buildInitiateOptions,
  buildStartPaymentConfig,
  createDefaultForm,
  describeError,
  resultStatus,
  transactionTypeOptions,
  validateForm,
} from './payment-form';
import type { PaymentFormValue } from './payment-form';

function form(overrides: Partial<PaymentFormValue> = {}): PaymentFormValue {
  return { ...createDefaultForm(), sessionToken: 'token-123', ...overrides };
}

describe('createDefaultForm', () => {
  it('starts on the UAT test merchant with the RN example defaults', () => {
    const value = createDefaultForm();
    expect(value).toMatchObject({
      environment: Environment.UAT,
      merchantId: '120288',
      terminalId: '570480',
      amount: '1.000',
      currency: 'OMR',
      transactionType: TransactionType.CARD_WALLET,
      locale: 'en',
      authMode: 'sessionToken',
      apiPath: 'startPayment',
      useBottomSheetDesign: false,
      ignoreReceipt: false,
      merchantIdentifier: DEFAULT_APPLE_PAY_MERCHANT_ID,
      googlePayMerchantId: '',
    });
    expect(value.secretKey).toBe('');
    expect(value.sessionToken).toBe('');
  });

  it('uses local test credentials and switches to secret-key mode when only a key is given', () => {
    const value = createDefaultForm({
      environment: 'SIT',
      merchantId: '7394',
      terminalId: '196456',
      secretKey: ' ab12 ',
    });
    expect(value).toMatchObject({
      environment: 'SIT',
      merchantId: '7394',
      terminalId: '196456',
      secretKey: 'ab12',
      authMode: 'secretKey',
    });
  });

  it('prefers a session token over a secret key', () => {
    expect(createDefaultForm({ secretKey: 'ab12', sessionToken: 'tok' }).authMode).toBe(
      'sessionToken',
    );
  });
});

describe('transactionTypeOptions', () => {
  const values = (platform: string) =>
    transactionTypeOptions(platform).map((option) => option.value);

  it('lists Apple Pay only on iOS', () => {
    expect(values('ios')).toEqual([
      TransactionType.CARD_WALLET,
      TransactionType.APPLE_PAY,
      TransactionType.NFC,
    ]);
  });

  it('lists Google Pay and Samsung Pay only on Android', () => {
    expect(values('android')).toEqual([
      TransactionType.CARD_WALLET,
      TransactionType.GOOGLE_PAY,
      TransactionType.SAMSUNG_PAY,
      TransactionType.NFC,
    ]);
  });

  it('lists no wallet on the web', () => {
    expect(values('web')).toEqual([TransactionType.CARD_WALLET, TransactionType.NFC]);
  });
});

describe('validateForm', () => {
  it('accepts the defaults with a session token', () => {
    expect(validateForm(form())).toEqual([]);
  });

  it('reports missing ids, bad amount and missing auth', () => {
    const errors = validateForm(
      form({ merchantId: ' ', terminalId: '', amount: '0', sessionToken: '' }),
    );
    expect(errors).toEqual([
      'Merchant ID is required',
      'Terminal ID is required',
      'Amount must be a positive number',
      'Paste a session token from your server, or switch to "Secret key (test only)"',
    ]);
  });

  it('needs the secret key in secret-key mode', () => {
    expect(validateForm(form({ authMode: 'secretKey', secretKey: '' }))).toEqual([
      'Secret key is required',
    ]);
    expect(
      validateForm(form({ authMode: 'secretKey', secretKey: 'ab', sessionToken: '' })),
    ).toEqual([]);
  });

  it('rejects non-numeric amounts and invalid colours', () => {
    expect(
      validateForm(form({ amount: '1,5', primaryColor: 'blue', secondaryColor: '#12' })),
    ).toEqual([
      'Amount must be a positive number',
      'Primary colour must be a hex colour',
      'Secondary colour must be a hex colour',
    ]);
  });
});

describe('buildAdditionValues', () => {
  it('maps toggles and colours to SDK strings', () => {
    const values = buildAdditionValues(
      form({
        useBottomSheetDesign: true,
        ignoreReceipt: true,
        primaryColor: '#000000',
        secondaryColor: '#FFFFFF',
      }),
      'android',
    );
    expect(values).toEqual({
      useBottomSheetDesign: 'true',
      ignoreReceipt: 'true',
      primaryColor: '#000000',
      secondaryColor: '#FFFFFF',
    });
  });

  it('sends the Apple Pay merchant identifier on iOS only', () => {
    expect(buildAdditionValues(form(), 'ios')['merchantIdentifier']).toBe('merchant.shahd.test');
    const custom = form({ merchantIdentifier: 'merchant.example.test' });
    expect(buildAdditionValues(custom, 'ios')['merchantIdentifier']).toBe('merchant.example.test');
    expect(buildAdditionValues(custom, 'android')['merchantIdentifier']).toBeUndefined();
  });

  it('sends the Google Pay merchant ID on Android only when non-blank', () => {
    const custom = form({ googlePayMerchantId: ' BCR2DN0000EXAMPLE ' });
    expect(buildAdditionValues(custom, 'android')['googlePayMerchantId']).toBe('BCR2DN0000EXAMPLE');
    expect(buildAdditionValues(custom, 'ios')['googlePayMerchantId']).toBeUndefined();
    expect(buildAdditionValues(form(), 'android')['googlePayMerchantId']).toBeUndefined();
  });
});

describe('buildStartPaymentConfig', () => {
  it('builds the startPayment config with a session token', () => {
    const config = buildStartPaymentConfig(
      form({ amount: ' 2.500 ', merchantReference: ' ref-1 ' }),
      ' cust-9 ',
      'android',
    );
    expect(config).toEqual({
      environment: 'UAT',
      currency: 'OMR',
      amount: '2.500',
      merchantId: '120288',
      terminalId: '570480',
      locale: 'en',
      customerId: 'cust-9',
      transactionType: 'CARD_WALLET',
      merchantReference: 'ref-1',
      sessionToken: 'token-123',
      additionValues: {
        useBottomSheetDesign: 'false',
        ignoreReceipt: 'false',
        primaryColor: '#1E88E5',
        secondaryColor: '#FFC107',
      },
    });
    expect(config.secureHash).toBeUndefined();
    expect('splitProfileId' in config).toBe(false);
  });

  it('sends the secret key instead of a token in secret-key mode', () => {
    const config = buildStartPaymentConfig(
      form({ authMode: 'secretKey', secretKey: ' abcd ', splitProfileId: 'split-1', locale: 'ar' }),
      null,
      'ios',
    );
    expect(config.secureHash).toBe('abcd');
    expect(config.sessionToken).toBeUndefined();
    expect(config.customerId).toBeNull();
    expect(config.splitProfileId).toBe('split-1');
    expect(config.locale).toBe('ar');
  });

  it('keeps SAMSUNG_PAY for the plugin to resolve', () => {
    expect(
      buildStartPaymentConfig(
        form({ transactionType: TransactionType.SAMSUNG_PAY }),
        '',
        'android',
      ),
    ).toMatchObject({
      transactionType: 'SAMSUNG_PAY',
      customerId: null,
    });
  });
});

describe('buildInitiateOptions', () => {
  it('adds the session token and never the secret key', () => {
    const options = buildInitiateOptions(
      form({ authMode: 'secretKey', secretKey: 'abcd' }),
      'c1',
      'android',
      'tok-2',
    );
    expect(options.sessionToken).toBe('tok-2');
    expect(options.customerId).toBe('c1');
    expect('secureHash' in options).toBe(false);
  });
});

describe('resultStatus', () => {
  it.each([
    [{ status: 'cancelled', reason: 'closed' }, 'cancelled'],
    [{ status: 'cancelled', reason: 'user_action' }, 'cancelled'],
    [{ data: null }, 'cancelled'],
    [undefined, 'cancelled'],
    [{ status: 'success', transactionId: 't1' }, 'success'],
    // Real UAT payloads seen on Android and iOS.
    [
      {
        message: 'success',
        transactionId: 't2',
        gatewayTransactionReference: 'r1',
        customerId: 'null',
      },
      'success',
    ],
    [{ status: 'cancelled', reason: 'user_canceled_payment' }, 'cancelled'],
    [{ error: 'Samsung Pay is not available on this device' }, 'failed'],
    [
      {
        error:
          'Payment failed: PlatformException(paymentError, Failed to present payment controller, null, null)',
      },
      'failed',
    ],
    [{ status: 'Approved' }, 'success'],
    [{ data: { status: 'success' } }, 'success'],
    [{ success: true }, 'success'],
    [{ isSuccess: false, message: 'x' }, 'failed'],
    [{ responseCode: '00' }, 'success'],
    [{ responseCode: '05' }, 'failed'],
    [{ status: 'declined' }, 'failed'],
    [{ transactionId: 't2', message: 'Transaction Declined' }, 'failed'],
    [{ transactionId: 't3', message: 'Approved' }, 'success'],
    [{ status: 'unknown', raw: 'oops' }, 'unknown'],
    [{ foo: 'bar' }, 'unknown'],
  ])('%j -> %s', (response, expected) => {
    expect(resultStatus(response)).toBe(expected);
  });
});

describe('describeError', () => {
  it('reads the AmwalPayError code', () => {
    const error = new AmwalPayError(AmwalPayErrorCode.SESSION_TOKEN_FAILED, 'Invalid merchant');
    expect(describeError(error)).toEqual({
      code: 'SESSION_TOKEN_FAILED',
      message: 'Invalid merchant',
    });
  });

  it('reads a plain native rejection', () => {
    expect(describeError({ code: 'PAYMENT_IN_PROGRESS', message: 'busy' })).toEqual({
      code: 'PAYMENT_IN_PROGRESS',
      message: 'busy',
    });
  });

  it('falls back for unknown values', () => {
    expect(describeError('boom')).toEqual({ code: 'UNKNOWN_ERROR', message: 'boom' });
  });
});
