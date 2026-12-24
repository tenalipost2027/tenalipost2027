# TENALI POST administration

From the tenali-post-rn folder run `npm run web:local` once. Keep that terminal running.

- Open http://localhost:8082/admin.html in a laptop browser for administration.
- Open http://localhost:8082/ for the student app.

Both pages use the same local browser session. Sign out before switching accounts, or use another browser profile to test a student alongside an administrator. Localhost works on the computer running Expo. No public hosting is needed.

The admin website checks the authenticated account with Supabase Auth and the project's is_admin() function. Database and storage policies remain responsible for authorizing every operation. The student navigator does not register any admin screens.

## Independent web builds

Run `npm run build:admin` to export the administrator site to `admin/dist`. Run `npm run build` to export the student site to `dist`. Publish each output separately at the root of its own HTTPS domain if needed later. The admin.html file in public is only a local Metro launcher.

Both builds use EXPO_PUBLIC_SUPABASE_URL, EXPO_PUBLIC_SUPABASE_ANON_KEY and EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID. Register the final admin origin and matching redirect in the Google web client before using Google sign-in there. Keep client secrets and service-role keys out of browser builds.

## Shared data and testing

The admin screens now save their content to Supabase. PDFs upload to private storage and live tests are scored on the server. Realtime and periodic refreshes update the student app.

See [REPAIR_REPORT.md](./REPAIR_REPORT.md) for changes, tests and remaining verification. Run `npm run test:admin-sync` for service regression checks. Database regression checks are in `../supabase/migrations/20261223_sync_checks.sql` relative to the application folder. They run in a transaction and roll back their temporary records.
