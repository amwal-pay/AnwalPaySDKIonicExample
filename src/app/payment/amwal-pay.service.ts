import { Injectable } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import type { PluginListenerHandle } from '@capacitor/core';
import { AmwalPay, AmwalPaySDK, getSessionToken } from 'capacitor-amwal-pay';
import type {
  AmwalPayConfig,
  AmwalPayInitiateOptions,
  AmwalPayResult,
  AmwalPaySessionTokenOptions,
} from 'capacitor-amwal-pay';

/**
 * Thin wrapper over the `capacitor-amwal-pay` plugin so the page can be unit
 * tested with a fake. Every method is a direct call into the plugin.
 */
@Injectable({ providedIn: 'root' })
export class AmwalPayService {
  /** `'android'`, `'ios'` or `'web'`. */
  platform(): string {
    return Capacitor.getPlatform();
  }

  /** The checkout is native: false in a browser. */
  isNativePlatform(): boolean {
    return Capacitor.isNativePlatform();
  }

  /** High-level API: creates the session token when needed and opens the checkout. */
  startPayment(config: AmwalPayConfig): Promise<AmwalPayResult> {
    return AmwalPaySDK.getInstance().startPayment(config);
  }

  /** Creates a session token in the app (test only: production apps do this on their server). */
  getSessionToken(options: AmwalPaySessionTokenOptions): Promise<string> {
    return getSessionToken(options);
  }

  /** Low-level API: opens the checkout with an existing session token. */
  initiate(options: AmwalPayInitiateOptions): Promise<AmwalPayResult> {
    return AmwalPay.initiate(options);
  }

  onCustomerId(listener: (customerId: string | null) => void): Promise<PluginListenerHandle> {
    return AmwalPay.addListener('onCustomerId', (event) => listener(event?.customerId ?? null));
  }

  onResponse(listener: (result: AmwalPayResult) => void): Promise<PluginListenerHandle> {
    return AmwalPay.addListener('onResponse', listener);
  }
}
