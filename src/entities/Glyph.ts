import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { TUNING } from '@/config/physics';
import { bus } from '@/core/EventBus';
import { sfx } from '@/core/sfx';
import { PLAYER_ANIM, Player } from '@/entities/Player';
import { input } from '@/systems/InputManager';
import { DashMeter, type DashConfig } from '@/systems/DashMeter';
import type { PlayerSpec } from '@/content/player';

const DASH_BUFFER_MS = 100;
const TRAIL_EVERY_MS = 22;
const EMPTY_TINT = 0x8f9bbf;

function dashConfig(): DashConfig {
  return { durationMs: TUNING.dashMs, cooldownMs: TUNING.dashCooldownMs, maxCharges: 1 };
}

/**
 * GLYPH, the decoder bot: the reference controller plus the **Data Dash**.
 *
 * - `Shift` / `X` / `K` dashes horizontally (held direction, else facing).
 * - The dash ignores gravity for `TUNING.dashMs`, then hands back control at
 *   full run speed.
 * - One charge. Landing refills it; Dash Glyph pickups refill it mid-air.
 * - The hero turns grey-blue while the charge is spent, so the state is
 *   always readable without looking at the HUD.
 */
export class Glyph extends Player {
  readonly meter = new DashMeter(dashConfig());
  private dashBuffer = 0;
  private trailTimer = 0;
  private reportedCharges = -1;
  private emptyTinted = false;
  private squashTween?: Phaser.Tweens.Tween;
  private aura: Phaser.GameObjects.Arc;

  constructor(scene: Phaser.Scene, x: number, y: number, spec: PlayerSpec) {
    super(scene, x, y, spec);
    this.aura = scene.add
      .circle(x, y + 4, 15, 0x5cf2ff, 0.14)
      .setDepth(DEPTH.player - 1)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.once('destroy', () => this.aura.destroy());
  }

  override update(time: number, delta: number): void {
    if (this.dead) return;

    this.meter.setConfig(dashConfig());
    const onGround = this.body.blocked.down;
    if (this.meter.update(delta, onGround)) this.endDash();

    if (input.consumeDash()) this.dashBuffer = DASH_BUFFER_MS;
    else this.dashBuffer = Math.max(0, this.dashBuffer - delta);

    if (this.dashBuffer > 0 && !this.meter.dashing) {
      const held = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      if (this.meter.start(held !== 0 ? held : this.direction)) {
        this.dashBuffer = 0;
        this.beginDash();
      }
    }

    if (this.meter.dashing) {
      const dir = this.meter.direction;
      const blocked = dir < 0 ? this.body.blocked.left : this.body.blocked.right;
      if (blocked) {
        this.meter.cancel();
        this.endDash();
      } else {
        this.body.setVelocity(dir * TUNING.dashSpeed, 0);
        this.leaveTrail(delta);
        this.reportCharges();
        return;
      }
    }

    super.update(time, delta);
    this.updateEmptyTint(onGround);
    this.updatePolish(time);
    this.reportCharges();
  }

  private updatePolish(time: number): void {
    const vx = this.body.velocity.x;
    const targetRot = this.meter.dashing
      ? this.meter.direction * 0.14
      : Phaser.Math.Clamp(vx / 3200, -0.08, 0.08);
    this.setRotation(Phaser.Math.Linear(this.rotation, targetRot, 0.25));

    const ready = this.meter.charges > 0;
    this.aura.setPosition(this.x, this.y + 4);
    this.aura.setVisible(!this.dead);
    this.aura.setFillStyle(
      ready ? 0x5cf2ff : 0x5d6b8c,
      ready ? 0.14 + 0.05 * Math.sin(time / 160) : 0.05,
    );
  }

  /** Squash-and-stretch: snap to (sx, sy) and spring back to normal. */
  squash(sx: number, sy: number, ms = 160): void {
    this.squashTween?.stop();
    this.setScale(sx, sy);
    this.squashTween = this.scene.tweens.add({
      targets: this,
      scaleX: 1,
      scaleY: 1,
      duration: ms,
      ease: 'Quad.easeOut',
    });
  }

  protected override onJump(): void {
    super.onJump();
    this.squash(0.78, 1.24);
  }

  protected override onLand(impactSpeed: number): void {
    super.onLand(impactSpeed);
    const k = Math.min(1, (impactSpeed - 260) / 700);
    this.squash(1.12 + 0.2 * k, 0.88 - 0.16 * k, 180);
    this.emit('land', impactSpeed);
  }

  override refillDash(): boolean {
    const refilled = this.meter.refill();
    if (refilled) {
      this.flash(0x5cf2ff);
      this.pulseRing(0x5cf2ff, 22);
    }
    return refilled;
  }

  override hurt(fromX: number, time: number): boolean {
    if (this.meter.dashing) {
      this.meter.cancel();
      this.endDash();
    }
    return super.hurt(fromX, time);
  }

  override kill(): void {
    this.meter.cancel();
    super.kill();
  }

  private beginDash(): void {
    const dir = this.meter.direction;
    this.body.setAllowGravity(false);
    this.body.setMaxVelocity(Math.max(TUNING.dashSpeed, TUNING.maxRun * 2.2), TUNING.maxFall);
    this.body.setVelocity(dir * TUNING.dashSpeed, 0);
    this.setFlipX(dir < 0);
    this.play(PLAYER_ANIM.jump, true);
    this.trailTimer = 0;
    this.squashTween?.stop();
    this.setScale(1.25, 0.8);
    sfx.play('dash');
    this.pulseRing(0x5cf2ff, 26);
    this.emit('dash', dir);
  }

  private pulseRing(color: number, radius: number): void {
    const ring = this.scene.add
      .circle(this.x, this.y, 8, color, 0.12)
      .setStrokeStyle(2, color, 0.9)
      .setDepth(DEPTH.effects)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.scene.tweens.add({
      targets: ring,
      scale: radius / 8,
      alpha: 0,
      duration: 220,
      ease: 'Quad.easeOut',
      onComplete: () => ring.destroy(),
    });
  }

  private endDash(): void {
    this.body.setAllowGravity(true);
    this.body.setVelocityX(this.meter.direction * TUNING.maxRun);
    this.squash(1.1, 0.92, 120);
  }

  private leaveTrail(delta: number): void {
    this.trailTimer -= delta;
    if (this.trailTimer > 0) return;
    this.trailTimer = TRAIL_EVERY_MS;
    const ghost = this.scene.add
      .image(this.x, this.y, this.texture.key, this.frame.name)
      .setFlipX(this.flipX)
      .setTint(0x5cf2ff)
      .setAlpha(0.55)
      .setDepth(DEPTH.player - 1)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.scene.tweens.add({
      targets: ghost,
      alpha: 0,
      scaleX: 0.6,
      duration: 220,
      onComplete: () => ghost.destroy(),
    });
  }

  private updateEmptyTint(onGround: boolean): void {
    const empty = !onGround && this.meter.charges === 0 && !this.meter.dashing;
    if (empty === this.emptyTinted) return;
    this.emptyTinted = empty;
    if (empty) this.setTint(EMPTY_TINT);
    else this.clearTint();
  }

  private flash(color: number): void {
    this.emptyTinted = false;
    this.setTintFill(color);
    this.scene.time.delayedCall(70, () => {
      if (this.active && !this.dead) this.clearTint();
    });
  }

  private reportCharges(): void {
    if (this.meter.charges === this.reportedCharges) return;
    this.reportedCharges = this.meter.charges;
    bus.emit('dash:changed', { charges: this.meter.charges, max: 1 });
  }
}
