# Field notes: what real use changed

PickleParty was tested the only way that counts for a courtside app: at real games, on a real
iPhone, by people who wanted to play pickleball and not operate software. Almost every major
decision in the codebase traces back to something that went wrong there. This is that log.

Each entry is: what was observed, what it meant, and what changed.

## 1. Nobody wants to tap a phone every point

**Observed.** The first version was a rally-by-rally scorekeeper: tap the team that won each
rally, and the app tracked the score, the server and the side, called the score out loud, and
triggered party prompts on streaks, ties and game points. It had undo, a sideways TV layout
for AirPlay, and Bluetooth clicker support. My note after testing it at a real game: tracking
a regular match this way "was a lot. It doesn't make sense to input the score until the game
is complete. Doing it live is too clunky and slow if not automated."

**Meant.** The feature was well built and wrong. Any design that needs attention during play
competes with the sport itself, and loses.

**Changed.** The live scorer was deleted, along with everything that depended on it (score
calls, moment buttons, the TV layout, clicker scoring, a "Party Rules" mode shipped the day
before). Two flows replaced it, both built around natural pauses:

- **Regular game:** play it out, enter the final score once, and the losers get a workout
  scaled to the margin ([`src/game/workout.ts`](../src/game/workout.ts)).
- **Drinking game:** King of the Court in 3-point rounds. One tap enters each round
  ([`src/game/rounds.ts`](../src/game/rounds.ts)).

Deleting working features because the field said so was the most useful change in the
project.

## 2. Drinks are on the bench, not on the court

**Observed.** Prompts said "take 2 sips" mid-game. Drinks sit on the bench or the fence, so
people either skipped the drink or stopped play to walk off.

**Meant.** The rules assumed a living-room drinking game. A court has geography.

**Changed.** Drinking moved to the breaks. In the current game, everyone drinks once per
round, at the changeover, a sip for every point their side lost. The same break is when the
losing pair rotates off and the next two come on, so the walk to the bench is already
happening.

## 3. "Why does it need four players?"

**Observed.** The first King of the Court build required four players (doubles). The first
reaction to it: two people should be able to play.

**Changed.** The engine's court went from "two pairs" to "two sides of one or two players".
Singles works head to head with 2, and rotates the loser off with 3 or more; doubles still
handles 4 (partners switch), 5 (one loser sits) and 6+ (losers rotate off). All of it is
covered by unit tests ([`src/game/__tests__/rounds.test.ts`](../src/game/__tests__/rounds.test.ts)).

## 4. The feature that worked: Instant Replay

**Observed.** The camera feature (keep the last 20–30 seconds, tap to save a clip) was the one
thing that worked great at the court from the first try. But the button to start it was a
small icon in a header, easy to miss.

**Changed.** Filming is offered where people decide: a choice at game setup (remembered, so
the camera starts with the next game), and a prominent card on the game screens. The preview
became a large tap target, since during a game there is nothing else to look at.

## 5. Rotating the phone turned the camera black

**Observed.** On iPhone, rotating the phone mid-recording left a black preview.

**Meant.** Safari can stop a camera's video element when it's hidden or tiny, and rotation
reconfigures the camera. The video was parked in a hidden 1-pixel holder.

**Changed.** The camera video now sits in the visible preview, under the canvas that's
recorded. A watchdog resumes it if it pauses and restarts the camera if frames stop for 2.5
seconds or the track ends. Because clips are recorded from the canvas, not the camera, a
camera restart doesn't interrupt a recording. Only new frames from a live camera are drawn, so
recovery never records black ([`src/replay/recorder.ts`](../src/replay/recorder.ts)).

A follow-up report ("the video stays portrait when I flip the phone") led to the recording
changing shape with the phone: when the camera's picture stays turned for 600 ms, the canvas
is resized and fresh recordings start in the new shape.

## 6. The announcer went silent, twice

**Observed.** On iPhone, the spoken announcer stopped while sound effects kept playing.

**First cause.** Starting the camera interrupted a line mid-sentence, and Safari never
reported that the line ended. The app's own "still speaking" flag stuck, so every later line
was a cancel followed immediately by a speak, and Safari drops speech that starts right after
a cancel. One interruption muted the whole session. A simulated speech engine with those
quirks reproduced it (0 of 6 lines spoken) and confirmed the fix (6 of 6): ask the browser
whether it's speaking instead of trusting a flag, wait a beat after any cancel, resume a
paused engine, and retry a line that never starts.

**Second cause (likely).** Safari mutes speech synthesis when the ringer switch is on silent,
but not playing media, which matches "effects but no voice". A silent audio loop now keeps
the page in the playing-media state. This one is a best explanation, shipped as a fix and
awaiting confirmation on the device.

Both are in [`src/audio/announcer.ts`](../src/audio/announcer.ts).

## 7. Legal exposure is a product requirement

**Observed.** A drinking game with dares raises an obvious question: what if someone gets
hurt?

**Changed.** Full Terms (assumption of risk, liability cap, indemnity), and a clickwrap
agreement on first launch that records which Terms version was accepted and when, and asks
again when the Terms change. The drinking game is only offered to players who confirm they
are 21+, and the regular game never mentions alcohol.

## 8. The honest conclusion

After the redesigns, the question that mattered was no longer "is this well built?" but
"would anyone open a phone at the court for this?" The competitive research said the party
layer is a novelty (people mostly want to play a real match), and that the one feature with
weekly pull, highlights, already has funded competitors.

So the current state is deliberate: the app is live, free, and kept simple. The next step
isn't more features. It's a cheap demand test for the one differentiated idea (announcer
commentary on real match clips) before any more building.

Knowing when to stop building is part of the job.
