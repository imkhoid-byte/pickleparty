<p align="center">
  <img src="docs/banner.png" alt="PickleParty: four screens of the app" width="100%">
</p>

<p align="center">
  <a href="https://picklepartyapp.netlify.app"><b>▶ Live demo</b></a> ·
  <a href="docs/field-notes.md">Field notes</a> ·
  <a href="docs/architecture.md">Architecture</a> ·
  <a href="docs/business.md">Business &amp; shipping</a>
</p>

<p align="center">
  <a href="https://github.com/imkhoid-byte/pickleparty/actions/workflows/ci.yml"><img src="https://github.com/imkhoid-byte/pickleparty/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <img src="https://img.shields.io/badge/Expo-SDK%2057-000020?logo=expo" alt="Expo SDK 57">
  <img src="https://img.shields.io/badge/React%20Native-0.86-61DAFB?logo=react" alt="React Native 0.86">
  <img src="https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white" alt="TypeScript">
</p>

# PickleParty

<img src="docs/demo.gif" alt="A drinking game round: enter the result, drink break, sweep, leaderboard" width="250" align="right">

**A pickleball party game that stays out of the way of the pickleball.** One phone on the
bench runs the night: who's on court, what the losers owe, and the highlight clips.

- **Regular game.** Play it out, enter the final score once, and the losers get a workout
  sized to the loss.
- **Drinking game (21+).** King of the Court in 3-point rounds. One tap per round; the app
  calls the drinks and rotates the losers off.
- **Instant Replay.** The phone films the court and always keeps the last 20–30 seconds. Tap
  after a great point to save it as a clip, with the teams and a watermark already on it.
- **An announcer with a personality** reads everything out loud, so nobody has to look at the
  screen.

It is live at **[picklepartyapp.netlify.app](https://picklepartyapp.netlify.app)**, built
with Expo, so the same code targets iOS, Android and the web.

<br clear="right">

## Built by testing it at real games

The first version was a rally-by-rally scorekeeper, and it was well built: undo, score
calls, a TV layout, Bluetooth clicker support. Then it met a real court. Nobody wants to tap
a phone every point. **So I deleted it** and rebuilt the app around the moments people are
already at the bench.

| What happened at the court | What changed |
| --- | --- |
| Tapping every rally was "too clunky and slow" | Removed the live scorer. Regular games take one final score; the drinking game takes one tap per 3-point round |
| Prompts said "take 2 sips" while the drinks were on the bench | Drinking moved to the break between rounds, when the losers are walking off anyway |
| "Why does it need 4 players?" | Rotation engine generalized from pairs to sides: singles with 2+, doubles with 4+ |
| Instant Replay worked great, but people missed the button | Filming is offered at setup and on the game screen, and remembered for next time |
| Rotating the iPhone turned the camera black | Camera watchdog that restarts the stream without interrupting the recording |
| The announcer went silent mid-session on iPhone | Rebuilt speech handling around three Safari quirks ([details](docs/architecture.md#the-announcer-surviving-safari)) |

The full log, including the features that were cut and why, is in
**[docs/field-notes.md](docs/field-notes.md)**.

## Engineering highlights

**A rolling video buffer, in a browser** · [`src/replay/recorder.ts`](src/replay/recorder.ts)
Browsers can't hand you "the last 30 seconds" of a recording, and a video can't be cut from
the middle without re-encoding. So overlapping `MediaRecorder`s start every 10 seconds, each
running for 32, and saving a clip means stopping the oldest. Frames are drawn to a canvas
with the overlay and the canvas is what's recorded, so clips are branded with no video
editing, and the camera can be restarted mid-clip when Safari kills it.

**Speech that survives iPhone Safari** · [`src/audio/announcer.ts`](src/audio/announcer.ts)
An interrupted line never reports that it ended; a line spoken right after a cancel is
silently dropped; and speech is muted by the silent switch while media isn't. Each of those
silenced the announcer in the field. The fix asks the engine for the truth instead of
tracking it, spaces out cancels, retries lines that never start, and keeps a silent audio
loop running.

**Game rules as pure functions** · [`src/game/`](src/game)
The rotation engine, the workout scaling, the card decks and the entitlement rules take
randomness and time as parameters and touch no React or storage. That makes rules like "with
five players, the loser who has played more sits out" a one-line test. A drinking session is
plain data saved after every round, so a page reload loses nothing and undo is a restore.

**Motion that stays smooth** · [`src/ui/motion.tsx`](src/ui/motion.tsx)
A handful of small primitives that animate only transform and opacity (on the native driver in the
app), all skipped under the system Reduce Motion setting. Measured at 60 fps in Chromium with
the CPU throttled 4×.

## Architecture

```mermaid
flowchart LR
  UI["Screens<br/>Expo Router"] --> Engines["Pure game engines<br/>rounds · workout · cards · crew"]
  UI --> Replay["Instant Replay<br/>camera → canvas → rolling recorders"]
  UI --> Audio["Announcer<br/>speech + sound"]
  UI --> State["App state<br/>settings · history · session"]
  State --> Storage[("AsyncStorage")]
  State --> Pay["RevenueCat<br/>entitlements"]
```

More in **[docs/architecture.md](docs/architecture.md)**.

## Testing

| | What | Run |
| --- | --- | --- |
| Unit | 87 tests over the engines, entitlements, decks and announcer text | `npm test` |
| Browser | Both game modes end to end in headless Chromium, with a fake camera recording a real clip | `npm run e2e` |
| Static | Strict TypeScript, ESLint with the React Compiler rules | `npm run typecheck && npm run lint` |

CI runs typecheck, lint and the unit tests on every push.

## Run it

```bash
npm install
npm run web          # in a browser
npm start            # or scan the QR code with Expo Go
```

For the browser test:

```bash
npx playwright install chromium        # once
npm run build:web && npx serve -s dist -l 8081 &
npm run e2e
```

## Project layout

```
src/app/            routes (Expo Router, one file each)
src/screens/        screen UI
src/game/           pure engines: rounds, workout, cards, crew stats, round robin  (tested)
src/replay/         Instant Replay: recorder, preview, clip sharing
src/audio/          announcer: speech, sound effects, character voices
src/ui/             design system: tokens, components, motion
src/monetization/   entitlements: trial, Pro, free limits  (tested)
e2e/                browser smoke test
docs/               field notes, architecture, business
```

## How this was built

I built PickleParty by directing an AI coding agent ([Claude Code](https://claude.com/claude-code)).
I owned the product: what to build, what to cut, the testing at real games, and every
decision in the field notes. The agent wrote the code, ran the tests, drove the app in a
headless browser to verify its own work, and deployed on my approval. The commit history
shows that loop, with the agent credited as co-author.

I think that's the interesting part of this repo. The skill it demonstrates is not typing
React Native. It's taking a vague goal to a deployed product, putting it in front of real
users quickly, and changing direction on evidence.

## Status

Live and free. After the redesigns, the honest read is that a party layer is a novelty for
most players, so the next step is a cheap demand test for one differentiated idea (announcer
commentary on real match clips), not more features. [Why](docs/field-notes.md#8-the-honest-conclusion).
