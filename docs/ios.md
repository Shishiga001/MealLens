# MealLens iOS · AltStore Classic

This is a Capacitor iOS build with the full compiled frontend bundled inside the app. It uses the existing HTTPS MealLens backend; the native client does not run the local Qwen model. Offline diary records are kept on the device and synchronized when the server is reachable.

## Build

1. Set the GitHub Actions repository secret `MEALLENS_IOS_API_ORIGIN` to the HTTPS origin of your own MealLens server (no trailing slash). It is a public server address, not a database URL or key.
2. Run the **iOS IPA for AltStore** workflow from Actions. The macOS runner builds an unsigned device IPA.
3. Download the `MealLens-iOS-AltStore` artifact, extract the archive, and transfer `MealLens.ipa` to Files on your iPhone.

## Install

Install [AltStore Classic](https://faq.altstore.io/altstore-classic/how-to-install-altstore-windows) and enable Developer Mode if required. In AltStore, open **My Apps**, tap **+**, choose the IPA, and allow AltStore/AltServer to sign and install it. Use your own Apple Account; MealLens does not need it. Apps signed with a free Apple Account usually need refreshing every seven days.

Use the same MealLens account in the iOS app and the hosted web version. The native app contains compiled assets and uses HTTPS for API requests. Photo recognition is unavailable if the server has AI disabled. An unsigned IPA is not an App Store distribution build and requires re-signing with AltStore.

Application signing and on-device testing are performed on the user's iPhone; a successful CI build alone does not confirm installation.
