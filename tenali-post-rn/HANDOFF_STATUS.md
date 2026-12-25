## Completed Android artifacts — 1.0.1

The signed APK and AAB are in `builds/TENALI-POST-1.0.1.apk` and `builds/TENALI-POST-1.0.1.aab`. Both use the existing release certificate, versionCode 2 and target API 36. APK update installation/cold start and 16KB native alignment passed. Google bundletool accepted the AAB. See `PLAY_RELEASE_CHECKLIST.md` for remaining Firebase, hosting, real-device and Play Console acceptance steps, and `CHANGED_FILES.md` for the worktree file list. No GitHub push, OTA publication or Play upload was performed.
## Latest verification — 1.0.1

Use `builds/TENALI-POST-1.0.1.apk`. Its signature matches the earlier app, versionCode is 2, and target API is 36. It installed over the existing emulator app, cold-started successfully and remained running with no captured crash/JavaScript errors. Physical-phone authenticated acceptance and Firebase messaging setup remain pending. See `PLAY_RELEASE_CHECKLIST.md` for current artifacts, checks and manual release blockers. The older notes below are historical.
# Antigravity handoff verification

## APK status

- Recommended existing test file: `builds/TENALI-POST-google-1.0.0.apk`, 79,602,302 bytes, EAS build `fb217292-99b3-4ab2-973a-6ad32d5effc0`.
- Package `com.tenaliexam.tenalipost`, version 1.0.0/code 1, minimum Android 7/API 24, target API 34.
- Android SDK apksigner verified its v2 signature. Certificate matches the original APK.
- Installed successfully using `adb install -r` on the local x86_64 Android emulator. Cold launch returned `Status: ok`; React Native logged `Running "main"`; the app stayed running through the final check. The crash buffer was empty.
- Sign-in screen rendered. Emulator Android Pixel Launcher displayed an unrelated launcher ANR. Physical-phone installation, Google authentication, and authenticated content flows were not established by this smoke test.
- Retire `TENALI-POST-test-1.0.0.apk`: the handoff identifies a missing ExpoApplication native module in that original build. The newer dependency and clean-prebuild setup are present. Do not confuse a startup crash with the phone installer message “App not installed”; the latter still needs phone-specific diagnosis.

## Source changes made during verification

- `admin/AdminApp.tsx`: constrain the separate admin login to the viewport, widen its desktop form, and load Inter font assets in the independent admin entry.
- `src/features/auth/LoginScreen.tsx`: bound the login scroll area and let the Google action grow vertically and wrap its label.
- `public/admin.html`, `admin/public/index.html`: consistent system font fallback and root sizing in development and exported admin pages.
- `.github/workflows/eas-update.yml`: include the Android Google OAuth client ID when publishing JavaScript updates.
- `.gitignore`: exclude generated native projects and local export directories. Local signing files inside android must not be committed.
- `ANDROID_TESTING.md`: correct the recommended APK and explain verification limits and update workflow behavior.

These source changes have not been pushed, published through OTA, or included in a newly generated APK. The existing .env.local changes were already present and were not edited here.

## Validation and remaining work

- TypeScript and admin sync regression checks passed.
- Final user and admin exports passed after the changes. The admin output includes the Inter font assets. Export emitted non-blocking terminal color-environment warnings.
- Browser inspection found no horizontal overflow on the admin login, with its scroll container starting at the top and content taller than the viewport. No browser console errors were captured in the inspected login.
- No database migration was reapplied. The repository repair report records the earlier successful migrations and rollback checks; the Antigravity handoff's older “database pending” description should not trigger blindly rerunning legacy setup SQL.
- Still required: physical-phone installation/error details, successful native Google sign-in, representative real PDF/video/test publishing and student acceptance checks, verification of the GitHub Actions EXPO_TOKEN/update workflow, production hosting and release policies, and an Android SDK/target upgrade before Play submission. This test APK is not evidence of Play Store readiness.
- Existing original and corrected APKs share runtime 1.0.0. Replace retired APKs on all testers' devices; bump runtime and rebuild for future native changes.

## Follow-up: PDF folders missing from installed app

- User confirmed installation succeeds but uploaded PDFs/folders are missing.
- Read-only live SQL inspection of project `fblqxlvsksomnsciboch` found `note_folders = []` and `pdf_materials = []`. Existing folder reads require an active account; student PDF reads additionally require publication. No policy changes were made.
- Student web Notes tab likewise showed “No Study Notes Available”, with no captured console errors. The missing content is not solely a phone refresh problem: the shared database has no matching records to deliver.
- Fixed note folder/PDF create, update and delete operations so local lists change only after server success. Previously a failed/disconnected mutation could alter in-memory state first.
- Added regression checks for disconnected creation, rename, deletion, PDF save/update and success notifications; the suite and TypeScript passed.
- This related save-integrity fix does not prove the cause of the user's particular upload. Their admin-panel URL and folder/PDF name are still needed to trace that upload. No existing content was deleted, recreated, published, or recovered, and no APK/OTA update was deployed.

