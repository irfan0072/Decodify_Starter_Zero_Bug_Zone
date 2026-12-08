# Extending the game

Everything here is a seam you are meant to touch. Pick the smallest one that
does the job.

| I want…                   | Touch this                                              | Effort |
| ------------------------- | ------------------------------------------------------- | ------ |
| A new NPC in one level    | the level JSON only                                     | data   |
| A new NPC type everywhere | `src/content/index.ts`                                  | 1 line |
| A new enemy               | new class + 1 registration line                         | small  |
| My own hero art           | `PLAYER_SPEC` + `PreloadScene` ([guide](CHARACTERS.md)) | data   |
| My own NPC art            | `public/assets/` + `"texture"` in JSON                  | data   |
| Different hero movement   | subclass `Player` + `createPlayer`                      | small  |
| A new pickup              | subclass `Coin` + 1 registration line                   | small  |
| A new theme               | `src/config/theme.ts`                                   | data   |
| A new level               | JSON + `worlds.ts`                                      | data   |
| Sound, SFX, and music     | `public/audio/` + `PreloadScene`                        | small  |
| AI-generated content      | `src/ai/client.ts` + [AI.md](AI.md)                     | medium |

If a task feels like it needs a loader change, it probably does not. The
registry exists so `LevelManager` never learns about your content.

---

## 1. NPCs

### A one-off NPC, no code

`npc.keeper` already accepts a name and lines from JSON:

```json
{
  "type": "npc.keeper",
  "x": 5,
  "y": 13,
  "name": "Ada",
  "lines": ["Hello!", "Try jumping on the walker.", "It is rude but effective."]
}
```

Bump into the NPC to advance the lines. The bubble stays for a moment and
won't re-trigger faster than about once a second.

The same object accepts an optional custom image. Draw a 32×32 PNG, save it as
`public/assets/npc-ada.png`, preload it, then add the key:

```ts
// PreloadScene.preload()
this.load.image('npc-ada', 'assets/npc-ada.png');
```

```json
{
  "type": "npc.keeper",
  "x": 5,
  "y": 13,
  "name": "Ada",
  "texture": "npc-ada",
  "lines": ["Now I look like me."]
}
```

Full drawing and export instructions: [CHARACTERS.md](CHARACTERS.md#load-an-npc-path-b-step-by-step).

### A new NPC type

Maybe you want a different sprite, a different facing, or a shopkeeper that
does something else. Two options:

**Reuse the `Npc` class** with its own type string:

```ts
// src/content/index.ts
import { Npc } from '@/entities/Npc';

registerEntity(
  'npc.smith',
  (scene, spec) =>
    new Npc(scene, spec.x, spec.y, {
      name: String(spec.name ?? 'Smith'),
      lines: Array.isArray(spec.lines) ? spec.lines.map(String) : ['…'],
      texture: 'npc', // swap for your own texture key
    }),
);
```

Then use `"type": "npc.smith"` in any level.

**Write your own class** if the NPC needs behaviour. Extend
`Phaser.Physics.Arcade.Sprite`, add a static body, and push it into
`scene.groups.npcs` (see `src/entities/Npc.ts`). The overlap in `GameScene`
only expects a `talk(time)` method — everything else is yours.

---

## 2. Enemies

Adding an enemy is a class plus one line. All enemies share
`src/entities/Enemy.ts`, which gives you:

- an Arcade dynamic body and `scene.groups` setup is done by the caller, not
  the base class (the factory passes a position, you choose a texture/body),
- `alive`, `points`, `speed`,
- `kill()` with the squash-and-fade animation,
- a `tick(time, delta)` hook called from `preUpdate` while alive.

### Example: a hopping enemy

```ts
// src/entities/enemies/Bouncer.ts
import { Enemy } from '@/entities/Enemy';
import { TEX } from '@/core/textures';
import type { GameScene } from '@/scenes/GameScene';

export class Bouncer extends Enemy {
  private dir = -1;

  constructor(scene: GameScene, x: number, y: number) {
    super(scene, x, y, TEX.walker, 0);
    this.body.setSize(24, 26);
    this.body.setOffset(4, 6);
    this.points = 150;
    this.setTint(0xffa45c);
    scene.groups.enemies.add(this);
  }

  protected tick(): void {
    if (this.body.blocked.left) this.dir = 1;
    if (this.body.blocked.right) this.dir = -1;

    this.setVelocityX(this.dir * 45);
    if (this.body.blocked.down) this.setVelocityY(-330);
    this.setFlipX(this.dir > 0);
  }
}
```

Register it once:

```ts
// src/content/index.ts
import { Bouncer } from '@/entities/enemies/Bouncer';

registerEntity('enemy.bouncer', (scene, spec) => new Bouncer(scene, spec.x, spec.y));
```

Use it in a level:

```json
{ "type": "enemy.bouncer", "x": 18, "y": 13 }
```

That is the whole change: new file, one line, one JSON object. Stomping, points,
and death already work because `GameScene.handleEnemy` talks to the `Enemy`
base class.

### The one thing to remember: groups

`Enemy` handles patrol logic, death, and points, but it does **not** add itself
to a group. `GameScene` sets up every collision against `scene.groups.enemies`
and the level's solids, so a new enemy must join that group in its constructor:

```ts
scene.groups.enemies.add(this);
```

The built-in `Walker` does exactly this (`src/entities/enemies/Walker.ts`).
Forget the line and the enemy will render and move, but the player will pass
through it and it will fall through the floor.

### Enemy checklist

- [ ] class in `src/entities/enemies/`
- [ ] body size/offset set in the constructor
- [ ] `scene.groups.enemies.add(this)` in the constructor
- [ ] registered in `src/content/index.ts`
- [ ] used in a level JSON
- [ ] `npm run typecheck && npm test`

---

## 3. The hero

### Change the art only

The hero contract is an 8-frame strip, each frame 32×32, in this order:

```
0 idle | 1 2 3 4 run | 5 jump | 6 fall | 7 hurt
```

1. Save your sheet as `public/assets/hero.png` at 256×32.
2. Load it in `src/scenes/BootScene.ts` → `PreloadScene.preload()`:

   ```ts
   this.load.spritesheet('my-hero', 'assets/hero.png', {
     frameWidth: 32,
     frameHeight: 32,
   });
   ```

3. Point the spec at it in `src/content/player.ts`:

   ```ts
   export const PLAYER_SPEC: PlayerSpec = {
     texture: 'my-hero',
     body: { width: 16, height: 24, offsetX: 8, offsetY: 5 },
     // …
   };
   ```

Animations are generated from `PLAYER_SPEC.anims`, so if your sheet uses a
different frame order, change the arrays — not the scene code.

### Change how the hero moves

`createPlayer` is the factory the game calls. Return a subclass:

```ts
// src/content/player.ts
import { Player } from '@/entities/Player';

class MyHero extends Player {
  override update(time: number, delta: number): void {
    super.update(time, delta);
    // …your rules, reading/writing this.body…
  }
}

export function createPlayer(scene: GameScene, x: number, y: number): Player {
  return new MyHero(scene, x, y, PLAYER_SPEC);
}
```

The controller in `src/entities/Player.ts` is deliberately one readable file:
acceleration, variable jump, coyote time, jump buffer, stomp bounce, hurt
knockback. Copy it and change one thing at a time.

### Change the size of the hero

`body.width/height` and `offsetX/offsetY` in `PLAYER_SPEC` are the collision
box inside the 32×32 frame. If your art is 48×48, also update `HERO_FRAME_SIZE`
in `src/core/textures.ts` or use `this.load.spritesheet` with the right frame
size and override `PLAYER_SPEC.texture`/body offsets. Keep the body slightly
narrower than the art; it makes ledges forgiving.

---

## 4. A new pickup

The `coin` type is a good template. A gem is a `Coin` with a different look:

```ts
// src/entities/Gem.ts
import { Coin } from '@/entities/Coin';
import type { GameScene } from '@/scenes/GameScene';

export class Gem extends Coin {
  constructor(scene: GameScene, x: number, y: number) {
    super(scene, x, y);
    this.setTint(0x7ef2d0); // recolour the coin texture
  }
}
```

```ts
registerEntity('gem', (scene, spec) => new Gem(scene, spec.x, spec.y));
```

`Coin` adds itself to `scene.groups.coins`, and `GameScene` already overlaps
that group with the player. The score is added by the existing coin handler, so
new pickups work with zero scene changes.

For bonus points, challenge 6 adds a `bonusScore` field to `Coin` and two lines
to the handler.

If you want a pickup with _different_ behaviour (health, keys, power-ups), use
a **new group**:

1. add it to `WorldGroups` and create it in `GameScene.create`,
2. add an overlap in `setupCollisions`,
3. add a handler method,
4. have the entity add itself to the group in its constructor.

That is four small edits in one file plus the entity. Search for
`groups.coins` to see the pattern.

---

## 5. New object types in general

```ts
registerEntity('my.type', (scene, spec) => {
  const gameObject = new MyThing(scene, spec.x, spec.y);
  // spec contains every extra field from the level JSON
  gameObject.configure(spec.someOption);
  return gameObject;
});
```

Rules the loader relies on:

- the factory receives **pixel** coordinates, already centred on the tile;
- it returns a game object (or `null` to skip);
- anything with `checkpoint`, `goal`, etc. should be discoverable by the scene
  if the rules need it. The goal is special-cased by `LevelManager` via
  `spec.type === 'goal'`.

Registering the same type twice logs a dev-only warning and the last wins.
Unknown types log a warning listing the valid ones and are skipped.

---

## 6. Themes

Add an entry to `THEMES` in `src/config/theme.ts` and a `ThemeName` in
`src/types.ts`. Then any level can use `"theme": "my-theme"`.

```ts
export const THEMES = {
  // …
  sunset: {
    sky: 0xff9a76,
    hillFar: 0xd96a7a,
    hillNear: 0x8f3f63,
    cloud: 0xffe1c7,
    accent: 0xffb457,
  },
};
```

The background is three parallax layers of ellipses; the theme only changes
colours. That is enough to make a level feel like a different place without any
new art.

---

## 7. Levels, saves, and the event bus

- Levels: [LEVEL_FORMAT.md](LEVEL_FORMAT.md).
- Progress: `src/systems/SaveManager.ts`. One versioned JSON blob. If you add
  fields, bump `version` and extend `migrate()` so old saves do not vanish.
- Cross-scene messages: `src/core/EventBus.ts`. `GameEvents` in `src/types.ts`
  is the payload contract. The HUD subscribes instead of reaching into the game
  scene, which is why you can delete the HUD without breaking gameplay.
- Run state: `src/systems/GameState.ts`. It survives scene restarts, which is
  how lives and score carry between deaths and levels.

---

## 8. Audio

The base game is silent: no `AudioManager`, no mute key, no files. Adding sound
is [challenge 11](CHALLENGES.md#challenge-11--give-it-a-voice), an opt-in rather
than a gap. The seams:

1. put files in `public/audio/`,
2. load them in `PreloadScene`,
3. call a guarded `this.sound.play('jump')` at the event site (e.g. `Player`
   after a jump, or from an event-bus listener),
4. start music on the first user gesture — browsers block audio before it,
5. add a mute toggle and persist it, like the tuning panel persists numbers.

The game must remain playable with every audio file deleted. If you ship a
track, record its license.

---

## 9. AI-generated content

The optional AI seam is documented separately in **[AI.md](AI.md)**. The short
version:

- `src/ai/client.ts` — `ask`, `askJson`, `askLines` against any
  OpenAI-compatible `/v1` endpoint (FreeLLMAPI by default).
- `.env.example` + `vite.config.ts` — a `/llm` dev proxy; no key in git.
- `registerLevel()` in `src/levels/worlds.ts` — register a generated `LevelDef`
  and start it with `scene.start('Game', { levelId })`.
- `Npc.setLines()` — swap in generated dialogue over authored fallback lines.
- `validateLevel()` — reject bad generated maps before they load.

Keep authored content as the fallback; the game must play with the gateway
off. This is the highest-impact extension in the workshop, and projects that
ship it have a clear judging advantage.

## 10. Bosses, echoes, badges and settings

These systems are built so the next sector, boss or badge costs a few lines.

**A new boss.** Keep the rules in a pure class, as `src/systems/bossLogic.ts` does. A `BossBrain` returns events (`telegraph`, `strike`, `exposed`, `hit`, `phase`, `dead`) from `update(delta)`. The Phaser entity only draws them and checks contact, and it calls `scene.hurtPlayer(x, cause)` and `scene.unlockGoal()`. Register a factory in `src/content/index.ts` and place it in level JSON:

```json
{
  "type": "boss.corruptor",
  "x": 44,
  "y": 4,
  "arenaLeft": 30,
  "arenaRight": 59,
  "floor": 15,
  "trigger": 32
}
```

A level that contains a boss keeps its `goal` locked until the boss calls `unlockGoal()`. Add `"refillLives": true` to give the player full lives on entry.

**A new sector.** Add a JSON file under `src/levels/world1/`, then list it in `src/levels/worlds.ts`. Optional fields:

- `"story"` types a line under the intro banner;
- `"music"` picks one of `grid`, `relay`, `vault`, `corrupt`, `core`, `boss` or `calm`;
- `"par"` sets the time for an S rank.

Echoes, badges, ranks and level select pick the new sector up automatically.

**A new badge.** Add an entry to `BADGES` in `src/systems/progression.ts` and one rule in `earnedBadges()`. Mark it `skill: true` if Assist Mode should not be able to earn it. Then add a test in `tests/unit/progression.test.ts`.

**A new skin.** Add an entry to `SKINS`: a tint, a trail colour and a requirement.

**A new setting.** Add a field to `Settings` and `DEFAULT_SETTINGS`, then handle it in `sanitizeSettings()`. If the setting makes the game easier, include it in `isAssisted()`. Add a row in `src/scenes/SettingsScene.ts`.

**Storage.** Every store (`SaveManager`, `GhostStore`, `ProfileStore`, `SettingsStore`) uses its own `localStorage` key. Each one sanitises what it reads, so a corrupt or hand-edited value falls back to defaults instead of crashing the game.
