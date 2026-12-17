

## Run Locally

**Prerequisites:**  [Android Studio](https://developer.android.com/studio)


1. Open Android Studio
2. Select **Open** and choose the directory containing this project
3. Allow Android Studio to fix any incompatibilities as it imports the project.
4. Remove this line from the app's `build.gradle.kts` file: `signingConfig = signingConfigs.getByName("debugConfig")`
5. Run the app on an emulator or physical device
6. If you have already published your app in AI Studio, please [request upload key reset](https://support.google.com/googleplay/android-developer/answer/9842756#zippy=%2Crequest-an-upload-key-reset) in Google Play Console.

## Documentation

- [Signing Keys, SHA-1/SHA-256 Fingerprints, Passkeys & Social Logins](docs/SIGNING_AND_AUTH_SHA_KEYS.md) — Configure `ANDROID_APP_SHA256_FINGERPRINTS`, `assetlinks.json`, Scace Auth App Links, passkeys, and Google/social OAuth SHA fingerprints.
- [CI/CD & Automated Versioning Guide](VERSIONING.md) — GitHub Actions workflows, secrets (`DEBUG_KEYSTORE_BASE64`, `GOOGLE_SERVICES_JSON`), and releases.

