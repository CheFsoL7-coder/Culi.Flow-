# Culi.Flow

A kitchen shift log that moves with you from job to job. Log what happens once, then build every
report from it.

The app is the same everywhere. Each kitchen is a **profile** with its own stations, shifts,
checklists, numbers and report templates. Starter profiles cover restaurants, contract dining
(senior living, campus, hospital, corporate) and catering.

## What it does

- **Shift log:** waste, 86'd items, low stock, re-prep, equipment, coaching, training, guest feedback, wins and incidents, by tap, one typed line, voice or photo
- **Checklists** with deadlines and must-do items
- **Food safety:** holding temperatures that need a corrective action when out of range, and two-stage cooling
- **Prep** by station, with unfinished work carried forward
- **Handoff:** closing a shift gathers everything still open for the next one
- **Plate standards:** a standard photo per dish, and checks against it
- **Reports:** editable templates filled from the log. Blank sections are flagged and never filled in for you.
- **Add-ons:** cycle menu, test meals, and events with pack lists

## Rules for this codebase

1. A feature belongs in the core only if at least two sectors need it. Anything else is an add-on.
2. No company names, standards, checklists or report wording in the code. A test checks for known names.
3. No real shift data, staff names or backup files in the repository.
4. The app never invents data. There is no sample data, and a missing value says "not recorded".

## Run it

```bash
cd client
npm install
npm run dev        # http://localhost:5173
npm run lint
npm test           # dates, parser, food safety and report rules
npm run build
npm run e2e        # full shifts in a real browser, at phone size
```

The first browser run needs `npx playwright install chromium`.

## Limits to know about

- Data lives in one browser on one device. There is no account or sync, so save backups from Settings.
- History records every change, but someone with access to the device could alter it. It is not tamper-proof.
- Deadlines do not send phone notifications. Use "Add to calendar" on the Checklists screen for alerts.
- The microphone button uses the browser's speech service, which may send audio to the browser's maker.
- Food safety limits default to the FDA Food Code. Local rules and your employer's plan come first.

## Where things are

| Path | What |
|---|---|
| `client/src/types.ts` | The data model. Start here. |
| `client/src/starters/` | Generic starter kitchens |
| `client/src/lib/` | Storage, dates, parser, food safety, reports |
| `client/src/pages/` | One file per screen |

See [ROADMAP.md](ROADMAP.md) for what comes next.

Proprietary. All rights reserved.
