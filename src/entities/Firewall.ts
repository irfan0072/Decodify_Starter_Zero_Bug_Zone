import Phaser from 'phaser';
import { settings } from '@/systems/settings';
import { DEPTH, GAME } from '@/config/game';
import { sfx } from '@/core/sfx';
import { firewallState, type FirewallState, type FirewallTiming } from '@/systems/hazardLogic';
import type { GameScene } from '@/scenes/GameScene';

export interface FirewallOptions {
  /** Beam length in tiles. Default 3. */
  length?: number;
  /** `'v'` (default): beam goes down from the tile. `'h'`: goes right. */
  dir?: 'v' | 'h';
  on?: number;
  off?: number;
  offset?: number;
}

const COLOR = 0xff3d8b;
const WARN_MS = 550;
const THICKNESS = 10;

/**
 * Firewall gate: a laser beam that switches on and off on a fixed rhythm.
 * Before every burn it flickers for 0.55 s, so the timing is learnable and
 * never a surprise. Touching a burning beam is fatal.
 *
 * Placed by its first tile; `length` tiles long, down (`v`) or right (`h`).
 */
export class Firewall extends Phaser.GameObjects.Rectangle {
  declare body: Phaser.Physics.Arcade.StaticBody;

  mode: FirewallState = 'off';
  private timing: FirewallTiming;
  private elapsed = 0;
  private beam: Phaser.GameObjects.Graphics;
  private vertical: boolean;
  private lengthPx: number;

  constructor(scene: GameScene, x: number, y: number, options: FirewallOptions = {}) {
    const length = Math.max(1, Math.round(options.length ?? 3));
    const vertical = (options.dir ?? 'v') !== 'h';
    const lengthPx = length * GAME.TILE_SIZE;
    const half = GAME.TILE_SIZE / 2;
    // Centre of the whole beam, from the centre of its first tile.
    const cx = vertical ? x : x - half + lengthPx / 2;
    const cy = vertical ? y - half + lengthPx / 2 : y;
    super(scene, cx, cy, vertical ? THICKNESS : lengthPx, vertical ? lengthPx : THICKNESS, 0, 0);

    this.vertical = vertical;
    this.lengthPx = lengthPx;
    this.timing = {
      onMs: Math.max(100, Number(options.on ?? 1200)),
      offMs: Math.max(WARN_MS + 200, Number(options.off ?? 1600)),
      warnMs: WARN_MS,
      offsetMs: Number(options.offset ?? 0),
    };

    scene.add.existing(this);
    scene.physics.add.existing(this, true);
    // Slightly thinner hitbox than the drawn beam: grazes are forgiven.
    this.body.setSize(
      vertical ? THICKNESS - 4 : lengthPx - 6,
      vertical ? lengthPx - 6 : THICKNESS - 4,
    );
    scene.groups.lasers.add(this);
    this.addToUpdateList();

    this.beam = scene.add.graphics().setDepth(DEPTH.hazards + 1);
    this.drawEmitters(scene);
    this.once('destroy', () => this.beam.destroy());
    this.apply(firewallState(0, this.timing), true);
  }

  get lethal(): boolean {
    return this.mode === 'on';
  }

  preUpdate(_time: number, delta: number): void {
    // Assist Mode slows the whole game, hazard clocks included.
    this.elapsed += Math.min(delta, 100) * settings.value.speed;
    this.apply(firewallState(this.elapsed, this.timing), false);
  }

  private apply(next: FirewallState, force: boolean): void {
    if (next !== this.mode || force) {
      if (next === 'on' && !force && this.onScreen()) sfx.play('zap');
      this.mode = next;
      this.body.enable = next === 'on';
    }
    this.draw();
  }

  private onScreen(): boolean {
    const view = this.scene.cameras.main.worldView;
    return Phaser.Geom.Rectangle.Overlaps(view, this.getBounds());
  }

  private draw(): void {
    const g = this.beam;
    g.clear();
    const left = this.x - this.width / 2;
    const top = this.y - this.height / 2;
    if (this.mode === 'off') {
      g.fillStyle(COLOR, 0.12);
      this.dotted(g, left, top);
      return;
    }
    if (this.mode === 'warn') {
      const on = Math.floor(this.elapsed / 70) % 2 === 0;
      g.fillStyle(COLOR, on ? 0.55 : 0.15);
      if (this.vertical) g.fillRect(this.x - 1, top, 2, this.lengthPx);
      else g.fillRect(left, this.y - 1, this.lengthPx, 2);
      return;
    }
    const pulse = 0.75 + 0.25 * Math.sin(this.elapsed / 40);
    g.fillStyle(COLOR, 0.35 * pulse);
    g.fillRect(
      left - 3,
      top - (this.vertical ? 0 : 3),
      this.width + 6,
      this.height + (this.vertical ? 0 : 6),
    );
    g.fillStyle(COLOR, pulse);
    g.fillRect(left, top, this.width, this.height);
    g.fillStyle(0xffffff, 0.9);
    if (this.vertical) g.fillRect(this.x - 1, top, 2, this.lengthPx);
    else g.fillRect(left, this.y - 1, this.lengthPx, 2);
  }

  private dotted(g: Phaser.GameObjects.Graphics, left: number, top: number): void {
    for (let i = 4; i < this.lengthPx; i += 10) {
      if (this.vertical) g.fillRect(this.x - 1, top + i, 2, 4);
      else g.fillRect(left + i, this.y - 1, 4, 2);
    }
  }

  /** Two emitter boxes at the ends of the beam. */
  private drawEmitters(scene: Phaser.Scene): void {
    const g = scene.add.graphics().setDepth(DEPTH.hazards + 2);
    const half = this.lengthPx / 2;
    const ends = this.vertical
      ? [
          [this.x, this.y - half],
          [this.x, this.y + half],
        ]
      : [
          [this.x - half, this.y],
          [this.x + half, this.y],
        ];
    for (const [ex, ey] of ends) {
      g.fillStyle(0x2a3352, 1);
      g.fillRect(ex - 7, ey - 5, 14, 10);
      g.fillStyle(COLOR, 1);
      g.fillRect(ex - 3, ey - 2, 6, 4);
    }
    this.once('destroy', () => g.destroy());
  }
}
