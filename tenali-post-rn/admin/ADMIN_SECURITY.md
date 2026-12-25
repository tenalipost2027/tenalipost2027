# Administrator sign-in

The owner requested removal of the authenticator step. The current admin source uses Google/email sign-in and server-verified administrator access, with no QR-code enrollment or code screen.

The website checks the authenticated user using Supabase getUser() and the server is_admin() RPC before mounting administration. It rechecks access on window focus and every minute. The login retains its website layout, page scrolling, empty email field, and generic Google button.

## Database rollout status

supabase/migrations/20261224_remove_admin_mfa.sql (relative to the Git root) is applied. It removes only the authenticator assurance-level condition in is_admin() and retains the same server-controlled admin allowlist, table policies, and storage policies.

After the owner confirmed removal, the database migration was applied successfully. Live rollback checks confirmed that an authorised admin at AAL1 can write a folder and that a student with editable admin role metadata is still denied administrator access. The test folder and audit records were rolled back. The existing browser session now opens AdminDashboard successfully without an authenticator prompt. Historical MFA migrations/checks are retained as history and should not be rerun as current-state tests.

No enrolled authenticator factors have been deleted or reset. Production hosting still needs HTTPS and configured OAuth redirects. These source changes have not been pushed to Git or published through OTA.
