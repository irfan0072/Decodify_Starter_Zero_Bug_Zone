import Phaser from 'phaser';
import { settings } from '@/systems/settings';
import { DEPTH, HUD_BAR_HEIGHT } from '@/config/game';
import { waveEdgeX, type WaveConfig } from '@/systems/hazardLogic';
import type { GameScene } from '@/scenes/GameScene';

const BODY = 0x2a0420;
const EDGE = 0xff3d8b;

/**
 * The Corruption Wave: a wall of static that sweeps the level from left to
 * right and erases everything behind it. Outrun it.
 *
 * It waits `delayMs` after every (re)spawn, then accelerates to its cruising
 * speed. After a checkpoint respawn it restarts a fixed gap behind the
 * checkpoint (see `waveStartX`), so the chase is always winnable.
 *
 * The scene reads `edgeX` and kills the hero when they fall behind it.
 */
export class CorruptionWave extends Phaser.GameObjects.Graphics {
  private elapsed = 0;
  private config: WaveConfig;
  private heightPx: number;
  private seed = 1;
  edgeX: number;

  constructor(scene: GameScene, config: WaveConfig, heightPx: number) {
    super(scene);
    this.config = config;
    this.heightPx = heightPx;
    this.edgeX = config.startX;
    scene.add.existing(this);
    this.setDepth(DEPTH.effects + 2);
    this.addToUpdateList();
  }

  /** Has the wave started moving yet? */
  get moving(): boolean {
    return this.elapsed > this.config.delayMs;
  }

  preUpdate(_time: number, delta: number): void {
    // Assist Mode slows the whole game, hazard clocks included.
    this.elapsed += Math.min(delta, 100) * settings.value.speed;
    this.edgeX = waveEdgeX(this.elapsed, this.config);
    this.draw();
  }

  private rand(): number {
    this.seed = (this.seed * 16807) % 2147483647;
    return this.seed / 2147483647;
  }

  private draw(): void {
    this.clear();
    const cam = this.scene.cameras.main;
    const left = Math.max(0, cam.scrollX - 20);
    const edge = this.edgeX;
    if (edge <= left) return;
    // Start below the HUD strip so the static never bleeds through the shards /
    // score bar. The kill check uses edgeX only, so this is purely visual.
    const top = Math.max(0, cam.scrollY + HUD_BAR_HEIGHT / cam.zoom);
    const bottom = Math.max(top, this.heightPx);
    const span = bottom - top;

    this.seed = 1 + (Math.floor(this.elapsed / 60) % 997);

    this.fillStyle(BODY, 0.92);
    this.fillRect(left, top, edge - left, span);

    // Static noise inside the wall.
    for (let i = 0; i < 40; i++) {
      const y = top + this.rand() * span;
      const x = left + this.rand() * (edge - left);
      this.fillStyle(this.rand() < 0.5 ? EDGE : 0xffffff, 0.12 + this.rand() * 0.2);
      this.fillRect(x, y, 6 + this.rand() * 40, 2);
    }

    // Jagged, glitching leading edge.
    for (let y = top; y < bottom; y += 8) {
      const reach = 4 + this.rand() * 22;
      this.fillStyle(EDGE, 0.85);
      this.fillRect(edge - 2, y, reach, 6);
      if (this.rand() < 0.25) {
        this.fillStyle(0xffffff, 0.9);
        this.fillRect(edge + reach, y + 2, 4 + this.rand() * 10, 2);
      }
    }
    if (!this.moving) {
      // Gathering: a pulsing line where the wave will start.
      const pulse = 0.4 + 0.4 * Math.sin(this.elapsed / 90);
      this.fillStyle(EDGE, pulse);
      this.fillRect(edge, top, 3, span);
    }
  }
}
