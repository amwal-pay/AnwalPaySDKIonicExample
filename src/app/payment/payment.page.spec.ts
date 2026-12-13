import { TestBed } from '@angular/core/testing';
import type { PluginListenerHandle } from '@capacitor/core';
import { AmwalPayError, AmwalPayErrorCode } from 'capacitor-amwal-pay';
import type { AmwalPayConfig, AmwalPayInitiateOptions, AmwalPayResult } from 'capacitor-amwal-pay';

import { AmwalPayService } from './amwal-pay.service';
import { CustomerIdStore } from './customer-id.store';
import { PaymentPage } from './payment.page';

/** Fake plugin service: records calls and lets each test decide the outcome. */
class FakeAmwalPayService {
  platformName = 'android';
  native = true;
  startPayment = vi.fn<(config: AmwalPayConfig) => Promise<AmwalPayResult>>();
  getSessionToken = vi.fn<() => Promise<string>>();
  initiate = vi.fn<(options: AmwalPayInitiateOptions) => Promise<AmwalPayResult>>();
  customerIdListener?: (customerId: string | null) => void;
  responseListener?: (result: AmwalPayResult) => void;
  removed = 0;

  platform(): string {
    return this.platformName;
  }

  isNativePlatform(): boolean {
    return this.native;
  }

  onCustomerId(listener: (customerId: string | null) => void): Promise<PluginListenerHandle> {
    this.customerIdListener = listener;
    return Promise.resolve(this.handle());
  }

  onResponse(listener: (result: AmwalPayResult) => void): Promise<PluginListenerHandle> {
    this.responseListener = listener;
    return Promise.resolve(this.handle());
  }

  private handle(): PluginListenerHandle {
    return { remove: () => Promise.resolve(void this.removed++) };
  }
}

describe('PaymentPage', () => {
  let fake: FakeAmwalPayService;

  function create(setup?: (service: FakeAmwalPayService) => void, render = false) {
    fake = new FakeAmwalPayService();
    setup?.(fake);
    TestBed.configureTestingModule({
      imports: [PaymentPage],
      providers: [{ provide: AmwalPayService, useValue: fake }],
    });
    if (!render) TestBed.overrideComponent(PaymentPage, { set: { template: '', imports: [] } });
    const fixture = TestBed.createComponent(PaymentPage);
    return { fixture, page: fixture.componentInstance, store: TestBed.inject(CustomerIdStore) };
  }

  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it('runs startPayment with the form config and maps a success result', async () => {
    const { page, store } = create();
    page.set('sessionToken', 'server-token');
    fake.startPayment.mockImplementation(async (config) => {
      config.onCustomerId?.('cust-77');
      const result = { status: 'success', transactionId: 'tx-1' };
      config.onResponse?.(result);
      return result;
    });

    await page.pay();

    expect(fake.startPayment).toHaveBeenCalledTimes(1);
    const config = fake.startPayment.mock.calls[0][0];
    expect(config).toMatchObject({
      environment: 'UAT',
      merchantId: '120288',
      terminalId: '570480',
      amount: '1.000',
      sessionToken: 'server-token',
      customerId: null,
    });
    expect(config.secureHash).toBeUndefined();
    expect(page.outcome()?.status).toBe('success');
    expect(page.outcome()?.path).toBe('startPayment');
    expect(page.resultJson()).toContain('"transactionId": "tx-1"');
    expect(store.customerId()).toBe('cust-77');
    expect(localStorage.getItem(CustomerIdStore.STORAGE_KEY)).toBe('cust-77');
    expect(page.logs().map((entry) => entry.type)).toEqual(
      expect.arrayContaining(['customerId', 'response', 'info']),
    );
    expect(page.running()).toBe(false);
  });

  it('sends the saved customer ID on the next payment', async () => {
    localStorage.setItem(CustomerIdStore.STORAGE_KEY, 'cust-saved');
    const { page } = create();
    page.set('sessionToken', 'tok');
    fake.startPayment.mockResolvedValue({ status: 'cancelled', reason: 'closed' });

    await page.pay();

    expect(fake.startPayment.mock.calls[0][0].customerId).toBe('cust-saved');
    expect(page.outcome()?.status).toBe('cancelled');
  });

  it('passes the secret key to startPayment in secret-key mode', async () => {
    const { page } = create();
    page.set('authMode', 'secretKey');
    page.set('secretKey', 'abcdef');
    fake.startPayment.mockResolvedValue({ status: 'cancelled', reason: 'user_action' });

    await page.pay();

    expect(fake.startPayment.mock.calls[0][0]).toMatchObject({ secureHash: 'abcdef' });
    expect(fake.startPayment.mock.calls[0][0].sessionToken).toBeUndefined();
    expect(page.outcome()?.status).toBe('cancelled');
  });

  it('shows the error code and message when the plugin rejects', async () => {
    const { page } = create();
    page.set('sessionToken', 'tok');
    fake.startPayment.mockRejectedValue(
      new AmwalPayError(AmwalPayErrorCode.PAYMENT_IN_PROGRESS, 'Another payment is still open'),
    );

    await page.pay();

    expect(page.outcome()).toMatchObject({
      status: 'error',
      error: { code: 'PAYMENT_IN_PROGRESS', message: 'Another payment is still open' },
    });
    expect(page.logs()[0]).toMatchObject({
      type: 'error',
      message: 'PAYMENT_IN_PROGRESS: Another payment is still open',
    });
    expect(page.running()).toBe(false);
  });

  it('does not call the plugin when the form is invalid', async () => {
    const { page } = create();
    page.set('amount', '-1');

    await page.pay();

    expect(fake.startPayment).not.toHaveBeenCalled();
    expect(page.formErrors()).toContain('Amount must be a positive number');
    expect(page.outcome()).toBeNull();
  });

  it('marks the payment as running and ignores a second tap until it finishes', async () => {
    const { page } = create();
    page.set('sessionToken', 'tok');
    let resolve!: (result: AmwalPayResult) => void;
    fake.startPayment.mockReturnValue(new Promise((done) => (resolve = done)));

    const first = page.pay();
    await Promise.resolve();
    expect(page.running()).toBe(true);
    await page.pay();
    expect(fake.startPayment).toHaveBeenCalledTimes(1);

    resolve({ status: 'failed', message: 'Declined' });
    await first;
    expect(page.running()).toBe(false);
    expect(page.outcome()?.status).toBe('failed');
  });

  it('runs getSessionToken + initiate on the low-level path and removes its listeners', async () => {
    const { page, store } = create();
    page.set('apiPath', 'initiate');
    page.set('authMode', 'secretKey');
    page.set('secretKey', 'abcdef');
    fake.getSessionToken.mockResolvedValue('fresh-token');
    fake.initiate.mockImplementation(async () => {
      fake.customerIdListener?.('cust-55');
      const result = { status: 'success' };
      fake.responseListener?.(result);
      return result;
    });

    await page.pay();

    expect(fake.getSessionToken).toHaveBeenCalledWith({
      environment: 'UAT',
      merchantId: '120288',
      customerId: null,
      secureHash: 'abcdef',
    });
    expect(fake.initiate).toHaveBeenCalledWith(
      expect.objectContaining({ sessionToken: 'fresh-token' }),
    );
    expect(fake.initiate.mock.calls[0][0]).not.toHaveProperty('secureHash');
    expect(fake.startPayment).not.toHaveBeenCalled();
    expect(fake.removed).toBe(2);
    expect(store.customerId()).toBe('cust-55');
    expect(page.outcome()).toMatchObject({ status: 'success', path: 'initiate' });
  });

  it('uses the pasted session token on the low-level path without creating one', async () => {
    const { page } = create();
    page.set('apiPath', 'initiate');
    page.set('sessionToken', 'server-token');
    fake.initiate.mockRejectedValue({ code: 'NO_ACTIVITY', message: 'No activity' });

    await page.pay();

    expect(fake.getSessionToken).not.toHaveBeenCalled();
    expect(fake.initiate.mock.calls[0][0].sessionToken).toBe('server-token');
    expect(page.outcome()?.error).toEqual({ code: 'NO_ACTIVITY', message: 'No activity' });
    expect(fake.removed).toBe(2);
  });

  it('lists the current platform wallets', () => {
    const { page } = create((service) => (service.platformName = 'ios'));
    expect(page.transactionTypeOptions.map((option) => option.value)).toEqual([
      'CARD_WALLET',
      'APPLE_PAY',
      'NFC',
    ]);
    expect(page.isIos).toBe(true);
  });

  it('renders the web notice only outside the native app', async () => {
    const web = create((service) => (service.native = false), true);
    await web.fixture.whenStable();
    expect(web.fixture.nativeElement.querySelector('[data-testid="web-notice"]')).not.toBeNull();
    expect(web.fixture.nativeElement.querySelector('[data-testid="pay-button"]')).not.toBeNull();

    TestBed.resetTestingModule();
    const native = create(undefined, true);
    await native.fixture.whenStable();
    expect(native.fixture.nativeElement.querySelector('[data-testid="web-notice"]')).toBeNull();
  });
});
