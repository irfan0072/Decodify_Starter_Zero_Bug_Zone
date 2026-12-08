import { expect, test, type Page } from '@playwright/test';

/**
 * Browser tests for the finale features: the CORRUPTOR boss, the ECHO ghost,
 * Assist Mode, the Archive and the Daily Run. Each one drives the real game.
 */

type W = { __DECODIFY__?: any; __DECODIFY_STATE__?: any };

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console: ${m.text()}`);
  });
  return errors;
}

async function boot(page: Page, storage: Record<string, unknown> = {}): Promise<void> {
  await page.addInitScript((items) => {
    if (sessionStorage.getItem('__seeded')) return;
    sessionStorage.setItem('__seeded', '1');
    for (const [k, v] of Object.entries(items)) localStorage.setItem(k, JSON.stringify(v));
  }, storage);
  await page.goto('/');
  await page.waitForFunction(() => Boolean((window as W).__DECODIFY__?.isBooted));
  await page.waitForTimeout(700);
}

const scene = (page: Page, key: string) =>
  page.evaluate((k) => (window as W).__DECODIFY__.scene.isActive(k), key);

async function startLevel(page: Page, digit: string, id: string): Promise<void> {
  await page.keyboard.press('Enter');
  await page.waitForTimeout(500);
  await page.keyboard.press('KeyU');
  await page.waitForTimeout(300);
  await page.keyboard.press(digit);
  await page.waitForFunction(
    (levelId) => (window as W).__DECODIFY__.scene.getScene('Game')?.levelDef?.id === levelId,
    id,
  );
  await page.waitForTimeout(600);
}

async function finishLevel(page: Page): Promise<void> {
  await page.evaluate(() => {
    const s = (window as W).__DECODIFY__.scene.getScene('Game');
    s.player.body.reset(s.level.goal.x - 10, s.level.goal.y - 8);
  });
  await page.waitForFunction(() => (window as W).__DECODIFY__.scene.isActive('Result'), null, {
    timeout: 6000,
  });
}

test('the CORRUPTOR fight: telegraphs, hits only when open, unlocks the exit', async ({ page }) => {
  test.setTimeout(150_000);
  const errors = collectErrors(page);
  // Invincible so the test is about the boss rules, not about dodging.
  await boot(page, { 'decodify.settings.v1': { invincible: true } });
  await startLevel(page, 'Digit6', '1-6');

  const info = await page.evaluate(() => {
    const s = (window as W).__DECODIFY__.scene.getScene('Game');
    return {
      boss: Boolean(s.boss),
      goalLocked: s.goalLocked,
      lives: (window as W).__DECODIFY_STATE__.lives,
    };
  });
  expect(info).toEqual({ boss: true, goalLocked: true, lives: 3 });

  // The exit refuses while the boss lives.
  await page.evaluate(() => {
    const s = (window as W).__DECODIFY__.scene.getScene('Game');
    s.player.body.reset(s.level.goal.x - 10, s.level.goal.y - 8);
  });
  await page.waitForTimeout(500);
  expect(await scene(page, 'Result')).toBe(false);

  // Touching the closed core does not hurt it.
  const hpBefore = await page.evaluate(() => {
    const s = (window as W).__DECODIFY__.scene.getScene('Game');
    s.player.body.reset(s.boss.x, s.boss.y);
    return s.boss.brain.hp;
  });
  await page.waitForTimeout(300);
  expect(
    await page.evaluate(() => (window as W).__DECODIFY__.scene.getScene('Game').boss.brain.hp),
  ).toBe(hpBefore);

  // Six openings, six hits.
  for (let i = 0; i < 6; i++) {
    await page.waitForFunction(
      () => (window as W).__DECODIFY__.scene.getScene('Game').boss.brain.vulnerable,
      null,
      { timeout: 20_000 },
    );
    await page.waitForTimeout(500); // let it glide down
    await page.evaluate(() => {
      const s = (window as W).__DECODIFY__.scene.getScene('Game');
      s.player.body.reset(s.boss.x, s.boss.y + 10);
    });
    await page.waitForFunction(
      (hp) => (window as W).__DECODIFY__.scene.getScene('Game').boss.brain.hp === hp,
      5 - i,
      { timeout: 3000 },
    );
  }
  await page.waitForFunction(
    () => (window as W).__DECODIFY__.scene.getScene('Game').bossDefeated,
    null,
    {
      timeout: 8000,
    },
  );
  await finishLevel(page);
  const result = await page.evaluate(
    () => (window as W).__DECODIFY__.scene.getScene('Result').result,
  );
  expect(result.outcome).toBe('complete');
  expect(result.assisted).toBe(true);
  expect(result.badges).toContain('kernel-panic');
  expect(result.badges).not.toContain('untouchable'); // skill badge: not with assists
  expect(errors, errors.join('\n')).toEqual([]);
});

test('ECHO: a clear saves a ghost, and the next attempt races it', async ({ page }) => {
  const errors = collectErrors(page);
  await boot(page);
  await startLevel(page, 'Digit1', '1-1');
  await page.waitForTimeout(800);
  await finishLevel(page);
  const result = await page.evaluate(
    () => (window as W).__DECODIFY__.scene.getScene('Result').result,
  );
  expect(result.newEcho).toBe(true);
  const stored = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('decodify.ghosts.v1') ?? '{}'),
  );
  expect(stored['1-1'].levelId).toBe('1-1');

  await page.keyboard.press('KeyR');
  await page.waitForFunction(() => (window as W).__DECODIFY__.scene.isActive('Game'), null, {
    timeout: 4000,
  });
  await page.waitForTimeout(600);
  const racing = await page.evaluate(() =>
    Boolean((window as W).__DECODIFY__.scene.getScene('Game').playback),
  );
  expect(racing).toBe(true);
  expect(errors, errors.join('\n')).toEqual([]);
});

test('Assist Mode slows the game and is shown on the HUD', async ({ page }) => {
  const errors = collectErrors(page);
  await boot(page, { 'decodify.settings.v1': { speed: 0.6 } });
  await startLevel(page, 'Digit1', '1-1');
  // Compare the level clock with the game loop's own clock (headless frame
  // rates vary, so a wall-clock check would be flaky).
  const ratio = await page.evaluate(async () => {
    const game = (window as W).__DECODIFY__;
    const state = (window as W).__DECODIFY_STATE__;
    let loop = 0;
    const before = state.levelTimeMs;
    const onStep = (_t: number, delta: number) => {
      loop += Math.min(delta, 250);
    };
    game.events.on('step', onStep);
    await new Promise((r) => setTimeout(r, 1200));
    game.events.off('step', onStep);
    return (state.levelTimeMs - before) / loop;
  });
  expect(ratio).toBeGreaterThan(0.5);
  expect(ratio).toBeLessThan(0.7);
  const hudText = await page.evaluate(() =>
    (window as W).__DECODIFY__.scene
      .getScene('Hud')
      .children.list.filter((c: any) => typeof c.text === 'string')
      .map((c: any) => c.text)
      .join('|'),
  );
  expect(hudText).toContain('ASSIST');
  expect(errors, errors.join('\n')).toEqual([]);
});

test('settings open from pause and resume it; the archive opens from level select', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await boot(page);
  await startLevel(page, 'Digit1', '1-1');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  await page.keyboard.press('KeyO');
  await page.waitForTimeout(300);
  expect(await scene(page, 'Settings')).toBe(true);
  // Settings must draw above the pause menu that opened it.
  const order = await page.evaluate(() => {
    const keys = (window as W).__DECODIFY__.scene.scenes.map((s: any) => s.scene.key);
    return { settings: keys.indexOf('Settings'), pause: keys.indexOf('Pause') };
  });
  expect(order.settings).toBeGreaterThan(order.pause);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown'); // screen shake
  await page.keyboard.press('Enter');
  const shake = await page.evaluate(
    () => JSON.parse(localStorage.getItem('decodify.settings.v1') ?? '{}').screenShake,
  );
  expect(shake).toBe(false);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  expect(await scene(page, 'Settings')).toBe(false);
  expect(await scene(page, 'Pause')).toBe(true);
  await page.keyboard.press('KeyQ');
  await page.waitForTimeout(800);
  await page.keyboard.press('KeyB');
  await page.waitForTimeout(300);
  expect(await scene(page, 'Archive')).toBe(true);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter'); // locked skin: refused
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  expect(await scene(page, 'LevelSelect')).toBe(true);
  expect(errors, errors.join('\n')).toEqual([]);
});

test('Daily Run: clearing today’s room records a time and starts a streak', async ({ page }) => {
  const errors = collectErrors(page);
  await boot(page);
  await startLevel(page, 'Digit7', 'G-1');
  await finishLevel(page);
  const result = await page.evaluate(
    () => (window as W).__DECODIFY__.scene.getScene('Result').result,
  );
  expect(result.dailyPlace).toBe(1);
  expect(result.badges).toContain('glitch-walker');
  const profile = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('decodify.profile.v1') ?? '{}'),
  );
  expect(profile.daily.streak).toBe(1);
  expect(profile.daily.board).toHaveLength(1);
  expect(errors, errors.join('\n')).toEqual([]);
});

test('U unlocks every sector, and a second U locks the unplayed ones again', async ({ page }) => {
  const errors = collectErrors(page);
  await boot(page);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(500);
  const unlocked = () =>
    page.evaluate(() => JSON.parse(localStorage.getItem('decodify.save.v1') ?? '{}').unlocked ?? ['1-1']);
  await page.keyboard.press('KeyU');
  await page.waitForTimeout(300);
  expect((await unlocked()).length).toBeGreaterThanOrEqual(6);
  await page.keyboard.press('KeyU');
  await page.waitForTimeout(300);
  expect(await unlocked()).toEqual(['1-1']);
  // A locked card must not start.
  await page.keyboard.press('Digit3');
  await page.waitForTimeout(500);
  expect(await scene(page, 'Game')).toBe(false);
  expect(errors).toEqual([]);
});
