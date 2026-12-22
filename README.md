# MentorMatch

A mobile app prototype that helps people find a mentor. Fill in a short profile, swipe through candidates and see why each one was suggested. If the interest is mutual, it's a match.

**[Try the demo](https://mentormatch-livid.vercel.app/demo)**: no sign-up, all profiles are fictional. The app is available in English and Russian.

| Feed | Why this candidate | Matches |
|---|---|---|
| ![Candidate feed](docs/screenshots/feed.png) | ![Candidate profile with the reasons for the match](docs/screenshots/reasons.png) | ![List of matches](docs/screenshots/matches.png) |

## About the project

This is a diploma project. The main idea is that a suggestion should be easy to understand, so every candidate profile has a "Why this candidate" block that lists the reasons.

Matching works in two modes, and the user can switch between them in the feed:

- **Classic** compares industry, skills, goal, level and meeting format.
- **AI** compares meaning: what one person is looking for and what the other can help with.

## What you can do in the app

- Fill in a three-step profile. The draft is saved, and errors scroll into view
- Swipe through candidates or use the buttons, and filter them by format and duration
- Open a candidate's full profile and see the reasons for the suggestion
- Get a match when the interest is mutual, and find it in the list of matches
- Edit your profile, switch the language (English or Russian) or the dark theme, delete your account

The demo keeps its data in the browser tab and sends nothing to the database. AI mode is not available in the demo, because it needs the real database.

## Known limitations

- There is no chat: people see each other's profiles after a match and talk elsewhere
- The feed loads up to 30 profiles at a time
- After a profile is edited, its AI data is outdated until a script is run by hand
- A profile without AI data can only use classic matching. The app explains this and offers to switch
- Real users' profiles are shown in the language they were written in
- There are no automated tests
- The database schema is not in this repository yet

## How it works

| Part | Technology |
|---|---|
| Interface | React 19, Vite, Tailwind CSS, Framer Motion |
| Accounts, database, files | Supabase (Auth, PostgreSQL with pgvector, Storage) |
| Account deletion | Supabase Edge Function |
| AI matching | `intfloat/multilingual-e5-small` |
| Hosting | Vercel |

### Classic matching

A weighted score out of 100, calculated in [`src/utils/matching.js`](src/utils/matching.js):

| What is compared | Weight |
|---|---|
| Same industry | 30 |
| Shared skills | 25 |
| Keywords from the user's goal | 20 |
| Difference in level | 15 |
| Compatible format | 10 |

Candidates from the same industry are shown first.

### AI matching

Each profile is turned into two embeddings (lists of numbers that represent meaning): what the person **wants** and what the person **can offer**. A mentee's "wants" is compared with a mentor's "can offer", and the other way round for mentors. The database returns the closest profiles.

[`compute_embeddings.py`](scripts/embeddings/compute_embeddings.py) prepares this data. [`evaluate.py`](scripts/embeddings/evaluate.py) compares the two modes, using a language model to judge how well each pair fits.

### Where to find things

```
src/
├── pages/        screens: login, profile form, feed, matches, settings
├── sections/     larger parts of screens: candidate card, profile sheet, filters
├── layouts/      bottom navigation, demo bar
├── context/      signed-in user, language, theme
├── i18n/         English and Russian texts
├── utils/        database calls, matching, demo data source
├── constants/    options for the forms, fictional demo profiles
└── styles/       CSS
scripts/embeddings/                    data for AI matching and its evaluation
supabase/functions/delete-my-account/  account deletion
```

## Run locally

You need Node.js 20.19 or newer.

```bash
git clone https://github.com/wauxi/mentor-match.git
cd mentor-match
npm install
```

Create a file named `.env.local`:

```env
VITE_SUPABASE_URL=https://example.supabase.co
VITE_SUPABASE_ANON_KEY=demo
```

These placeholder values are enough for the demo. The full app needs your own Supabase project with the tables and functions it calls (see [`src/utils/api.js`](src/utils/api.js)).

```bash
npm run dev
```

Then open `http://localhost:5173/demo`.
