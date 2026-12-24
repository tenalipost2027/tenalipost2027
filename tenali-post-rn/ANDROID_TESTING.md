# TENALI POST testing and updates

The admin website and Android app use the same hosted Supabase project. The installed app fetches its data directly from Supabase.

## Test installation

The preview build produces a standalone APK. It includes its JavaScript bundle and does not require the localhost development server. Students need internet access for sign-in and online learning materials.

The first preview build submitted in this session is available at https://expo.dev/accounts/venkatabalaji07s-team/projects/tenalipost/builds/427b896d-7279-44c8-ba04-72f229868049 once completed.

This build completed successfully. The downloaded APK is builds/TENALI-POST-test-1.0.0.apk (79,585,790 bytes). Physical-device installation has not been verified in this workspace.

Android Google sign-in needs the native OAuth client and signing-certificate configuration. Use confirmed email/password accounts for initial testing.

## Managing content

An administrator can keep using http://localhost:8082/admin.html on the computer running Expo. Publishing questions, PDFs, videos, notices and tests saves them to Supabase. Installed apps fetch those changes without a new APK. The administrator's computer may be turned off after publishing.

Hosting the admin website is optional for local testing. Hosting it later allows management from other computers without starting the local development server. It does not replace the shared database.

## Code changes

Pushing a Git commit alone does not change installed apps.

- Changes to admin website code require updating the local server or redeploying that website.
- Compatible JavaScript, layout and image changes can use Expo Update after the update channel and installed build compatibility have been verified.
- Native dependencies, Android permissions and Expo SDK changes require a new Android build.
- Testers manually install a newer APK. Published releases use an AAB uploaded to Google Play.

The explicit runtime version is 1.0.0, matching android/app/src/main/res/values/strings.xml. Change runtime versions when native compatibility changes. Never send an update built for different native dependencies to an older runtime.

## Build commands

Run these commands from tenali-post-rn using the authorized Expo account.

```powershell
eas build --platform android --profile preview
eas build --platform android --profile production
```

The preview profile creates an APK. The production profile creates an AAB. A successful test APK build does not complete Play Store requirements such as current Android target support, release review, privacy/account deletion and physical-device acceptance testing.
