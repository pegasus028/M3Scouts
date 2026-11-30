# Patrol Project Planner — M3 Girl Guides

Self-study and in-class app for T.Chris's M3 Girl Guides lesson "From Promise to Project" (community service project, Thai Scout and Guide curriculum, M3 Royal Scout badge level: citizenship and service).

Live: https://pegasus028.github.io/M3Scouts/

Tabs: Home · Learn (5-step project cycle: Investigate, Plan, Act, Reflect, Demonstrate) · Word Lab (12 words + matching quiz) · Need Detective (8 scenarios) · Goal Fixer (6 SMART-goal items) · Plan Builder (one-page patrol plan: print / save as PDF / copy for Line, autosaves on the device) · Reflect.

One self-contained `index.html`; all questions are in `const DATA = {...}` near the top of the script. No backend; progress is stored in the browser (localStorage).

## Class game: sign-in and leaderboard (30 Nov 2026)

- Students open https://pegasus028.github.io/M3Scouts/ , choose their name (or "I am new" and type room + nickname, e.g. 3/4 Ploy, once) and press **Join the game**. "Practise on my own" keeps points off the board.
- Teacher console (projector): https://pegasus028.github.io/M3Scouts/leaderboard . It asks for the teacher passcode once per computer (the passcode is kept in the backend's Script Properties, never in this repo; change it in Set-up).
- **Start Round** opens the questions on every student screen (Learn checks, Word Lab quiz, Need Detective, Goal Fixer). Points: first try 10 (+2 on a run of 3 or more), second try 5, wrong twice 0; each question scores once per round. At 0:00 (or **Stop & Show Podium**) screens lock, the round is saved and the podium opens.
- **Winners** tab: every saved round and the all-time rounds-won table. **Set-up**: passcode, remove a misspelt name, clear history.
- **Reset** clears the scores and sends every student back to 0 with fresh questions.
- Backend: `apps-script/Code.gs` in the Apps Script project "Patrol Project Planner backend" (web app, Execute as Me, Anyone); no Sheet, data in Script Properties. The `/exec` URL is in `config.js`.
- Tests: `node tools/test-student.js`, `node tools/test-board.js` (Playwright, against `tools/mock.js`, which runs the real Code.gs with a test-only passcode).
