# Admin and database repair

The live Supabase project now has the missing notes and folder-based live-test tables. Legacy live-test tables were preserved. Both migrations are saved under supabase/migrations relative to the repository root.

## Changes
- Administrator access is checked by the server. Editable user metadata can no longer grant administrator access.
- Student profile role and suspension fields are protected. Suspended accounts cannot read protected lessons or tests.
- Settings are saved to the shared database. The MCQ and live-test switches also affect the corresponding student tabs.
- Subject folders, chapters, languages, questions, PDFs, tests, test copies and notices use shared data.
- MCQ and live-test imports are transactions. An invalid replacement does not erase the existing questions.
- Live-test answers are scored on the server. Students receive questions without the answer key before results are released.
- PDFs selected on the administrator device upload to a private bucket. Student reading uses expiring signed URLs.
- Remote deletions and successful empty responses clear stale display caches.
- Saves report failures. Admin buttons prevent repeated clicks while waiting.
- A broad browser-storage listener was causing unnecessary cross-tab refreshes. Updates now use explicit sync messages, realtime, and a 30-second polling fallback.
- The dashboard has large task cards, a publishing guide, live counts and a content bar chart.
- Exam categories have a dedicated create/edit screen. Settings, errors and empty forms have clearer guidance.
- Change history reads the shared audit table. Database triggers log content changes automatically.

## Verification completed
- TypeScript check passed.
- Local service regression checks passed with npm run test:admin-sync. These cover remote settings, rejected saves and recovery, clearing deleted content, language persistence, schema-compatible chapter/language payloads, private PDF upload handling, upload failure, and server scoring.
- A live SQL transaction tested admin writes, regular-student reads, draft isolation, answer-key protection, server scoring, duplicate submissions, role protection, atomic imports, test duplication, chapter publishing and suspended-account restrictions. All temporary records and identities were rolled back.
- The real settings form saved its existing values successfully. Its six setting records appeared in Change history.
- Admin navigation and form opening, cancellation, required-field feedback, exam filters, playlist fields, notice composer and database connection check were inspected in the browser.
- The student MCQ, notes, live-test and video tabs loaded. The inspected screens had no horizontal overflow at 360, 390 and 412 pixels.
- The student browser reported no console errors in the final check.

## Limits
The shared library currently has no published questions, videos, PDFs or tests. Transactional fixtures validate database behaviour without adding public test lessons. The service regression suite uses a simulated storage response. Actual PDF upload/download and video playback with your own content, and device-to-device behaviour on a physical Android phone, still need final acceptance testing.

Playlist imports depend on YouTube permissions and API availability. Bulk links are supported. Full playlist enumeration in a browser may require your YouTube Data API key.

Admin UI previews share the same localhost browser session as the student site. Use another browser profile to test a regular student alongside an administrator. The SQL tests used distinct temporary administrator and student identities.

This repair does not constitute Play Store release approval. Android toolchain/API compatibility, release signing, privacy/account-deletion flows and physical-device testing remain separate release tasks.


Final export checks passed for npm run build and npm run build:admin. The student bundle excludes administrator routes. Temporary SQL preview files and the local admin launcher are absent from production output. Export reported non-blocking terminal colour-environment warnings.
