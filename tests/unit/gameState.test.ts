import { beforeEach, describe, expect, it } from 'vitest';
import { GameState, STARTING_LIVES } from '@/systems/GameState';

describe('GameState', () => {
  let state: GameState;

  beforeEach(() => {
    state = new GameState();
    state.startRun('1-1');
  });

  it('starts a run with full lives and empty counters', () => {
    expect(state.lives).toBe(STARTING_LIVES);
    expect(state.coins).toBe(0);
    expect(state.score).toBe(0);
    expect(state.deaths).toBe(0);
    expect(state.checkpoint).toBeNull();
  });

  it('rolls coins and score back to the level start on respawn without a checkpoint', () => {
    state.markCollected(3);
    state.addCoin();
    state.addScore(100);
    state.respawn();

    expect(state.coins).toBe(0);
    expect(state.score).toBe(0);
    expect(state.levelCoins).toBe(0);
    expect(state.isCollected(3)).toBe(false);
  });

  it('keeps everything collected before the checkpoint and rolls back the rest', () => {
    state.markCollected(1);
    state.addCoin();
    expect(state.activateCheckpoint(7, 320, 448)).toBe(true);

    state.markCollected(2);
    state.addCoin();
    state.addScore(100);
    state.respawn();

    expect(state.coins).toBe(1);
    expect(state.score).toBe(10);
    expect(state.isCollected(1)).toBe(true);
    expect(state.isCollected(2)).toBe(false);
    expect(state.checkpoint).toEqual({ id: 7, x: 320, y: 448 });
  });

  it('cannot farm the same pickup twice', () => {
    expect(state.markCollected(4)).toBe(true);
    expect(state.markCollected(4)).toBe(false);
    // Objects without a uid are never blocked.
    expect(state.markCollected(undefined)).toBe(true);
  });

  it('ignores re-touching the active checkpoint', () => {
    expect(state.activateCheckpoint(5, 0, 0)).toBe(true);
    expect(state.activateCheckpoint(5, 0, 0)).toBe(false);
    expect(state.activateCheckpoint(9, 10, 10)).toBe(true);
  });

  it('restartLevel rolls back the abandoned attempt and clears checkpoint, timer and deaths', () => {
    state.addCoin();
    state.activateCheckpoint(2, 0, 0);
    state.recordDeath('spike', 10, 20);
    state.tick(1000);
    state.restartLevel('1-1');

    expect(state.coins).toBe(0);
    expect(state.score).toBe(0);
    expect(state.checkpoint).toBeNull();
    expect(state.deaths).toBe(0);
    expect(state.levelTimeMs).toBe(0);
  });

  it('carries run totals into the next level but resets per-level counters', () => {
    state.addCoin();
    state.recordDeath('fall', 0, 0);
    state.enterLevel('1-2');

    expect(state.coins).toBe(1);
    expect(state.levelCoins).toBe(0);
    expect(state.deaths).toBe(0);
    expect(state.currentLevelId).toBe('1-2');

    // Dying in 1-2 must not roll back what was earned in 1-1.
    state.respawn();
    expect(state.coins).toBe(1);
  });

  it('records deaths with their cause, keeps the timer across respawns', () => {
    state.tick(200);
    state.recordDeath('enemy', 64, 96);
    state.respawn();
    state.tick(100);

    expect(state.deaths).toBe(1);
    expect(state.deathLog).toEqual([{ cause: 'enemy', x: 64, y: 96 }]);
    expect(state.levelTimeMs).toBe(300);
  });

  it('caps huge frame gaps and ignores invalid deltas', () => {
    state.tick(10_000);
    state.tick(-5);
    state.tick(Number.NaN);
    expect(state.levelTimeMs).toBe(250);
  });

  it('never drops lives below zero', () => {
    for (let i = 0; i < STARTING_LIVES + 2; i++) state.loseLife();
    expect(state.lives).toBe(0);
    expect(state.loseLife()).toBe(false);
  });
});
