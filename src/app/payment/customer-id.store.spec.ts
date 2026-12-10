import { TestBed } from '@angular/core/testing';

import { CustomerIdStore } from './customer-id.store';

describe('CustomerIdStore', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it('starts empty', () => {
    expect(TestBed.inject(CustomerIdStore).customerId()).toBe('');
  });

  it('restores the saved customer ID', () => {
    localStorage.setItem(CustomerIdStore.STORAGE_KEY, 'cust-1');
    expect(TestBed.inject(CustomerIdStore).customerId()).toBe('cust-1');
  });

  it('saves the trimmed ID', () => {
    const store = TestBed.inject(CustomerIdStore);
    store.set('  cust-2 ');
    expect(store.customerId()).toBe('cust-2');
    expect(localStorage.getItem(CustomerIdStore.STORAGE_KEY)).toBe('cust-2');
  });

  it('removes the ID when cleared or set blank', () => {
    const store = TestBed.inject(CustomerIdStore);
    store.set('cust-3');
    store.set('   ');
    expect(localStorage.getItem(CustomerIdStore.STORAGE_KEY)).toBeNull();
    store.set('cust-4');
    store.clear();
    expect(store.customerId()).toBe('');
    expect(localStorage.getItem(CustomerIdStore.STORAGE_KEY)).toBeNull();
  });
});
