# Chronoscope

Chronoscope is a historical map game. Players study an archival image, place it on a Leaflet world map, choose a year on a long timeline, and receive a score for location and time.

The frontend stays static on GitHub Pages. Supabase provides database storage and owner authentication.

## What Works

- Public game loads approved cases from Supabase `public.images`.
- The game merges Sunday editions in `data/images.json` with approved Supabase images. The local file can also be used when Supabase is unavailable.
- Public visitors can submit cases into Supabase `public.submissions`.
- Visitors cannot read, edit, approve, or delete submissions.
- Owner logs into `admin.html` with Supabase Auth.
- Owner can edit, approve, reject, unpublish, or delete through the curator dashboard.

## Project Structure

```text
chronoscope/
  index.html
  admin.html
  style.css
  script.js
  editions.js
  data/
    images.json
    site_settings.json
    pending_submissions.json
  assets/
    records/
  supabase/
    migrations/
      001_chronoscope_schema.sql
      006_archive_visibility_and_feedback.sql
  tools/
    check-game.mjs
    weekly-edition.mjs
    check-weekly.mjs
    generate-curator-candidates.mjs
  research/
    pilot-candidates-2026-08-23.json
  .github/
    workflows/
      generate-curator-candidates.yml
  README.md
```

## Supabase Setup

1. Create or open your Supabase project.
2. Go to **SQL Editor**.
3. Paste and run `supabase/migrations/001_chronoscope_schema.sql`.
4. Paste and run `supabase/migrations/003_site_settings.sql` to enable shared homepage gallery controls.
5. Paste and run `supabase/migrations/004_question_sets_and_submission_dedupe.sql` to enable global question sets, rejected-submission deletion, duplicate submission prevention, and placeholder cleanup.
6. Paste and run `supabase/migrations/005_daily_challenges_and_archive.sql` to enable stable dated challenges and public Archive collections.
7. Paste and run `supabase/migrations/006_archive_visibility_and_feedback.sql` to enable staged Archive publication and private post-game notes.
8. Go to **Project Settings > API**.
9. Copy the Project URL.
10. Copy the anon/public/publishable key.
11. In `script.js`, set:

```js
const SUPABASE_URL = "https://your-project-ref.supabase.co";
const SUPABASE_ANON_KEY = "your-anon-or-publishable-key";
```

Never put the service role key, database password, GitHub token, or any secret in the frontend. Browser JavaScript is public. The anon key is acceptable because Row Level Security is enabled.

## Owner Account

1. Go to **Supabase > Authentication > Users**.
2. Create or invite the owner user.
3. Use that email and password to log into `admin.html`.

This project currently treats every authenticated Supabase user as a curator. That is acceptable for a small personal project where only owner accounts exist. If you add other users later, replace the broad authenticated RLS policies with stricter role-based policies.

## RLS Rules

`public.images`:

- `anon` can select only rows where `approved = true`.
- `authenticated` can select, insert, update, and delete images.
- `archive_visible` controls Explore visibility independently of playability.

`public.submissions`:

- `anon` and `authenticated` can insert rows only with `status = 'pending'`.
- `anon` cannot select, update, or delete submissions.
- `authenticated` can select and update submissions.

`public.daily_challenges`:

- `anon` can select only rows where `published = true`.
- `authenticated` curators can create, edit, publish, hide, and delete dated challenges.

`public.question_sets`:

- `anon` can select only collections where `is_public = true`.
- `authenticated` curators can manage all collections.

`public.feedback`:

- `anon` and `authenticated` visitors can insert a note of 1-2,000 characters.
- Public visitors cannot read, update, or delete notes.
- `authenticated` curators can read and delete notes.

Allowed submission statuses:

- `pending`
- `approved`
- `rejected`

## Curator Workflow

1. Open `admin.html`.
2. Log in with the owner account.
3. Review **Pending Submissions**.
4. Edit title, image URL, location, coordinates, year, year range, case note, historical record, source, rights, difficulty, tags, or admin notes.
5. Click **Edit** to save review edits.
6. Leave **Show in the public Archive immediately** off when a new case should be playable before it becomes browsable.
7. Click **Publish to Chronoscope** to insert a new approved row into `public.images` and mark the original submission as approved.
8. Open the case under **Approved Cases** later and enable **Show in the public Archive** when it is ready for Explore.
9. Click **Reject Submission** to keep the submission with `status = 'rejected'`.

Approved cases appear in the public game as soon as Supabase returns them from `public.images`.

## Shared Homepage Presentation

The curator dashboard includes a separate **Hero background** control plus **Home
Gallery** controls for the three framed homepage images and captions. The default
hero uses `assets/chronoscope-archive-room.jpg`; changing it does not change or
repeat the framed records below.

These controls save to Supabase `public.site_settings`, so changes appear for every visitor without editing local browser storage. Use a public image URL or an existing deployed site path such as `assets/images/my_archive_image.jpg`.

This does not upload binary files yet. For private/local image files, add them to the deployed `assets/` folder first or use Supabase Storage in a later version.

## Playing Chronoscope

On dates without a curated challenge the daily edition normally deals three cases. An unchanged pool with randomisation enabled cycles through the full deck before a case repeats. The archive also offers the last seven editions and older curator challenges. The daily streak uses the player's local calendar and counts each day once.

Practice uses the configured round count and gives priority to unseen cases. It remembers case IDs from completed games on the device. Four five-case themes and the individual place clues live in `editions.js`. A featured collection appears only while all five images remain approved and playable. New images get a geographic clue until an individual clue is added.

All maps use [OpenStreetMap](https://www.openstreetmap.org/copyright). If the tiles fail to load, use Retry to reload the view without losing your pin or year. The expand button gives the map the full screen. Press Escape or use the return button to restore the image.

## Share Results

A copied score includes the challenge, points, percentage, clues used, one coloured square per case and a replay link. Green represents 80% or better, blue 60–79%, yellow 40–59%, and red below 40%. The link alone lets friends try the cases without seeing the score. Practice links represent the ordered case IDs. If a missing image is replaced, that session becomes practice and gets its own link.

## Dated Challenges And Archive

Migration `005_daily_challenges_and_archive.sql` creates `public.daily_challenges` without changing any existing image, submission, or historical-record row.

In the curator dashboard:

1. Open **Daily Challenges**.
2. Choose a date and public title.
3. Select any approved cases from the archive picker.
4. Arrange them with the earlier/later controls; case 01 is played first.
5. Click **Save Daily Challenge**.
6. Use **Edit** on a saved date to change its cases or order later.

The exact ordered case IDs are saved as a stable snapshot in Supabase. The public
**Archive** page can replay published dates through `?daily=YYYY-MM-DD`, so two
players opening the same date receive the same cases in the same order.

Player history, best percentage, and daily streak are stored only in that browser's `localStorage`. They are labelled **On this device** and are not uploaded to Supabase.

## Public Record Catalogue

Approved rows remain playable, but only rows with `archive_visible = true` appear
in the public record catalogue. Existing records default to visible; newly reviewed
cases default to **Game first** unless the curator opts into immediate Archive listing.
Visitors can search the collection and filter it by period, medium, or any existing
tag. Medium is derived conservatively from the record tags: paintings, prints, maps,
and objects retain those labels, while other playable historical images are treated
as photographs.

Each record has a permanent shareable link:

```text
https://chronoscope.world/?record=IMAGE_UUID#record
```

The record view contains the complete image, mapped location, date, Historical
Record, source links, rights note, index terms, appearances in dated challenges or
collections, and related records. Round reveals and final results link directly to
these records.

This feature uses `images.tags`, `source`, `rights`, `archive_visible`, and the other
approved metadata. Run migration 006 before using staged Archive publication.

## Private Player Notes

After a completed game, players can send a short thought or piece of advice to the
curator. The note includes only the message and game context such as score and
challenge label. It appears in **Curator Dashboard > Player Notes** and is never
publicly readable. The curator may delete a note after reviewing it.

## Self-Hosted Image Mirrors

Known institutional CDN failures can be mapped to local copies in
`SELF_HOSTED_IMAGE_MIRRORS` inside `script.js`. The four Art Institute works added
in August 2026 are served from `assets/records/`, while their institutional source
links remain in the database. Attribution and reuse notes are recorded in
`assets/records/README.md`.

## Editorial Standards

The public **Editorial Standards** page describes the checks below. Community submissions and proposals from the optional legacy GitHub workflow stay in the private review queue. The Sunday editions have separate authorisation for automatic publication.

## Sunday editions

The scheduled research task prepares ten new cases each Sunday in Beijing time. Each batch contains exactly five photographs and five non-photographic artworks. Store a temporary JSON array outside the repository. Use the fields of `candidateSchema` in `tools/generate-curator-candidates.mjs` and the following additional fields.

- `medium` is `photograph`, `painting`, `drawing`, `woodcut`, `woodblock`, `print`, `lithograph`, `engraving` or `etching`. Include the exact medium in `tags`. Interleave photographs and artworks for play.
- `license` is `public-domain`, `CC0`, `CC-BY` or `CC-BY-SA`. Include the full attribution and terms in `rights`. Set `rights_url` to the verifying record or licence and include it in `source_urls`.
- `source_urls` begins with a primary collection catalogue entry, followed by an independent source on another host documenting the same site or corroborating the pin. Use stable HTTPS links. `image_url` must be the direct final JPEG, PNG or WebP URL.
- For `year_range` use the exact year as a string or a full documented date such as `4 March 1861`. Date photographs by exposure or documented event and artworks by creation. The place must be a specific depicted site. Provide an informative, spoiler-free place clue in `case_note`.
- Set `audit_passed` to true only after reopening the records and visually matching the file to the catalogue. Confirm the year, coordinates, subject, evidence, attribution and permission to display it publicly. Find replacements for disputed records, uncertain dates, generic locations, duplicates and poorly supported rights. Software checks structure and availability. The research task must verify the historical claims.

Use a clean checkout of the current main branch. Replace the date with the scheduled Sunday and the path with the researched file. Check for an existing edition first. The first command checks public approved records, dates, the 5/5 split, evidence fields, duplicates and image downloads before appending the full batch locally. Omit `--write` for a dry run.

```sh
node tools/weekly-edition.mjs YYYY-MM-DD /path/to/batch.json --write
node tools/check-weekly.mjs
node tools/check-game.mjs
```

Verify a ten-row append in `data/images.json` without changes to previous records. Commit only that file, push without force to `main`, check the GitHub Pages build and compare the live data to the committed file. Verify that `https://chronoscope.world/?set=weekly-YYYY-MM-DD` opens the ten-case edition. The game includes these records in the archive, practice and future daily rotations. If an edition already exists, verify it instead of adding a second batch. Correct or withdraw a weekly case through the repository. Never change database access policies or publish private submissions for this task.

## Submission Cleanup

Public submissions now include a `submission_key` when migration `004_question_sets_and_submission_dedupe.sql` has been run. Duplicate clicks on the same submission are treated as already received instead of creating repeated pending rows.

Rejected submissions have a delete button in the curator dashboard. The delete policy only allows deletion of rows with `status = 'rejected'`.

## If Published Cases Do Not Show On Another Device

Database cases appear when `public.images.approved` is true. Sunday editions are maintained in the repository, separately from the database curator dashboard.

If a case appears only on your own computer, it was probably saved in browser `localStorage` or left in `public.submissions`. Local browser data never publishes to other devices.

To verify publication:

1. Open **Supabase > Table Editor > images**.
2. Confirm the case appears there.
3. Confirm `approved` is checked/true.
4. Confirm required fields are filled: `title`, `image_url`, `location_name`, `lat`, `lng`, and `year`.
5. Refresh the public site after deploying the latest `script.js`.

Newly approved images can appear immediately in practice. Automatic daily editions normally include only cases already published at 00:00 UTC on the edition date. Publication, withdrawal and curator changes can change the pool. Use a saved dated challenge to fix an exact sequence.

## Public Submission Flow

The public **Submit an Image** form inserts into `public.submissions` with:

```text
status = pending
```

Players see:

```text
Submission received. It will be reviewed before appearing in Chronoscope.
```

If Supabase fails, the form falls back to a copyable JSON review package.

## JSON Fallback

`data/images.json` is still included so the game keeps working if:

- Supabase URL/key are blank.
- The Supabase CDN does not load.
- Supabase is unavailable.
- RLS blocks a request while testing.

If Supabase returns fewer approved rows than the configured round count, Chronoscope uses those approved rows and fills the remaining slots from JSON.

To add fallback entries manually:

1. Put image files in `assets/images/`.
2. Add matching entries to `data/images.json`.
3. Keep paths relative, for example `assets/images/my_archive_image.jpg`.
4. Verify source and rights before publishing.

## Run Locally

The game loads JSON with `fetch`, so run it through a local web server instead of opening `index.html` directly.

```bash
cd chronoscope
python3 -m http.server 8000
```

Then open:

```text
http://localhost:8000
```

## Curator Research Assistant

Chronoscope includes an optional research workflow that proposes ten historical
images each day and sends them to `public.submissions` with `status = pending`.
It never publishes a case. Every candidate remains in the curator Review Queue
until the owner edits and approves it.

The workflow uses two research passes:

1. A discovery pass searches a restricted group of archives, libraries, and museums.
2. A separate audit pass rechecks the exact year, point-like location, image identity,
   and reuse rights.

Candidates are rejected when the date is approximate, the depicted location is only
known at city/region level, the image URL does not load, the location is disputed, or
the rights record is unclear. Evidence and confidence notes appear in the candidate's
**Admin notes** field. AI research is still fallible, so owner verification remains
mandatory.

### Enable the Daily Run

1. Open the GitHub repository.
2. Go to **Settings > Secrets and variables > Actions**.
3. Under **Secrets**, add `OPENAI_API_KEY` with an OpenAI API project key.
4. Optional: under **Variables**, add `OPENAI_MODEL`. The default is `gpt-5.6`.
5. Optional: add `SUPABASE_URL` and `SUPABASE_ANON_KEY` as repository variables.
   The script otherwise uses the same public project URL and publishable key as the site.
6. Open **Actions > Research curator candidates > Run workflow** to test manually.

The scheduled workflow runs at `00:00 UTC`, which is `08:00` in Shanghai. OpenAI API
usage is billed separately from a ChatGPT subscription. No service-role key, database
password, or GitHub token is placed in the frontend or research script.

The workflow uses the existing anonymous insert-only RLS policy. It can add a pending
submission, but it cannot read the review queue, approve a case, edit published cases,
or publish into `public.images`.

### Pilot Batch

The first manually researched batch is stored in
`research/pilot-candidates-2026-08-23.json`. To validate it without writing to
Supabase:

```bash
CANDIDATE_COUNT=10 DRY_RUN=true node tools/generate-curator-candidates.mjs \
  --import research/pilot-candidates-2026-08-23.json
```

Omit `DRY_RUN=true` only when intentionally placing that batch into the pending queue.
Duplicate protection prevents the same pending research candidate from being inserted
twice.

## Deploy With GitHub Pages

1. Upload the contents of `outputs/history-photo-detective/` into the repository root. `index.html` must be at the top level.
2. Commit the files, including `assets/`, `data/`, and `supabase/`.
3. In the repository, open **Settings > Pages**.
4. Under **Build and deployment**, choose **Deploy from a branch**.
5. Select the `main` branch and the `/ (root)` folder.
6. Save and wait for GitHub Pages to publish the site.

No build step is required. The `.nojekyll` file is included so GitHub Pages serves this as a plain static site.

## Google Analytics

The public site uses Google Analytics 4 with Measurement ID `G-4NTPNH9KXJ`.

Analytics is loaded with the standard async `gtag.js` snippet in `index.html`. `admin.html` intentionally does not include analytics.

To verify:

1. Deploy the latest files.
2. Open **Google Analytics > Reports > Realtime**.
3. Visit the public site in a normal browser window.
4. Start a game, submit a test proposal, open About, and finish a game.
5. Confirm these events appear: `start_game`, `submit_photo`, `submit_feedback`, `open_about_page`, `view_results`, and `complete_game`.

If events do not appear immediately, try GA4 **DebugView** or test from a browser without analytics blockers.

## Testing Checklist

1. Open public site.
2. Submit a test image.
3. Confirm it appears in Supabase `submissions`.
4. Open `admin.html`.
5. Log in as owner.
6. See pending submission.
7. Edit title, year, or location if needed.
8. Approve it.
9. Confirm it appears in Supabase `images` with `approved = true`.
10. Return to public game.
11. Confirm approved entry can appear in playable cases.

Security checks:

- Anon user can read approved images.
- Anon user cannot read submissions.
- Anon user cannot approve submissions.
- Anon user cannot insert into images.
- Authenticated owner can read submissions.
- Authenticated owner can approve/reject.
- No service key appears anywhere in the repository.
- No database password appears anywhere in the repository.

## Scoring

Each round is worth 5,000 points:

- 2,500 for location
- 2,500 for time

Location uses the Haversine formula:

```js
locationScore = Math.max(0, Math.round(2500 * Math.exp(-distanceKm / 1500)));
```

Time error is the distance in years from the recorded year. For a stated interval such as 1840–1845 that contains the recorded year, every year inside the interval receives full credit. Outside it the error is measured from the nearer endpoint.

```js
timeScore = Math.max(0, Math.round(2500 * Math.exp(-yearError / 30)));
```

Each optional clue costs 250 points. The deduction applies once per clue, and the minimum case score is zero.

## Design Notes

Chronoscope is meant to feel like historical detective work rather than a school quiz. Strong entries reward visual reasoning: architecture, clothing, roads, signs, terrain, technology, material culture, and the quiet details of daily life.

### Game checks

Run `node tools/check-game.mjs` to exercise the daily rotation, practice, shared challenges, scoring and saved results. No account or packages are needed.
