# TENALI POST release verification

## Current artifacts

- Signed test APK: `builds/TENALI-POST-1.0.1.apk` (89,432,760 bytes).
- EAS APK build: https://expo.dev/accounts/venkatabalaji07s-team/projects/tenalipost/builds/f4a03a10-f9d1-4dc7-9f3a-95f4397949dc
- Package `com.tenaliexam.tenalipost`, version 1.0.1, versionCode 2, minimum API 24, target/compile API 36.
- Verified signature matches the previous APK: SHA-256 `c0c583b96fe219aae81d834654df25fda6f23597b1a2057471b1fe373f5a3588`.
- Installed as an update on the existing Android emulator, cold launch returned `Status: ok`, process remained running, Android crash buffer and ReactNativeJS error checks were empty.
- APK file SHA-256: `ED42ED7D8F81ABF539F82DDDDDB2C3778D794B90C5DF0ADC496A259B75E96949`.
- Android zipalign passed the 16KB check; all 38 packaged arm64/x86_64 ELF libraries had LOAD-segment alignment of at least 16KB. Google's device/pre-launch testing remains required.
- Signed AAB: `builds/TENALI-POST-1.0.1.aab` (64,987,539 bytes), completed build https://expo.dev/accounts/venkatabalaji07s-team/projects/tenalipost/builds/dd0ea745-f5a3-474d-9835-6c30d48e4b65 . Google bundletool validation passed. Jarsigner verified the bundle and keytool confirmed the same certificate as the APK.
- AAB file SHA-256: `301BCD90371D70477B9EE9DFEC8CD19F9F0E88FAA37B0F923B04E1E07BC5EE91`.
- Jarsigner also reported self-signed/non-timestamped certificate and JarInputStream manifest-order warnings. No archive edits were made; Google bundletool accepted the generated bundle. Play internal-track upload remains the final platform validation, so this is not a zero-warning or Play-approved claim.

## Changes and verified behavior

- MCQs use published subject folders from Supabase instead of preset exam cadres. Demo appeared in the student preview; its empty chapter remains hidden until published with questions.
- New chapters and media start as drafts. Admin selects a medium before adding/importing questions. Publication validates four nonempty options, A–D answer, chapter/medium/language consistency, and active medium. Reviewed draft questions can be published into an existing chapter.
- Database guards reject empty publication and invalid published answers. Removing the last published question returns the affected medium/chapter to draft.
- Student queries require published chapters, media and questions. Transactional live SQL tests verified student reads and denied student publishing/role spoofing.
- Removed video exam filter chips. Published lessons are fetched across folders.
- Notes/PDF local lists update after successful remote saves; failed saves cannot create phantom local folders. The earlier live inspection found no note folders/PDF records, so it did not establish the cause of the user's particular missing upload.
- Announcements refresh the in-app inbox. Per-user dismissal records preserve shared announcements and isolate users' choices.
- Added optional Android push permission, token registration, sign-out cleanup, durable publication jobs and authenticated dispatch edge function. Publishing remains successful in-app when device dispatch is unavailable. Accepted Expo tickets are not proof of device delivery. Retry is available in Admin; no scheduled retry/receipt polling service is configured.
- Added app Privacy Policy and account deletion, plus public `privacy.html` and `delete-account.html` generated from one legal-content source. Operator/contact: TENALI POST / tenalipost2027@gmail.com, as approved.
- Account deletion requires the current authenticated account and exact confirmation. Rollback tests verified removal of that fixture's account/profile/token/dismissals, preservation of another account and shared learning content, and rejection of missing confirmation. No real account was deleted.
- Removed authenticator requirement as requested. Server-side administrator authorization and database policies still apply.
- Student root no longer redirects administrators to `/admin.html`; the separate admin entry handles administration. The APK/AAB were built before this final web-only redirect removal; native behavior is unchanged.
- Upgraded Expo/RN and Android target; retained patched dependencies with reproducible Expo/tar and Metro/image-size compatibility patches. CI/EAS use Node 22.
- Local environment file removed from Git tracking; retained locally. Public client configuration is not a server secret. Never put service-role credentials in the app.

## Checks

- TypeScript, admin-sync regression suite, user/admin web exports, Android JS export passed before packaging.
- Expo doctor: 18/18; Expo dependency compatibility check passed; npm audit reported zero vulnerabilities at verification time.
- Clean isolated Android prebuild passed after tar API adaptation.
- Live database rollback checks passed for publication, permissions, dismissal/token isolation and own-account deletion. Additional lifecycle test passed republishing reviewed questions and auto-drafting after last-question deletion.
- Browser: student subject folder and video empty state rendered; inspected MCQ/video screens had document width equal to viewport at 360/390/412px, no captured console errors. Home checks passed at 360/390px; one attempted 412px override reported 360px, so that home breakpoint is not claimed verified.
- Browser inbox rendered its empty state and an explicit Android/Firebase setup message on the web enable-notifications action.
- Notes and Live Tests loaded their empty states without captured console errors. Published real-content interaction and a physical-phone login remain acceptance tasks.
- Final web root stayed at `/` with the student home while authenticated as admin. The separate `/admin.html` opened the server-authorized dashboard. Empty chapter upload/paste/publish buttons were visibly disabled until a medium/questions exist. Account-deletion confirmation rendered disabled without DELETE, and Cancel returned to the app without deletion. Authenticated empty-queue notification dispatch completed with a truthful no-device-notifications status and no captured console error.
- These checks do not certify every screen on every device or guarantee Google Play acceptance.

## Manual release blockers

1. Test this APK on a physical phone: Google/email sign-in, profile completion, real MCQ answers, PDF open/download, YouTube playback, timed test submission/rank, background/resume and admin-to-student content refresh. Use an actual regular-user account, not only admin preview.
2. Firebase is needed only for Android device messaging; Supabase remains the backend. Create an Android Firebase app with package `com.tenaliexam.tenalipost`. Supply its `google-services.json` as an EAS file environment variable, configure `android.googleServicesFile` to that file in Expo app config, and upload the FCM v1 service-account credential through `eas credentials --platform android`. Keep credentials out of Git. Rebuild APK/AAB after adding native Firebase config. Verify a physical-device token, publish a test announcement, verify foreground/background delivery and dismissal/sign-out behavior. Until then, only in-app announcements are established.
3. Deploy the separate admin export to Vercel/Netlify over HTTPS. Vercel root: `tenali-post-rn`, build `npm run build:admin`, output `admin/dist`, Node 22. Static hosting serves `index.html` at `/`; local `/admin.html` is the preview mapping. Set the four EXPO_PUBLIC values from `.env.example`/existing build configuration in the hosting environment. Do not copy server-role credentials.
4. Host public privacy/deletion pages without requiring sign-in. Submit their final HTTPS URLs in Play Console. Verify email support can process outside-app deletion requests after ownership checks. Keep policy text accurate to actual collection/retention/providers.
5. Add deployed HTTPS origins/redirects in Google Cloud and Supabase Auth. Configure Android OAuth for package and signing SHA-1. Google Play App Signing can use a different certificate from the upload key; register that certificate too. Never disable nonce validation to work around configuration errors.
6. Complete Play Console identity/account requirements, store listing/screenshots, content rating, target audience, ads declaration, Data safety, app access/reviewer instructions and any account-specific testing requirement. Declare the actual profile details, authentication, learning activity/results and notification identifiers; verify current classifications before submitting. No payments/ads are implemented in this app. Do not represent this as an official government app.
7. Upload the final signed AAB to internal testing and run Google's pre-launch report, including 16KB native-library compatibility, accessibility and device crashes. Resolve findings before production. Preserve signing keys securely. Future Play uploads must increase versionCode.

## Rebuild commands

Run from `tenali-post-rn` with Node 22 and the existing Expo account:

```powershell
npm ci
npm run typecheck
npm run test:admin-sync
npm run build
npm run build:admin
npx expo-doctor
npx eas-cli build --platform android --profile preview --non-interactive
npx eas-cli build --platform android --profile production --non-interactive
```

Preview produces an installable APK; production produces a signed AAB for Play upload. An AAB cannot be installed directly by tapping it.

Admin data edits go to Supabase and do not need GitHub pushes or new APKs. Admin website code needs a web redeployment. App code needs a compatible Expo Update or a new APK/AAB; pushing to GitHub alone is not proof that installed apps updated. The preview OTA workflow requires `EXPO_TOKEN` and has not been verified here. Version 1.0.1 uses a new runtime and requires replacing version 1.0.0 for these native changes.

Policy references: https://support.google.com/googleplay/android-developer/answer/13327111 ; https://support.google.com/googleplay/android-developer/answer/10144311 ; https://support.google.com/googleplay/android-developer/answer/11926878
