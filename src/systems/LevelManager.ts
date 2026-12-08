import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { createEntity } from '@/core/Registry';
import { resolveTheme } from '@/config/theme';
import { TEX, themeTiles, type ThemeTileKeys } from '@/core/textures';
import { CipherBlocks } from '@/systems/CipherBlocks';
import { levelHeight, levelWidth, kindForChar } from '@/data/legend';
import { Spring } from '@/entities/Spring';
import { Spikes } from '@/entities/Spikes';
import { tileCenter } from '@/utils/math';
import type { GameScene } from '@/scenes/GameScene';
import type { Goal } from '@/entities/Goal';
import type { LevelDef, TileKind } from '@/types';

/**
 * Turns a level definition into a playable world.
 *
 * Responsibilities:
 *  - draw tiles
 *  - build *merged* static bodies for solid and one-way runs
 *  - place objects through the entity registry
 *  - answer `isSolidAt()` for enemies and other systems
 *
 * It knows nothing about the player, HUD, or scoring.
 */
export class LevelManager {
  readonly tileSize: number;
  readonly widthTiles: number;
  readonly heightTiles: number;
  readonly widthPx: number;
  readonly heightPx: number;

  readonly solids: Phaser.Physics.Arcade.StaticGroup;
  readonly oneways: Phaser.Physics.Arcade.StaticGroup;
  /** Phase-switching blocks (tile kinds `cipherA` / `cipherB`). */
  readonly cipher: CipherBlocks;

  goal?: Goal;

  private solidGrid = new Set<string>();
  private cipherImages = new Map<string, Phaser.GameObjects.Image>();
  private spawned: Phaser.GameObjects.GameObject[] = [];

  constructor(
    private scene: GameScene,
    private def: LevelDef,
  ) {
    this.tileSize = def.tileSize ?? GAME.TILE_SIZE;
    this.widthTiles = levelWidth(def);
    this.heightTiles = levelHeight(def);
    this.widthPx = this.widthTiles * this.tileSize;
    this.heightPx = this.heightTiles * this.tileSize;

    this.solids = scene.physics.add.staticGroup();
    this.oneways = scene.physics.add.staticGroup();
    this.cipher = new CipherBlocks(scene);
  }

  /**
   * @param skip Return true for a spawn index that must not be created
   *             (pickups already collected before the active checkpoint).
   */
  build(skip: (uid: number) => boolean = () => false): void {
    this.buildTiles();
    this.buildScenery();
    this.buildBodies();
    this.spawnObjects(skip);

    this.scene.physics.world.setBounds(0, 0, this.widthPx, this.heightPx);
  }

  /**
   * Procedural cyber scenario details: glowing floor relays, hanging cables
   * under floating rails, and distant server conduits so every sector feels alive.
   */
  private buildScenery(): void {
    const theme = resolveTheme(this.def.theme);
    const g = this.scene.add.graphics().setDepth(DEPTH.tiles - 1);

    for (let y = 0; y < this.heightTiles; y++) {
      for (let x = 0; x < this.widthTiles; x++) {
        const kind = this.kindAt(x, y);
        const px = tileCenter(x, this.tileSize);
        const py = tileCenter(y, this.tileSize);

        // Glowing hanging data cables beneath floating one-way ledges and solid overhangs.
        if (kind === 'oneway' && x % 4 === 1 && this.kindAt(x, y + 1) === null) {
          const drop = 14 + ((x * 7) % 18);
          g.lineStyle(1, theme.accent, 0.22);
          g.lineBetween(px, py - 2, px, py + drop);
          g.fillStyle(theme.accent, 0.55);
          g.fillCircle(px, py + drop, 2);
        }

        // Subtle cyber pylon antennas along long solid ground edges.
        if (
          kind === 'solid' &&
          this.kindAt(x, y - 1) === null &&
          this.kindAt(x, y - 2) === null &&
          x % 11 === 4 &&
          x > 2 &&
          x < this.widthTiles - 2
        ) {
          const h = 20 + ((x * 5) % 18);
          const topY = py - this.tileSize / 2;
          g.fillStyle(theme.tileLine, 0.65);
          g.fillRect(px - 1, topY - h, 2, h);
          g.fillStyle(theme.accent, 0.65);
          g.fillCircle(px, topY - h, 2.5);
        }
      }
    }
  }

  /** Tile coordinates -> centre of that tile, in pixels. */
  tileToWorld(tx: number, ty: number): { x: number; y: number } {
    return { x: tileCenter(tx, this.tileSize), y: tileCenter(ty, this.tileSize) };
  }

  /** Is the tile under this world position solid? Used for ledge detection. */
  isSolidAt(px: number, py: number): boolean {
    const col = Math.floor(px / this.tileSize);
    const row = Math.floor(py / this.tileSize);
    return this.solidGrid.has(`${col},${row}`);
  }

  private kindAt(x: number, y: number): TileKind | null {
    const row = this.def.map[y];
    if (!row) return null;
    const char = row[x] ?? '.';
    return kindForChar(this.def, char);
  }

  private buildTiles(): void {
    const tiles: ThemeTileKeys = themeTiles(this.scene, resolveTheme(this.def.theme));
    for (let y = 0; y < this.heightTiles; y++) {
      for (let x = 0; x < this.widthTiles; x++) {
        const kind = this.kindAt(x, y);
        if (!kind) continue;

        const px = tileCenter(x, this.tileSize);
        const py = tileCenter(y, this.tileSize);

        switch (kind) {
          case 'solid': {
            this.solidGrid.add(`${x},${y}`);
            const exposedTop = this.kindAt(x, y - 1) !== 'solid';
            this.scene.add.image(px, py, exposedTop ? tiles.top : tiles.fill).setDepth(DEPTH.tiles);
            break;
          }
          case 'oneway':
            this.scene.add.image(px, py, tiles.oneway).setDepth(DEPTH.oneway);
            break;
          case 'spike':
            this.spawned.push(new Spikes(this.scene, px, py));
            break;
          case 'spring':
            this.spawned.push(new Spring(this.scene, px, py));
            break;
          case 'cipherA':
          case 'cipherB': {
            const texture = kind === 'cipherA' ? TEX.cipherA : TEX.cipherB;
            const image = this.scene.add.image(px, py, texture).setDepth(DEPTH.tiles + 1);
            this.cipherImages.set(`${x},${y}`, image);
            break;
          }
        }
      }
    }
  }

  /**
   * One body per contiguous run of tiles, not one per tile. Fewer bodies means
   * fewer collision checks and no "catching" on seams between tiles.
   */
  private buildBodies(): void {
    for (let y = 0; y < this.heightTiles; y++) {
      this.buildRunsInRow(y, 'solid', false);
      this.buildRunsInRow(y, 'oneway', true);
      this.buildCipherRuns(y, 'cipherA');
      this.buildCipherRuns(y, 'cipherB');
    }
  }

  private buildRunsInRow(y: number, kind: TileKind, oneWay: boolean): void {
    let runStart = -1;

    const close = (endExclusive: number) => {
      if (runStart < 0) return;
      const count = endExclusive - runStart;
      const width = count * this.tileSize;
      const cx = runStart * this.tileSize + width / 2;
      const cy = y * this.tileSize + this.tileSize / 2;

      const rect = this.scene.add.rectangle(cx, cy, width, this.tileSize, 0x000000, 0);
      this.scene.physics.add.existing(rect, true);
      const body = rect.body as Phaser.Physics.Arcade.StaticBody;
      if (oneWay) {
        // Only the top face collides: jump up through it, stand on top.
        body.checkCollision.down = false;
        body.checkCollision.left = false;
        body.checkCollision.right = false;
        this.oneways.add(rect);
      } else {
        this.solids.add(rect);
      }
      runStart = -1;
    };

    for (let x = 0; x <= this.widthTiles; x++) {
      const matches = x < this.widthTiles && this.kindAt(x, y) === kind;
      if (matches && runStart < 0) runStart = x;
      if (!matches) close(x);
    }
  }

  private buildCipherRuns(y: number, kind: 'cipherA' | 'cipherB'): void {
    let runStart = -1;
    for (let x = 0; x <= this.widthTiles; x++) {
      const matches = x < this.widthTiles && this.kindAt(x, y) === kind;
      if (matches && runStart < 0) runStart = x;
      if (matches || runStart < 0) continue;

      const count = x - runStart;
      const width = count * this.tileSize;
      const images: Phaser.GameObjects.Image[] = [];
      for (let i = runStart; i < x; i++) {
        const image = this.cipherImages.get(`${i},${y}`);
        if (image) images.push(image);
      }
      this.cipher.addRun(
        kind === 'cipherA' ? 'A' : 'B',
        runStart * this.tileSize + width / 2,
        y * this.tileSize + this.tileSize / 2,
        width,
        this.tileSize,
        images,
      );
      runStart = -1;
    }
  }

  private spawnObjects(skip: (uid: number) => boolean): void {
    (this.def.objects ?? []).forEach((spec, uid) => {
      if (skip(uid)) return;
      // `uid` is the object's index in the level JSON: a stable identity that
      // survives scene restarts (used for checkpoints and collected pickups).
      const world = {
        ...spec,
        x: tileCenter(spec.x, this.tileSize),
        y: tileCenter(spec.y, this.tileSize),
        uid,
      };

      const object = createEntity(this.scene, world);
      if (!object) return;
      object.setData('uid', uid);
      this.spawned.push(object);

      if (spec.type === 'goal' && !this.goal) this.goal = object as Goal;
    });
  }
}
