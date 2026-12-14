# Avesta MoneyCoach 1.0.1

One offline desktop app with six money tools:

| Tool | What it does |
|---|---|
| Debt Destroyer | Compares snowball, avalanche and hybrid payoff, month by month. Converts flat-rate loans to their effective rate. Includes a tracking table you can tick off and export to CSV. |
| Spending Leak Detector | Reads a pasted list or an imported CSV statement (including debit/credit column formats). Finds duplicate subscriptions, fees, airtime top-ups, small repeat buys, delivery and impulse spending, then builds a 30-day plan. |
| Savings Autopilot | Works out the savings rate and splits it across goals by weight. Gives the date each goal is reached, which account type to use, hands-off rules and how to raise the rate over time. |
| Income Stream Map | Picks 7 streams that fit your money, hours and skills, ranks them by cost, risk and time to first income, and lays out a 12-month rollout. |
| Side Hustle Validator | Fills your list up to 5 ideas, scores each on 6 criteria (you can edit the scores), picks a winner and gives a 30-day plan to your first customer. |
| Salary Negotiation Scripts | Writes raise, counter-offer and "no budget" scripts, each as a meeting and an email version, with objections, ranked backup asks and a walk-away point. |

Everything is calculated offline. The Income, Side Hustle and Salary pages can also send their inputs to Claude for tailored advice, but only if you add an API key in Settings.

Your data is saved as JSON in your user data folder. Settings shows the exact path.

## Install

- **Windows 64-bit**: run `Avesta-MoneyCoach-Setup-1.0.1-x64.exe`. It installs for the current user, so no admin rights are needed, and adds Start-menu and desktop shortcuts. Windows SmartScreen may warn because the installer isn't code-signed; choose "More info → Run anyway".
- **Ubuntu / Debian / Kali**: `sudo apt install ./avesta-moneycoach_1.0.1_amd64.deb`
- **Fedora**: `sudo dnf install ./avesta-moneycoach-1.0.1.x86_64.rpm`

## Releases

`.github/workflows/moneycoach.yml` builds the Windows installer on a Windows machine and the `.deb` and `.rpm` on Ubuntu for every change to this folder. To publish:

1. For a new version, raise `version` in `package.json` first. Each version can be released only once.
2. On GitHub, go to **Actions**, then **MoneyCoach desktop packages**, then **Run workflow**. Tick **Publish a release**.
3. The installers appear on the repository's **Releases** page as `moneycoach-v<version>`, with `SHA256SUMS.txt` and the text from `RELEASE_NOTES.md`.

The installers never go into Git: each is about 100 MB, and GitHub refuses files over 100 MiB.

## Build from source

```bash
npm install
npm test                 # 43 engine tests (node:test)
npm start                # run in development
npm run dist:linux       # .deb + .rpm  (needs rpm and fakeroot)
npm run dist:win         # Windows installer (run on Windows)
# On Linux without Wine: build dist/win-unpacked, then use the NSIS fallback
npx electron-builder --win dir --x64 --publish never
makensis -DVERSION=1.0.1 build/makensis-fallback.nsi
```

On Windows, `npm run dist:win` builds the installer with electron-builder (this is what the workflow does). `build/makensis-fallback.nsi` is a fallback for building the Windows installer on Linux without Wine.

## Layout

- `main.js` — Electron main process (storage, encrypted API key, Claude calls, file dialogs)
- `preload.js` — the only bridge to the UI
- `src/engine/*.js` — pure calculation engines, shared by the tests and the UI
- `src/app.js`, `src/styles.css` — UI in the Avesta Copperbelt palette
- `test/*.test.js` — engine tests

Analysis, not licensed financial advice.
