import { ChangeDetectionStrategy, Component } from '@angular/core';
import { IonApp } from '@ionic/angular';

import { PaymentPage } from './payment/payment.page';

@Component({
  selector: 'app-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonApp, PaymentPage],
  template: `<ion-app><app-payment-page /></ion-app>`,
})
export class App {}
