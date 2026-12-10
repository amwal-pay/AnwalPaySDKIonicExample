import { Injectable, signal } from '@angular/core';

/**
 * Customer ID reported by the SDK (`onCustomerId`), kept in localStorage so the
 * next payment can offer the customer's saved cards.
 */
@Injectable({ providedIn: 'root' })
export class CustomerIdStore {
  static readonly STORAGE_KEY = 'amwalPayExample.customerId';

  private readonly value = signal<string>(CustomerIdStore.read());
  readonly customerId = this.value.asReadonly();

  /** Saves the ID (trimmed). Blank or null clears it. */
  set(customerId: string | null | undefined): void {
    const next = customerId?.trim() ?? '';
    this.value.set(next);
    try {
      if (next) localStorage.setItem(CustomerIdStore.STORAGE_KEY, next);
      else localStorage.removeItem(CustomerIdStore.STORAGE_KEY);
    } catch {
      // Storage can be unavailable (private mode); the in-memory value still works.
    }
  }

  clear(): void {
    this.set(null);
  }

  private static read(): string {
    try {
      return localStorage.getItem(CustomerIdStore.STORAGE_KEY)?.trim() ?? '';
    } catch {
      return '';
    }
  }
}
