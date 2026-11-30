# TeachPro

Teacher professional development app for Liberia — courses, lessons, quizzes,
final assessments, and manually-issued certificates. Built with React + Vite +
Capacitor so it runs as a real Android app.

Currently in **demo mode**: all data (accounts, progress, certificate
requests) is stored on-device only, so you can test the whole app end-to-end
right now with no backend setup. Connect Supabase later (see below) to make
it a real shared multi-user app.

---

## 1. Try it right now (no install needed)

Open the "TeachPro" artifact/preview shared alongside this project — it's the
same code, running in the browser.

## 2. Run it locally

```bash
npm install
npm run dev
```

Then open the printed local URL. Register an account, browse Courses, enroll,
complete lessons and quizzes, pass the final assessment, then check the
Certificates tab to see the manual-payment request flow.

## 3. Get a real, installable APK — for free, no Play Store account needed

This project can't be compiled into an APK on most local machines without
Android Studio installed, so instead we use **GitHub Actions** (GitHub's free
cloud build servers) to do the compiling for you.

**Steps:**

1. Create a free GitHub account if you don't have one: https://github.com/join
2. Create a new empty repository (e.g. `teachpro-app`), and don't initialize
   it with a README.
3. Push this project to it:
   ```bash
   cd teachpro
   git init
   git add .
   git commit -m "Initial commit"
   git branch -M main
   git remote add origin https://github.com/YOUR_USERNAME/teachpro-app.git
   git push -u origin main
   ```
4. Go to your repository on GitHub → the **Actions** tab. A workflow called
   "Build Android APK" will run automatically (it also runs any time you
   push new changes). Wait a few minutes for it to finish (green check).
5. Click into the finished run → scroll to **Artifacts** → download
   `TeachPro-debug-apk`. Unzip it — inside is `app-debug.apk`.
6. Transfer that `.apk` file to your Android phone (email it to yourself,
   use a USB cable, or upload to Google Drive/WhatsApp and download on the
   phone).
7. On your phone, tap the file to install it. Android will warn about
   "installing from unknown sources" the first time — go to Settings and
   allow it for that app (this is normal for any app installed outside the
   Play Store, and it's free).

That's it — no Play Store fee, no Apple-style review process, no cost.

**Note:** this produces a *debug* build, which installs and runs completely
normally on any Android phone. If you eventually want to publish it on the
Play Store too, that build needs to be signed differently — let me know when
you're ready and I'll set that up.

## 4. Set up the backend (Supabase) — fresh start

This version uses a clean-slate backend design: **learners** (people taking
courses) and **admins** (people running the platform) are two completely
separate tables — an admin is never also counted as a learner.

**Steps:**

1. Create a free project at https://supabase.com (or reuse an existing one —
   see the reset note below if it already has old TeachPro tables in it).
2. Go to **Authentication → Providers**, make sure **Email** is enabled.
   Also go to **Authentication → Settings** and (for easiest testing) turn
   **off** "Confirm email" — otherwise new learner signups must click a
   confirmation link before they can log in. Turn this back on later for a
   real launch.
3. **If this project already has old tables from an earlier version** of
   this app, run `reset-everything.sql` first in the SQL Editor. This wipes
   every TeachPro table, function, and signed-up account (learners and
   admins alike) so you're starting completely clean. Skip this on a brand
   new project.
4. Run the entire contents of `supabase_schema.sql` in the SQL Editor. This
   creates `learners`, `admins`, `courses`, `lessons`, `quizzes`,
   `final_assessment_questions`, `enrollments`, `certificate_requests`,
   `lesson_notes`, and `course_feedback` — and seeds your **first super admin account**:
   - Email: `09876545678`
   - Password: `09876545678`
   
   Log in with that immediately after setup and change the password from
   the app once you're in (Profile screen — coming for admin accounts too).
5. (Optional) Run `seed-demo-courses.sql` to load the 5 built-in demo
   courses into the database, so you have real content to look at and edit
   instead of starting from zero.
6. Go to **Project Settings → API**. Copy the **Project URL** and the
   **anon public** key.
7. In the project folder, copy `.env.example` to `.env` and paste in those
   two values:
   ```
   VITE_SUPABASE_URL=https://your-project-id.supabase.co
   VITE_SUPABASE_ANON_KEY=your-anon-key-here
   ```
8. Restart `npm run dev` (or rebuild). The app auto-detects real credentials
   and switches out of demo mode.
9. For the GitHub Actions APK build to also use this backend, add the same
   two values as **repository secrets** (GitHub repo → Settings → Secrets
   and variables → Actions), named `VITE_SUPABASE_URL` and
   `VITE_SUPABASE_ANON_KEY`, then add this to the "Build web app" step in
   `.github/workflows/build-apk.yml`:
   ```yaml
   - name: Build web app
     run: npm run build
     env:
       VITE_SUPABASE_URL: ${{ secrets.VITE_SUPABASE_URL }}
       VITE_SUPABASE_ANON_KEY: ${{ secrets.VITE_SUPABASE_ANON_KEY }}
   ```

## 5. Admins — a separate table, created directly with a password

Admins are **not** promoted teacher accounts anymore — they're created
directly by a super admin, with a name, email, and password, and they have
no learner profile at all. This is why an admin never shows up in the
Users tab or learner analytics: there's simply no row for them there.

- **super_admin** — full access to everything: Courses, Certificates,
  Users, Analytics, plus creating/removing other admins and
  disabling/enabling any learner's account.
- **admin** — scoped access to whichever tabs a super admin ticks for them
  (Certificates, Users, Analytics, Courses).

**Creating additional admins:** as a super admin, open the **Admins** tab
→ "Add New Admin" → fill in their name, email, password, and role/tabs →
"Create Admin Account". They can log in with that immediately, and can
update their own name/etc. after logging in.

**Removing an admin:** every admin except yourself has a "Remove Admin"
button. Unlike disabling a learner (reversible), removing an admin deletes
their login entirely — they'd need to be recreated from scratch to get
access back.

**A technical note on how admin creation works:** the browser's public API
key can never create login accounts directly (Supabase blocks this on
purpose, for security). Admin creation instead calls a database function
(`create_admin_account` in `supabase_schema.sql`) that runs with elevated
privileges but only after checking the caller is already a super admin —
so this door only opens one narrow, deliberate way.

**The Admin Dashboard is a desktop experience.** It uses a sidebar layout
meant for a wide browser window — pull it up on a computer, not the phone
app, when managing the platform.

This all requires Supabase to be connected (section 4). In demo mode (no
backend connected) the whole Admin Dashboard stays open for testing, since
there's no real learner/admin data to protect yet.

## 6. Managing course content (Courses tab)

Courses, lessons, quizzes, and final assessments are real, admin-editable
data — not something a developer has to touch in code. An admin with the
**content** permission (super admins always have it) sees a **Courses** tab:

- **Add a course** — title, category, description.
- **Add a lesson** — title, YouTube video link, text content, practical
  example, photos (image URLs), and Google Drive file links. Reorder
  lessons with the up/down arrows. Pictures can also go inside the lesson
  text (see section 23).
- **Manage a lesson's quiz** — click into a lesson to add/edit/delete its
  quiz questions (up to ~10 per lesson). A learner needs 70%+ across all of
  them to unlock the next lesson.
- **Final Assessment** — its own set of questions per course (up to ~20),
  managed the same way, separately from lesson quizzes.
- **Update Course** / **Delete Course** — edit the course's own details, or
  remove it and everything under it in one step (lessons, quizzes, final
  assessment questions). Deletion can't be undone.

Every signed-in learner can read course content the moment it's saved — no
separate publish step.

## 7. Lesson pacing — 24-hour lock on each lesson's quiz

Once a learner finishes a lesson and moves to the next one, that next
lesson's **content is available immediately** (video, text, resources) —
but its **quiz** stays locked for 24 hours from when the previous lesson
was completed. This is deliberate: it stops someone from blitzing through
every quiz back-to-back without ever reading the material, by guaranteeing
at least a day's worth of time to actually sit with each lesson before
being quizzed on it.

The lesson page shows "Quiz unlocks in Xh Ym" instead of the quiz while
it's locked, and it updates automatically without needing a refresh. This
is enforced directly in the code (not just hidden in the UI), so it can't
be bypassed by refreshing or trying to jump straight into the quiz.
Retaking a *failed* quiz has no extra wait — the 24-hour lock only applies
once, before a lesson's quiz opens for the first time.

If you're upgrading an existing project, run `add-lesson-pacing-lock.sql`
once in Supabase to add the column this feature needs.

## 8. In-app update notifications (no Play Store)

Since this app isn't distributed through the Play Store, it can't rely on
the Play Store to notify people about updates — so it checks for updates
itself, using GitHub's public Releases feature (free, no login required for
anyone downloading).

**One-time setup, after you've pushed this project to GitHub:**

1. Open `src/lib/version.ts` and set `GITHUB_REPO` to
   `"your-username/your-repo-name"`.
2. Rebuild and push.

**Every time you want to ship an update after that:**

1. Bump `APP_VERSION` in `src/lib/version.ts` (e.g. `'1.0'` → `'1.1'`),
   commit, and push to `main` as usual.
2. Tag that commit and push the tag — this is what actually triggers a
   public release:
   ```bash
   git tag v1.1
   git push origin v1.1
   ```
3. GitHub Actions builds the APK and publishes it as a **public Release**
   (unlike the regular build artifact, this download link needs no GitHub
   login — anyone can fetch it). Check the "Releases" section of your repo
   on GitHub to confirm it appeared.

From then on, every time someone opens the app, it quietly checks GitHub's
release feed. If the latest published version is newer than the version
baked into their installed copy, they'll see:

> **NEW UPDATE AVAILABLE**
> Important improvements are available.
> **[ UPDATE NOW ]**

Tapping it opens the new APK's direct download link in the browser — same
install flow as the very first install (allow "install from unknown
sources" if prompted). There's also a small "Not now" to dismiss it for
that session.

**Why version tags instead of just checking every push to `main`?** Cutting
an actual release (a tag) is a deliberate "ship it" action — you don't want
every small commit while you're mid-change to trigger a public update
notification to everyone's phone.

## 9. Login is by phone number, not email

Learners register and log in with their **phone number** (10–12 digits)
instead of an email address — easier to remember for most people. Behind
the scenes, Supabase Auth still technically requires an email for every
account, so the app quietly generates one from the phone number (something
like `2317701234@phone.teachpro.app`) — the learner never sees or types it.
Admin accounts are unaffected and still use a real email address; the Login
screen accepts either, auto-detecting which one was typed.

Registration also now asks for **Date of Birth**, used only for the
password-reset flow below.

## 10. Forgot Password (phone + birth year, no email/SMS needed)

Since there's no email or SMS infrastructure here, password reset works
differently: a learner enters the phone number their account uses and
their year of birth. If those match what's on file, they're shown a
"set new password" screen right away — no reset link, no waiting.

**Security tradeoff, stated plainly:** this is more convenient than an
email/SMS link, but also weaker — a phone number plus a roughly 80-year
birth-year range is a small, guessable space for anyone who already knows
the target's phone number. This was a deliberate choice for
low-connectivity users; if you later want stronger security, swapping this
for a real SMS OTP flow is the natural upgrade path.

**This only works for accounts that have a date of birth on file.**
Accounts created before this feature (or if you skip the field) won't be
resettable this way until their date of birth is added — currently that
means an admin updating it directly in Supabase's Table Editor, since
there's no in-app "add my missing birth date" flow yet.

## 11. Profile photos

Learners can tap their avatar on the Profile screen to upload a photo. It's
compressed client-side (resized and JPEG-compressed) to under 300KB before
upload — no huge images bloating your Supabase Storage usage. This needs
the `avatars` storage bucket set up, which `supabase_schema.sql` creates
automatically on a fresh install; run `add-phone-login-reset-avatars.sql`
if you're upgrading an existing project.

## 12. About / Terms & Conditions / Privacy Policy

Three new screens, linked from the Profile page: `src/pages/About.tsx`,
`Terms.tsx`, and `Privacy.tsx`. They currently contain clearly-marked
**placeholder text** — replace it with your organization's real, reviewed
content before a public launch. None of this is legal advice.

## 13. Running the Admin Dashboard on desktop, in a browser

The Android APK is for learners on their phones. The Admin Dashboard, on
the other hand, is built as a desktop layout and is meant to be opened in
a real browser on a computer — separately from the APK build, and without
touching `build-apk.yml` at all.

**Deploy it to Vercel (free, auto-updates on every push):**

1. Go to https://vercel.com and sign up using your GitHub account.
2. Click **Add New → Project**, then find and import your `teachpro-app`
   repository.
3. Vercel auto-detects this as a Vite project — leave the build settings as
   suggested (build command `npm run build`, output directory `dist`).
4. Before deploying, add your Supabase credentials as environment
   variables (Project Settings → Environment Variables), same as the
   GitHub Actions secrets:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
5. Click **Deploy**. After a minute or two you'll get a public URL like
   `https://teachpro-app.vercel.app`.
6. Open that URL on a desktop browser, log in with a super admin or admin
   account, and you'll land straight in the Admin Dashboard.

From then on, **every `git push` automatically redeploys this site** —
completely separate from the Android build. The two pipelines don't
interact at all: pushing code updates both the next APK build *and* this
website independently, with no shared configuration.

The included `vercel.json` is what makes direct links like `/admin` or
`/login` work correctly (without it, refreshing a page on a route other
than the homepage would 404 on most static hosts).

**Note:** this same URL also technically serves the learner-facing screens
in a browser (useful for quick testing without installing the APK), but
they're designed mobile-first — the Admin Dashboard is the part built
specifically for this desktop use case.

## 14. Where things live

- `src/pages/` — every learner-facing screen (Login, Register, Dashboard,
  Courses, Lesson, Final Assessment, Certificates, My Learning, Notes,
  Profile)
- `src/pages/admin/AdminDashboard.tsx` — the whole admin experience:
  Courses, Certificates, Users, Analytics, and Admins tabs, in a desktop
  sidebar layout
- `src/lib/version.ts` — the app's own version number and GitHub repo, used
  by the in-app update checker
- `src/lib/lessonLock.ts` — the 24-hour lesson pacing logic
- `src/components/LessonContent.tsx` — renders lesson text, headings,
  gold terms, and pictures (section 23)
- `src/lib/driveLink.ts` — Google Drive link helpers (downloads and images)
- `src/lib/certRef.ts` — certificate payment-reference check and messages
- `src/lib/streaks.ts` — study-streak and badge calculations, including the
  certificate badge levels (section 18)
- `src/components/Avatar.tsx` — the round profile photo used on Home and in
  the bottom navigation (with the certificate ring)
- `src/lib/useCertificateStatus.ts` — the learner's certificate level and
  courses-at-once limit, shared by the screens that need it
- `src/lib/notes.ts` — notes & bookmarks, saved on the phone first and
  synced to Supabase (section 19)
- `src/lib/feedback.ts` — course ratings and comments (section 20)
- `src/pages/admin/AdminCoursePreview.tsx` — admin "Preview as learner"
  course overview (section 16)
- `src/data/courses.ts` — the 5 seeded demo courses (used only in demo
  mode; once Supabase is connected, course content comes from the database)
- `src/context/AppContext.tsx` — all app state (auth, courses, enrollments,
  progress, certificate requests) — switches automatically between demo
  mode and real Supabase calls, and between learner and admin identities
- `supabase_schema.sql` — the full backend schema, including the seeded
  first super admin
- `reset-everything.sql` — wipes all TeachPro tables/functions/accounts,
  for starting completely over on an existing project
- `seed-demo-courses.sql` — loads the built-in demo courses into the
  database
- `add-lesson-pacing-lock.sql` / `add-transaction-ref-uniqueness.sql` /
  `add-course-ordering.sql` / `add-notes-and-feedback.sql` — incremental
  migrations for an existing project (see section 21)
- `android/` — the native Android project (auto-generated by Capacitor;
  don't hand-edit unless you know Android/Gradle)
- `.github/workflows/build-apk.yml` — the free cloud APK builder, now also
  publishing public Releases on version tags
- `vercel.json` — SPA routing config for the separate browser/desktop
  deployment (see section 13)

## 15. Certificates flow (per spec)

No online payment gateway and no certificate verification — matches your
latest decision:

1. Learner completes a course and passes the final assessment (≥70%).
2. Learner taps "Request Certificate," sends payment manually via Mobile
   Money to +231 88 852 4563, and submits a transaction reference in the
   app. That reference can't be reused on a second request — it's unique
   across the whole platform. The reference must be a number of the right
   length; anything else is rejected with "Please contact TeachPro Admin".
   The exact rule is deliberately not shown in the app (see section 24).
3. Request sits as "pending" until an admin manually confirms the payment.
4. Admin clicks "Confirm & Issue," pastes in the Google Drive link to the
   finished certificate, and it's delivered back to the learner through the
   app — with working View and Download buttons (Download uses Google
   Drive's direct-download link format so it actually downloads instead of
   just opening the viewer).

## 16. Admin: Preview as learner

Admins can see any course exactly the way a learner does, without touching
real learner data. In **Admin → Courses**, every course card (and the course
editor) has a **Preview as learner** button. It opens the real course
overview, lesson, quiz, and final assessment screens in a phone-width view,
under a "Preview mode — nothing is saved" banner with an Exit link.

Differences from the real learner experience:

- Nothing is locked: admins can open any lesson, and the 24-hour quiz lock
  does not apply. Lesson quizzes can be skipped.
- Nothing is saved: no lesson completion, quiz scores, final assessment
  attempts, or certificates are recorded, and the final assessment is
  scored in the browser only (it never calls Supabase).
- Notes, bookmarks, and ratings are hidden in preview.
- Preview pages (`/admin/preview/...`) only open for admin accounts.

## 17. Course order and the learner screens

**Course order.** Admins choose the order courses appear in. In
**Admin → Courses**, each card shows its position (#1, #2, ...) with up/down
arrows; the new order saves immediately and applies to every learner. New
courses go to the bottom until moved. This uses a `sort_order` column — run
`add-course-ordering.sql` once on an existing project. Until it is run,
courses simply appear in creation order and nothing breaks.

**Courses page (learner).** Lists only the courses the learner has *not*
enrolled in yet, in the admin-chosen order. Courses they are enrolled in
live under **My Learning**, so they are hidden here.

**Coming soon.** A course with no final assessment questions yet is
unfinished, so new learners can't enroll in it. It shows greyed out at the
bottom of the Courses page with a "Coming soon" tag, and its course page has
no Enroll button. Learners who were already enrolled keep access. In
**Admin → Courses** such a course carries an "Incomplete: add final assessment
questions" note, and it becomes enrollable as soon as questions are added.
This is enforced in the app; it is not a database rule.

**Profile picture.** The learner's photo appears in three places: beside
the name in the Home header (tap it to open Profile), on the Profile page, and
as the Profile tab icon in the bottom navigation. Learners without a photo see
a plain person icon. Once a certificate has been issued, the photo gets a
bronze / silver / gold ring (matching the certificate badge level) and the
Home header shows a small chip such as "Gold Certified".

**Courses at once.** Learners can only have a limited number of courses in
progress at the same time (a course counts as in progress until it is
completed). The limit depends on their certificate level:

| Certificates issued | Level | Courses at once |
|---|---|---|
| 0 | none | 2 |
| 1 | Certified | 4 |
| 2 | Silver Certified | 6 |
| 3 or more | Gold Certified | unlimited |

At the limit, the Courses page shows a note, and the course page replaces
the Enroll button with "Course limit reached" and a link to Certificates.
Learners already enrolled in more courses than their limit keep them; they
just can't add more. This is enforced in the app, not by a database rule. The
numbers live in `activeCourseLimit` in `src/lib/streaks.ts`.

**Home page (learner).** Shows the stats, the study streak card, and
**Continue Learning**: up to the 3 in-progress courses the learner studied
most recently (most recent first). Each card shows the next lesson, a
progress bar, and a button that opens that lesson (or the final assessment
once all lessons are done). "Most recent" is based on when a lesson was
last completed.

## 18. Study streaks and badges

- **Streak:** the number of days in a row the learner completed at least one
  lesson, counted in the phone's own timezone. It stays alive if they
  studied yesterday and still have today to continue. Shown on the Home
  page along with their best streak.
- **Badges** (shown on the Profile page): First Step (1 lesson), Getting
  Going (5 lessons), Dedicated (10 lessons), 3-Day Streak, 7-Day Streak,
  Quiz Star (100% on a lesson quiz), and Course Complete.

- **Certificate badge (the highest badge):** shown as a large medallion card
  at the top of the Badges section, in bronze, silver, or gold with a
  padlock while locked. It is earned when a certificate has been **issued**
  by an admin (not just when a course is completed) and levels up with the
  number of courses certified: **Certified** (1), **Silver Certified** (2),
  **Gold Certified** (3 or more). The card shows progress toward the next
  level, the learner's perk (how many courses they can study at once, see
  section 17), and a button to the Certificates page.

Both are worked out from data the app already saves (when each lesson was
completed, quiz scores, course completion), so they need **no extra
database tables**. Badges are based on the best streak, so an earned badge is
never lost when a streak breaks.

## 19. Notes and bookmarks

Every lesson has a **My Notes** card with a notes box (up to 2,000
characters) and a **Bookmark** button. Notes save automatically a moment
after typing stops and when the learner leaves the lesson. **My Learning →
Notes & Bookmarks** lists everything saved, with All / Bookmarks / Notes
filters, each linking back to its lesson.

- **Works offline:** every change is saved on the phone first, then sent to
  Supabase. If there is no signal, it shows "Saved on this phone" and sends
  automatically on the next sync.
- **Free-plan friendly:** one tiny row per learner per lesson, and the app
  syncs once per app session.
- Notes are private: each learner can only see their own (enforced by a
  database policy, not just the UI).

Needs the `lesson_notes` table — run `add-notes-and-feedback.sql` once on an
existing project (it is also part of `supabase_schema.sql` for new ones).

## 20. Course ratings and feedback

Once an enrolled learner has completed at least one lesson, the course page
shows a **star rating (1-5)** with an optional comment (up to 500
characters). They can change it any time; there is one rating per learner
per course.

**For admins:** **Admin → Analytics** shows each course's average rating and
number of ratings, plus the 10 most recent comments with the learner's
name. Only the latest 300 ratings are loaded, to keep the screen light on the
free plan.

Needs the `course_feedback` table — run `add-notes-and-feedback.sql` once on
an existing project. Until it is run, learners will see "Could not save" when
submitting a rating; nothing else is affected.

## 21. Upgrading an existing project — SQL files to run

Run each file once in the Supabase **SQL Editor**, skipping any you have
already run. A fresh install only needs `supabase_schema.sql` (plus the
optional `seed-demo-courses.sql`), then `security-fixes.sql`.

1. `add-lesson-pacing-lock.sql` — 24-hour quiz lock
2. `add-transaction-ref-uniqueness.sql` — unique certificate payment
   references
3. `add-phone-login-reset-avatars.sql` — phone login, password reset, and
   profile photos
4. `fix-search-path.sql` — fixes the "gen_salt does not exist" error in the
   password-reset and admin-account functions
5. `add-reset-rate-limit.sql` — limits password reset attempts per phone
   number
6. `add-course-ordering.sql` — admin-chosen course order
7. `add-notes-and-feedback.sql` — notes, bookmarks, and course ratings
8. `security-fixes.sql` — tightens security policies and functions. It is
   safe to re-run, and is meant to run **after** the older `add-*` and
   `fix-*` files.
9. `add-cert-ref-and-reject.sql` — payment-reference format rule and the
   admin "Reject" status for certificate requests
10. `add-cert-ref-abuse-guard.sql` — reference-reuse checks, automatic
    account disabling, and delete for rejected requests (section 24). Run
    it after #9.

## 22. Supabase free plan: what to keep in mind

The app is designed to stay within the free plan (roughly 500 MB database,
1 GB file storage, 5 GB bandwidth per month):

- Profile photos are compressed to under 300 KB before upload.
- Notes, ratings, streaks, and badges are tiny text rows (or calculated, not
  stored at all).
- Host lesson **videos on YouTube** (paste the link), not in Supabase
  Storage — video is by far the fastest way to use up the 1 GB.
- The `supabase-keepalive` GitHub workflow pings the project every 24 hours
  so the free plan does not pause it for inactivity.
- Not built yet, by choice: offline lesson downloads and per-course
  discussion. If discussion is added, build it without live updates (free
  plan has a low live-connection limit) and with admin moderation.


---

## 23. Pictures inside lessons

A lesson's text can show pictures between paragraphs. Put an image marker
on its **own line**, where the picture should appear:

```
A well-arranged room helps students focus.

![Row layout with the teacher's desk at the front](https://drive.google.com/file/d/FILE_ID/view)

## Key Terms
```

- The `!` at the start is required. Without it the line is just a link.
- The text in the square brackets is the **caption**. It is optional:
  `![](link)` shows the picture with no caption.
- Images live in **Google Drive**. Set each file to **"Anyone with the
  link"** and paste the normal share link. The app converts it to an
  address that can load as a picture (`toDriveImageUrl` in
  `src/lib/driveLink.ts`). Non-Drive `https://` links also work.
- If a picture can't load (private file, wrong link, Drive busy), the
  lesson still reads fine: the caption is shown instead, or nothing if
  there is no caption.
- On the **web**, tapping a picture opens it full screen to zoom (tap or
  press Esc to close). In the installed **app** there is no zoom.
- It works the same in the admin lesson editor and in the bulk course
  import (`CONTENT:` section). Images are optional, never required. The
  import template shows an example.
- Tips: keep files small (about 300 KB or less) for learners on mobile
  data, use one or two pictures per lesson, and only use images you have
  the right to use. Profile photos are separate and stay in Supabase.
- Code: `src/components/LessonContent.tsx` (rendering) and
  `src/lib/courseImportParser.ts` (import template).

## 24. Certificate request checks and the admin Issued / Rejected pages

- Certificates admin area now has three pages: **Certificates** (pending
  only), **Issued**, and **Rejected**.
- **Reject**: on a pending request, admins can reject it (for example a
  fake payment reference). The learner sees a "contact TeachPro Admin"
  notice and can submit a new request. The rejected reference stays
  blocked.
- **Delete** (Rejected page): hides the request from the admin list, but
  the row stays in the database so its reference can never be used again.
- **Reuse checks** run in the database (`submit_certificate_request()` in
  `add-cert-ref-abuse-guard.sql`), not just in the app, and every attempt
  is logged in `certificate_ref_attempts`:
  - reference already accepted or pending: 1st attempt shows "already
    used", the 2nd attempt disables the account
  - reference rejected: the 1st and 2nd attempts show the "Reference # was
    rejected" popup, the 3rd attempt disables the account
  - Counts are per account and are **not** reset when an admin re-enables
    the account.
  - A disabled account shows the reason on the admin **Users** page.
- The reference-format rule and these limits are intentionally not
  described anywhere in the learner UI.

## 25. Course search and filter

The learner **Courses** page has a search box and category chips.
Searching starts once a few letters are typed (not mentioned in the UI).
If nothing matches, the page shows "No courses match your search." and
then a list of similar courses (or every course they can start if none
are similar), so it is never empty. Code: `src/pages/Courses.tsx`.

## Account suspension, deletion and bans

Run `add-account-deletion.sql` once in Supabase -> SQL Editor (after
`supabase_schema.sql` and `security-fixes.sql`). Then optionally enable the
`pg_cron` extension and schedule the daily purge shown at the bottom of that
file, so 30-day deletions happen on time.

- **Learner -> Profile -> Account Settings -> Delete account**: *Suspend*
  (log in again any time to come back) or *Delete permanently* (data erased
  after 30 days; logging in within 30 days offers "Cancel deletion").
- **Admin -> Users (super admin)**: Disable/Enable, Ban/Unban, Delete.
  Ban shows a ban message at login and blocks the phone number from ever
  registering again. Delete erases everything at once (a banned number stays
  banned).
