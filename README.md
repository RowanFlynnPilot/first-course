# First Course — bring-up and definition of done

A cooking app that teaches a beginner one skill at a time, toward cooking the
things they currently order. Built so far:

- **Phase 1, the foundation.** Sign-in, a pixel-sprite chef who earns XP and
  climbs the kitchen ladder, the menu (31 recipes, 28 skills), recipe pages
  with cook-vs-order cost and a wine pairing, cook mode with timers, logging
  a cook, and the unlock rules.
- **Phase 2, the shop and the kit.** This week's plan, a grocery list in
  whole packages and store order, checking it off, correcting prices, the
  pantry, the kit of equipment each course needs, a spice guide, and
  changing or deleting a cook.
- **Phase 3, cook mode hardened and leveling.** Timers that survive a reload
  and chime when you come back, installing to the home screen, the
  promotion moment, the idle chef, the cooking streak, and 31 badges.
- **The character creator.** Hairstyle, facial hair, glasses and more
  colors, and 8 extras (tools in hand, clogs, a towel, a patch) earned by
  cooking each kind of dish and worn over the rank's outfit.
- **Recipes.** All 31 are written: four courses and the seven dishes of the
  usual.
- **A real week.** Planning ahead of what is open, checks that work in a
  store with no signal (the kit's too), Done shopping that marks bought only
  what was, when to cook bought meat by and "I froze it", what is ready
  tonight, leftovers and how to reheat them, stir reminders, and a cook the
  phone interrupted coming back, timers and all.
- **Round 11 (October 31, 2026).** Teaching after the cook (what Nailed it
  looks like, what went wrong and its fix on the next cook, welcome back),
  the shelf, the usual's dishes on their plates, the timer plate, the
  plated after-cook notice, the line-up, a navy night theme, opening with
  no signal (an app-shell service worker and the kitchen kept on the
  phone), cook mode read aloud, and the iPhone's own timer.

Read `CLAUDE.md` for the brief, the locked decisions and how everything works
before changing anything.

## Prerequisites

- Node 24, or 22.22 or later except 25: React Router needs 22.22, Vitest 5
  supports ^22.12, ^24 and >=26, and `npm run icons` runs a `.ts` file
  directly. CI runs 24.
- A Supabase project (free tier). The Supabase CLI runs through `npx supabase`;
  a global npm install of it is not supported.
- For the e2e suite, Playwright's Chromium, once: `npx playwright install chromium`
  from `app/`.

## Bring-up (PowerShell)

**1. Link Supabase**

```powershell
cd C:\Users\rpfly\Projects\first-course; npx supabase link --project-ref <your-project-ref>
```

`supabase/config.toml` is already in the repo.

**2. Database**

```powershell
npx supabase db push --remote
```

Applies twelve migrations, each with explicit grants and row-level security so
a cook touches only their own rows:

- `00001_phase1_foundation.sql`: the cook log
- `00002_chef.sql`: one named chef per account
- `00003_chef_look.sql`: the chef's skin tone and hair color, and editing the chef
- `00004_shop_kit_and_cook_edits.sql`: the plan, pantry, grocery checks,
  price corrections and kit; `finish_shopping()`; changing and deleting a cook
- `00005_chef_creator.sql`: hairstyle, facial hair, glasses, more skin and
  hair colors, and the extras the chef wears
- `00006_keep_the_plan.sql`: Done shopping marks the plan shopped instead of
  clearing it, and saving a cook takes its recipe off the plan
- `00007_shop_what_you_saw.sql`: Done shopping changes only the recipes and
  checks the device showed, so another device's additions are left alone
- `00008_grants_and_limits.sql`: takes back the everything-to-everyone grants
  a project made with the dashboard's defaults has, grants exactly what the
  app uses, and limits notes, ids, prices and dates
- `00009_shopped_on.sql`: the day the groceries were bought;
  `finish_shopping` takes it as a fourth argument
- `00010_kit_at_the_register.sql`: Done shopping puts the kit checked off in
  the store into the kit, a new function is callable only by those granted
  it, and the unused `grocery_checks` table is shut
- `00011_what_went_wrong.sql`: what went wrong on a cook (`troubles`), and
  changing it
- `00012_order_prices.sql`: what a dish costs to order, where the cook
  corrected it

If earlier migrations are already pushed, the same command applies only the
new ones. `npx supabase db push --remote --dry-run` shows which first. From
version 3 the CLI works on a local database unless told `--remote`.

**3. Auth settings**

"Confirm email" is **on** for the live project (since October 4, 2026), and
its Site URL is the Pages URL, so a new account gets a link that lands on the
app. "Create account" then says to check your email. For a brand-new
project, set both in Dashboard → Authentication.

Never run `npx supabase config push` with the repo's `supabase/config.toml`:
it holds local-development values (a `127.0.0.1` site URL, confirmation off,
MFA off) and would push them all to the live project. To change one live
setting from the CLI, push a throwaway `config.toml` that declares only that
setting (undeclared settings are left alone), after previewing it with
`npx supabase config diff --workdir <folder> --project-ref <ref>`.

**4. Frontend env**

```powershell
cd app; copy .env.example .env
```

Fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` from Dashboard →
Project Settings → API Keys. Use the publishable key (`sb_publishable_...`)
as the anon key value.

**5. Run it**

```powershell
npm install; npm run dev
```

On the phone: `npm run dev -- --host` and open the LAN URL. Everything works
there except keeping the screen awake, which browsers only allow over HTTPS.
Cook mode says so on screen. It works on the deployed site.

**6. Check it**

```powershell
npm test; npm run lint; npm run build; npm run e2e
npm run screens
```

`npm run screens` saves every screen at 390x844 to `app/screens/` for a look.

## Definition of done

### Every push, automatically

The deploy workflow runs these, and nothing deploys unless all pass:

- [x] `npm test`: 254 unit tests. The curriculum's graph rules, raw-meat
      safety, burners turned off, the stove fan, knives to the dish rack,
      step length, the serial comma and names without commas, cans and rice
      and beginner times, every recipe's Nailed it cues and troubles, XP and
      levels, costs and corrected prices, the grocery list and the cart, the
      kit, timers, the streak, the badges, the kitchen kept on the phone,
      the service worker's routes, words read aloud, and errors in plain
      words.
- [x] `npx tsc -b`, the type check.
- [x] `npm run lint`, where a warning fails like an error.
- [x] `npm run build`.
- [x] `npm run e2e`: 304 tests that drive the built app at phone size against
      a fake Supabase that enforces the real grants. They cover:
  - signing in and up, a password reset, an expired or forged email link, a
    link that asks before it signs in, creating
    and changing the chef, the character
    creator, and earning and wearing extras
  - cooking and logging, the after-cook notice and what unlocks, and Back
    after logging
  - every step of every recipe, its words, Why and timer, one test per recipe
  - timers across steps, reloads and leaving
  - the plan, the grocery list, sharing it, prices, Done shopping, the
    pantry, the kit and the spice guide
  - a save retried after its answer was lost, catching up after time away,
    no signal at all (a read that gives up once, after 15 seconds; a
    sign-in that cannot be renewed; an email link that lands in a dead
    spot), and no screen running off the side at 200% zoom or 200% text
  - a weeknight: what is ready tonight, a cook the phone interrupted (a
    main and its side at once), stirring, bought meat (frozen, thawing,
    past its days) and leftovers
  - the cart: dated by the day it was checked off, what stays in it after a
    cook, and clearing it
  - 3rem tap targets on every control, and focus and announcements for a
    screen reader
  - each screen's title, where focus lands, where the menu was scrolled,
    and that nothing loads from another site
  - changing and deleting a cook
  - promotions, the usual's moments, badges, the streak and reduced motion
  - the manifest and icons, and the error screens
  - what went wrong and its fix on the next cook, and welcome back after
    three weeks away
  - the shelf, the usual's dishes on their plates, the timer plate, the
    plated notice, the line-up, and WCAG AA contrast on nine screens and
    the notice by day and by night
  - opening with no signal: the kept kitchen, the kept page, catching up,
    a sign-in past its hour, and sign-out forgetting the kitchen
  - reading aloud, and the iPhone's own timer link and its setup steps

### On a real phone, with the deployed site

These need hardware, a kitchen, or a store:

- [ ] Add to Home Screen (Safari's share sheet, or Chrome's menu). The icon
      is the plate, and it opens at the menu with no browser bar.
- [ ] Cook mode keeps the screen awake.
- [ ] A timer reaching zero rings every 5 seconds until you tap the screen.
      Check it rings with the ring switch off too, loud enough over the
      range hood, and that a podcast pauses while it rings and what happens
      to it after.
- [ ] Start a timer, lock the phone, and unlock after it ends. The chime
      plays when you look again, and the step says "Time is up".
- [ ] Start a timer and leave Safari for a while, long enough that it may
      reload the page. Come back: the timer is still counting. If it asks,
      tap once so it can ring.
- [ ] From the installed app, start a cook and a timer, then swipe the app
      away. Reopen it: the menu offers "Back to step …" and says when the
      timer ends, and back in cook mode it is still counting. Do it with a
      main and a side at once (the oven fries and a burger): each comes
      back with its own timer.
- [ ] A simmer with a timer (the marinara's sauce) beeps softly and says
      "stir it now" every 5 minutes, even on a later step, without pausing a
      podcast; "Stirred" clears it.
- [ ] Open the installed app once with signal, then turn on airplane mode,
      close the app from the app switcher and reopen it: it opens on your
      kitchen and says "Your kitchen as of …". Check the list off, then
      turn signal back on: it catches up by itself.
- [ ] Do the same more than an hour after you last used it: it opens your
      kitchen and says the sign-in needs signal to renew, never "Sign in",
      and catches up once signal is back.
- [ ] Turn on "Read steps and timers aloud" in cook mode, in the installed
      app: each Next step is read out, and a timer's words come after its
      beeps. Check it with the silent switch on, and what a podcast does.
- [ ] On an iPhone, build the Shortcut from "First time? Set up the iPhone's timer" under a long
      timer, then tap "Also start the iPhone's timer": Shortcuts asks to
      open, the Clock timer matches (900 taken as seconds), and the small
      arrow brings you back. Lock the phone: the Clock timer rings. Note
      whether each tap adds another Clock timer.
- [ ] With the phone's dark mode on, the app is navy enamel, the plates
      and the pixel art stand on white, and the status bar matches.
- [ ] Turn the phone on its side in cook mode: the installed app turns too.
- [ ] The sprite and the badges are square and crisp, not blurry.
- [ ] The idle bob, the level-up hop and the promotion moment feel right,
      not busy. With Reduce Motion on, all of it is still.
- [ ] In a store: check the list off with one thumb, the kit aisle too,
      with signal or without, and correct a price with the number keypad.
- [ ] Done shopping keeps the plan, marked "Groceries bought", until each
      recipe is cooked. It puts the checked-off staples in the pantry, and next
      week's list leaves them off. A recipe with something left unchecked
      stays on the list. Tapped a day late, it still dates the meat by the
      day you checked it off.
- [ ] Freeze the chicken after a shop and tap "I froze it"; the night before,
      move it to the fridge and tap "Moved it to the fridge". The next day
      the card leads with Start cooking.
- [ ] Sign out and sign back in: everything is still there.
- [ ] "Share the list" opens the share sheet, and the list lands in Notes.
- [ ] "Forgot your password?" sends an email whose link opens the app at
      "Set a new password", and the new password signs in.
- [ ] Actually cook: the chopped salad first, and later the seared chicken
      thighs, your first raw meat, with the thermometer.

## Publishing to GitHub

Already done for this repo; kept for a fresh project. The order matters:
Pages must exist before the workflow's first run.

```powershell
cd C:\Users\rpfly\Projects\first-course; git init -b main; git add .; git commit -m "Phase 1 foundation"
gh repo create RowanFlynnPilot/first-course --public --source . --remote origin
gh api repos/RowanFlynnPilot/first-course/pages -X POST -f build_type=workflow
gh variable set VITE_SUPABASE_URL --body "https://<ref>.supabase.co"; gh variable set VITE_SUPABASE_ANON_KEY --body "<publishable key>"
git push -u origin main; gh run watch
```

`.github/workflows/deploy.yml` lints, type checks, tests, runs the e2e suite (against its
own build, pointed at the fake Supabase) and builds `app/` with those repo
variables, then deploys `app/dist`. If a variable is missing the first step
fails and names it. A failed e2e run keeps its Playwright traces as an
artifact. The publishable key is public by design; row-level security is the
boundary, which is why plain repo variables are fine.

Live at `https://rowanflynnpilot.github.io/first-course/`.

Email confirmation is on and the Site URL is the Pages URL. Until going
public, turn "Allow new users to sign up" off in the Supabase dashboard (see
"Security: open items" in CLAUDE.md): sign-ups are open, and nothing limits rows per
account.
