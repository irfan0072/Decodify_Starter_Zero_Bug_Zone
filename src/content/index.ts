import { registerEntity } from '@/core/Registry';
import { Checkpoint } from '@/entities/Checkpoint';
import { Coin } from '@/entities/Coin';
import { Secret } from '@/entities/Secret';
import { CorruptionWave } from '@/entities/CorruptionWave';
import { Firewall } from '@/entities/Firewall';
import { Drone } from '@/entities/enemies/Drone';
import { gameState } from '@/systems/GameState';
import { waveStartX } from '@/systems/hazardLogic';
import { DashCrystal } from '@/entities/DashCrystal';
import { Goal } from '@/entities/Goal';
import { MovingPlatform } from '@/entities/MovingPlatform';
import { Npc } from '@/entities/Npc';
import { Walker } from '@/entities/enemies/Walker';
import { Boss } from '@/entities/Boss';

/**
 * ┌──────────────────────────────────────────────────────────────────┐
 * │  YOUR GAME LIVES HERE                                            │
 * └──────────────────────────────────────────────────────────────────┘
 *
 * Every object in a level JSON is created by a factory registered below.
 * `"type": "coin"` in JSON -> the coin factory -> `new Coin(...)`.
 *
 * The built-ins are registered first. Add your own in the PARTICIPANT ZONE.
 *
 * The factory receives pixel coordinates (the level loader has already
 * converted the tile position for you).
 */

/* ------------------------------------------------------------ built-ins */

registerEntity('coin', (scene, spec) => {
  const coin = new Coin(scene, spec.x, spec.y);
  coin.uid = typeof spec.uid === 'number' ? spec.uid : undefined;
  return coin;
});

registerEntity('enemy.walker', (scene, spec) => new Walker(scene, spec.x, spec.y));

registerEntity('goal', (scene, spec) => new Goal(scene, spec.x, spec.y));

registerEntity('platform.moving', (scene, spec) => {
  return new MovingPlatform(scene, spec.x, spec.y, {
    dx: Number(spec.dx ?? 0),
    dy: Number(spec.dy ?? 0),
    speed: Number(spec.speed ?? 80),
  });
});

registerEntity('npc.keeper', (scene, spec) => {
  return new Npc(scene, spec.x, spec.y, {
    name: String(spec.name ?? 'Keeper'),
    lines: Array.isArray(spec.lines) ? spec.lines.map(String) : [],
    // Optional: `"texture": "npc-smith"` in level JSON after preloading
    // `assets/npc-smith.png`. See docs/CHARACTERS.md.
    texture: typeof spec.texture === 'string' ? spec.texture : undefined,
  });
});

/* ------------------------------------------------- PARTICIPANT ZONE ___ */

function num(value: unknown, fallback: number): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

registerEntity('enemy.drone', (scene, spec) => {
  return new Drone(scene, spec.x, spec.y, {
    range: num(spec.range, 9),
    cooldown: num(spec.cooldown, 1500),
    boltSpeed: num(spec.boltSpeed, 250),
  });
});

registerEntity('hazard.firewall', (scene, spec) => {
  return new Firewall(scene, spec.x, spec.y, {
    length: num(spec.length, 3),
    dir: spec.dir === 'h' ? 'h' : 'v',
    on: num(spec.on, 1200),
    off: num(spec.off, 1600),
    offset: num(spec.offset, 0),
  });
});

registerEntity('hazard.wave', (scene, spec) => {
  const gapPx = num(spec.gap, 10) * 32;
  const wave = new CorruptionWave(
    scene,
    {
      startX: waveStartX(spec.x, gameState.checkpoint?.x ?? null, gapPx),
      speed: num(spec.speed, 110),
      accel: num(spec.accel, 4),
      maxSpeed: num(spec.maxSpeed, 170),
      delayMs: num(spec.delay, 1800),
    },
    scene.level.heightPx,
  );
  scene.wave = wave;
  return wave;
});

registerEntity('secret', (scene, spec) => {
  return new Secret(scene, spec.x, spec.y, typeof spec.uid === 'number' ? spec.uid : -1);
});

registerEntity('dash.glyph', (scene, spec) => new DashCrystal(scene, spec.x, spec.y));

registerEntity('boss.corruptor', (scene, spec) => {
  const tile = 32;
  const boss = new Boss(scene, spec.x, spec.y, {
    arenaLeft: num(spec.arenaLeft, 0) * tile,
    arenaRight: num(spec.arenaRight, 30) * tile,
    floorY: num(spec.floor, 15) * tile,
    triggerX: num(spec.trigger, 0) * tile,
  });
  scene.boss = boss;
  return boss;
});

registerEntity('checkpoint', (scene, spec) => {
  return new Checkpoint(scene, spec.x, spec.y, typeof spec.uid === 'number' ? spec.uid : -1);
});

// TODO(workshop): register your NPC here (challenge 1).
// TODO(workshop): register your enemy here (challenge 2).
// TODO(workshop): register your collectible here (challenge 6).
//
// One line each. The walkthroughs are in docs/CHALLENGES.md.
//
// Pattern:
//   import { MyThing } from '@/entities/MyThing';
//   registerEntity('my.thing', (scene, spec) => new MyThing(scene, spec.x, spec.y));

/**
 * A second NPC type. Copy this pattern for your own characters.
 *
 *   import { Npc } from '@/entities/Npc';
 *
 *   registerEntity('npc.smith', (scene, spec) =>
 *     new Npc(scene, spec.x, spec.y, {
 *       name: 'Smith',
 *       lines: ['I fix things.', 'Mostly things I broke.'],
 *     }),
 *   );
 *
 * Then in any level JSON:
 *
 *   { "type": "npc.smith", "x": 12, "y": 13 }
 */

/**
 * Your first enemy. Copy `Walker` (src/entities/enemies/Walker.ts) to a new
 * file, change how it moves, then register it here.
 *
 *   import { MySlime } from '@/entities/enemies/MySlime';
 *   registerEntity('enemy.slime', (scene, spec) => new MySlime(scene, spec.x, spec.y));
 */

// Nothing else needed: importing this file runs the registrations.
