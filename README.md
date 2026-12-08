# Decodify: Signal Lost

**Decodify** is a neon cyber platformer built with Phaser 3 + TypeScript for the **Decode December Online Preliminary Hackathon**.

The Signal Network has gone dark. You are **GLYPH**, a small maintenance program, and you must restore six sectors one relay at a time. You dash across corrupted gaps, flip encrypted blocks between phases, dodge sentry drones and firewalls, and outrun the Corruption Wave. At the root of the network the **CORRUPTOR** waits: a three-phase boss fight. After that, a **Daily Run** room is rebuilt every day, by a seeded generator or by an AI level designer.

## What makes this entry different

- **ECHO: race your best self.** Every clear records your run. Next time, a translucent ghost of your best run plays beside you, and every relay shows your split (`ECHO −1.20s`). This is speedrun tooling inside the game itself.
- **A real finale.** Sector 1-6 is a boss fight against the CORRUPTOR. It has telegraphed pillar, sweep, volley and summon attacks, three phases, phase checkpoints, an epilogue and credits. Its rules are a unit-tested state machine.
- **Reasons to come back.** There are 12 Decode Badges and 6 unlockable skins. A Daily Run has a streak and a top-5 board for the day.
- **Playable by everyone.** Assist Mode offers 60–80% speed, infinite dash and invincibility. An assisted run is clearly marked, and it never sets records, echoes or skill badges.
- **AI that helps but is never required.** There are three AI features: ORACLE death hints, the AI Glitch Room designer, and GL1TCH, an NPC whose lines react to your run and who gives a debrief after each one. Each has a deterministic offline fallback, tested in unit and browser tests.

```bash
npm install
npm run dev      # open the printed URL, press Enter twice
npm run check    # identity, secret scan, level validation + lint, typecheck, unit tests, build
```

Node 22.12+ is recommended. Everything works offline: no API key is needed to play, and none is in this repository.

---

## Controls

| Action                                | Keys                                         |
| :------------------------------------ | :------------------------------------------- |
| Move                                  | `A` / `D` or `←` / `→`                       |
| Jump (hold for a higher jump)         | `Space`, `W`, `Z` or `↑`                     |
| **Data Dash**                         | `Shift`, `X` or `K`                          |
| Pause                                 | `Esc` or `P` (or the on-screen pause button) |
| Restart level                         | `R`                                          |
| Mute music and sound                  | `M` (the setting is saved)                   |
| Level select: quick play              | `1`–`9`                                      |
| Level select: **unlock all (judges)** | `U`                                          |
| Level select: new Glitch Room         | `G`                                          |
| Level select: today's Daily Run again | `D`                                          |
| Settings and **Assist Mode**          | `O` (title, level select, pause)             |
| **Archive**: badges, skins, daily     | `B` (title, level select)                    |
| Live tuning panel                     | `~`                                          |
| Erase saved progress                  | `R` twice on the title screen                |

Touch devices get on-screen buttons for left, right, jump and dash. The pause menu also lists every control.

---

## Original mechanics

| Mechanic                   | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Where                                                       |
| :------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------- |
| **Data Dash**              | A fast horizontal burst (600 px/s for 150 ms) with afterimages. You get one dash per jump, and landing recharges it. The 100 ms input buffer means a slightly early press still counts.                                                                                                                                                                                                                                                                                                                                                   | `src/entities/Glyph.ts`, `src/systems/DashMeter.ts`         |
| **Dash Glyph**             | A floating crystal that refills the dash in mid-air and respawns after 2.4 s. Chain them to cross gaps that one dash cannot.                                                                                                                                                                                                                                                                                                                                                                                                              | `src/entities/DashCrystal.ts`                               |
| **Cipher Blocks**          | Two block families, A (cyan ▲) and B (magenta ●). **Every jump flips which family is solid.** The HUD shows the current phase. **Safety rule:** a block never turns solid inside the hero. It waits as a flickering ghost until the hero steps out, so a flip can never trap or crush you.                                                                                                                                                                                                                                                | `src/systems/CipherPhase.ts`, `src/systems/CipherBlocks.ts` |
| **Relay checkpoints**      | Beacons that light up and save your progress. On death you respawn at the last relay. Shards and score collected after that relay roll back, so you cannot farm points by dying.                                                                                                                                                                                                                                                                                                                                                          | `src/entities/Checkpoint.ts`, `src/systems/GameState.ts`    |
| **Sentry Drone**           | Hovers and aims a red line at you that follows your position. For its last 0.25 s the line stops moving and turns white, then the drone fires. Step aside at that moment and the shot misses. The drone can be stomped, and its bolts break on walls.                                                                                                                                                                                                                                                                                     | `src/entities/enemies/Drone.ts`, `src/entities/Bolt.ts`     |
| **Firewall gates**         | Timed laser beams. A gate always flickers for 0.55 s before it burns, never switching on without warning. Gates can fire in sequence (`offset`), and the hitbox is slightly smaller than the beam you see, so near misses are forgiven.                                                                                                                                                                                                                                                                                                   | `src/entities/Firewall.ts`                                  |
| **Corruption Wave**        | A wall of static that chases you through 1-5 and speeds up over time. After a respawn it restarts a fixed distance behind the checkpoint, so the chase is always winnable.                                                                                                                                                                                                                                                                                                                                                                | `src/entities/CorruptionWave.ts`                            |
| **CORRUPTOR (boss)**       | A core with a shield. It cycles through telegraphed attacks. **Pillars**: three columns of red light widen, then strike, so step into a dark lane. **Sweep**: a low band fills up, then fires, so jump it or stand on a ledge. **Volley**: a fan of bolts. **Summon**: two bugs crawl in. After each cycle the core drops and glows cyan. Jump, stomp or dash into it. There are 6 hits and 3 phases, and each phase is faster and adds an attack. A respawn restarts at the phase you reached, and each phase break gives back one life. | `src/systems/bossLogic.ts`, `src/entities/Boss.ts`          |
| **ECHO ghost**             | Records the hero every 50 ms of level time (pauses excluded, so it stays in sync across respawns). Samples are packed as int16 and stored as base64, about 7 KB per minute. The best run per level replays as a ghost, with split deltas at each relay.                                                                                                                                                                                                                                                                                   | `src/systems/GhostRecorder.ts`, `src/entities/Echo.ts`      |
| **Lost packets (secrets)** | One hidden trigger per level, given away only by a faint `?` flicker. Each is worth +250 points and counts towards your rank.                                                                                                                                                                                                                                                                                                                                                                                                             | `src/entities/Secret.ts`                                    |

The timing rules for drones, firewalls and the wave are kept in a pure module (`src/systems/hazardLogic.ts`) with unit tests. For example, a test proves that a firewall never switches on without its warning first.

---

## Levels

| #   | Name              | Theme           | What it teaches                                                                                                                                                                                                                              |
| :-- | :---------------- | :-------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1-1 | **Boot Sequence** | blue grid       | Move, jump, shards, a first walker and spikes, a checkpoint and a real pit. A spring route leads to the secret.                                                                                                                              |
| 1-2 | **Packet Loss**   | violet relay    | Introduces the **Data Dash** with a safe trench to practise on. Then a moving platform over a pit, a high route with a Dash Glyph, and the first slowed-down drone.                                                                          |
| 1-3 | **Cipher Vault**  | amber vault     | **Cipher Blocks**: a bridge across a trench, alternating A/B stairs, a spring launch from a pedestal, a glyph gap, and A/B/A blocks over a spike pit.                                                                                        |
| 1-4 | **Sentry Array**  | magenta corrupt | **Drones and firewalls**: a timed vertical gate, a laser ceiling above a walker, a dash gap that needs the glyph, and two gates firing in sequence.                                                                                          |
| 1-5 | **Core Escape**   | green core      | **Corruption Wave** chase across 160 tiles: pits, gates, a drone, a spring route over spikes, three gates in sequence and a moving-platform shortcut.                                                                                        |
| 1-6 | **Root Kernel**   | magenta corrupt | **Boss: the CORRUPTOR.** A short approach, then a sealed arena with three ledges. Lives refill on entry, and the exit opens only when the core falls. The epilogue and credits follow.                                                       |
| G-1 | **Glitch Room**   | varies          | The **Daily Run**: built from today's date as the seed, or designed by an AI. Clearing it extends your streak and adds your time to today's top 5. `G` makes a random practice room, which does not count, and `D` brings today's room back. |

Every sector opens with a typed line of story, so the six sectors tell one story. Every level has checkpoints, a secret and a shard total. **Clearing a level unlocks the next one.** On the result screen you get a rank:

- **S, A, B or C**, scored on time against par, shards collected, deaths and secrets found.
- Your best rank and fastest time are saved and shown on the level select card.

### Every level is checked for fairness

`npm run validate` checks each level's format and also runs a **reachability check** (`src/utils/levelLint.ts`). It uses a simple model of the hero's movement:

- a jump reaches 3 tiles up, and a spring 7;
- a jump plus dash covers 8 tiles across;
- a Dash Glyph counts as a mid-air refill point;
- a moving platform can be stood on anywhere along its path.

The check fails if the start has no ground under it, a goal is floating, or the goal cannot be reached. It warns if a shard or checkpoint looks out of reach. I checked these limits against the real game by scripting jumps in a headless browser. The same check guards every generated Glitch Room.

---

## AI features (optional bonus) and offline behaviour

**Both AI features are complete without a model.** The game only contacts a model when `.env.local` sets `VITE_AI_BASE_URL` or `VITE_AI_API_KEY` (`aiEnabled()` in `src/ai/client.ts`). In the judges' default build, nothing is sent over the network. A browser test checks this by failing on any request outside the local server.

### ORACLE: adaptive death hints (`src/ai/oracle.ts`)

- **What it does.** After a respawn, ORACLE looks at your last 6 deaths. If you died twice in the same spot, or three times from the same cause, it shows a magenta `◈ ORACLE` hint written for that cause: spikes, falls, bugs, drones, firewalls or the wave. The hints rotate as the deaths pile up.
- **Offline.** A rule-based engine picks the hint, the same way every time. It shows straight away.
- **With AI.** The model is asked to reword the hint in character, using the client's `ask()` with a 4 s limit plus a backup timer.
  - A reply is accepted only if it is one short plain line, with no tags or braces.
  - A good reply replaces the toast as `ORACLE·AI` and is cached.
  - A failed request is never retried in that session.
  - A reply that arrives after a newer death is ignored.
  - The game never waits for the model.

### Glitch Room: AI level designer (`src/ai/glitchRoom.ts`)

- **Offline.** A seeded generator (mulberry32) builds a room from tested pieces: flat ground with a walker, gap, spike row with a ledge, cipher steps, spring ledge, firewall, drone, dash-glyph gap, and moving platform.
  - The seed is today's date, so the room changes daily.
  - Each room must pass `validateLevel` and the reachability check.
  - If a seed fails, the next seed is tried. A fixed "Safe Mode" room is the last resort.
  - Unit tests run 200 seeds, and all of them are playable.
- **With AI.** The model plays level designer. It returns only a **plan** as JSON: a name, an order of 4–8 piece names from a fixed list, the GL1TCH terminal's lines and a theme.
  - The plan goes through a strict type check (`isRoomPlan`) and is built by the same generator.
  - It must pass the same validation before it replaces the seeded room. **The model never writes map data.**
  - A slow reply, bad JSON, an unknown piece or an unplayable result keeps the seeded room.
  - The room is never swapped in while someone is playing it.

Tested fallbacks, unit and browser: no gateway configured, gateway errors, a hanging gateway with fake timers, junk JSON, and replies that fail validation.

### GL1TCH: reactive dialogue and run debrief (`src/ai/keeperTalk.ts`)

- **What it does.** After a respawn, or when you race your echo, every terminal NPC starts with lines about **this** run: your deaths, your pace against your echo at the last relay, your shards and your secrets. The level's own story lines follow. On the result screen, GL1TCH gives a one-line debrief: a new record by −1.50s, a clean run, a rank S, or "read the telegraphs".
- **Offline.** Rule-based templates choose the lines, and they show at once. Similar moments share a cache key, so the lines stay consistent.
- **With AI.** The model rewrites the lines in GL1TCH's voice (`ask()`, 3.5 s limit plus a backup timer).
  - A reply must be 1–3 short plain lines, with no markup or braces.
  - It is cached per context.
  - A failed context is not retried in that session.
  - The NPC is updated only if it is still on screen in the same level.

To try the AI path, copy `.env.example` to `.env.local`, set `VITE_AI_BASE_URL` (plus `VITE_AI_API_KEY` and `VITE_AI_MODEL` if needed) and `FREELLMAPI_URL`, then run `npm run dev`. See `docs/AI.md`. **Never commit `.env.local`.**

---

## Polish

- **Feel:**
  - coyote time and jump buffering, with a higher jump when you hold the button
  - spring launches that cannot be cut short
  - squash and stretch on jump, landing and dash
  - hitstop on stomps and hits, screen shake, dust on hard landings
  - bursts of particles for pickups, deaths and the goal
- **Audio:** every sound effect is synthesised with Web Audio, with no files. **Every sector has its own music**, with a different tempo, key, bass line and hi-hat pattern. There is a calm menu theme and a 150 BPM boss track that starts when the CORRUPTOR wakes. Music starts only after your first key press, never throws errors, can be turned off in settings, and `M` mutes everything.
- **Transitions:** glitch-bar wipes between level select, levels and results.
- **Badges** slide in during play, and the result screen lists the new badges, the echo, new records and your Daily Run place.
- **Screens:**
  - a glitch-styled title
  - a level intro banner
  - a HUD showing shards this level out of the total, score, lives, a speedrun timer, deaths, dash charges and the cipher phase
  - a pause menu with a controls list
  - a result screen with stats, a stamped rank and your best entry

---

## Starter bugs fixed

| Bug                                                                                                                         | Fix                                                                                          |
| :-------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------- |
| Arrow keys and Space did nothing in any menu, because `InputManager` cancelled them and Phaser ignores cancelled key events | Phaser's own key capture now stops page scrolling (`main.ts`). Covered by a regression test. |
| Shards and score could be farmed by dying, and there were no checkpoints                                                    | Added relay checkpoints with progress snapshots that roll back on death                      |
| The hero could walk off the left edge of the world into the void                                                            | World bounds now collide on the left and right                                               |
| After `U`, quick play in level select used old locked cards                                                                 | The card list is reset in `create()`, because Phaser reuses scene instances                  |
| A hit on the last life left a window where the hero survived                                                                | That hit is now a real death and leads to game over                                          |
| A new toast could be faded out early by an older toast's timer                                                              | Each toast cancels the previous one's timer                                                  |
| A spring launch could be cut short by releasing jump                                                                        | Spring launches always reach full height                                                     |
| A level with several goals counted all of them                                                                              | Only the first goal counts                                                                   |
| The level select overflowed with more levels                                                                                | Cards now wrap into rows of 6; Up/Down move by on-screen position between worlds             |
| The result screen totals were wrong                                                                                         | Corrected, with timing and deaths added                                                      |

---

## Tests

- `npm test`: **140 unit tests** across 20 files (Vitest). They cover:
  - the boss state machine: every strike is telegraphed first, hits count only while the core is open, phases change at the right HP, and a respawn restarts at the phase reached
  - ECHO encoding, interpolation, splits and corrupt-data recovery
  - badges (assist runs earn no skill badges), skins, and daily streaks across month and year ends
  - settings sanitizing, and the offline and AI paths of GL1TCH (including a hanging gateway)
  - run state and checkpoint rollback, save data
  - dash meter, cipher phase, hazard timing
  - level validation and the reachability check, ranks
  - synth safety, themes and formatting
  - ORACLE and Glitch Room with a mocked model
- `npm run test:e2e`: **16 browser tests** (Playwright, in Chromium on the production build). They cover:
  - the full CORRUPTOR fight: the exit refuses, the closed core cannot be hurt, six hits on six openings, and the exit opens
  - ECHO saved after a clear and raced on retry, Assist Mode slowing the game clock, settings from pause, the archive, and Daily Run streak and board
  - booting the game, and finishing a level to unlock the next
  - checkpoint respawn without farming, and pause/restart/quit
  - cipher flips and dash, drone telegraph and firewalls, and the wave
  - secrets, ORACLE offline with no network calls, and the Glitch Room
  - the menu-keys regression

  Each browser test also fails if the page logs any console error.

- `npm run check`: the submission gate. It must exit 0, and it does.

---

## Project map (new pieces)

```text
src/ai/oracle.ts            ORACLE hint engine (offline rules + optional AI rewording)
src/ai/glitchRoom.ts        seeded room generator + optional AI plan
src/entities/Glyph.ts       hero: Data Dash, trail, squash and stretch
src/entities/…              Checkpoint, DashCrystal, Drone, Bolt, Firewall, CorruptionWave, Secret
src/systems/…               DashMeter, CipherPhase, CipherBlocks, hazardLogic, rank, GameState
src/utils/levelLint.ts      reachability check (used by validate and the Glitch Room)
src/core/sfx.ts             Web Audio sound effects + music
src/core/textures.ts        all procedural art
src/core/background.ts      gradient sky, skyline, stars, scanlines
src/levels/world1/1-1…1-6   the six sectors (1-6: boss arena)
src/systems/bossLogic.ts    CORRUPTOR state machine (pure, tested)
src/entities/Boss.ts        boss drawing, attacks and hit checks
src/systems/GhostRecorder.ts ECHO recorder, playback, splits, store
src/entities/Echo.ts        the ghost sprite
src/systems/progression.ts  badges, skins, daily streak and board
src/systems/settings.ts     settings and Assist Mode
src/ai/keeperTalk.ts        GL1TCH reactive dialogue + debrief
src/scenes/…                SettingsScene, ArchiveScene, EndingScene
src/ui/transition.ts        glitch wipes
```

Level format reference: [docs/LEVEL_FORMAT.md](docs/LEVEL_FORMAT.md).

---

## Credits

- **Engine:** [Phaser 3](https://phaser.io) (MIT). The tooling is Vite, TypeScript, Vitest and Playwright.
- **Art:** every sprite, tile, background and effect is drawn in code on canvas at runtime (`src/core/textures.ts`, `src/core/background.ts`). No outside art is used.
- **Audio:** every sound effect and the music are synthesised in code with the Web Audio API (`src/core/sfx.ts`). No outside audio files are used.
- **Starter kit:** the Decodify starter from the Decode December hackathon organisers.
- **Development:** built with help from an AI coding assistant (Claude). Every change was reviewed, tested and run through `npm run check`.

## Note for judges

On level select, press **`U`** to unlock every level, then `1`–`7` to jump straight into one: `6` is the boss and `7` is the Daily Run room, which is always there, even offline.

Things worth a look:

1. Clear any sector, then press `R` on the result screen and race your **echo**.
2. In 1-6, watch how each attack is announced: the pillars widen and the sweep fills up before they fire.
3. Press `O` and turn on Assist Mode. The HUD says so, and the result screen marks the run.
4. Press `B` for the badges, skins and today's Daily Run board.

All of it works with no network: there is no gateway in the default build.
