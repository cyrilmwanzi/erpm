# Scace CI/CD & Automated Versioning Guide

This project includes production-ready **GitHub Actions CI/CD** and **Automated Semantic Versioning** workflows.

---

## 1. Workflows Overview

| Workflow | Path | Trigger | Purpose |
| :--- | :--- | :--- | :--- |
| **CI** | `.github/workflows/ci.yml` | Push & PR to `main`, `master`, `develop` | Runs Unit & Robolectric test suite, builds debug APK, uploads test results & APK artifacts |
| **Release & Versioning** | `.github/workflows/release.yml` | `workflow_dispatch` OR git tags `v*.*.*` | Calculates semantic version & Android `versionCode`, builds APK, tags git repo, generates changelog, and creates GitHub Release |

---

## 2. Dynamic Versioning Architecture

Android applications require two version identifiers in `app/build.gradle.kts`:
- `versionName`: A human-readable semantic version string (e.g. `1.0.0`, `1.1.0`).
- `versionCode`: A strictly increasing integer required by Android package manager and Google Play (e.g. `10000`, `10100`).

In `app/build.gradle.kts`, these values dynamically read from Gradle project properties:

```kotlin
defaultConfig {
    applicationId = "android.scace.io"
    minSdk = 24
    targetSdk = 36
    versionCode = (project.findProperty("versionCode") as? String)?.toIntOrNull() ?: 1
    versionName = (project.findProperty("versionName") as? String) ?: "1.0.0"
}
```

### Version Code Formula

The release workflow computes the `versionCode` using a deterministic semver formula:

$$\text{versionCode} = (\text{Major} \times 10000) + (\text{Minor} \times 100) + \text{Patch}$$

Examples:
- `v1.0.0` $\rightarrow$ `10000`
- `v1.0.1` $\rightarrow$ `10001`
- `v1.2.4` $\rightarrow$ `10204`
- `v2.0.0` $\rightarrow$ `20000`

---

## 3. How to Release a New Version

### Option A: Manual Dispatch from GitHub UI (Recommended)

1. Go to your repository on GitHub.
2. Click **Actions** $\rightarrow$ **Release & Versioning**.
3. Click **Run workflow**.
4. Select the **Bump Type**:
   - `patch` (e.g. `1.0.0` $\rightarrow$ `1.0.1`)
   - `minor` (e.g. `1.0.0` $\rightarrow$ `1.1.0`)
   - `major` (e.g. `1.0.0` $\rightarrow$ `2.0.0`)
   - `custom` (specify exact version in the `custom_version` field, e.g. `1.3.5`)
5. Optionally enter custom release notes.
6. Click **Run workflow**.

The workflow will:
1. Run all unit and Robolectric tests (`./gradlew testDebugUnitTest`).
2. Build the versioned APK.
3. Create git tag `v<version>`.
4. Publish a GitHub Release with automated commit changelog and the APK asset attached.

### Option B: Push a Git Tag

```bash
git tag v1.1.0
git push origin v1.1.0
```

The workflow automatically detects tag `v1.1.0`, builds the APK with `versionName=1.1.0` and `versionCode=10100`, and creates the GitHub release.

---

## 4. Running Tests Locally

Run the complete test suite locally anytime with Gradle:

```bash
gradle :app:testDebugUnitTest
```

Or test with custom version injection:

```bash
gradle :app:testDebugUnitTest -PversionName=1.2.0 -PversionCode=10200
```

---

## 5. Telemetry, Analytics & CI Secrets

- **Native Android Gradle Toolchain:** Scace is a pure Kotlin/Jetpack Compose Android project using Gradle (`gradle-9.3.1`) and JDK 21. It does **not** use Node.js or `pnpm`, so no `package.json` or `pnpm-lock.yaml` synchronization is required in GitHub Actions.
- **Sentry & PostHog Configuration:**
  - Set `SENTRY_DSN`, `POSTHOG_API_KEY`, and optionally `POSTHOG_HOST` in the **AI Studio Secrets panel** for local/studio builds (packaged via `BuildConfig`).
  - Optionally add `SENTRY_DSN`, `POSTHOG_API_KEY`, and `POSTHOG_HOST` in **GitHub Repository Settings → Secrets and variables → Actions**; both `ci.yml` and `release.yml` automatically inject them into `.env` when present and fall back safely to `.env.example` otherwise.
- **Dynamic `google-services.json` in CI:**
  - Add either `GOOGLE_SERVICES_JSON` (raw JSON contents) or `GOOGLE_SERVICES_JSON_BASE64` (base64-encoded `google-services.json`) in **GitHub Repository Settings → Secrets and variables → Actions**.
  - Both `ci.yml` and `release.yml` dynamically write `app/google-services.json` when the secret is available and safely skip when omitted (`MissingGoogleServicesStrategy.WARN`).

