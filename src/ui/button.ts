import Phaser from 'phaser';
import { COLORS } from '../config/balance';
import { Sound } from '../audio/Sound';
import { FONT_BODY } from '../config/fonts';

interface ButtonOptions {
  width?: number;
  height?: number;
  fontSize?: number;
  /**
   * Run onClick on release instead of on press. Browsers only let a TOUCH open
   * a file picker once the finger lifts, so such buttons need this.
   */
  onRelease?: boolean;
}

/** Framed overlay button with hover feedback. The caller adds it to a container. */
export function makeButton(
  scene: Phaser.Scene,
  x: number,
  y: number,
  label: string,
  accent: number,
  onClick: () => void,
  { width: w = 320, height: h = 88, fontSize = 36, onRelease = false }: ButtonOptions = {}
): Phaser.GameObjects.Container {
  const c = scene.add.container(x, y).setScrollFactor(0);

  const bg = scene.add.graphics();
  const draw = (hot: boolean) => {
    bg.clear();
    bg.fillStyle(hot ? COLORS.PANEL_LIGHT : COLORS.PANEL, 1).fillRoundedRect(-w / 2, -h / 2, w, h, 16);
    bg.lineStyle(4, accent, hot ? 1 : 0.8).strokeRoundedRect(-w / 2, -h / 2, w, h, 16);
  };
  draw(false);
  c.add(bg);

  const txt = scene.add
    .text(0, 0, label, {
      fontFamily: FONT_BODY,
      fontStyle: '700',
      fontSize: `${fontSize}px`,
      color: '#e8e0d0',
    })
    .setOrigin(0.5)
    .setScrollFactor(0);
  c.add(txt);

  const zone = scene.add.zone(0, 0, w, h).setOrigin(0.5).setInteractive({ useHandCursor: true });
  c.add(zone);

  zone.on('pointerover', () => {
    Sound.play('uiHover');
    draw(true);
    scene.tweens.add({ targets: c, scale: 1.05, duration: 100, ease: 'Quad.Out' });
  });
  zone.on('pointerout', () => {
    draw(false);
    scene.tweens.add({ targets: c, scale: 1, duration: 100, ease: 'Quad.Out' });
  });
  zone.on(onRelease ? 'pointerup' : 'pointerdown', () => {
    Sound.play('uiClick');
    onClick();
  });

  return c;
}
