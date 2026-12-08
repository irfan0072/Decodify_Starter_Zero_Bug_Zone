import Phaser from 'phaser';
// Side-effect import: registers every entity type used by level JSON.
import '@/content';

import { GAME } from '@/config/game';
import { bus } from '@/core/EventBus';
import { TUNING } from '@/config/physics';
import { BootScene, PreloadScene, TitleScene } from '@/scenes/BootScene';
import { GameScene } from '@/scenes/GameScene';
import { HudScene } from '@/scenes/HudScene';
import { LevelSelectScene } from '@/scenes/LevelSelectScene';
import { PauseScene } from '@/scenes/PauseScene';
import { ResultScene } from '@/scenes/ResultScene';
import { SettingsScene } from '@/scenes/SettingsScene';
import { ArchiveScene } from '@/scenes/ArchiveScene';
import { EndingScene } from '@/scenes/EndingScene';
import { settings } from '@/systems/settings';
import { installAudioHooks, sfx } from '@/core/sfx';
import { gameState, type GameState } from '@/systems/GameState';
import { aiRoom, dailySeed, GLITCH_ID } from '@/ai/glitchRoom';
import { setGlitchRoom } from '@/levels/worlds';

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  parent: 'game',
  width: GAME.WIDTH,
  height: GAME.HEIGHT,
  backgroundColor: '#070a1c',
  pixelArt: true,
  roundPixels: true,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  physics: {
    default: 'arcade',
    arcade: {
      gravity: { x: 0, y: TUNING.gravity },
      // Flip this to true to see every collision body. Very useful.
      debug: false,
    },
  },
  scene: [
    BootScene,
    PreloadScene,
    TitleScene,
    LevelSelectScene,
    GameScene,
    HudScene,
    PauseScene,
    ResultScene,
    SettingsScene,
    ArchiveScene,
    EndingScene,
  ],
};

sfx.setMusicEnabled(settings.value.music);
const game = new Phaser.Game(config);

// Re-fit and re-centre the canvas whenever the window or the on-screen
// viewport changes size (desktop resize, mobile rotation, URL bar show/hide).
const refitCanvas = (): void => {
  game.scale.refresh();
};
window.addEventListener('resize', refitCanvas);
window.addEventListener('orientationchange', refitCanvas);
window.visualViewport?.addEventListener('resize', refitCanvas);
// Stop arrows / Space from scrolling the page. Phaser prevents the default
// *after* its scenes have seen the key, so menus still get keydown-LEFT etc.
game.input.keyboard?.addCapture('UP,DOWN,LEFT,RIGHT,SPACE');

// Synth SFX unlock on the first gesture; `M` mutes anywhere in the game.
// AI-designed Glitch Room. Only runs when a gateway is configured; otherwise
// aiRoom() resolves null at once and the seeded room built at load time stays.
// Never swapped in while someone is playing it.
void aiRoom(dailySeed()).then((level) => {
  if (!level) return;
  if (gameState.currentLevelId === GLITCH_ID && game.scene.isActive('Game')) return;
  setGlitchRoom(level, 'ai');
});

installAudioHooks((muted) => {
  bus.emit('toast', { text: muted ? 'Sound off  ·  M to unmute' : 'Sound on' });
});

declare global {
  interface Window {
    /** Exposed for Playwright and for poking at the game in devtools. */
    __DECODIFY__?: Phaser.Game;
    /** Run state (lives, deaths, death log), read by the e2e tests. */
    __DECODIFY_STATE__?: GameState;
  }
}

window.__DECODIFY__ = game;
window.__DECODIFY_STATE__ = gameState;

export default game;
