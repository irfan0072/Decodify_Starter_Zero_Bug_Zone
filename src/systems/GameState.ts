import { bus } from '@/core/EventBus';
import type { DeathCause } from '@/types';

export const STARTING_LIVES = 3;

/** The parts of the run that roll back when the player respawns. */
interface ProgressSnapshot {
  coins: number;
  score: number;
  levelCoins: number;
  levelSecrets: number;
  collected: number[];
}

export interface CheckpointState {
  /** Spawn index of the checkpoint object in the level JSON. */
  id: number;
  /** Respawn position in pixels. */
  x: number;
  y: number;
}

export interface DeathRecord {
  cause: DeathCause;
  /** Where the player died, in pixels. */
  x: number;
  y: number;
}

/**
 * Run state that must survive a scene restart: lives, coins, score, the
 * active checkpoint, the level timer and the death log.
 *
 * Kept as a module singleton on purpose — restarting the GameScene (death,
 * retry) should not wipe the run. The class is exported so tests can create
 * a fresh instance.
 *
 * Anti-farming rule: everything collected after the last checkpoint is rolled
 * back on death, and everything collected before it stays collected (those
 * pickups are not respawned). Score can never be earned twice.
 */
export class GameState {
  lives = STARTING_LIVES;
  /** Coins collected across the whole run (shown in the HUD). */
  coins = 0;
  score = 0;
  /** Coins collected in the current level (saved as the level best). */
  levelCoins = 0;
  /** Secrets found in the current level. */
  levelSecrets = 0;
  currentLevelId = '';

  /** Milliseconds spent playing the current level (pauses excluded). */
  levelTimeMs = 0;
  /** Deaths in the current level attempt. */
  deaths = 0;
  /** Recent deaths in the current level attempt, newest last. */
  deathLog: DeathRecord[] = [];
  checkpoint: CheckpointState | null = null;
  /** Boss phase reached in this attempt: a respawn restarts the fight there. */
  bossPhase = 0;
  /** Assist Mode was on at some point during this attempt. */
  assisted = false;
  /** Spawn indices of pickups already collected in this level attempt. */
  readonly collected = new Set<number>();

  private entrySnapshot: ProgressSnapshot = this.capture();
  private checkpointSnapshot: ProgressSnapshot = this.capture();

  startRun(levelId: string): void {
    this.lives = STARTING_LIVES;
    this.coins = 0;
    this.score = 0;
    this.enterLevel(levelId);
  }

  /** Entering a level keeps lives/score and resets every per-level counter. */
  enterLevel(levelId: string): void {
    this.currentLevelId = levelId;
    this.levelCoins = 0;
    this.levelSecrets = 0;
    this.collected.clear();
    this.resetAttempt();
    this.entrySnapshot = this.capture();
    this.checkpointSnapshot = this.entrySnapshot;
  }

  /**
   * Restart the level from the very beginning (R key, pause menu, first
   * load). Anything earned during an abandoned attempt is rolled back first.
   */
  restartLevel(levelId: string): void {
    if (levelId !== this.currentLevelId) {
      this.enterLevel(levelId);
      return;
    }
    this.restore(this.entrySnapshot);
    this.resetAttempt();
    this.checkpointSnapshot = this.entrySnapshot;
    this.emitAll();
  }

  /** Called after a death that still leaves lives: roll back to the checkpoint. */
  respawn(): void {
    this.restore(this.checkpointSnapshot);
    this.emitAll();
  }

  /** Returns true when this is a new checkpoint (not the one already active). */
  activateCheckpoint(id: number, x: number, y: number): boolean {
    if (this.checkpoint?.id === id) return false;
    this.checkpoint = { id, x, y };
    this.checkpointSnapshot = this.capture();
    return true;
  }

  recordDeath(cause: DeathCause, x: number, y: number): void {
    this.deaths += 1;
    this.deathLog.push({ cause, x, y });
    if (this.deathLog.length > 50) this.deathLog.shift();
  }

  /** Advance the level timer. Large frame gaps (tab switch) are capped. */
  tick(deltaMs: number): void {
    if (deltaMs > 0 && Number.isFinite(deltaMs)) this.levelTimeMs += Math.min(deltaMs, 250);
  }

  /** Has pickup `uid` already been collected in this attempt? */
  isCollected(uid: number | undefined): boolean {
    return uid !== undefined && this.collected.has(uid);
  }

  /** Collect pickup `uid` once. Returns false when it was already collected. */
  markCollected(uid: number | undefined): boolean {
    if (uid === undefined) return true;
    if (this.collected.has(uid)) return false;
    this.collected.add(uid);
    return true;
  }

  addCoin(): void {
    this.coins += 1;
    this.levelCoins += 1;
    this.addScore(10);
    bus.emit('coins:changed', { coins: this.coins });
  }

  foundSecret(): void {
    this.levelSecrets += 1;
    this.addScore(250);
  }

  addScore(points: number): void {
    this.score += points;
    bus.emit('score:changed', { score: this.score });
  }

  /** Returns true when the player still has lives left. */
  loseLife(): boolean {
    this.lives = Math.max(0, this.lives - 1);
    bus.emit('lives:changed', { lives: this.lives });
    return this.lives > 0;
  }

  reset(): void {
    this.lives = STARTING_LIVES;
    this.coins = 0;
    this.score = 0;
    this.levelCoins = 0;
    this.levelSecrets = 0;
    this.currentLevelId = '';
    this.collected.clear();
    this.resetAttempt();
    this.entrySnapshot = this.capture();
    this.checkpointSnapshot = this.entrySnapshot;
  }

  private resetAttempt(): void {
    this.bossPhase = 0;
    this.assisted = false;
    this.levelTimeMs = 0;
    this.deaths = 0;
    this.deathLog = [];
    this.checkpoint = null;
  }

  private capture(): ProgressSnapshot {
    return {
      coins: this.coins,
      score: this.score,
      levelCoins: this.levelCoins,
      levelSecrets: this.levelSecrets,
      collected: [...this.collected],
    };
  }

  private restore(snapshot: ProgressSnapshot): void {
    this.coins = snapshot.coins;
    this.score = snapshot.score;
    this.levelCoins = snapshot.levelCoins;
    this.levelSecrets = snapshot.levelSecrets;
    this.collected.clear();
    snapshot.collected.forEach((uid) => this.collected.add(uid));
  }

  private emitAll(): void {
    bus.emit('coins:changed', { coins: this.coins });
    bus.emit('score:changed', { score: this.score });
    bus.emit('lives:changed', { lives: this.lives });
  }
}

export const gameState = new GameState();
