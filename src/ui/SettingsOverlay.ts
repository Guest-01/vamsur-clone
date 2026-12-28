import Phaser from 'phaser';
import { GAME, COLORS, DEPTH } from '../config/balance';
import { pointerInView, viewWidth } from '../gfx/viewport';
import { Sound, type SoundBus } from '../audio/Sound';
import { FONT_BODY, FONT_TITLE } from '../config/fonts';
import { MetaState } from '../state/MetaState';
import {
  applyProgress,
  currentProgress,
  parseProgress,
  serializeProgress,
  type Progress,
} from '../state/SaveFile';
import { makeButton } from './button';

const PANEL_W = 1000;
const TRACK_W = 460;
/** Volume moves in 5% steps. */
const STEP = 0.05;
/** An exported save is a few KB; anything huge is the wrong file. */
const MAX_FILE_BYTES = 1_000_000;

/**
 * Settings screen: music / effect volume and, where `onImported` is given (the
 * menu), exporting and importing the saved progress. Importing is not offered
 * during a run, which would keep playing on top of the replaced progress.
 *
 * Like HelpOverlay it is rebuilt on every show() for the live width, and the
 * host scene routes the close key.
 */
export class SettingsOverlay {
  private readonly scene: Phaser.Scene;
  private readonly root: Phaser.GameObjects.Container;
  private readonly onImported?: () => void;
  private onCloseCb?: () => void;
  private visible = false;
  /** feedback line under the save buttons */
  private message = '';
  /** an imported file waiting for the player's confirmation */
  private pending?: Progress;
  /** the slider being dragged */
  private drag?: (pointerX: number) => void;
  /** release handler of the slider being dragged */
  private drop?: () => void;

  constructor(scene: Phaser.Scene, onImported?: () => void) {
    this.scene = scene;
    this.onImported = onImported;
    this.root = scene.add
      .container(0, 0)
      .setScrollFactor(0)
      .setDepth(DEPTH.POPTEXT + 40)
      .setVisible(false);

    scene.input.on('pointermove', this.onPointerMove, this);
    scene.input.on('pointerup', this.endDrag, this);
    scene.input.on('pointerupoutside', this.endDrag, this);
    Sound.onChanged(this.refresh); // the M key works while this is open
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.visible = false;
      Sound.offChanged(this.refresh);
    });
  }

  setOnClose(cb: () => void): void {
    this.onCloseCb = cb;
  }

  isVisible(): boolean {
    return this.visible;
  }

  show(): void {
    this.message = '';
    this.pending = undefined;
    this.visible = true;
    this.build();
    this.root.setVisible(true).setAlpha(0);
    this.scene.tweens.add({ targets: this.root, alpha: 1, duration: 160, ease: 'Quad.Out' });
  }

  hide(): void {
    if (!this.visible) return;
    this.endDrag();
    this.visible = false;
    this.root.setVisible(false);
    this.onCloseCb?.();
  }

  destroy(): void {
    this.root.destroy();
  }

  /* --------------------------------------------------------------- */
  /* Layout                                                          */
  /* --------------------------------------------------------------- */

  private readonly refresh = (): void => {
    if (this.visible) this.build();
  };

  private build(): void {
    const scene = this.scene;
    this.drag = this.drop = undefined; // a drag refers to the slider being replaced
    this.root.removeAll(true);

    const cx = viewWidth(scene) / 2;
    const cy = GAME.HEIGHT / 2;
    const h = this.onImported ? 800 : 540;
    const top = cy - h / 2;

    this.root.add(
      scene.add
        .rectangle(cx, cy, viewWidth(scene), GAME.HEIGHT, 0x05040a, 0.86)
        .setScrollFactor(0)
        .setInteractive() // swallow clicks meant for what is underneath
    );
    const panel = scene.add.graphics().setScrollFactor(0);
    panel.fillStyle(COLORS.PANEL, 0.98).fillRoundedRect(cx - PANEL_W / 2, top, PANEL_W, h, 18);
    panel.lineStyle(4, COLORS.PANEL_BORDER, 1).strokeRoundedRect(cx - PANEL_W / 2, top, PANEL_W, h, 18);
    this.root.add(panel);

    if (this.pending) {
      this.buildConfirm(cx, top, this.pending);
      return;
    }

    this.text(cx, top + 70, '설정', 56, '#f0d896');
    this.slider(cx, top + 180, '배경음', 'music');
    this.slider(cx, top + 260, '효과음', 'sfx');
    if (Sound.muted) this.text(cx, top + 325, '지금은 음소거 상태입니다 (M 키 또는 사운드 버튼으로 해제)', 24, '#e24b58');

    if (this.onImported) this.buildSaveSection(cx, top + 390);

    this.button(cx, top + h - 85, '닫기', COLORS.GOLD, () => this.hide());
    this.text(cx, top + h - 28, 'ESC 키로 닫기', 20, '#9a8f78');
  }

  private buildSaveSection(cx: number, y: number): void {
    this.text(cx, y, '저장 데이터', 34, '#c9a24b');
    this.text(cx, y + 46, '골드 · 강화 · 해금 · 최고 기록을 파일로 백업하거나 다른 기기로 옮깁니다', 22, '#d8c9a0');

    const damaged = MetaState.damagedOriginal();
    const spread = damaged === null ? 150 : 290;
    this.button(cx - spread, y + 120, '내보내기', COLORS.PARCHMENT, () => this.exportSave());
    this.button(damaged === null ? cx + spread : cx, y + 120, '가져오기', COLORS.PARCHMENT, () => this.pickFile());
    if (damaged !== null) {
      this.button(cx + spread, y + 120, '손상된 원본', COLORS.BLOOD, () => {
        download(`vamsur-damaged-${today()}.txt`, damaged);
        this.say('손상된 저장 데이터의 원본을 파일로 내보냈습니다.');
      });
    }
    this.text(cx, y + 200, this.message, 24, '#f0d896');
  }

  private buildConfirm(cx: number, top: number, incoming: Progress): void {
    this.text(cx, top + 90, '현재 진행 상황을 덮어쓸까요?', 44, '#f0d896');
    this.text(cx, top + 150, '덮어쓴 진행 상황은 되돌릴 수 없습니다', 24, '#e24b58');

    const now = currentProgress();
    const rows: Array<[string, (p: Progress) => string]> = [
      ['골드', (p) => p.meta.gold.toLocaleString()],
      ['영구 강화', (p) => `${Object.values(p.meta.powerups).reduce((a, b) => a + b, 0)}단계`],
      ['캐릭터', (p) => `${p.meta.characters.length}명`],
      ['무기', (p) => `${p.meta.weapons.length}종`],
      ['최고 생존', (p) => mmss(p.bestTimeMs)],
      ['최고 점수', (p) => p.bestScore.toLocaleString()],
    ];
    const y0 = top + 230;
    this.text(cx + 40, y0, '현재', 28, '#c9a24b');
    this.text(cx + 300, y0, '가져올 파일', 28, '#c9a24b');
    rows.forEach(([label, value], i) => {
      const y = y0 + 58 + i * 50;
      this.text(cx - 260, y, label, 26, '#d8c9a0');
      this.text(cx + 40, y, value(now), 26, '#9a8f78');
      this.text(cx + 300, y, value(incoming), 26, '#e8e0d0');
    });

    this.button(cx - 150, top + 690, '취소', COLORS.PARCHMENT, () => {
      this.pending = undefined;
      this.build();
    });
    this.button(cx + 150, top + 690, '덮어쓰기', COLORS.BLOOD, () => this.confirmImport(incoming));
  }

  private text(x: number, y: number, str: string, size: number, color: string): void {
    this.root.add(
      this.scene.add
        .text(x, y, str, { fontFamily: size > 32 ? FONT_TITLE : FONT_BODY, fontStyle: '700', fontSize: `${size}px`, color })
        .setOrigin(0.5)
        .setScrollFactor(0)
    );
  }

  private button(x: number, y: number, label: string, accent: number, onClick: () => void): void {
    const size = { width: 260, height: 68, fontSize: 28, onRelease: true };
    const click = (): void => {
      if (!this.drag) onClick(); // not when a slider drag merely ends here
    };
    this.root.add(makeButton(this.scene, x, y, label, accent, click, size));
  }

  /* --------------------------------------------------------------- */
  /* Volume sliders                                                  */
  /* --------------------------------------------------------------- */

  private slider(cx: number, y: number, label: string, bus: SoundBus): void {
    const scene = this.scene;
    const left = cx - 200;
    this.text(cx - 330, y, label, 32, '#d8c9a0');

    const g = scene.add.graphics().setScrollFactor(0);
    const pct = scene.add
      .text(cx + 400, y, '', { fontFamily: FONT_BODY, fontStyle: '700', fontSize: '26px', color: '#e8e0d0' })
      .setOrigin(1, 0.5)
      .setScrollFactor(0);
    const draw = (): void => {
      const v = Sound.volume(bus);
      g.clear();
      g.fillStyle(0x0c0a14, 1).fillRoundedRect(left, y - 8, TRACK_W, 16, 8);
      if (v > 0) g.fillStyle(COLORS.GOLD, 1).fillRoundedRect(left, y - 8, Math.max(16, TRACK_W * v), 16, 8);
      g.fillStyle(COLORS.GOLD_LIGHT, 1).fillCircle(left + TRACK_W * v, y, 18);
      pct.setText(`${Math.round(v * 100)}%`);
    };
    draw();

    const set = (pointerX: number): void => {
      const v = Phaser.Math.Clamp((pointerX - left) / TRACK_W, 0, 1);
      Sound.setVolume(bus, Math.round(v / STEP) * STEP);
      draw();
    };
    // taller and wider than the track, so the knob is easy to grab by touch
    const zone = scene.add
      .zone(left + TRACK_W / 2, y, TRACK_W + 48, 64)
      .setScrollFactor(0)
      .setInteractive({ useHandCursor: true });
    zone.on('pointerdown', (p: Phaser.Input.Pointer) => {
      this.drag = set;
      // music is audible while dragging; effects need a sample to judge by
      this.drop = bus === 'sfx' ? () => Sound.play('coin') : undefined;
      set(pointerInView(this.scene, p).x);
    });
    this.root.add([g, pct, zone]);
  }

  private onPointerMove(p: Phaser.Input.Pointer): void {
    this.drag?.(pointerInView(this.scene, p).x);
  }

  private endDrag(): void {
    const drop = this.drop;
    this.drag = this.drop = undefined;
    drop?.();
  }

  /* --------------------------------------------------------------- */
  /* Save data                                                       */
  /* --------------------------------------------------------------- */

  private say(message: string): void {
    this.message = message;
    this.refresh();
  }

  private exportSave(): void {
    download(`vamsur-save-${today()}.txt`, serializeProgress(currentProgress()));
    this.say('저장 데이터를 파일로 내보냈습니다.');
  }

  private pickFile(): void {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.txt,text/plain'; // mobile pickers grey out unknown extensions
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      if (file) void this.readFile(file);
    });
    input.click();
  }

  private async readFile(file: File): Promise<void> {
    let result: ReturnType<typeof parseProgress>;
    try {
      result = file.size > MAX_FILE_BYTES ? parseProgress('') : parseProgress(await file.text());
    } catch {
      result = parseProgress(''); // unreadable file
    }
    if (!this.visible) return; // closed meanwhile
    if ('error' in result) {
      this.say(result.error);
      return;
    }
    this.pending = result.progress;
    this.build();
  }

  private confirmImport(progress: Progress): void {
    this.pending = undefined;
    if (!applyProgress(progress)) {
      this.say('브라우저 저장소에 쓸 수 없어 가져오지 못했습니다.');
      return;
    }
    this.hide();
    this.onImported?.();
  }
}

function download(name: string, content: string): void {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/plain' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Local date as YYYY-MM-DD, for file names. */
function today(): string {
  const d = new Date();
  const two = (n: number): string => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

function mmss(ms: number): string {
  const s = Math.floor(ms / 1000);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}
