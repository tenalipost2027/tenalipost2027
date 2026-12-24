# Release audit — not yet approved for launch

## Changes made in this pass
- package.json: production web build command.
- src/core/theme.ts: shrinkable screen containers, 44px shared inputs, 16px input text.
- src/core/widgets/AdminUi.tsx: wrapping section headers and 44px actions.
- src/features/navigation/MainNavScreen.tsx: shrinkable content area above existing safe-area bottom navigation; 44px tab targets.
- src/features/home/HomeScreen.tsx: hide vertical scroll track, more bottom spacing, wrapping welcome chips, flexible hero height and non-shrinking module labels.
- src/features/admin/AdminVideosScreen.tsx: wrapping folder/import actions, minimum action widths/heights, larger icon targets, wrapping modal actions.
- src/features/videos/VideosScreen.tsx: load error and retry state, readable search input and larger filter chips.
- src/services/dataService.ts: remote video/folder failures propagate instead of silently substituting cached admin content.
- src/features/auth/LoginScreen.tsx, src/providers/AuthContext.tsx, src/services/authService.ts: Google ID token exchanged for a Supabase session; old locally trusted Google profiles no longer restored. Requires configured Supabase Google provider and real-device validation.

Existing user edits were preserved. Generated export directories are build artifacts.

## Blockers and unverified areas
- Production domain, approved privacy policy, and account-deletion endpoint/page do not exist yet. Do not publish invented policies. Account deletion must remove associated server data, with a privileged server endpoint; never ship a service-role key to clients.
- No signed-in admin/student sessions were supplied. All-screen 360/390/412px visual verification and end-to-end MCQ, PDF, live-test, streak and upload checks remain outstanding. This is not a completed exhaustive audit.
- Verify published videos and folder SELECT policies as a regular authenticated user. Test General and nested custom folders, unpublished records, account switching, and a second device. DataSync is local notification, not proof of cross-device realtime updates. Do not broaden RLS indiscriminately.
- Google provider must accept the configured client IDs. Configure Android OAuth package com.tenaliexam.tenalipost and signing certificate fingerprints, plus EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID. Test cancellation, logout, reload and browser callback. Use system-browser authentication rather than embedded Google login.
- Native project currently targets API 34. Current Play requirements require API 36 for ordinary new apps. Upgrade Expo/React Native and Android toolchain as a coordinated migration, validate 16KB page-size support and edge-to-edge behavior on devices. Merely changing a target number is insufficient.
- Existing Android release signing can fall back to the debug key. Configure and verify release signing before distributing; no signed APK/AAB was generated here.
- Expo native packaging is already present. A web manifest is not required for this native path. PWA/TWA packaging remains unimplemented (manifest, 192/512 icons, HTTPS origin, association file and related verification).

## Vercel setup
Set project root to tenali-app/tenali-post-rn relative to this workspace (tenali-post-rn relative to the git repository). Build command: npm run build. Output: dist. Configure EXPO_PUBLIC_SUPABASE_URL, EXPO_PUBLIC_SUPABASE_ANON_KEY and EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID at build time; use only public credentials. Configure the final HTTPS origin in Google OAuth and Supabase allowed redirects. Redeploy after env changes. Verify direct navigation and OAuth callbacks on the deployed domain.

## Commands after blockers are resolved
Run in tenali-post-rn:

```powershell
npm ci
npm run typecheck
npm run build
npx eas-cli login
npx eas-cli credentials --platform android
npx eas-cli build --platform android --profile preview
npx eas-cli build --platform android --profile production
```

preview generates a test APK; production generates an AAB. EAS authentication, signing setup and cloud build success are prerequisites, not verified outcomes. Increment versionCode for subsequent submissions. Verify signing on downloaded artifacts and install the APK on real devices. Upload AAB to Play internal testing first, complete Data safety, privacy/deletion URLs, content rating, app access reviewer credentials and any account-specific testing requirements. Store review timing cannot be guaranteed within 24 hours.

Policy references:
- https://developer.android.com/google/play/requirements/target-sdk
- https://support.google.com/googleplay/android-developer/answer/18977446

## Validation
TypeScript passed after the Google session change. Production export succeeded to dist-release. A repeat default build hit Windows EPERM deleting dist; use a fresh output directory or resolve the folder lock. Export emitted non-blocking NO_COLOR/FORCE_COLOR warnings. No signed Android artifact or authenticated device-flow validation was completed. Final layout adjustments are being checked in dist-verified.

Final verification: npm run typecheck passed; npm run build -- --output-dir dist-verified completed successfully with exit code 0. Only terminal color-environment warnings were reported during that export.
