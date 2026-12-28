import Phaser from 'phaser';

// Bundle the webfonts (offline-safe; no CDN dependency at runtime).
import '@fontsource/press-start-2p';
import '@fontsource/cinzel/700.css';
// Korean glyphs (all SIL OFL): Noto Serif KR pairs with Cinzel for titles, Noto
// Sans KR is the body face.
import '@fontsource/noto-serif-kr/700.css';
import '@fontsource/noto-sans-kr/500.css';
import '@fontsource/noto-sans-kr/700.css';

import { FONT_FACES } from './config/fonts';
import { renderSize } from './config/renderSize';
import { installCrispText } from './gfx/CrispText';
import { BootScene } from './scenes/BootScene';
import { MenuScene } from './scenes/MenuScene';
import { GameScene } from './scenes/GameScene';
import { UIScene } from './scenes/UIScene';
import { GameOverScene } from './scenes/GameOverScene';
import { ShopScene } from './scenes/ShopScene';

/**
 * Landscape-first responsive scaling: the canvas matches the window's (clamped)
 * landscape aspect, so Scale.FIT fills the screen edge-to-edge with no letterbox
 * in landscape. Layout happens in a design space that is always 1080 high, with
 * all UI anchored to its LIVE width (`viewWidth`); see gfx/viewport.ts. Portrait
 * is handled by the CSS "rotate your device" overlay in index.html.
 */
function canvasSize(): { width: number; height: number } {
  return renderSize(window.innerWidth, window.innerHeight, window.devicePixelRatio || 1);
}

/** Wait for all fonts so canvas text renders correctly. */
async function waitForFonts(): Promise<void> {
  if (!('fonts' in document)) return;
  try {
    await Promise.all(FONT_FACES.map(([font, sample]) => document.fonts.load(font, sample)));
    await document.fonts.ready;
  } catch {
    /* fall back to system fonts */
  }
}

function startGame(): void {
  installCrispText();
  const config: Phaser.Types.Core.GameConfig = {
    type: Phaser.AUTO,
    parent: 'game',
    ...canvasSize(),
    backgroundColor: '#07070c',
    pixelArt: true,
    roundPixels: true,
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
    },
    input: {
      activePointers: 3, // multitouch: joystick + on-screen buttons at once
    },
    physics: {
      default: 'arcade',
      arcade: { gravity: { x: 0, y: 0 }, debug: false },
    },
    scene: [BootScene, MenuScene, GameScene, UIScene, GameOverScene, ShopScene],
  };

  const game = new Phaser.Game(config);

  // Dev-only debug handle (stripped from production builds): lets the browser
  // console / automated verification reach scenes and systems directly.
  if (import.meta.env.DEV) (window as unknown as { game?: Phaser.Game }).game = game;

  // Keep the canvas in sync with the window's size and pixel density. FIT then
  // fills the screen; scenes receive the Scale 'resize' event and re-lay-out.
  let pending = 0;
  const apply = (): void => {
    pending = 0;
    const { width, height } = canvasSize();
    game.scale.setGameSize(width, height);
  };
  const onResize = (): void => {
    if (!pending) pending = window.requestAnimationFrame(apply);
  };
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', onResize);

  // Block the long-press context menu on touch devices.
  window.addEventListener('contextmenu', (e) => e.preventDefault());
}

waitForFonts().then(startGame);
