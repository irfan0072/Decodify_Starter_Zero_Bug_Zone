<div align="center">

# Decodify: Signal Lost

**A neon cyber-platformer built with Phaser 3, TypeScript, and Vite for the Decode December Online Preliminary Hackathon**

[![Stack](https://img.shields.io/badge/Stack-Phaser%203%20%7C%20TypeScript%20%7C%20Vite-00e5ff?style=for-the-badge)](#)
[![Levels](https://img.shields.io/badge/Sectors-6%20Campaign%20%2B%20Daily%20Glitch%20Room-ff3d8b?style=for-the-badge)](#levels)
[![Tests](https://img.shields.io/badge/Tests-143%20Unit%20%2B%2016%20E2E-00e676?style=for-the-badge)](#tests)
[![Offline Ready](https://img.shields.io/badge/AI%20Track-Offline--First%20Fallback-a855f7?style=for-the-badge)](#ai-features-optional-bonus-and-offline-behaviour)

*The Signal Network has gone dark. You are **GLYPH**, a maintenance program tasked with restoring six sectors one relay at a time—dashing across corrupted gaps, flipping encrypted phase blocks, outrunning the Corruption Wave, and confronting the three-phase **CORRUPTOR** boss.*

</div>

---

## Quick Start

```bash
npm install
npm run dev      # Open the printed Vite URL, click canvas if needed, press Enter twice
npm run check    # Runs identity check, secret scan, level validate + lint, typecheck, unit tests & build
```

> **Requirements:** Node.js `22.12+ LTS` recommended. Everything runs **100% offline**—no API key is required to play, and none is committed to this repository.

---

## Judge Quick-Test Guide

On **Level Select**, press **`U`** to unlock every sector immediately, then press **`1`–`7`** to jump directly into any stage (`6` = CORRUPTOR Boss, `7` = Daily Run / Glitch Room).

| What to Try | How to Test |
| :--- | :--- |
| **ECHO Ghost Racing** | Clear any sector, then press **`R`** on the Result screen to race your recorded best-run ghost with live relay splits (`ECHO −1.20s`). |
| **CORRUPTOR Boss (`1-6`)** | Watch telegraphed **Pillars**, **Sweep**, **Volley**, and **Summon** attacks across 3 phases; strike the cyan-exposed core. |
| **Assist Mode (`O`)** | Press **`O`** (Title, Level Select, or Pause) to toggle 60–80% speed, infinite dash, or invincibility. Assisted runs are clearly marked and never set skill records. |
| **Archive (`B`)** | Press **`B`** (Title or Level Select) to inspect 12 Decode Badges, 6 unlockable skins, and the Daily Run streak & top-5 board. |
| **AI & Offline Fallback (`G`)** | Press **`G`** on Level Select to generate a new Glitch Room (`G-1`). Works deterministically offline with zero network calls when `.env.local` is absent. |

---

## What Makes This Entry Stand Out

- **ECHO — Race Your Best Self:** Every clear records your run (`int16` packed base64 samples every 50 ms). Retrying replays a translucent ghost beside you with split deltas at every relay.
- **3-Phase Boss Finale (`1-6`):** Sector 1-6 culminates in a battle against **CORRUPTOR** with telegraphed attacks, phase checkpoints, life refills on phase breaks, an epilogue, and credits—backed by a pure, unit-tested state machine.
- **Progression & Replayability:** 12 Decode Badges, 6 unlockable skins, S/A/B/C rank grading, and a **Daily Run** (`G-1`) with streak tracking and a daily top-5 leaderboard.
- **Accessibility First:** Built-in **Assist Mode** (`O`), remappable/multi-key bindings, and automatic touch controls on coarse-pointer devices.
- **Offline-First AI Track:** Three distinct AI integrations (**ORACLE** death hints, **AI Glitch Room** designer, and **GL1TCH** reactive NPC dialogue & debrief), each backed by deterministic offline fallbacks tested in both unit and E2E suites.

---

## Controls

| Action | Keys |
| :--- | :--- |
| **Move** | `A` / `D` or `←` / `→` |
| **Jump** *(hold for higher)* | `Space`, `W`, `Z` or `↑` |
| **Data Dash** | `Shift`, `X` or `K` |
| **Pause** | `Esc` or `P` *(or on-screen `\|\|` button)* |
| **Restart Level** | `R` |
| **Mute Audio** | `M` *(persisted)* |
| **Settings & Assist Mode** | `O` *(Title, Level Select, Pause)* |
| **Archive (Badges / Skins / Daily)** | `B` *(Title, Level Select)* |
| **Level Select — Quick Play** | `1`–`9` |
| **Level Select — Judge Unlock All** | `U` |
| **Level Select — New Glitch Room / Daily** | `G` (random practice) · `D` (today's Daily Run) |
| **Live Physics Tuning Panel** | `~` |
| **Erase Saved Progress** | `R` twice on the Title screen |

---

## Levels

| Sector | Name | Theme | Highlights & Mechanics |
| :--- | :--- | :--- | :--- |
| **1-1** | **Boot Sequence** | Blue Grid | Movement, shards, first walker & spikes, relay checkpoint, pit, and spring secret route. |
| **1-2** | **Packet Loss** | Violet Relay | Introduces **Data Dash**, moving platform gap, high **Dash Glyph** route, and slowed-down drone. |
| **1-3** | **Cipher Vault** | Amber Vault | **Cipher Blocks** (A/B phase flipping on jump), alternating stairs, spring pedestal, and spike pit. |
| **1-4** | **Sentry Array** | Magenta Corrupt | **Sentry Drones** (aimed laser + bolt) & timed **Firewall** gates firing in sequence. |
| **1-5** | **Core Escape** | Green Core | 160-tile **Corruption Wave** chase through pits, gates, drones, and moving-platform shortcuts. |
| **1-6** | **Root Kernel** | Magenta Corrupt | **CORRUPTOR Boss** arena with 3 ledges, phase checkpoints, exit unlock on defeat, epilogue & credits. |
| **G-1** | **Glitch Room** | Dynamic | **Daily Run** (date-seeded or AI-designed). `G` generates a practice room; `D` restores today's Daily Run. |

> **Fairness & Reachability Verification:** `npm run validate` runs both schema validation and a physics-calibrated reachability linter (`src/utils/levelLint.ts`) verifying jump heights (3 tiles), spring launches (7 tiles), jump+dash gaps (8 tiles), Dash Glyphs, and moving platforms across every level and generated Glitch Room.

---

## Original Mechanics

| Mechanic | Behaviour | Source |
| :--- | :--- | :--- |
| **Data Dash** | 600 px/s horizontal burst (150 ms) with afterimages, 100 ms input buffer, and ground recharge. | `src/entities/Glyph.ts`, `src/systems/DashMeter.ts` |
| **Dash Glyph** | Floating mid-air crystal that refills dash charges and respawns after 2.4 s. | `src/entities/DashCrystal.ts` |
| **Cipher Blocks** | Families A (cyan ▲) and B (magenta ●) alternate solidity on every jump—never solidifying inside the player. | `src/systems/CipherPhase.ts`, `src/systems/CipherBlocks.ts` |
| **Relay Checkpoints** | Saves respawn point and snapshots shards/score to prevent death-farming. | `src/entities/Checkpoint.ts`, `src/systems/GameState.ts` |
| **Sentry Drone** | Tracks player with a red laser, locks white for 0.25 s before firing a wall-breakable bolt; stompable. | `src/entities/enemies/Drone.ts`, `src/entities/Bolt.ts` |
| **Firewall Gates** | Sequenced laser beams with a mandatory 0.55 s flicker telegraph and forgiving hitboxes. | `src/entities/Firewall.ts` |
| **Corruption Wave** | Accelerating static wall in `1-5` that resets a fair gap behind checkpoints on respawn. | `src/entities/CorruptionWave.ts` |
| **CORRUPTOR (Boss)** | 3-phase, 6-hit boss cycling Pillars, Sweep, Volley, and Summon attacks before exposing its cyan core. | `src/systems/bossLogic.ts`, `src/entities/Boss.ts` |
| **ECHO Ghost** | 50 ms position recorder (excluding pauses) that replays your personal best with live relay splits. | `src/systems/GhostRecorder.ts`, `src/entities/Echo.ts` |
| **Lost Packets** | One hidden `?` flicker secret per sector worth +250 pts toward S/A/B/C rank. | `src/entities/Secret.ts` |

---

## AI Features (Optional Bonus) and Offline Behaviour

All three AI features work **completely offline** with zero network requests when `.env.local` is not configured (`aiEnabled()` in `src/ai/client.ts`).

| Feature | Offline Behaviour (Default) | With AI Gateway (`.env.local`) | Module |
| :--- | :--- | :--- | :--- |
| **ORACLE** | Rule engine detects repeated death causes/clusters and shows rotating `◈ ORACLE` hints immediately. | Rephrases hints in character via `ask()` (4 s timeout), caches valid replies (`ORACLE·AI`), never blocks gameplay. | `src/ai/oracle.ts` |
| **Glitch Room** | Daily/incrementing `mulberry32` seeded generator builds rooms from tested chunks; verified over 200 seeds. | LLM outputs a JSON plan (`isRoomPlan`) of chunk names, theme & lines—validated by `validateLevel` + `levelLint`. | `src/ai/glitchRoom.ts` |
| **GL1TCH NPC** | Rule-based templates react immediately to deaths, echo pace, shards, and secrets + post-run debrief. | Rewrites 1–3 plain lines in GL1TCH's voice (`ask()`, 3.5 s timeout) and caches per context; disables failed contexts. | `src/ai/keeperTalk.ts` |

To test live AI locally, copy `.env.example` to `.env.local`, set `VITE_AI_BASE_URL=/llm/v1`, `VITE_AI_API_KEY`, `VITE_AI_MODEL`, and `FREELLMAPI_URL`, then restart `npm run dev` (see `docs/AI.md`). **Never commit `.env.local`.**

---

## Polish, Audio & Tests

- **Game Feel:** Coyote time, jump buffering, variable jump height, squash-and-stretch, hitstop, screen shake, dust/pickup/goal particles, and glitch-bar scene transitions.
- **Procedural Audio:** 100% Web Audio API synthesised SFX and **per-sector dynamic music** (menu theme, sector tracks, and 150 BPM CORRUPTOR boss theme).
- **Tests (`npm run check`):**
  - **143 Unit Tests** across 20 Vitest files (`tests/unit/`): boss state machine, ECHO encoding, badges/skins/streaks, ORACLE/Glitch Room/GL1TCH offline & mocked-AI fallbacks, reachability lint, hazard timing, saves, and physics helpers.
  - **16 E2E Tests** across Playwright specs (`tests/e2e/`): full CORRUPTOR fight, ECHO ghost racing, Assist Mode, Archive, Daily Run, offline zero-network verification, and zero console errors.

<details>
<summary><strong>Starter Bugs Fixed & Project Map</strong> (click to expand)</summary>

### Starter Bugs Fixed

| Bug | Fix |
| :--- | :--- |
| Arrow keys and Space ignored in menus (`InputManager` cancelled events) | Phaser key capture prevents page scroll without cancelling menu events (`src/main.ts`) |
| Shards/score farmable by dying; no checkpoints | Relay checkpoints with progress snapshot rollback on death |
| Hero could walk off left/right world bounds into the void | World bounds collide on left and right |
| Quick play in Level Select used stale locked cards after `U` | Card list resets in `create()` across scene restarts |
| Hit on last life left a survival window | Last-life hit properly triggers death and Game Over |
| New toast faded early by previous toast timer | Each toast cancels the prior timer |
| Spring launch cut short by releasing jump | Spring launches always reach full height |
| Multiple goals in a level counted repeatedly | Only the first goal triggers completion |
| Level Select overflowed with more stages | Wraps cleanly into rows with Up/Down navigation |
| Result screen totals & alignment off | Corrected totals, timing, deaths, and two-column alignment |

### Project Map

```text
src/ai/          client.ts, oracle.ts, glitchRoom.ts, keeperTalk.ts
src/core/        textures.ts (procedural art), background.ts, sfx.ts (Web Audio synth)
src/entities/    Glyph.ts, Boss.ts, Echo.ts, Checkpoint.ts, DashCrystal.ts,
                 Firewall.ts, CorruptionWave.ts, Secret.ts, Bolt.ts, enemies/Drone.ts
src/systems/     bossLogic.ts, GhostRecorder.ts, progression.ts, settings.ts,
                 DashMeter.ts, CipherPhase.ts, CipherBlocks.ts, hazardLogic.ts, rank.ts, GameState.ts
src/scenes/      BootScene, LevelSelectScene, GameScene, HudScene, PauseScene,
                 ResultScene, SettingsScene, ArchiveScene, EndingScene
src/levels/      world1/1-1.json … 1-6.json (see docs/LEVEL_FORMAT.md)
src/utils/       levelLint.ts, validateLevel.ts, levelStats.ts, format.ts
```

</details>

---

## Credits

- **Engine & Tooling:** [Phaser 3](https://phaser.io) (MIT), TypeScript, Vite, Vitest, and Playwright.
- **Visuals & Audio:** 100% procedurally generated at runtime via HTML5 Canvas (`src/core/textures.ts`, `src/core/background.ts`) and Web Audio API (`src/core/sfx.ts`)—no external art or audio files used.
- **Starter Kit:** Decodify starter from the Decode December Hackathon organizers.
- **Development:** Built with assistance from AI coding tools; every module was reviewed, tested, and verified via `npm run check`.
