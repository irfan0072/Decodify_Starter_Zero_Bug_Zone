# Demo video script (about 4:30)

The script follows the recommended structure: 40% gameplay, 30% architecture, 20% AI proof and 10% closing. Record at 1280×720 or larger with sound on. Clear saved progress first: press `R` twice on the title screen.

## 0:00–2:00 Gameplay

| Time | On screen                                                           | Say                                                                                                        |
| :--- | :------------------------------------------------------------------ | :--------------------------------------------------------------------------------------------------------- |
| 0:00 | Title screen with the glitch logo                                   | "Decodify: Signal Lost. Six sectors, one boss, a daily room, and your own ghost to race."                  |
| 0:10 | 1-1: typed story line, run, stomp, checkpoint                       | "Every sector opens with a line of story. Relays save your progress, and you cannot farm points by dying." |
| 0:25 | Result screen, then `R`                                             | "The run was recorded. Now I race my echo."                                                                |
| 0:35 | 1-1 again: the ECHO ghost, and the relay toast `ECHO −0.80s`        | "Every relay shows my split against my best run, like a speedrun timer."                                   |
| 0:50 | 1-3: cipher blocks flip on every jump                               | "Cipher blocks swap on each jump. A block never turns solid inside you."                                   |
| 1:05 | 1-5: Corruption Wave chase                                          | "The wave speeds up. A respawn restarts it a fixed distance behind you."                                   |
| 1:20 | 1-6: the CORRUPTOR. Show pillars widening, the sweep filling, a hit | "Every attack is announced. The columns widen, the band fills up. When the core glows cyan, hit it."       |
| 1:50 | Phase change toast `+1 ♥`, defeat, the exit opens, epilogue         | "Three phases, each faster. A phase break gives back a life. Then the epilogue."                           |

## 2:00–3:30 Architecture

| Time | On screen                                                 | Say                                                                                                                                |
| :--- | :-------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------- |
| 2:00 | `src/systems/bossLogic.ts`                                | "The boss is a pure state machine. Phaser only draws it."                                                                          |
| 2:20 | `tests/unit/bossLogic.test.ts`: "announces every strike…" | "Tests prove every strike has a full telegraph, and hits count only while the core is open."                                       |
| 2:40 | `src/systems/GhostRecorder.ts`                            | "The echo samples on a 50 ms grid of level time, so it stays in sync across respawns. It is packed as int16, about 7 KB a minute." |
| 3:00 | `src/utils/levelLint.ts` and `npm run validate`           | "Every level, including generated ones, passes a reachability check."                                                              |
| 3:15 | Terminal: `npm run check` ends green                      | "140 unit tests, 16 browser tests, and a green check gate."                                                                        |

## 3:30–4:30 AI and offline proof

| Time | On screen                                                         | Say                                                                                     |
| :--- | :---------------------------------------------------------------- | :-------------------------------------------------------------------------------------- |
| 3:30 | Gateway running, `npm run dev`, die twice on spikes in 1-1        | "ORACLE spots the pattern, and the model rewords the hint: `ORACLE·AI`."                |
| 3:45 | GL1TCH NPC after a respawn; the debrief line on the result screen | "GL1TCH reacts to this run: deaths, pace against my echo, shards."                      |
| 3:55 | Level select: the G-1 card says `AI DAILY`                        | "The Daily Run room was designed by the model and checked by the same validator."       |
| 4:05 | **Stop the gateway**, reload, repeat the same steps               | "Gateway off: the same features run on the offline rules, with no stall and no errors." |

## 4:30–5:00 Closing

"Decodify is a full game, not only a set of levels: a boss finale, a ghost to race, badges, skins, a daily streak and Assist Mode, all procedural, all tested, and playable offline. Judges: press `U` on level select, then `6` for the boss."
