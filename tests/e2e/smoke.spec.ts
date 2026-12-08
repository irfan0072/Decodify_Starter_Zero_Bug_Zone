import { expect, test, type Page } from '@playwright/test';

/**
 * End-to-end smoke tests.
 *
 * They prove the built game boots, reaches a level, survives input, completes
 * a level, unlocks the next one, and starts it — all without a runtime error.
 *
 *   npx playwright install chromium
 *   npm run test:e2e
 */

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
  });
  return errors;
}

async function activeScenes(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    return (game?.scene.getScenes(true) ?? []).map((scene: any) => scene.scene.key as string);
  });
}

async function bootToTitle(page: Page): Promise<void> {
  await page.goto('/');
  await page.waitForFunction(() => {
    const game = (window as { __DECODIFY__?: { isBooted?: boolean } }).__DECODIFY__;
    return Boolean(game?.isBooted);
  });
  await page.waitForTimeout(700);
  await expect.poll(() => activeScenes(page)).toContain('Title');
}

async function bootToLevel(page: Page): Promise<void> {
  await bootToTitle(page);

  await page.keyboard.press('Enter');
  await page.waitForTimeout(400);
  expect(await activeScenes(page)).toContain('LevelSelect');

  await page.keyboard.press('Enter');
  await page.waitForTimeout(700);

  const scenes = await activeScenes(page);
  expect(scenes).toContain('Game');
  expect(scenes).toContain('Hud');
}

test('boots, starts 1-1, and survives movement input', async ({ page }) => {
  const errors = collectErrors(page);
  await bootToLevel(page);

  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(350);
  await page.keyboard.press('Space');
  await page.waitForTimeout(350);
  await page.keyboard.up('ArrowRight');

  expect(errors, errors.join('\n')).toEqual([]);
});

test('completing 1-1 unlocks 1-2 and Enter starts the next level', async ({ page }) => {
  const errors = collectErrors(page);
  await bootToLevel(page);

  // Move the player onto the goal instead of playing the whole level. This
  // tests the completion -> save -> next-level path without a long input
  // sequence that would be brittle.
  await page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    const scene = game.scene.getScene('Game');
    scene.player.body.reset(scene.level.goal.x, scene.level.goal.y - 30);
  });

  await page.waitForFunction(
    () => (window as { __DECODIFY__?: any }).__DECODIFY__.scene.isActive('Result'),
    null,
    { timeout: 8000 },
  );

  const result = await page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    const scene = game.scene.getScene('Result');
    const save = JSON.parse(localStorage.getItem('decodify.save.v1') ?? 'null');
    return {
      outcome: scene?.result?.outcome ?? null,
      unlocked: save?.unlocked ?? [],
      best: save?.best ?? {},
    };
  });

  expect(result.outcome).toBe('complete');
  expect(result.unlocked).toContain('1-2');
  expect(result.best['1-1']).toBeTruthy();

  await page.keyboard.press('Enter');
  await page.waitForFunction(
    () => {
      const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
      const scene = game.scene.getScene('Game');
      return game.scene.isActive('Game') && scene?.levelDef?.id === '1-2';
    },
    null,
    { timeout: 8000 },
  );

  expect(await activeScenes(page)).toContain('Hud');
  expect(errors, errors.join('\n')).toEqual([]);
});

test('checkpoint respawn, no coin farming, and the left wall holds', async ({ page }) => {
  const errors = collectErrors(page);
  await bootToLevel(page);

  // The left edge of the level is a wall now, not a drop into the void.
  await page.keyboard.down('ArrowLeft');
  await page.waitForTimeout(900);
  await page.keyboard.up('ArrowLeft');
  const edge = await page.evaluate(() => {
    const scene = (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Game');
    return { x: scene.player.x, dead: scene.player.dead };
  });
  expect(edge.dead).toBe(false);
  expect(edge.x).toBeGreaterThanOrEqual(0);

  // Collect a coin, then die without a checkpoint: the coin comes back and
  // the score rolls back, so it can never be farmed.
  const before = await page.evaluate(() => {
    const scene = (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Game');
    const coin = scene.groups.coins.getChildren()[0];
    scene.player.body.reset(coin.x, coin.y);
    return scene.groups.coins.getChildren().length;
  });
  await page.waitForTimeout(250);
  await page.evaluate(() => {
    const scene = (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Game');
    scene.player.body.reset(scene.player.x, scene.level.heightPx + 400);
  });
  await page.waitForTimeout(1500);
  const afterDeath = await page.evaluate(() => {
    const scene = (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Game');
    return { coins: scene.groups.coins.getChildren().length, dead: scene.player.dead };
  });
  expect(afterDeath.dead).toBe(false);
  expect(afterDeath.coins).toBe(before);

  // Touch the relay, die, and respawn at the relay.
  const beacon = await page.evaluate(() => {
    const scene = (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Game');
    const relay = scene.groups.checkpoints.getChildren()[0];
    scene.player.body.reset(relay.spawnX, relay.spawnY);
    return { x: relay.spawnX, y: relay.spawnY };
  });
  await page.waitForTimeout(250);
  await page.evaluate(() => {
    const scene = (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Game');
    scene.player.body.reset(scene.player.x, scene.level.heightPx + 400);
  });
  await page.waitForTimeout(1500);
  const respawned = await page.evaluate(() => {
    const scene = (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Game');
    const relay = scene.groups.checkpoints.getChildren()[0];
    return { x: scene.player.x, lit: relay.lit };
  });
  expect(Math.abs(respawned.x - beacon.x)).toBeLessThan(40);
  expect(respawned.lit).toBe(true);

  expect(errors, errors.join('\n')).toEqual([]);
});

test('pause, restart and quit flow work from the keyboard', async ({ page }) => {
  const errors = collectErrors(page);
  await bootToLevel(page);

  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  expect(await activeScenes(page)).toContain('Pause');

  await page.keyboard.press('KeyR');
  await page.waitForTimeout(600);
  let scenes = await activeScenes(page);
  expect(scenes).toContain('Game');
  expect(scenes).not.toContain('Pause');

  await page.keyboard.press('KeyP');
  await page.waitForTimeout(300);
  await page.keyboard.press('KeyQ');
  await page.waitForTimeout(600);
  scenes = await activeScenes(page);
  expect(scenes).toContain('LevelSelect');
  expect(scenes).not.toContain('Game');

  expect(errors, errors.join('\n')).toEqual([]);
});

test('cipher phase flips on jump, dash moves fast, glyph refills, flips never trap the hero', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await bootToTitle(page);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(500);
  await page.keyboard.press('KeyU');
  await page.waitForTimeout(300);
  await page.keyboard.press('Digit3');
  await page.waitForFunction(
    () =>
      (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Game')?.levelDef?.id ===
      '1-3',
  );
  await page.waitForTimeout(600);

  const game = () =>
    page.evaluate(() => {
      const scene = (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Game');
      return {
        phase: scene.level.cipher.phase,
        x: scene.player.x,
        charges: scene.player.meter.charges,
      };
    });

  expect((await game()).phase).toBe('A');
  await page.keyboard.press('Space');
  await page.waitForTimeout(120);
  expect((await game()).phase).toBe('B');
  await page.waitForTimeout(700);

  const before = (await game()).x;
  await page.keyboard.press('ShiftLeft');
  await page.waitForTimeout(220);
  const after = await game();
  expect(after.x - before).toBeGreaterThan(60);

  // Mid-air with the dash spent: the glyph refills it and goes dim.
  const glyph = await page.evaluate(() => {
    const scene = (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Game');
    const g = scene.groups.glyphs.getChildren()[0];
    scene.player.meter.charges = 0;
    scene.player.body.reset(g.x, g.y);
    return { x: g.x };
  });
  expect(glyph.x).toBeGreaterThan(0);
  await page.waitForTimeout(80);
  const refill = await page.evaluate(() => {
    const scene = (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Game');
    return {
      charges: scene.player.meter.charges,
      ready: scene.groups.glyphs.getChildren()[0].ready,
    };
  });
  expect(refill.charges).toBe(1);
  expect(refill.ready).toBe(false);

  // Safety rule: a block that turns solid around the hero stays a ghost.
  const trapped = await page.evaluate(() => {
    const scene = (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Game');
    const cipher = scene.level.cipher;
    const target = cipher.state.phase === 'A' ? 'B' : 'A';
    const run = cipher.runs.find((r: any) => r.family === target);
    scene.player.body.reset(run.rect.x, run.rect.y);
    scene.flipCipher();
    return { pending: run.pending, enabled: run.body.enable };
  });
  expect(trapped.pending).toBe(true);
  expect(trapped.enabled).toBe(false);

  expect(errors, errors.join('\n')).toEqual([]);
});

async function startLevel(page: Page, digit: string, id: string): Promise<void> {
  await bootToTitle(page);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(500);
  await page.keyboard.press('KeyU');
  await page.waitForTimeout(300);
  await page.keyboard.press(digit);
  await page.waitForFunction(
    (levelId) =>
      (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Game')?.levelDef?.id ===
      levelId,
    id,
  );
  await page.waitForTimeout(500);
}

test('sentry drones telegraph and hit, firewalls burn only when on', async ({ page }) => {
  const errors = collectErrors(page);
  await startLevel(page, 'Digit4', '1-4');

  // Stand still under the first drone: it aims, fires, and the bolt costs a life.
  await page.evaluate(() => {
    const scene = (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Game');
    scene.player.body.reset(16 * 32 + 16, 14 * 32 + 16);
  });
  await page.waitForTimeout(250);
  const aiming = await page.evaluate(() => {
    const scene = (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Game');
    const drone = scene.groups.enemies.getChildren().find((e: any) => e.texture.key === 'drone');
    return drone.brain.state;
  });
  expect(aiming).toBe('aim');
  await page.waitForFunction(() => (window as any).__DECODIFY_STATE__.lives < 3, null, {
    timeout: 4000,
  });

  // Silence the drones so a stray bolt cannot knock the hero out of the beam.
  await page.evaluate(() => {
    const scene = (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Game');
    scene.groups.enemies
      .getChildren()
      .filter((e: any) => e.texture.key === 'drone')
      .forEach((e: any) => e.destroy());
    scene.groups.bolts.clear(true, true);
  });
  await page.waitForTimeout(1600); // let the hurt invulnerability run out

  // A firewall that is off is safe; one that is on kills.
  const safe = await page.evaluate(async () => {
    const scene = (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Game');
    const gate = scene.groups.lasers.getChildren()[0];
    while (gate.mode !== 'off') await new Promise((r) => setTimeout(r, 20));
    scene.player.body.reset(gate.x, gate.y);
    await new Promise((r) => setTimeout(r, 120));
    return { dead: scene.player.dead, mode: gate.mode };
  });
  if (safe.mode === 'off') expect(safe.dead).toBe(false);

  await page.evaluate(async () => {
    const scene = (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Game');
    const gate = scene.groups.lasers.getChildren()[0];
    while (gate.mode !== 'on') await new Promise((r) => setTimeout(r, 20));
    scene.player.body.reset(gate.x, gate.y);
  });
  await page.waitForFunction(() => {
    const log = (window as any).__DECODIFY_STATE__.deathLog;
    return log.some((d: any) => d.cause === 'firewall');
  });

  expect(errors, errors.join('\n')).toEqual([]);
});

test('the corruption wave catches a hero who stands still', async ({ page }) => {
  const errors = collectErrors(page);
  await startLevel(page, 'Digit5', '1-5');

  const early = await page.evaluate(() => {
    const scene = (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Game');
    return { edge: scene.wave.edgeX, x: scene.player.x };
  });
  expect(early.edge).toBeLessThan(early.x);

  await page.waitForFunction(
    () => (window as any).__DECODIFY_STATE__.deathLog.some((d: any) => d.cause === 'wave'),
    null,
    { timeout: 8000 },
  );
  // After the respawn the hero is ahead of the wave again.
  await page.waitForTimeout(1200);
  const after = await page.evaluate(() => {
    const scene = (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Game');
    return { edge: scene.wave.edgeX, x: scene.player.x, dead: scene.player.dead };
  });
  expect(after.dead).toBe(false);
  expect(after.edge).toBeLessThan(after.x);

  expect(errors, errors.join('\n')).toEqual([]);
});

test('a hidden secret packet counts once and shows on the HUD totals', async ({ page }) => {
  const errors = collectErrors(page);
  await startLevel(page, 'Digit1', '1-1');

  const found = await page.evaluate(async () => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    const state = (window as any).__DECODIFY_STATE__;
    const scene = game.scene.getScene('Game');
    const secret = scene.groups.secrets.getChildren()[0];
    const before = state.score;
    scene.player.body.reset(secret.x, secret.y);
    await new Promise((r) => setTimeout(r, 300));
    scene.player.body.reset(secret.x, secret.y);
    await new Promise((r) => setTimeout(r, 300));
    const hud = game.scene.getScene('Hud');
    return { secrets: state.levelSecrets, gained: state.score - before, hud: hud.coinsText.text };
  });
  expect(found.secrets).toBe(1);
  expect(found.gained).toBe(250);
  expect(found.hud).toMatch(/^\d+\/\d+$/);

  expect(errors, errors.join('\n')).toEqual([]);
});

test('ORACLE gives an offline hint after repeated deaths, with no network calls', async ({
  page,
}) => {
  const errors = collectErrors(page);
  const requests: string[] = [];
  page.on('request', (r) => {
    if (!r.url().startsWith('http://localhost')) requests.push(r.url());
    if (r.url().includes('/llm')) requests.push(r.url());
  });
  await startLevel(page, 'Digit1', '1-1');

  const hints: string[] = [];
  await page.exposeFunction('__hint', (t: string) => hints.push(t));
  for (let i = 0; i < 2; i++) {
    await page.evaluate(() => {
      const scene = (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Game');
      // Drop into the pit at x 48-51.
      scene.player.body.reset(49 * 32 + 16, 16 * 32);
    });
    await page.waitForFunction((n) => (window as any).__DECODIFY_STATE__.deaths >= n, i + 1, {
      timeout: 5000,
    });
    await page.waitForTimeout(1300);
  }
  await page.waitForFunction(
    () => {
      const hud = (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Hud');
      return hud?.toast?.text?.includes('ORACLE');
    },
    null,
    { timeout: 4000 },
  );
  const text = await page.evaluate(
    () => (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Hud').toast.text,
  );
  expect(text).toMatch(/ORACLE {2}/); // offline source, no "·AI"
  expect(requests).toEqual([]);
  expect(errors, errors.join('\n')).toEqual([]);
});

test('the Glitch Room is listed, playable, and rerolls with G', async ({ page }) => {
  const errors = collectErrors(page);
  await bootToTitle(page);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(500);
  await page.keyboard.press('KeyU');
  await page.waitForTimeout(300);
  const before = await page.evaluate(() =>
    (window as { __DECODIFY__?: any }).__DECODIFY__.scene
      .getScene('LevelSelect')
      .cards[6].level.map.join(''),
  );
  await page.keyboard.press('KeyG');
  await page.waitForTimeout(400);
  const after = await page.evaluate(() =>
    (window as { __DECODIFY__?: any }).__DECODIFY__.scene
      .getScene('LevelSelect')
      .cards[6].level.map.join(''),
  );
  expect(after).not.toBe(before);

  await page.keyboard.press('Digit7');
  await page.waitForFunction(
    () =>
      (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Game')?.levelDef?.id ===
      'G-1',
  );
  await page.waitForTimeout(600);
  await page.evaluate(() => {
    const scene = (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Game');
    const goal = scene.level.goal;
    scene.player.body.reset(goal.x - 10, goal.y);
  });
  await page.waitForFunction(
    () => (window as { __DECODIFY__?: any }).__DECODIFY__.scene.isActive('Result'),
    null,
    { timeout: 5000 },
  );
  expect(errors, errors.join('\n')).toEqual([]);
});

test('arrow keys and Space work in level select (regression)', async ({ page }) => {
  const errors = collectErrors(page);
  await bootToTitle(page);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(500);
  await page.keyboard.press('KeyU');
  await page.waitForTimeout(300);
  const selected = () =>
    page.evaluate(
      () => (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('LevelSelect').selected,
    );
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  expect(await selected()).toBe(2);
  await page.keyboard.press('ArrowLeft');
  expect(await selected()).toBe(1);
  await page.keyboard.press('ArrowDown'); // nearest card on the next row: G-1
  expect(await selected()).toBe(6);
  await page.keyboard.press('ArrowDown'); // last row: stays
  expect(await selected()).toBe(6);
  await page.keyboard.press('KeyG'); // new Glitch Room keeps the selection
  await page.waitForTimeout(300);
  expect(await selected()).toBe(6);
  await page.keyboard.press('ArrowUp');
  expect(await selected()).toBe(2); // 1-3 sits directly above G-1
  await page.keyboard.press('ArrowLeft');
  expect(await selected()).toBe(1);
  await page.keyboard.press('Space');
  await page.waitForFunction(
    () =>
      (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Game')?.levelDef?.id ===
      '1-2',
  );
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  expect(errors, errors.join('\n')).toEqual([]);
});
