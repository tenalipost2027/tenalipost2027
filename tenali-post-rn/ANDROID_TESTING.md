## Completed Android artifacts — 1.0.1

The signed APK and AAB are in `builds/TENALI-POST-1.0.1.apk` and `builds/TENALI-POST-1.0.1.aab`. Both use the existing release certificate, versionCode 2 and target API 36. APK update installation/cold start and 16KB native alignment passed. Google bundletool accepted the AAB. See `PLAY_RELEASE_CHECKLIST.md` for remaining Firebase, hosting, real-device and Play Console acceptance steps, and `CHANGED_FILES.md` for the worktree file list. No GitHub push, OTA publication or Play upload was performed.
## Latest verification — 1.0.1

Use `builds/TENALI-POST-1.0.1.apk`. Its signature matches the earlier app, versionCode is 2, and target API is 36. It installed over the existing emulator app, cold-started successfully and remained running with no captured crash/JavaScript errors. Physical-phone authenticated acceptance and Firebase messaging setup remain pending. See `PLAY_RELEASE_CHECKLIST.md` for current artifacts, checks and manual release blockers. The older notes below are historical.
# TENALI POST testing and updates

The admin website and Android app use the same hosted Supabase project. The installed app fetches its data directly from Supabase.

## Test installation

The preview build produces a standalone APK. It includes its JavaScript bundle and does not require the localhost development server. Students need internet access for sign-in and online learning materials.

Use `builds/TENALI-POST-google-1.0.0.apk` (79,602,302 bytes), EAS build `fb217292-99b3-4ab2-973a-6ad32d5effc0`.

This APK has a valid v2 signature. It installed successfully with `adb install -r` on the local x86_64 Android emulator and cold-launched to the sign-in screen. The app process remained running and the crash buffer was empty. The emulator separately displayed a Pixel Launcher ANR; this limits emulator UI testing. Physical-phone installation and successful authenticated Google sign-in remain unverified. Android 7 or newer is required.

Do not distribute the original `TENALI-POST-test-1.0.0.apk`. Its native binary omitted ExpoApplication and crashed on startup. The direct expo-application dependency and clean EAS prebuild are present in the newer builds. A JavaScript update cannot repair a missing native module.

The latest Google APK includes the Android OAuth client ID. The presence of that configuration does not establish that Google sign-in completes on a physical device. Use confirmed email/password accounts for initial testing too.

## Managing content

An administrator can keep using http://localhost:8082/admin.html on the computer running Expo. Publishing questions, PDFs, videos, notices and tests saves them to Supabase. Installed apps fetch those changes without a new APK. The administrator's computer may be turned off after publishing.

Hosting the admin website is optional for local testing. Hosting it later allows management from other computers without starting the local development server. It does not replace the shared database.

## Code changes

The repository contains `.github/workflows/eas-update.yml`, which attempts a preview OTA publish on pushes to main. Its successful execution has not been verified here. It requires a valid GitHub Actions `EXPO_TOKEN` secret. Do not assume that a push reaches installed apps until the workflow and update channel are verified. The workflow now includes the Android OAuth client ID alongside the web ID.

- Changes to admin website code require updating the local server or redeploying that website.
- Compatible JavaScript, layout and image changes can use Expo Update after the update channel and installed build compatibility have been verified.
- Native dependencies, Android permissions and Expo SDK changes require a new Android build.
- Testers manually install a newer APK. Published releases use an AAB uploaded to Google Play.

The existing APKs use explicit runtime version 1.0.0, including the retired original APK. Distribute the corrected APK to every tester before relying on OTA updates. Increment the runtime version for future native changes and rebuild; never send an update built for different native dependencies to an older runtime.

## Build commands

Run these commands from tenali-post-rn using the authorized Expo account.

```powershell
eas build --platform android --profile preview
eas build --platform android --profile production
```

The preview profile creates an APK. The production profile creates an AAB. A successful test APK build does not complete Play Store requirements such as current Android target support, release review, privacy/account deletion and physical-device acceptance testing.
