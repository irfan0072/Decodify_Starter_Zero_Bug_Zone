import Phaser from 'phaser';
import { CipherPhase, rectsOverlap, type Phase, type Rect } from '@/systems/CipherPhase';

const SOLID_ALPHA = 1;
const GHOST_ALPHA = 0.2;
const PENDING_ALPHA = 0.55;

interface CipherRun {
  family: Phase;
  rect: Phaser.GameObjects.Rectangle;
  body: Phaser.Physics.Arcade.StaticBody;
  images: Phaser.GameObjects.Image[];
  /** Should be solid, but the hero is inside it: stays a ghost until they leave. */
  pending: boolean;
}

/**
 * Runtime side of Cipher Blocks: owns the static bodies and tile images of
 * both block families and switches them when the phase flips.
 *
 * The rules (which family is solid, the overlap test) live in the pure
 * `CipherPhase` module; this class only applies them to Phaser objects.
 */
export class CipherBlocks {
  readonly group: Phaser.Physics.Arcade.StaticGroup;
  readonly state = new CipherPhase('A');
  private runs: CipherRun[] = [];

  constructor(private scene: Phaser.Scene) {
    this.group = scene.physics.add.staticGroup();
  }

  /** Does this level contain any cipher blocks at all? */
  get present(): boolean {
    return this.runs.length > 0;
  }

  get phase(): Phase {
    return this.state.phase;
  }

  /** Register one horizontal run of blocks (pixel rectangle + its tile images). */
  addRun(
    family: Phase,
    cx: number,
    cy: number,
    width: number,
    height: number,
    images: Phaser.GameObjects.Image[],
  ): void {
    const rect = this.scene.add.rectangle(cx, cy, width, height, 0x000000, 0);
    this.scene.physics.add.existing(rect, true);
    this.group.add(rect);
    const body = rect.body as Phaser.Physics.Arcade.StaticBody;
    const run: CipherRun = { family, rect, body, images, pending: false };
    this.runs.push(run);
    this.apply(run, this.state.isSolid(family), false);
  }

  /** Flip the phase. `hero` is the hero's body box, for the safety rule. */
  flip(hero: Rect): Phase {
    const phase = this.state.flip();
    for (const run of this.runs) {
      const solid = this.state.isSolid(run.family);
      run.pending = solid && rectsOverlap(hero, this.bounds(run));
      this.apply(run, solid && !run.pending, true);
    }
    return phase;
  }

  /** Activate pending blocks once the hero has stepped out of them. */
  update(hero: Rect, time: number): void {
    for (const run of this.runs) {
      if (!run.pending) continue;
      if (!this.state.isSolid(run.family)) {
        run.pending = false;
        continue;
      }
      if (rectsOverlap(hero, this.bounds(run))) {
        const flicker = PENDING_ALPHA + 0.2 * Math.sin(time / 50);
        run.images.forEach((image) => image.setAlpha(flicker));
        continue;
      }
      run.pending = false;
      this.apply(run, true, true);
    }
  }

  private bounds(run: CipherRun): Rect {
    const b = run.body;
    return { left: b.left, top: b.top, right: b.right, bottom: b.bottom };
  }

  private apply(run: CipherRun, solid: boolean, animate: boolean): void {
    run.body.enable = solid;
    const alpha = solid ? SOLID_ALPHA : run.pending ? PENDING_ALPHA : GHOST_ALPHA;
    for (const image of run.images) {
      this.scene.tweens.killTweensOf(image);
      image.setAlpha(alpha);
      if (animate && solid) {
        image.setScale(0.8);
        this.scene.tweens.add({
          targets: image,
          scale: 1,
          duration: 140,
          ease: 'Back.easeOut',
        });
      } else {
        image.setScale(solid ? 1 : 0.92);
      }
    }
  }
}
