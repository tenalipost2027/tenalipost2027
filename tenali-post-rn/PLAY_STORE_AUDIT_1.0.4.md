# TENALI POST — Play Store / Security Audit

Audit date: 2026-12-29  
Release candidate: 1.0.4 / Android versionCode 5 / com.tenaliexam.tenalipost

## Executive result

Typecheck, web export, admin export, and the admin-sync regression suite pass. This is **not yet a final Play Store approval**: Android Google OAuth on a physical APK, Play Console declarations, Firebase/FCM setup for phone push, and a networked dependency audit still require verification. Production AAB build a699233e-58e2-4abc-a56d-7bfb9f9aafaa was still processing when this report was written.

## Findings

| # | Status | Severity | File / line evidence | Exact action |
|---|---|---|---|---|
| 1 | WARNING | Critical | src/services/authService.ts; src/providers/AuthContext.tsx; app.json | Verify Android package, release SHA-1, redirect URI, Google Cloud OAuth and Supabase. The previously observed APK 400 invalid_request cannot be called fixed until a physical-device test passes. |
| 2 | WARNING | High | src/services/pushService.ts; src/features/admin/AdminAnnouncementsScreen.tsx:50-51; app.json:47 | Configure Firebase/FCM and EAS Android credentials, then test a real device. Until then, advertise in-app announcements only. |
| 3 | PASS for testing / WARNING for production | High | Supabase Auth live settings; src/features/auth | Immediate email registration is enabled as requested. For public launch, enable email confirmation or add abuse controls because unowned email addresses are accepted. |
| 4 | PASS | High | admin/AdminLogin.tsx:44-50; admin/AdminApp.tsx:142-198; is_admin RPC | Admin Google login is removed. Password login plus Supabase identity/role checking protects the admin route. Rotate any password shared in chat and keep it out of source. |
| 5 | PASS | High | ../supabase/migrations/20261125_003_lms_admin_hardening.sql; 20261226_009_suggestions_rls_repair.sql; 20261224_content_notifications.sql | RLS hardening and suggestion policies are present. Verify every migration is applied in the production Supabase project. |
| 6 | PASS | High | src/services/suggestionService.ts; src/features/admin/AdminSuggestionsScreen.tsx; 20261226_009_suggestions_rls_repair.sql | Temporary end-to-end test submitted a student suggestion, confirmed it in the admin inbox, then removed the test account/data. |
| 7 | PASS | High | src/services/adminService.ts; src/core/dataService.ts | Queries use Supabase services/RLS; no service-role key is bundled. Keep only the publishable anon key in client code. |
| 8 | PASS | High | src/features/auth; src/services/authService.ts | No plaintext password storage found; password hashing is delegated to Supabase Auth. |
| 9 | PASS | Medium | src, admin, scripts scan for dangerouslySetInnerHTML, innerHTML, eval( | No unsafe HTML rendering or eval was found in the scanned app/admin code. |
| 10 | PASS | Medium | admin/AdminLogin.tsx:44-50; auth services | Login errors do not expose stack traces; admin password is a password input. |
| 11 | WARNING | Medium | package.json; package-lock.json | npm audit --audit-level=high could not reach npm (ENOTFOUND). Run it from a networked machine and fix all high/critical advisories. |
| 12 | WARNING | Medium | Expo SDK configuration | npx expo-doctor could not reach npm (ENOTFOUND); rerun it on a networked machine. |
| 13 | PASS | Medium | app.json; EAS metadata | Target API reported by the APK is 36; version 1.0.4, versionCode 5. Increase versionCode for every binary. |
| 14 | PASS | Medium | scripts/export-legal.cjs; deployed /privacy.html, /delete-account.html | Both legal URLs return HTTP 200 on https://tenalipostadminpanel.vercel.app. Keep them public after deployment. |
| 15 | PASS | Medium | scripts/test-admin-sync.cjs | Regression suite passed settings recovery, PDF upload failures, offline folder/PDF integrity, and server scoring. |
| 16 | WARNING | Medium | admin/README.md:5-6; admin/REPAIR_REPORT.md:34 | Localhost appears only in development documentation; do not expose those docs as production policy. |
| 17 | PASS | Low | .gitignore; eas.json; git ls-files | Environment files are ignored and no tracked .env file was found. Recheck before each release. |
| 18 | PASS | Low | source/config scan for private-key markers and service_role | No private key, service-role key, or PEM credential was found. |
| 19 | WARNING | Low | Vercel/admin config and route scan | No unauthenticated cron route was found in the scanned routes. Confirm CSP, HSTS, frame protection, Referrer-Policy, and Permissions-Policy in the final Vercel response headers. |

## Verified commands

    npm run typecheck                 PASS
    npm run test:admin-sync           PASS
    npm run build                     PASS (web export + legal pages)
    npm run build:admin               PASS (admin export)
    npm audit --audit-level=high      NOT VERIFIED: npm registry DNS unavailable
    npx expo-doctor                   NOT VERIFIED: npm registry DNS unavailable

## Artifacts

- APK: https://expo.dev/artifacts/eas/FRPdSwWdJTVR36yty19QB7c30PwNRFpErMWhlGmYl44.apk
- AAB build: https://expo.dev/accounts/venkatabalaji07s-team/projects/tenalipost/builds/a699233e-58e2-4abc-a56d-7bfb9f9aafaa

## Required before Play submission

1. Finish/download the AAB and upload it to Play Console internal testing.
2. Configure/test Google Android OAuth with the release certificate SHA-1 in Google Cloud and Supabase; test sign-in on a physical phone.
3. Run npm audit --audit-level=high and npx expo-doctor from a networked machine.
4. Decide whether public registration requires email confirmation; enable it for production unless abuse is controlled.
5. Configure Firebase/FCM if phone push notifications are advertised.
6. Complete Play Console Data safety, content rating, app access, privacy policy, account deletion, testing, and store-listing declarations.
7. Test the AAB on Android 12–16 at 360/390/412dp widths, including palette, bottom navigation, login, suggestions, announcements, PDFs, videos, and maintenance mode.

    cd C:\Users\Team3\OneDrive\Desktop\tenali-app\tenali-app\tenali-post-rn
    npm.cmd run typecheck
    npm.cmd run test:admin-sync
    eas.cmd build --platform android --profile production

Policy references: https://support.google.com/googleplay/android-developer/answer/16561298?hl=en&rd=1, https://support.google.com/googleplay/android-developer/answer/10144311, https://support.google.com/googleplay/android-developer/answer/18977446?hl=en&rd=1, https://support.google.com/googleplay/android-developer/answer/9845334?hl=en-CA.
