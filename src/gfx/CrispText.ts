import Phaser from 'phaser';
import { renderScale } from './viewport';

/**
 * Text for a game that is otherwise nearest-neighbour pixel art. It is drawn at
 * the canvas' pixel density and, whenever its pixels map 1:1 to the canvas,
 * snapped to whole pixels so it stays sharp. While it is being scaled (hover /
 * pulse tweens) it is filtered smoothly instead.
 */
export class CrispText extends Phaser.GameObjects.Text {
  constructor(scene: Phaser.Scene, x: number, y: number, text: string | string[], style?: Phaser.Types.GameObjects.Text.TextStyle) {
    super(scene, x, y, text, { resolution: renderScale(scene), ...style });
  }

  override updateText(): this {
    super.updateText();
    // every upload resets the filter to the game-wide nearest-neighbour
    this.texture.setFilter(Phaser.Textures.FilterMode.LINEAR);
    return this;
  }

  override willRoundVertices(camera: Phaser.Cameras.Scene2D.Camera): boolean {
    let scale = this.scaleX;
    for (let p = this.parentContainer; p; p = p.parentContainer) scale *= p.scaleX;
    return Math.abs(scale * camera.zoom - this.style.resolution) < 0.001;
  }
}

/** Make every `scene.add.text(...)` create a CrispText. Call once before the game starts. */
export function installCrispText(): void {
  Phaser.GameObjects.GameObjectFactory.remove('text');
  Phaser.GameObjects.GameObjectFactory.register(
    'text',
    function (
      this: Phaser.GameObjects.GameObjectFactory,
      ...args: [number, number, string | string[], Phaser.Types.GameObjects.Text.TextStyle?]
    ) {
      return this.displayList.add(new CrispText(this.scene, ...args));
    }
  );
}
