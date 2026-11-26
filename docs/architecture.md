# Architecture

One Expo (React Native) codebase that ships to the web today and to iOS and Android from the
same source. The rule that shapes it: **game rules are pure TypeScript with no React, no
storage and no clock**, so they can be tested exhaustively, and the screens are thin.

```mermaid
flowchart LR
  subgraph UI["Screens (Expo Router, src/app + src/screens)"]
    Home --> Setup
    Setup --> Game["Regular game<br/>final score"]
    Setup --> Rounds["Drinking game<br/>3-point rounds"]
  end

  subgraph Engines["Pure engines (src/game)"]
    workout["workout.ts<br/>margin → reps"]
    rounds["rounds.ts<br/>sips, rotation, reign"]
    cards["cards.ts · spice.ts<br/>decks, penalties by mode"]
    crew["crew.ts · stats.ts<br/>rivalries, streaks"]
  end

  subgraph Device["Device layers"]
    replay["replay/<br/>camera → canvas → clips"]
    audio["audio/<br/>announcer + sound"]
    store["storage.ts<br/>AsyncStorage"]
    pay["purchases.ts<br/>RevenueCat"]
  end

  Game --> workout
  Rounds --> rounds
  Rounds --> cards
  Game --> replay
  Rounds --> replay
  Game --> audio
  Rounds --> audio
  UI --> AppState["AppState.tsx<br/>settings, history, session"]
  AppState --> store
  AppState --> pay
  AppState --> crew
```

## The layers

| Layer | Where | Notes |
| --- | --- | --- |
| Routes | `src/app/` | One file per route (Expo Router). Routes parse parameters and render a screen. |
| Screens | `src/screens/` | Layout and interaction only. They call engines and device layers. |
| Engines | `src/game/` | Pure functions. Randomness and time are parameters, so tests are deterministic. |
| App state | `src/AppState.tsx` | One context: settings, game history, the drinking session in progress, entitlements. Every change is written through to storage. |
| Entitlements | `src/monetization/entitlements.ts` | Who gets what (trial, Pro, free limits) as pure functions of settings and time. |
| Design system | `src/ui/theme.ts`, `components.tsx`, `motion.tsx` | Tokens, shared components, and a small set of transform/opacity animations that switch off under Reduce Motion. |

## Instant Replay: a rolling buffer in the browser

The goal: film continuously, and when something great happens, save the **last** 20–30
seconds. Browsers have no API for "the last N seconds of a recording", and a video file can't
be cut from the middle without re-encoding it.

```mermaid
flowchart LR
  cam["getUserMedia<br/>back camera"] --> video["&lt;video&gt;"]
  video --> canvas["canvas<br/>frame + names + tag + watermark"]
  canvas --> stream["captureStream(30)"]
  stream --> A["recorder A<br/>0s → 32s"]
  stream --> B["recorder B<br/>10s → 42s"]
  stream --> C["recorder C<br/>20s → 52s"]
  A -. "tap: stop the oldest" .-> clip["clip (MP4/WebM)<br/>shared from the phone"]
```

- **Overlapping recorders.** A new `MediaRecorder` starts every 10 seconds and each runs for at
  most 32. At any moment the oldest one still running holds the last 22–32 seconds, so saving a
  clip is "stop the oldest recorder". If the browser can't run another recorder alongside the
  others, the engine notices and stays at the number that works.
- **Record the canvas, not the camera.** Each frame is drawn to a canvas with the team names, a
  tag and a watermark, and the canvas is what's recorded. Two payoffs: every clip is branded
  without any video editing, and the camera can be **restarted mid-recording** (see below)
  without breaking the clip.
- **Self-healing camera.** Safari can pause or end a camera stream when the phone rotates or
  the app is backgrounded. A watchdog resumes a paused video, and restarts the camera if no new
  frame arrives for 2.5 seconds. Only new frames from a live track are drawn, so a recovery
  shows the last good frame, never black.
- **Follows the phone.** If the camera's picture stays turned for 600 ms, the canvas is resized
  and fresh recorders start in the new shape (a recording can't change shape partway).
- **H.264 first.** The recorder asks for H.264 MP4 before WebM, because that's what Photos,
  TikTok and Instagram take without converting.

Everything is in [`src/replay/recorder.ts`](../src/replay/recorder.ts). Clips never leave the
phone unless the player shares them.

## The announcer: surviving Safari

Speech goes through `expo-speech`, which on the web is `speechSynthesis`. iPhone Safari has
three behaviors that each silenced the announcer at some point:

1. A line cut off by an interruption (the camera starting, a call) never fires its "ended"
   event, so any app-side "still speaking" flag goes stale.
2. A line started right after `cancel()` is silently dropped.
3. Speech is muted when the ringer switch is on silent; playing media is not.

The fixes, in [`src/audio/announcer.ts`](../src/audio/announcer.ts): ask the engine whether
it's speaking instead of tracking it; only cancel when there's something to cancel, and wait a
beat after; resume a paused engine before every line and when the app returns; retry a line
that hasn't started in 2.5 seconds; and keep a silent audio loop playing so the page counts as
playing media.

## The drinking game engine

[`src/game/rounds.ts`](../src/game/rounds.ts) is a small state machine: a session has two
sides on court, a queue, and a reign count.

- `recordRound(session, [kings, challengers])` returns the next session and a result: who
  drinks what, who rotates off, who comes on.
- Rotation depends on how many are waiting: 2+ (the losing pair goes to the back, the next two
  come on), 1 (the loser who has played more sits), 0 (partners cycle so everyone partners
  everyone, or in singles the same two play on).
- Winners stay at most 3 rounds when someone is waiting, so a strong pair can't hold the court
  all night.
- The session is plain data, saved after every round, so a page reload (which iPhone Safari
  does often) loses nothing, and undo is "restore the previous session".

## Testing

- **Unit tests (Jest, 87):** the engines, entitlements, card decks (including a check that the
  no-alcohol mode never mentions alcohol) and announcer text.
- **Browser smoke test (Playwright):** [`e2e/smoke.mjs`](../e2e/smoke.mjs) plays both game
  modes in headless Chromium with a fake camera, and checks that Instant Replay produces a
  real video clip.
- **CI:** typecheck, lint and unit tests on every push
  ([`.github/workflows/ci.yml`](../.github/workflows/ci.yml)).
