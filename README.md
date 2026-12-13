# Amwal Pay SDK Ionic Example

An Ionic Angular + Capacitor app that shows how to take payments with the Amwal Pay SDK through the
[`capacitor-amwal-pay`](https://www.npmjs.com/package/capacitor-amwal-pay) plugin, installed from
npm. The plugin opens the native Amwal Pay checkout on Android and iOS.

## Features

- Card payments, with saved cards for returning customers (customer ID)
- Apple Pay on iOS, Google Pay and Samsung Pay on Android, NFC (tap to pay)
- Environments: SIT, UAT and PROD
- English and Arabic checkout
- Session token from your server (production flow) or a secret key for testing
- Both plugin APIs: `AmwalPaySDK.getInstance().startPayment(config)` and
  `getSessionToken(...)` + `AmwalPay.initiate(options)`
- Result screen with the status, the result JSON, the customer ID, error codes and an event log

## Requirements

- Node.js 24 or later and npm
- Android: Android Studio with the Android SDK and JDK 21; minimum Android 8.0 (API 26). The Amwal
  Android SDK ships `arm64-v8a` libraries only, so use a real device or an arm64 emulator (Apple
  Silicon Mac).
- iOS: Xcode and CocoaPods; minimum iOS 16.

## Install

```bash
git clone https://github.com/amwal-pay/AnwalPaySDKIonicExample.git
cd AnwalPaySDKIonicExample
npm install
npm run build      # Angular build into www/
npx cap sync       # copies www/ into the native projects and installs the native dependencies
```

## Run on Android

```bash
npx cap run android      # pick an emulator or a connected device
# or: npx cap open android, then Run in Android Studio
```

Command-line debug build:

```bash
cd android
./gradlew assembleDebug
```

If `~/.gradle/gradle.properties` points `org.gradle.java.home` at an older JDK, pass
`-Dorg.gradle.java.home=/path/to/jdk-21` to Gradle.

`android/build.gradle` adds the Flutter Maven repository
(`https://storage.googleapis.com/download.flutter.io`), which the Amwal Android SDK needs. For
Samsung Pay, uncomment the `spay_service_id` meta-data in
`android/app/src/main/AndroidManifest.xml` and set the service ID Samsung issued for your merchant.

## Run on iOS

The Amwal iOS SDK pod has two subspecs, chosen with the `AMWAL_SUBSPEC` environment variable when
CocoaPods runs:

| Target | Subspec | Command |
| --- | --- | --- |
| iOS Simulator | `Debug` | `AMWAL_SUBSPEC=Debug npx cap sync ios` |
| Device, TestFlight, App Store | `Release` (default) | `npx cap sync ios` |

`npx cap sync` runs `pod install`, so set `AMWAL_SUBSPEC=Debug` on every sync you run for the
simulator. Because CocoaPods Trunk became read-only on 2026-12-02, `ios/App/Podfile` resolves
`amwalsdk` `1.1.118` directly from its GitHub release podspec.

```bash
AMWAL_SUBSPEC=Debug npx cap sync ios
npx cap open ios         # choose a simulator and Run
```

To run on a device, select your own team under Signing & Capabilities in Xcode, and change the
bundle identifier (`com.amwalpay.capacitor.example`) if your team cannot use it.

**Apple Pay**: `ios/App/App/App.entitlements` enables In-App Payments with
`merchant.shahd.test` and `merchant.applepay.amwalpay`. The app's "Apple Pay merchant identifier"
field defaults to `merchant.shahd.test`, the merchant ID the native iOS, Flutter and React Native
SDK examples use against the SIT/UAT backends; `merchant.applepay.amwalpay` (the SDK's default) is
the production one. To pay with Apple Pay yourself, register your own merchant identifier in the
Apple Developer portal, set it up with Amwal Pay, and put it in the entitlements file and in the
app's "Apple Pay merchant identifier" field.

## Merchant credentials

Amwal Pay gives you a **merchant ID**, a **terminal ID** and a **secure key** (merchant secret
key) for each environment. Contact Amwal Pay to get them.

Enter the merchant ID and terminal ID in the app's form, choose the environment, then choose how
the app gets the SDK session token:

- **Session token** (production flow): your server calls Amwal's
  `Membership/GetSDKSessionToken` with the secure key and returns the token; paste it in the form.
  The secure key never ships in the app. The
  [plugin documentation](https://www.npmjs.com/package/capacitor-amwal-pay#session-token) shows
  how to create the token.
- **Secret key (test only)**: paste the secure key and the app creates the token itself. Use this
  only for testing; never put a secure key in a production app.

The form starts with no secure key or session token. To pre-fill test values on your machine
without committing them:

```bash
cp src/environments/test-credentials.example.ts src/environments/test-credentials.local.ts
# fill in test-credentials.local.ts (it is gitignored)
npm run start:local      # ng serve with the local values
npm run sync:local       # build with the local values + cap sync
```

Do not share a build made with local values: the key is in its web assets.

## Environments

| Environment | Use |
| --- | --- |
| SIT | Integration testing |
| UAT | Acceptance testing with test cards |
| PROD | Live payments |

UAT test card: Visa `4111 1111 1111 1111`, expiry `12/30`, CVV `123` (approved via 3-D Secure).

Always confirm the final transaction state on your server before fulfilling an order.

## Project structure

```
.
├── src/app/payment/
│   ├── payment.page.{ts,html,scss}   payment screen
│   ├── payment-form.ts               form defaults, validation, plugin config
│   ├── amwal-pay.service.ts          wrapper over the plugin
│   └── customer-id.store.ts          saved customer ID (for saved cards)
├── src/environments/                 optional local test values
├── android/                          Capacitor Android project
├── ios/                              Capacitor iOS project (CocoaPods)
├── capacitor.config.ts
└── package.json                      includes capacitor-amwal-pay from npm
```

`npm test` runs the unit tests and `npm run lint` runs the linter.

## Learn more

- npm package and integration guide: [capacitor-amwal-pay](https://www.npmjs.com/package/capacitor-amwal-pay)
- Other examples: [Flutter](https://github.com/amwal-pay/AnwalPaySDKFlutterExample),
  [React Native](https://github.com/amwal-pay/AnwalPaySDKReactNativeSample),
  [native iOS](https://github.com/amwal-pay/AnwalPaySDKNativeiOSExample)

## License

MIT, see [LICENSE](LICENSE).
