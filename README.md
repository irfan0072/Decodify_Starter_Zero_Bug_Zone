# Decodify: Decode December Online Preliminary

**Decodify** is a neon cyber-platformer built with Phaser 3, TypeScript, and Vite for the **Decode December: Online Preliminary Hackathon**. You play as **GLYPH**, a decoder unit restoring corrupted network sectors one stage at a time.

## Quick Start

Requires **Node 22.12+ LTS** (`node -v`).

```bash
npm install
npm run dev
```

_(On Windows PowerShell, use `npm.cmd install`, `npm.cmd run dev`, and `npm.cmd run check`.)_

Open the printed local URL, press **Enter** (or click **ENTER SECTORS**) to open Sector Select, and pick a sector to play. On Sector Select, judges can press **`U`** at any time to unlock every sector immediately.

---

## Added Levels & Sectors

| Sector  | Name          | Theme     | Highlights                                                                                               |
| :------ | :------------ | :-------- | :------------------------------------------------------------------------------------------------------- |
| **1-1** | Boot Sequence | `grid`    | Introduces movement, jumping, Glitch Bugs (`enemy.walker`), Relay Checkpoints, and hidden Secret Packets |
| **1-2** | Packet Loss   | `relay`   | Introduces **Data Dash**, wide gap traversal, Boost Springs, and mid-air **Dash Glyphs**                 |
| **1-3** | Cipher Vault  | `vault`   | Introduces **Cipher Phase A/B** switching on every grounded jump + Dash Glyph chains                     |
| **1-4** | Sentry Array  | `corrupt` | Introduces **Sentry Drones** (telegraphed aiming beams & bolts) and timed **Firewall** laser gates       |
| **1-5** | Core Escape   | `core`    | High-speed escape from the advancing **Corruption Wave** across hazards and relays                       |
| **G-1** | Glitch Room   | dynamic   | Bonus procedural/AI sector rebuilt daily (press **`G`** on Sector Select to reroll)                      |

---

## Custom Mechanics, Entities & Polish

- **GLYPH & Data Dash (`src/entities/Glyph.ts`, `src/systems/DashMeter.ts`):** Gravity-ignoring horizontal dash (`Shift` / `X` / `K`) with ghost afterimages, shockwave rings, 1-charge meter, and ground refill.
- **Dash Glyphs (`src/entities/DashCrystal.ts`):** Mid-air pickups that instantly refill Data Dash (ignored if already full) and respawn after `2.4 s`.
- **Cipher Phase Blocks (`src/systems/CipherBlocks.ts`, `src/systems/CipherPhase.ts`):** Jumping toggles Phase A (cyan ▲) and Phase B (magenta ●). Includes anti-trap safety: blocks turning solid while overlapping GLYPH remain ghosted and flicker until cleared.
- **Sentry Drones & Bolts (`src/entities/enemies/Drone.ts`, `src/entities/Bolt.ts`, `src/systems/hazardLogic.ts`):** Drones paint a dual-stage tracking beam (`0.65 s` aim, `0.25 s` lock with target reticle) before firing dodgeable bolts, and can be stomped from above.
- **Cyber Hoppers (`src/entities/enemies/Hopper.ts`):** Tactical mech-leapers that crouch with an amber charge telegraph before springing toward GLYPH (`180` base stomp points).
- **Firewalls (`src/entities/Firewall.ts`):** Rhythm-timed laser gates with a `0.55 s` flicker warning before burning.
- **Corruption Wave (`src/entities/CorruptionWave.ts`):** Advancing glitch wall in Sector `1-5` that resets safely behind checkpoints upon respawn.
- **Relay Checkpoints & Secret Packets (`src/entities/Checkpoint.ts`, `src/entities/Secret.ts`):** Anti-farming checkpoints roll back post-checkpoint pickups on death, while hidden Secret Packets award `+250` bonus points and contribute toward S-rank.
- **Combo Chain & Rank System (`src/systems/ComboChain.ts`, `src/systems/rank.ts`):** Chaining shards and enemy stomps builds up to a `x4` score multiplier; each sector grades your run (**S / A / B / C**) based on par time, shards, deaths, and secrets.
- **Animated Cyber-Glass UI & Juice:**
  - Perspective cyber-grid menus (`TitleScene`, `LevelSelectScene`), staggered card transitions, theme accent bars, and rank seals.
  - Real-time sector progress bar (with Corruption Wave tracker), Dash energy bar, Cipher Phase indicator, live Combo badge, and floating world score/status popups.
  - Procedural Web Audio synth SFX (18 effects) and 112 BPM chiptune background loop (`src/core/sfx.ts`), toggleable with `M` or the HUD/menu sound button.

---

## Controls

| Action                                  | Keys / Input                                              |
| :-------------------------------------- | :-------------------------------------------------------- |
| **Move**                                | `A` / `D` or `←` / `→`                                    |
| **Jump** (hold = higher)                | `Space`, `W`, `Z`, or `↑`                                 |
| **Duck / Drop Intent**                  | `S` or `↓`                                                |
| **Data Dash**                           | `Shift`, `X`, or `K`                                      |
| **Pause / Resume**                      | `Esc` or `P` (`Q` in Pause quits to Sector Select)        |
| **Restart Sector**                      | `R` (on Title: press `R` twice to erase saved progress)   |
| **Mute / Unmute Audio**                 | `M` (or HUD/Title/Pause sound button)                     |
| **Live Physics Tuning Panel**           | `~` / `` ` `` (`[` `]` select, `-` `=` adjust, `0` reset) |
| **Unlock All Sectors (Judge Shortcut)** | `U` on Sector Select                                      |
| **Reroll Glitch Room**                  | `G` on Sector Select                                      |
| **Quick Launch Sector**                 | `1`–`6` on Sector Select                                  |
| **Touch Devices**                       | Automatic on-screen directional, jump, and dash controls  |

---

## Optional AI Bonus Track & Offline Fallback

All AI features use `src/ai/client.ts` (`/llm/v1` proxy or `.env.local` OpenAI-compatible gateway) and are **100% non-blocking with automatic offline fallbacks**:

1. **ORACLE Adaptive Hints (`src/ai/oracle.ts`):** Detects repeated deaths by cause or location cluster. Always displays a deterministic offline tip immediately; when an AI gateway is configured, it asynchronously rephrases the tip in-character (cached per pattern) with a `4 s` timeout.
2. **Daily Glitch Room (`src/ai/glitchRoom.ts`):** Assembles Sector `G-1` from verified, reachability-linted level chunks (`flat`, `gap`, `spikes`, `cipher`, `spring`, `firewall`, `drone`, `glyphGap`, `platform`). Always builds immediately from a deterministic daily/random seed offline; if an AI gateway is active, it may supply a validated `RoomPlan` JSON that passes `validateLevel()` and `lintLevel()` before replacing the seeded room.

When no AI endpoint or `.env.local` is present, the game makes zero external network calls and runs entirely offline.

---

## Asset & Audio Credits

- **Sprites, Tiles & VFX:** 100% procedurally generated in-engine via HTML5 Canvas (`src/core/textures.ts`) and parallax graphics (`src/core/background.ts`).
- **Audio & Music:** 100% procedurally synthesized in real time via Web Audio API (`src/core/sfx.ts`), requiring zero external audio files or third-party licenses.
- **Optional Reference PNGs:** Starter demo assets in `public/assets/` (`demo-hero.png`, `demo-npc.png`, `demo-enemy.png`) are included from the Decodify starter kit.

---

## Verification & Scripts

```bash
npm run check       # Identity check ("Decodify"), secret scan, validate, typecheck, test, build
npm run validate    # Validate all level JSON maps, spawns, and goals
npm run typecheck   # Run tsc --noEmit
npm test            # Run Vitest unit test suite
npm run build       # Type-check and build production bundle into dist/
npm run test:e2e    # Run Playwright E2E smoke tests (requires `npx playwright install chromium`)
```
