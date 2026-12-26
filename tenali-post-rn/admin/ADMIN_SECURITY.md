# Administrator sign-in

The web dashboard uses its own email and password form, separate Supabase session storage and no URL session detection. AdminLogin has no Google or registration controls. The student app keeps Google sign-in and an email option.

Before opening the workspace, the website checks the account with Supabase getUser(), checks the verified token for a password authentication method and matching user ID, and calls is_admin(). It rechecks on focus and every minute. No credentials are embedded in the form.

The website checks apply to the admin panel. Database permissions depend separately on the deployed is_admin() function and RLS policies. Keep the Supabase Google provider enabled for students.
