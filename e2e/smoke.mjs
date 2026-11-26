// Browser smoke test: plays both game modes end to end in a real (headless) Chromium,
// with a fake camera so Instant Replay records and saves a clip.
//
//   npm run build:web && npx serve -s dist -l 8081   # in one terminal
//   npm run e2e                                      # in another
//
// BASE_URL picks the server (default http://localhost:8081). PW_CHROMIUM points at a
// Chromium binary if Playwright's own download isn't installed (npx playwright install chromium).

import { chromium } from 'playwright';

const BASE = process.env.BASE_URL ?? 'http://localhost:8081';
const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log(`${ok ? '✓' : '✗'} ${name}${detail ? `: ${detail}` : ''}`);
};

const browser = await chromium.launch({
  executablePath: process.env.PW_CHROMIUM || undefined,
  // A generated test pattern stands in for the camera, and permission is granted without a prompt.
  args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'],
});
const context = await browser.newContext({ viewport: { width: 375, height: 667 }, permissions: ['camera'] });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const body = () => page.innerText('body');
const pause = (ms) => page.waitForTimeout(ms);

try {
  // First launch: the age question and agreement to the Terms.
  await page.goto(BASE);
  await page.getByText("I'm 21+ and I agree").click();
  await page.getByText('🏓  New Game').waitFor();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('pickleparty.settings.v1')));
  check('agreement is recorded with the Terms version', Boolean(saved.termsVersion && saved.termsAcceptedAt));

  // Regular game: film it, save a clip, enter the final score, get a workout.
  await page.getByText('🏓  New Game').click();
  await page.getByText('Skip').click();
  await page.getByText('Regular game').click();
  await page.getByText("Let's Dink 🥒").click();
  await page.getByText('Film it', { exact: true }).click();
  await page.getByText(/Tap to clip/).waitFor();
  await pause(11_000); // let the rolling buffer fill
  await page.getByText(/Tap to clip/).click();
  await page.getByText(/Highlights \(1\)/).waitFor({ timeout: 15_000 });
  const clip = await page.evaluate(async () => {
    const video = [...document.querySelectorAll('video')].find((v) => v.src.startsWith('blob:'));
    const blob = await (await fetch(video.src)).blob();
    return { type: blob.type, bytes: blob.size };
  });
  check('Instant Replay saves a clip from the rolling buffer', clip.bytes > 100_000, `${clip.type}, ${Math.round(clip.bytes / 1024)} KB`);

  await page.getByText('tap if they won').first().click();
  for (let i = 0; i < 7; i++) await page.getByLabel(/plus one/).last().click();
  await page.getByText("✅ That's the final score").click();
  const workout = (await body()).match(/💪 Workout time\n([^\n]*)/)?.[1] ?? '';
  check('a final score gives the losers a workout', /each/.test(workout), workout);

  // Drinking game: King of the Court in 3-point rounds, with rotation, undo and a summary.
  await page.goto(`${BASE}/setup`);
  await page.getByText('Drinking game').click();
  await page.getByPlaceholder(/Add a name/).fill('Ana, Ben, Cal, Dee, Eve, Fay');
  await page.getByText('Add', { exact: true }).click();
  await page.getByText('👥 Doubles').click();
  await page.getByText('Start King of the Court 🍻').click();
  await page.getByRole('button', { name: /2–1/ }).first().click();
  const drinkBreak = (await body()).match(/Drink up![^\n]*/)?.[0] ?? '';
  check('a 2–1 round: losers drink 2, winners 1, and the losers rotate off', /2 sips each\..*1 sip each\. Off: .* On: /.test(drinkBreak), drinkBreak);

  await page.getByText(/^▶ Round 2$/).click();
  await page.getByText(/Undo round 1/).click();
  check('undo takes the round back', /Round 1/.test(await body()));

  await page.getByRole('button', { name: /3–0/ }).last().click();
  const sweep = (await body()).match(/Drink up![^\n]*/)?.[0] ?? '';
  check('a 3–0 sweep costs the losers 4 sips', /4 sips each/.test(sweep), sweep);

  await page.getByText(/^▶ Round 2$/).click();
  await page.getByText('🏁 End the night').click();
  await page.getByText('End it').click();
  await page.getByText(/rules the court/).waitFor();
  check('the night ends with a leaderboard', true);
  await page.getByText('Done', { exact: true }).click();
  await page.getByText('🏓  New Game').waitFor();

  check('no uncaught errors in the page', errors.length === 0, errors.join(' | '));
} catch (e) {
  check('the flow ran to the end', false, e.message.split('\n')[0]);
} finally {
  await browser.close();
}

const failed = results.filter((ok) => !ok).length;
console.log(`\n${results.length - failed} of ${results.length} checks passed`);
process.exit(failed ? 1 : 0);
