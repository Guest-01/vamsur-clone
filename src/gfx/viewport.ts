/**
 * viewport — draw at the screen's real pixel density, lay out in design units.
 *
 * All layout uses a 1080-high design space whose width follows the window's
 * aspect. The canvas itself has as many pixels as the area it covers on screen,
 * so nothing is resampled afterwards (resampling text by a factor like 1.2 gives
 * strokes of uneven thickness). Each scene's camera zooms the design space up or
 * down to the canvas, and texts are rasterised at that same factor.
 */
import Phaser from 'phaser';
import { GAME } from '../config/balance';

/** Canvas pixels per design unit. */
export function renderScale(scene: Phaser.Scene): number {
  return scene.scale.height / GAME.HEIGHT;
}

/** Live width of the design space (its height is always GAME.HEIGHT). */
export function viewWidth(scene: Phaser.Scene): number {
  return Math.ceil(scene.scale.width / renderScale(scene));
}

/** Pointer position in design units, for a scene set up with fitUiCamera. */
export function pointerInView(scene: Phaser.Scene, pointer: Phaser.Input.Pointer): { x: number; y: number } {
  const k = renderScale(scene);
  return { x: pointer.x / k, y: pointer.y / k };
}

/** Rasterise every Text below `objects` at `resolution` canvas pixels per unit. */
export function setTextResolution(objects: Phaser.GameObjects.GameObject[], resolution: number): void {
  for (const o of objects) {
    if (o instanceof Phaser.GameObjects.Text) o.setResolution(resolution);
    else if (o instanceof Phaser.GameObjects.Container) setTextResolution(o.list, resolution);
  }
}

/** Show the design space 1:1 (UI scenes). Call first in create(). */
export function fitUiCamera(scene: Phaser.Scene): void {
  scene.cameras.main.setOrigin(0, 0);
  fitCamera(scene, 1);
}

/** Show the world at `zoom`, centred on what the camera follows. Call first in create(). */
export function fitWorldCamera(scene: Phaser.Scene, zoom: number): void {
  fitCamera(scene, zoom);
}

function fitCamera(scene: Phaser.Scene, zoom: number): void {
  const fit = (): void => {
    const k = renderScale(scene);
    scene.cameras.main.setZoom(zoom * k);
    setTextResolution(scene.children.list, k);
  };
  fit();
  scene.scale.on(Phaser.Scale.Events.RESIZE, fit);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => scene.scale.off(Phaser.Scale.Events.RESIZE, fit));
}

/** Rebuild the scene when the canvas size changes: the simplest correct re-layout. */
export function restartOnResize(scene: Phaser.Scene): void {
  const { width, height } = scene.scale;
  const stop = (): void => void scene.scale.off(Phaser.Scale.Events.RESIZE, onResize);
  const onResize = (): void => {
    if (Math.abs(scene.scale.width - width) <= 1 && Math.abs(scene.scale.height - height) <= 1) return;
    stop(); // the restarted scene listens anew
    scene.scene.restart();
  };
  scene.scale.on(Phaser.Scale.Events.RESIZE, onResize);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, stop);
}
