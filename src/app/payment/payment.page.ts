import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import {
  IonButton,
  IonButtons,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardSubtitle,
  IonCardTitle,
  IonChip,
  IonContent,
  IonHeader,
  IonIcon,
  IonInput,
  IonItem,
  IonLabel,
  IonList,
  IonListHeader,
  IonNote,
  IonSegment,
  IonSegmentButton,
  IonSelect,
  IonSelectOption,
  IonSpinner,
  IonText,
  IonTextarea,
  IonTitle,
  IonToggle,
  IonToolbar,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  alertCircle,
  checkmarkCircle,
  closeCircle,
  helpCircle,
  informationCircleOutline,
  trashOutline,
} from 'ionicons/icons';
import type { AmwalPayResult } from 'capacitor-amwal-pay';

import { TEST_CREDENTIALS } from '../../environments/test-credentials';
import { AmwalPayService } from './amwal-pay.service';
import { CustomerIdStore } from './customer-id.store';
import {
  CURRENCY_OPTIONS,
  ENVIRONMENT_OPTIONS,
  LOCALE_OPTIONS,
  buildInitiateOptions,
  buildStartPaymentConfig,
  createDefaultForm,
  describeError,
  resultStatus,
  transactionTypeOptions,
  validateForm,
} from './payment-form';
import type { ApiPath, PaymentFormValue, PaymentStatus } from './payment-form';

export type LogType = 'info' | 'customerId' | 'response' | 'error';

export interface LogEntry {
  at: Date;
  type: LogType;
  message: string;
}

export interface PaymentOutcome {
  status: PaymentStatus | 'error';
  path: ApiPath;
  result?: AmwalPayResult;
  error?: { code: string; message: string };
  at: Date;
}

const MAX_LOGS = 100;

@Component({
  selector: 'app-payment-page',
  templateUrl: './payment.page.html',
  styleUrl: './payment.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'ion-page' },
  imports: [
    DatePipe,
    IonButton,
    IonButtons,
    IonCard,
    IonCardContent,
    IonCardHeader,
    IonCardSubtitle,
    IonCardTitle,
    IonChip,
    IonContent,
    IonHeader,
    IonIcon,
    IonInput,
    IonItem,
    IonLabel,
    IonList,
    IonListHeader,
    IonNote,
    IonSegment,
    IonSegmentButton,
    IonSelect,
    IonSelectOption,
    IonSpinner,
    IonText,
    IonTextarea,
    IonTitle,
    IonToggle,
    IonToolbar,
  ],
})
export class PaymentPage {
  private readonly amwalPay = inject(AmwalPayService);
  readonly customerIds = inject(CustomerIdStore);

  readonly platform = this.amwalPay.platform();
  readonly isNative = this.amwalPay.isNativePlatform();
  readonly isIos = this.platform === 'ios';
  readonly isAndroid = this.platform === 'android';

  readonly environmentOptions = ENVIRONMENT_OPTIONS;
  readonly currencyOptions = CURRENCY_OPTIONS;
  readonly localeOptions = LOCALE_OPTIONS;
  readonly transactionTypeOptions = transactionTypeOptions(this.platform);

  readonly form = signal<PaymentFormValue>(createDefaultForm(TEST_CREDENTIALS));
  readonly running = signal(false);
  readonly outcome = signal<PaymentOutcome | null>(null);
  readonly logs = signal<LogEntry[]>([]);
  readonly formErrors = signal<string[]>([]);

  readonly resultJson = computed(() => {
    const outcome = this.outcome();
    return outcome?.result ? JSON.stringify(outcome.result, null, 2) : '';
  });

  constructor() {
    addIcons({
      alertCircle,
      checkmarkCircle,
      closeCircle,
      helpCircle,
      informationCircleOutline,
      trashOutline,
    });
    this.log('info', `Example ready on ${this.platform}`);
  }

  /** Updates one form field. */
  set<K extends keyof PaymentFormValue>(
    key: K,
    value: PaymentFormValue[K] | null | undefined,
  ): void {
    if (value === null || value === undefined) return;
    this.form.update((form) => ({ ...form, [key]: value }));
  }

  /** Text inputs report `string | number | null | undefined`; keep strings. */
  setText(key: TextField, value: string | number | null | undefined): void {
    this.set(key, value === null || value === undefined ? '' : String(value));
  }

  setCustomerId(value: string | number | null | undefined): void {
    this.customerIds.set(value === null || value === undefined ? '' : String(value));
  }

  clearCustomerId(): void {
    this.customerIds.clear();
    this.log('info', 'Customer ID cleared');
  }

  clearLogs(): void {
    this.logs.set([]);
  }

  /** Runs the payment through the API path picked in the form. */
  async pay(): Promise<void> {
    if (this.running()) return;
    const form = this.form();
    const errors = validateForm(form);
    this.formErrors.set(errors);
    if (errors.length > 0) {
      this.log('error', `Form invalid: ${errors.join('; ')}`);
      return;
    }

    this.running.set(true);
    this.outcome.set(null);
    this.log(
      'info',
      `Starting payment with ${form.apiPath === 'startPayment' ? 'startPayment()' : 'initiate()'}`,
    );
    try {
      const result =
        form.apiPath === 'startPayment'
          ? await this.payWithStartPayment(form)
          : await this.payWithInitiate(form);
      this.finish({ status: resultStatus(result), path: form.apiPath, result, at: new Date() });
    } catch (error) {
      const described = describeError(error);
      this.log('error', `${described.code}: ${described.message}`);
      this.finish({ status: 'error', path: form.apiPath, error: described, at: new Date() });
    } finally {
      this.running.set(false);
    }
  }

  /** `AmwalPaySDK.getInstance().startPayment(config)`: token (when needed), checkout and callbacks in one call. */
  private payWithStartPayment(form: PaymentFormValue): Promise<AmwalPayResult> {
    const config = buildStartPaymentConfig(
      form,
      this.customerIds.customerId() || null,
      this.platform,
    );
    return this.amwalPay.startPayment({
      ...config,
      onCustomerId: (customerId) => this.onCustomerId(customerId),
      onResponse: (result) => this.log('response', `onResponse: ${JSON.stringify(result)}`),
    });
  }

  /** `getSessionToken(...)` (secret key mode only) + `AmwalPay.initiate(options)` with explicit listeners. */
  private async payWithInitiate(form: PaymentFormValue): Promise<AmwalPayResult> {
    const customerId = this.customerIds.customerId() || null;
    const handles = [
      await this.amwalPay.onCustomerId((id) => this.onCustomerId(id)),
      await this.amwalPay.onResponse((result) =>
        this.log('response', `onResponse: ${JSON.stringify(result)}`),
      ),
    ];
    try {
      let sessionToken = form.sessionToken.trim();
      if (form.authMode === 'secretKey') {
        this.log('info', 'Creating a session token with getSessionToken()');
        sessionToken = await this.amwalPay.getSessionToken({
          environment: form.environment,
          merchantId: form.merchantId.trim(),
          customerId,
          secureHash: form.secretKey.trim(),
        });
        this.log('info', 'Session token created');
      }
      return await this.amwalPay.initiate(
        buildInitiateOptions(form, customerId, this.platform, sessionToken),
      );
    } finally {
      await Promise.all(handles.map((handle) => handle.remove()));
    }
  }

  private onCustomerId(customerId: string | null): void {
    this.log('customerId', `onCustomerId: ${customerId ?? 'null'}`);
    if (customerId) this.customerIds.set(customerId);
  }

  private finish(outcome: PaymentOutcome): void {
    this.outcome.set(outcome);
    if (outcome.status !== 'error') this.log('info', `Payment finished: ${outcome.status}`);
  }

  private log(type: LogType, message: string): void {
    this.logs.update((logs) => [{ at: new Date(), type, message }, ...logs].slice(0, MAX_LOGS));
  }
}

type TextField = {
  [K in keyof PaymentFormValue]: PaymentFormValue[K] extends string ? K : never;
}[keyof PaymentFormValue];
