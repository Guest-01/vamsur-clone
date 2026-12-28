import Phaser from 'phaser';

import { SCENES, REGISTRY } from '../types';
import type { CharacterDef, EnemyId, IconRef, PlayerStats } from '../types';
import { TEXTURES } from '../config/assets';
import {
  COLORS,
  GAME,
  DEPTH,
  ENTITY_SCALE,
  DEFAULT_STATS,
  MAX_CURSE,
} from '../config/balance';
import { CHARACTERS } from '../content/characters';
import { WEAPONS } from '../content/weapons';
import { ENEMIES } from '../content/enemies';
import { HelpOverlay } from '../ui/HelpOverlay';
import { SettingsOverlay } from '../ui/SettingsOverlay';
import { MetaState } from '../state/MetaState';
import { findNewBuild } from '../state/UpdateCheck';
import { BUILD_LABEL, type BuildInfo } from '../config/buildInfo';
import { Sound } from '../audio/Sound';
import { Music } from '../audio/Music';

/* ------------------------------------------------------------------ */
/* Small style helpers (shared look used by Menu + GameOver alike)     */
/* ------------------------------------------------------------------ */

/** Convert a 0xRRGGBB number into a `#rrggbb` css string for canvas text. */
function hex(c: number): string {
  return '#' + c.toString(16).padStart(6, '0');
}

/** A single idle enemy that lazily wanders across the menu backdrop. */
interface Wanderer {
  spr: Phaser.GameObjects.Sprite;
  vx: number;
  vy: number;
  retargetAt: number;
}

/**
 * MenuScene — the atmospheric title + character-select screen.
 *
 * Renders a tiled dungeon floor with a vignette, drifting dust and a couple of
 * idle enemies for life, the gothic title, the three playable characters as
 * framed portraits, the best survival time, controls hint and credit. ENTER or
 * clicking "Descend" starts a run with the highlighted character.
 */
export class MenuScene extends Phaser.Scene {
  /** Index of the currently highlighted character. */
  private selected = 0;
  /** Per-character portrait card containers (for selection styling). */
  private cards: Phaser.GameObjects.Container[] = [];
  private cardFrames: Phaser.GameObjects.Rectangle[] = [];
  /** the ▼ arrow shown above the currently selected card */
  private selMarker!: Phaser.GameObjects.Text;
  /** y of the top edge of the character cards (for placing the marker) */
  private cardTopY = 0;

  /** Live detail panel objects (rebuilt when the selection changes). */
  private detailName!: Phaser.GameObjects.Text;
  private detailDesc!: Phaser.GameObjects.Text;
  private detailBlurb!: Phaser.GameObjects.Text;
  private detailWeapon!: Phaser.GameObjects.Text;
  private detailStats!: Phaser.GameObjects.Text;
  private weaponIcon!: Phaser.GameObjects.Image;

  private bg!: Phaser.GameObjects.TileSprite;
  private wanderers: Wanderer[] = [];
  private help!: HelpOverlay;
  private settings!: SettingsOverlay;
  /** message to show once the menu is (re)built */
  private pendingNotice?: string;
  private damageReported = false;
  /** curse-contract level chosen for the next run (hard mode). */
  private curse = 0;
  /** highest selectable curse level (maxCurseCleared + 1, capped). */
  private maxCurse = 0;
  private curseLabel?: Phaser.GameObjects.Text;
  /** transient "this character is locked" hint shown on a blocked descend. */
  private lockHint?: Phaser.GameObjects.Text;
  /** live width captured at build time; used to throttle resize restarts. */
  private lastW = 0;
  /** a fade-out to game/shop is running; blocks all keyboard-driven actions. */
  private transitioning = false;

  constructor() {
    super(SCENES.MENU);
  }

  create(): void {
    const W = this.scale.width; // live (landscape-responsive) width
    const H = GAME.HEIGHT; // fixed design height (1080)
    this.lastW = W;

    // The scene instance is REUSED across restarts (returning from a run /
    // shop, resize). Reset the per-build collections, otherwise
    // refreshSelection() keeps indexing destroyed cards from the previous
    // build and the freshly built cards all render as unselected (dim).
    this.cards = [];
    this.cardFrames = [];
    this.wanderers = [];
    this.transitioning = false;

    MetaState.load();

    // Restore the last picked character if we have one.
    const savedId = this.registry.get(REGISTRY.SELECTED_CHARACTER) as string | undefined;
    const savedIdx = CHARACTERS.findIndex((c) => c.id === savedId);
    if (savedIdx >= 0) this.selected = savedIdx;

    // Hard mode: unlocked one level at a time by winning at the previous one.
    this.maxCurse = Math.min(MAX_CURSE, MetaState.maxCurseCleared + 1);
    const savedCurse = this.registry.get(REGISTRY.CURSE);
    this.curse = Phaser.Math.Clamp(
      typeof savedCurse === 'number' ? savedCurse : 0,
      0,
      Math.max(0, this.maxCurse)
    );

    this.buildBackdrop(W, H);
    this.buildWanderers(W, H);
    this.buildTitle(W);
    this.buildCharacterCards(W);
    this.buildDetailPanel(W);
    this.help = new HelpOverlay(this);
    this.settings = new SettingsOverlay(this, () => this.onSaveImported());
    this.buildFooter(W, H);
    this.checkForUpdate();
    if (MetaState.wasDamaged && !this.damageReported) {
      this.damageReported = true;
      this.pendingNotice = '저장 데이터가 손상되어 일부 또는 전부를 읽지 못했습니다.\n원본은 설정 화면에서 파일로 내보낼 수 있습니다.';
    }
    this.showPendingNotice();

    this.refreshSelection();
    this.bindInput();

    // Ambient menu loop (procedural; keeps playing seamlessly into the shop).
    Music.play('menu');

    // Landscape-responsive: rebuild the whole layout when the live width changes
    // (device rotation / window resize). A restart is the simplest correct
    // re-layout here; the selection persists via the registry.
    this.scale.on(Phaser.Scale.Events.RESIZE, this.onResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off(Phaser.Scale.Events.RESIZE, this.onResize, this);
    });

    // gentle fade-in for polish
    this.cameras.main.fadeIn(450, 7, 7, 12);
  }

  /** Restart to re-center for the new width (guarded against resize thrash). */
  private onResize(): void {
    if (Math.abs(this.scale.width - this.lastW) > 1) {
      this.lastW = this.scale.width;
      this.scene.restart();
    }
  }

  /* --------------------------- backdrop --------------------------- */

  private buildBackdrop(W: number, H: number): void {
    this.bg = this.add
      .tileSprite(0, 0, W, H, TEXTURES.BG_TILE)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(DEPTH.BG);

    // drifting dust motes for atmosphere
    this.add
      .particles(0, 0, TEXTURES.PARTICLE, {
        x: { min: 0, max: W },
        y: { min: 0, max: H },
        lifespan: 6000,
        speedX: { min: -8, max: 8 },
        speedY: { min: -14, max: -4 },
        scale: { min: 0.3, max: 1.0 },
        alpha: { start: 0.18, end: 0 },
        frequency: 240,
        quantity: 1,
        blendMode: Phaser.BlendModes.ADD,
        tint: COLORS.GOLD_LIGHT,
      })
      .setDepth(DEPTH.FX)
      .setScrollFactor(0);

    this.add
      .image(W / 2, H / 2, TEXTURES.VIGNETTE)
      .setDisplaySize(W, H)
      .setScrollFactor(0)
      .setDepth(DEPTH.VIGNETTE);
  }

  /** A couple of enemies idly drifting around behind the menu for life. */
  private buildWanderers(W: number, H: number): void {
    const pool: EnemyId[] = ['bat', 'zombie', 'skeleton', 'spider', 'cultist'];
    for (let i = 0; i < 5; i++) {
      const def = ENEMIES[pool[i % pool.length]];
      const x = Phaser.Math.Between(120, W - 120);
      const y = Phaser.Math.Between(280, H - 180);
      const spr = this.add
        .sprite(x, y, TEXTURES.SPRITES, def.frame)
        .setScale(ENTITY_SCALE * def.scale)
        .setDepth(DEPTH.ENEMY)
        .setAlpha(0.55);
      if (def.tint !== undefined) spr.setTint(def.tint);

      // soft shadow under each
      const shadow = this.add
        .image(x, y + 24 * def.scale, TEXTURES.SHADOW)
        .setDepth(DEPTH.SHADOW)
        .setAlpha(0.3)
        .setScale(def.scale);

      // subtle idle bob
      this.tweens.add({
        targets: spr,
        y: y - 8,
        duration: Phaser.Math.Between(900, 1500),
        yoyo: true,
        repeat: -1,
        ease: 'Sine.inOut',
      });
      // keep the shadow glued to the sprite
      spr.on('destroy', () => shadow.destroy());

      this.wanderers.push({
        spr,
        vx: Phaser.Math.FloatBetween(-22, 22),
        vy: Phaser.Math.FloatBetween(-14, 14),
        retargetAt: 0,
      });
      // store shadow on the sprite's data so update can follow it
      spr.setData('shadow', shadow);
    }
  }

  /* ----------------------------- title ---------------------------- */

  private buildTitle(W: number): void {
    const title = this.add
      .text(W / 2, 116, '영원한 밤의 묘지', {
        fontFamily: 'Cinzel, "Noto Serif KR", serif',
        fontStyle: '700',
        fontSize: '80px',
        color: hex(COLORS.GOLD_LIGHT),
        align: 'center',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.POPTEXT)
      .setShadow(0, 6, '#000000', 16, true, true);

    // faint living glow on the title
    this.tweens.add({
      targets: title,
      alpha: { from: 0.82, to: 1 },
      duration: 2200,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.inOut',
    });

    this.add
      .text(W / 2, 192, 'Crypt of the Eternal Night — 끝없이 밀려드는 어둠 속에서 살아남아라', {
        fontFamily: 'Cinzel, "Noto Serif KR", serif',
        fontSize: '28px',
        color: hex(COLORS.PARCHMENT),
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.POPTEXT)
      .setAlpha(0.85);
  }

  /* ----------------------- character cards ------------------------ */

  private buildCharacterCards(W: number): void {
    const n = CHARACTERS.length;
    const cardW = 264;
    const gap = 56;
    const totalW = n * cardW + (n - 1) * gap;
    const startX = W / 2 - totalW / 2 + cardW / 2;
    const cy = 392;
    this.cardTopY = cy - 296 / 2;

    CHARACTERS.forEach((char, i) => {
      const cx = startX + i * (cardW + gap);
      const container = this.add.container(cx, cy).setDepth(DEPTH.POPTEXT);

      const panel = this.add
        .rectangle(0, 0, cardW, 296, COLORS.PANEL, 0.92)
        .setStrokeStyle(4, COLORS.PANEL_BORDER);
      const frame = this.add
        .rectangle(0, 0, cardW, 296)
        .setStrokeStyle(6, COLORS.GOLD)
        .setVisible(false);

      const portrait = this.add
        .image(0, -56, TEXTURES.SPRITES, char.frame)
        .setScale(ENTITY_SCALE * 4.8);
      // gentle idle bob on the portrait
      this.tweens.add({
        targets: portrait,
        y: portrait.y - 8,
        duration: 1300 + i * 130,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.inOut',
      });

      const name = this.add
        .text(0, 72, char.name, {
          fontFamily: 'Cinzel, "Noto Serif KR", serif',
          fontStyle: '700',
          fontSize: '34px',
          color: hex(COLORS.BONE),
        })
        .setOrigin(0.5);

      const hpStat = this.statLine(char);
      const role = this.add
        .text(0, 114, hpStat, {
          fontFamily: 'Cinzel, "Noto Serif KR", serif',
          fontStyle: '700',
          fontSize: '26px',
          color: hex(COLORS.PARCHMENT),
          align: 'center',
        })
        .setOrigin(0.5);

      container.add([panel, frame, portrait, name, role]);

      // locked characters: darken the portrait, overlay a lock with the unlock
      // cost under it (below the name there is only room for the stat line).
      if (!MetaState.isCharacterUnlocked(char.id)) {
        portrait.setTint(0x55505e);
        const lock = this.add
          .text(0, -56, '🔒', {
            fontFamily: 'sans-serif',
            fontSize: '64px',
          })
          .setOrigin(0.5);
        const cost = MetaState.characterUnlockCost(char.id) ?? 0;
        const costTxt = this.add
          .text(0, 22, `${cost} 골드`, {
            fontFamily: 'Cinzel, "Noto Serif KR", serif',
            fontStyle: '700',
            fontSize: '24px',
            color: hex(COLORS.GOLD_LIGHT),
          })
          .setOrigin(0.5);
        container.add([lock, costTxt]);
      }

      // interactivity: click to select, double-effect to descend
      panel.setInteractive({ useHandCursor: true });
      panel.on('pointerover', () => {
        if (this.selected !== i) {
          container.setScale(1.04);
          container.setAlpha(0.8);
        }
      });
      panel.on('pointerout', () => {
        if (this.selected !== i) {
          container.setScale(1);
          container.setAlpha(0.45);
        }
      });
      panel.on('pointerdown', () => {
        if (this.selected === i) {
          this.descend();
        } else {
          Sound.play('uiClick');
          this.selected = i;
          this.refreshSelection();
        }
      });

      this.cards.push(container);
      this.cardFrames.push(frame);
    });

    // ▼ marker that hovers above the selected card and slides between cards as
    // you change selection — the clear "this is what you're picking" cue.
    this.selMarker = this.add
      .text(this.cards[this.selected].x, this.cardTopY - 14, '▼', {
        fontFamily: 'sans-serif',
        fontSize: '48px',
        color: hex(COLORS.GOLD_LIGHT),
      })
      .setOrigin(0.5, 1)
      .setDepth(DEPTH.POPTEXT + 2);
    this.tweens.add({
      targets: this.selMarker,
      scale: { from: 1, to: 1.25 },
      duration: 520,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.inOut',
    });
  }

  /** One-line role descriptor for a character card. */
  private statLine(char: CharacterDef): string {
    const hp = char.statOverrides.maxHp ?? DEFAULT_STATS.maxHp;
    const spd = char.statOverrides.moveSpeed ?? DEFAULT_STATS.moveSpeed;
    return `HP ${hp}  SPD ${spd}`;
  }

  /* ----------------------- detail panel --------------------------- */

  private buildDetailPanel(W: number): void {
    const py = 720;
    const pw = 1240;
    const ph = 232;

    this.add
      .rectangle(W / 2, py, pw, ph, COLORS.PANEL, 0.9)
      .setStrokeStyle(4, COLORS.PANEL_BORDER)
      .setDepth(DEPTH.POPTEXT);

    const left = W / 2 - pw / 2 + 48;
    const top = py - ph / 2 + 32;

    this.detailName = this.add
      .text(left, top, '', {
        fontFamily: 'Cinzel, "Noto Serif KR", serif',
        fontStyle: '700',
        fontSize: '44px',
        color: hex(COLORS.GOLD_LIGHT),
      })
      .setDepth(DEPTH.POPTEXT);

    this.detailDesc = this.add
      .text(left, top + 64, '', {
        fontFamily: 'Cinzel, "Noto Serif KR", serif',
        fontSize: '26px',
        color: hex(COLORS.PARCHMENT),
        wordWrap: { width: pw - 96 },
      })
      .setDepth(DEPTH.POPTEXT);

    this.detailBlurb = this.add
      .text(left, top + 124, '', {
        fontFamily: 'Cinzel, "Noto Serif KR", serif',
        fontStyle: '700',
        fontSize: '24px',
        color: hex(COLORS.GOLD),
      })
      .setDepth(DEPTH.POPTEXT);

    // starting-weapon icon + label, right side of the panel
    // (far enough in for the longest stat line, three entries, to fit)
    const wx = W / 2 + pw / 2 - 370;
    this.weaponIcon = this.add
      .image(wx, py - 4, TEXTURES.SPRITES, 0)
      .setScale(ENTITY_SCALE * 3.2)
      .setDepth(DEPTH.POPTEXT);
    this.detailWeapon = this.add
      .text(wx + 56, py - 30, '', {
        fontFamily: 'Cinzel, "Noto Serif KR", serif',
        fontStyle: '700',
        fontSize: '24px',
        color: hex(COLORS.BONE),
        align: 'left',
      })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.POPTEXT);

    this.detailStats = this.add
      .text(wx + 56, py + 14, '', {
        fontFamily: 'Cinzel, "Noto Serif KR", serif',
        fontSize: '22px',
        color: hex(COLORS.PARCHMENT),
        align: 'left',
      })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.POPTEXT);
  }

  /* -------------------------- footer ------------------------------ */

  private buildFooter(W: number, H: number): void {
    // Top corners: a row of buttons, and below it what they are not — the gold
    // under the shop (left), the records under guide / settings / sound (right).
    const BUTTON_ROW = 52;
    const INFO_ROW = 100;
    const BUTTON_GAP = 36;

    const best = this.loadBestMs();
    const bestStr = best > 0 ? `🏆 최고 생존 ${formatTime(best)}` : '🏆 기록 없음';
    this.add
      .text(W - 40, INFO_ROW, bestStr, {
        fontFamily: 'Cinzel, "Noto Serif KR", serif',
        fontStyle: '700',
        fontSize: '26px',
        color: hex(COLORS.GOLD),
      })
      .setOrigin(1, 0.5)
      .setDepth(DEPTH.POPTEXT);

    // Best score right under the best time (same right-aligned column).
    const bestScore = this.loadBestScore();
    if (bestScore > 0) {
      this.add
        .text(W - 40, INFO_ROW + 36, `✦ 최고 점수 ${bestScore.toLocaleString()}`, {
          fontFamily: 'Cinzel, "Noto Serif KR", serif',
          fontStyle: '700',
          fontSize: '26px',
          color: hex(COLORS.GOLD),
        })
        .setOrigin(1, 0.5)
        .setDepth(DEPTH.POPTEXT);
    }

    // curse-contract selector — only after the base game has been beaten
    if (this.maxCurse > 0) this.buildCurseSelector(W);

    // "Descend" prompt — pulsing call to action
    const descend = this.add
      .text(W / 2, 940, '◆  ENTER / 클릭하여 강림  ◆', {
        fontFamily: 'Cinzel, "Noto Serif KR", serif',
        fontStyle: '700',
        fontSize: '40px',
        color: hex(COLORS.BONE),
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.POPTEXT)
      .setInteractive({ useHandCursor: true });
    descend.on('pointerover', () => descend.setColor(hex(COLORS.GOLD_LIGHT)));
    descend.on('pointerout', () => descend.setColor(hex(COLORS.BONE)));
    descend.on('pointerdown', () => this.descend());
    this.tweens.add({
      targets: descend,
      scale: { from: 1, to: 1.06 },
      duration: 900,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.inOut',
    });

    // controls hint
    this.add
      .text(W / 2, 1012, 'WASD / 방향키 이동   •   자동 공격   •   ESC 일시정지   •   ← → 캐릭터 선택', {
        fontFamily: 'Cinzel, "Noto Serif KR", serif',
        fontSize: '24px',
        color: hex(COLORS.PARCHMENT),
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.POPTEXT);

    // guide / how-to-play button (also opens with the H key)
    const guide = this.add
      .text(W - 40, BUTTON_ROW, '? 가이드  (H)', {
        fontFamily: 'Cinzel, "Noto Serif KR", serif',
        fontStyle: '700',
        fontSize: '26px',
        color: hex(COLORS.PARCHMENT),
      })
      .setOrigin(1, 0.5)
      .setDepth(DEPTH.POPTEXT)
      .setInteractive({ useHandCursor: true });
    guide.on('pointerover', () => guide.setColor(hex(COLORS.GOLD_LIGHT)));
    guide.on('pointerout', () => guide.setColor(hex(COLORS.PARCHMENT)));
    guide.on('pointerdown', () => {
      Sound.play('uiClick');
      this.help.show();
    });

    // settings button (also opens with the O key)
    const settings = this.add
      .text(guide.x - guide.width - BUTTON_GAP, BUTTON_ROW, '⚙ 설정  (O)', {
        fontFamily: 'Cinzel, "Noto Serif KR", serif',
        fontStyle: '700',
        fontSize: '26px',
        color: hex(COLORS.PARCHMENT),
      })
      .setOrigin(1, 0.5)
      .setDepth(DEPTH.POPTEXT)
      .setInteractive({ useHandCursor: true });
    settings.on('pointerover', () => settings.setColor(hex(COLORS.GOLD_LIGHT)));
    settings.on('pointerout', () => settings.setColor(hex(COLORS.PARCHMENT)));
    settings.on('pointerdown', () => this.openSettings());

    // master mute toggle (M also works everywhere — the icon re-renders through
    // Sound.onChanged either way). Leftmost, as its width changes with the label.
    const mute = this.add
      .text(settings.x - settings.width - BUTTON_GAP, BUTTON_ROW, '', {
        fontFamily: 'Cinzel, "Noto Serif KR", serif',
        fontStyle: '700',
        fontSize: '26px',
        color: hex(COLORS.PARCHMENT),
      })
      .setOrigin(1, 0.5)
      .setDepth(DEPTH.POPTEXT)
      .setInteractive({ useHandCursor: true });
    const refreshMute = (): void => {
      mute.setText(Sound.muted ? '🔇 음소거 (M)' : '🔊 사운드 (M)');
    };
    refreshMute();
    mute.on('pointerover', () => mute.setColor(hex(COLORS.GOLD_LIGHT)));
    mute.on('pointerout', () => mute.setColor(hex(COLORS.PARCHMENT)));
    mute.on('pointerdown', () => Sound.toggleMuted());
    Sound.onChanged(refreshMute);
    // The scene restarts on resize — always drop the listener with the build.
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => Sound.offChanged(refreshMute));

    // shop button (top-left, mirrors the guide button; also opens with B)
    const shop = this.add
      .text(40, BUTTON_ROW, '⚒ 상점  (B)', {
        fontFamily: 'Cinzel, "Noto Serif KR", serif',
        fontStyle: '700',
        fontSize: '26px',
        color: hex(COLORS.PARCHMENT),
      })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.POPTEXT)
      .setInteractive({ useHandCursor: true });
    shop.on('pointerover', () => shop.setColor(hex(COLORS.GOLD_LIGHT)));
    shop.on('pointerout', () => shop.setColor(hex(COLORS.PARCHMENT)));
    shop.on('pointerdown', () => this.openShop());

    // banked gold readout (top-left, under the shop button)
    this.add
      .image(58, INFO_ROW, TEXTURES.ICON_COIN)
      .setScale(1)
      .setDepth(DEPTH.POPTEXT);
    this.add
      .text(84, INFO_ROW, `${MetaState.gold}`, {
        fontFamily: 'Cinzel, "Noto Serif KR", serif',
        fontStyle: '700',
        fontSize: '28px',
        color: hex(COLORS.GOLD_LIGHT),
      })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.POPTEXT);

    // unofficial fan-project disclaimer (bottom-left)
    this.add
      .text(16, H - 12, 'Vampire Survivors에서 영감받은 비공식·비영리 팬 프로젝트 (poncle과 무관)', {
        fontFamily: 'Cinzel, "Noto Serif KR", serif',
        fontSize: '16px',
        color: hex(COLORS.TEXT_DIM),
      })
      .setOrigin(0, 1)
      .setDepth(DEPTH.POPTEXT)
      .setAlpha(0.65);

    // CC0 credit
    this.add
      .text(W - 16, H - 12, 'Art: Kenney — CC0', {
        fontFamily: '"Press Start 2P", Galmuri11, monospace',
        fontSize: '16px',
        color: hex(COLORS.TEXT_DIM),
      })
      .setOrigin(1, 1)
      .setDepth(DEPTH.POPTEXT)
      .setAlpha(0.7);

    // which build this is (bottom-right, above the credit)
    this.add
      .text(W - 16, H - 38, BUILD_LABEL, {
        fontFamily: '"Press Start 2P", Galmuri11, monospace',
        fontSize: '14px',
        color: hex(COLORS.TEXT_DIM),
      })
      .setOrigin(1, 1)
      .setDepth(DEPTH.POPTEXT)
      .setAlpha(0.7);
  }

  /** Offer a reload when a different build has been deployed meanwhile. */
  private checkForUpdate(): void {
    // The answer may arrive after this build of the menu is gone.
    let alive = true;
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => (alive = false));
    void findNewBuild().then((build) => {
      if (alive && build) this.showUpdateNotice(build);
    });
  }

  private showUpdateNotice(build: BuildInfo): void {
    const notice = this.add
      .text(this.scale.width / 2, 36, `⟳ 새 버전(${build.commit})이 배포되었습니다 — 눌러서 새로고침`, {
        fontFamily: 'Cinzel, "Noto Serif KR", serif',
        fontStyle: '700',
        fontSize: '26px',
        color: hex(COLORS.GOLD_LIGHT),
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.POPTEXT)
      .setInteractive({ useHandCursor: true });
    notice.on('pointerdown', () => window.location.reload());
  }

  /* ----------------------- curse selector ------------------------- */

  /**
   * Hard-mode row: `◀ ☠ 저주 계약 ... ▶` between the best time and the descend
   * prompt. Levels unlock one at a time (beat curse N to open N+1); the chosen
   * level rides along to GameScene via the descend payload.
   */
  private buildCurseSelector(W: number): void {
    const y = 884;

    // 24px + wide arrow spread: the curse line now lists four effects and at
    // 26px it collided with arrows only ±360 apart.
    this.curseLabel = this.add
      .text(W / 2, y, this.curseText(), {
        fontFamily: 'Cinzel, "Noto Serif KR", serif',
        fontStyle: '700',
        fontSize: '24px',
        color: hex(this.curse > 0 ? COLORS.BLOOD_LIGHT : COLORS.PARCHMENT),
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.POPTEXT);

    const mkArrow = (x: number, glyph: string, dir: number): void => {
      const t = this.add
        .text(x, y, glyph, {
          fontFamily: 'sans-serif',
          fontSize: '30px',
          color: hex(COLORS.PARCHMENT),
        })
        .setOrigin(0.5)
        .setDepth(DEPTH.POPTEXT)
        .setInteractive({ useHandCursor: true });
      t.on('pointerover', () => t.setColor(hex(COLORS.GOLD_LIGHT)));
      t.on('pointerout', () => t.setColor(hex(COLORS.PARCHMENT)));
      t.on('pointerdown', () => this.changeCurse(dir));
    };
    mkArrow(W / 2 - 480, '◀', -1);
    mkArrow(W / 2 + 480, '▶', 1);
  }

  private curseText(): string {
    if (this.curse <= 0) return '☠ 저주 계약: 없음  (W/S · ▲▼)';
    const c = this.curse;
    const hpPct = Math.round((Math.pow(1.3, c) - 1) * 100); // mirrors curseMults
    return `☠ 저주 ${c}단계 — 적 체력 +${hpPct}% · 쇄도 +${10 * c}% · 골드 +${25 * c}% · 점수 ×${(1 + 0.25 * c).toFixed(2)}`;
  }

  private changeCurse(dir: number): void {
    // `transitioning` matters: the keyboard stays live during the descend fade
    // (see descend()), so W/S here could still mutate curse + the registry.
    if (this.transitioning || this.maxCurse <= 0 || this.modalOpen()) return;
    const next = Phaser.Math.Clamp(this.curse + dir, 0, this.maxCurse);
    if (next !== this.curse) Sound.play('uiClick');
    this.curse = next;
    this.registry.set(REGISTRY.CURSE, this.curse);
    if (this.curseLabel) {
      this.curseLabel.setText(this.curseText());
      this.curseLabel.setColor(hex(this.curse > 0 ? COLORS.BLOOD_LIGHT : COLORS.PARCHMENT));
    }
  }

  /* --------------------------- input ------------------------------ */

  private bindInput(): void {
    const kb = this.input.keyboard;
    if (!kb) return;

    kb.on('keydown-LEFT', () => this.move(-1));
    kb.on('keydown-A', () => this.move(-1));
    kb.on('keydown-RIGHT', () => this.move(1));
    kb.on('keydown-D', () => this.move(1));
    kb.on('keydown-ENTER', () => this.descend());
    kb.on('keydown-SPACE', () => this.descend());
    kb.on('keydown-H', () => {
      if (!this.settings.isVisible()) this.help.toggle();
    });
    kb.on('keydown-O', () => this.openSettings());
    kb.on('keydown-B', () => this.openShop());
    kb.on('keydown-UP', () => this.changeCurse(1));
    kb.on('keydown-DOWN', () => this.changeCurse(-1));
    kb.on('keydown-W', () => this.changeCurse(1));
    kb.on('keydown-S', () => this.changeCurse(-1));
    kb.on('keydown-ESC', () => {
      if (this.help.isVisible()) this.help.hide();
      this.settings.hide();
    });
  }

  /** A full-screen overlay is up: the menu underneath must not react. */
  private modalOpen(): boolean {
    return this.help?.isVisible() || this.settings?.isVisible();
  }

  private openSettings(): void {
    if (this.transitioning || this.modalOpen()) return;
    Sound.play('uiClick');
    this.settings.show();
  }

  /** The stored progress was replaced: redraw the menu from it. */
  private onSaveImported(): void {
    // drop the in-memory copies so the records are read from storage again
    this.registry.remove(REGISTRY.BEST_TIME);
    this.registry.remove(REGISTRY.BEST_SCORE);
    this.pendingNotice = '저장 데이터를 가져왔습니다.';
    this.scene.restart();
  }

  private showPendingNotice(): void {
    if (!this.pendingNotice) return;
    const notice = this.add
      .text(this.scale.width / 2, 572, this.pendingNotice, {
        fontFamily: 'Cinzel, "Noto Serif KR", serif',
        fontStyle: '700',
        fontSize: '28px',
        color: hex(COLORS.GOLD_LIGHT),
        backgroundColor: hex(COLORS.PANEL),
        padding: { x: 28, y: 18 },
        align: 'center',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.POPTEXT + 30);
    this.pendingNotice = undefined;
    this.tweens.add({ targets: notice, alpha: 0, delay: 6000, duration: 800, onComplete: () => notice.destroy() });
  }

  /** Fade out and open the meta shop (guard while the guide is open). */
  private openShop(): void {
    if (this.transitioning || this.modalOpen()) return;
    this.transitioning = true;
    Sound.play('uiClick');
    this.input.enabled = false;
    this.cameras.main.fadeOut(280, 7, 7, 12);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.scene.start(SCENES.SHOP);
    });
  }

  private move(dir: number): void {
    if (this.transitioning || this.modalOpen()) return;
    Sound.play('uiClick');
    const n = CHARACTERS.length;
    this.selected = (this.selected + dir + n) % n;
    this.refreshSelection();
  }

  /* ----------------------- selection redraw ----------------------- */

  private refreshSelection(): void {
    this.cards.forEach((card, i) => {
      const on = i === this.selected;
      this.cardFrames[i].setVisible(on);
      // dim the unselected cards so the picked one clearly stands out
      card.setAlpha(on ? 1 : 0.45);
      this.tweens.add({
        targets: card,
        scale: on ? 1.14 : 1,
        duration: 160,
        ease: 'Back.out',
      });
    });

    // slide the ▼ marker above the newly selected card
    if (this.selMarker) {
      this.tweens.add({
        targets: this.selMarker,
        x: this.cards[this.selected].x,
        duration: 180,
        ease: 'Quad.Out',
      });
    }

    const char = CHARACTERS[this.selected];
    this.registry.set(REGISTRY.SELECTED_CHARACTER, char.id);

    this.detailName.setText(char.name);
    this.detailDesc.setText(char.description);
    this.detailBlurb.setText(char.blurb);

    const weapon = WEAPONS[char.startingWeaponId];
    if (weapon) {
      this.applyIcon(this.weaponIcon, weapon.icon, ENTITY_SCALE * 3.2);
      this.detailWeapon.setText(weapon.name);
      this.detailStats.setText(this.deltaText(char.statOverrides));
    }
  }

  /** Build a short "stat delta vs default" string for the selected character. */
  private deltaText(over: Partial<PlayerStats>): string {
    const parts: string[] = [];
    const fmt = (label: string, v: number, base: number, pct = false, sign = true) => {
      const d = v - base;
      if (Math.abs(d) < 1e-6) return;
      const num = pct ? `${Math.round(d * 100)}%` : `${Math.round(d)}`;
      parts.push(`${label} ${sign && d > 0 ? '+' : ''}${num}`);
    };
    fmt('HP', over.maxHp ?? DEFAULT_STATS.maxHp, DEFAULT_STATS.maxHp);
    fmt('SPD', over.moveSpeed ?? DEFAULT_STATS.moveSpeed, DEFAULT_STATS.moveSpeed);
    fmt('MGT', over.might ?? DEFAULT_STATS.might, DEFAULT_STATS.might, true);
    fmt('CRIT', over.critChance ?? DEFAULT_STATS.critChance, DEFAULT_STATS.critChance, true);
    return parts.slice(0, 3).join('  ');
  }

  /**
   * Point an Image at an IconRef. When `icon.frame === -1` the texture is a
   * standalone generated texture (no frame); otherwise it is a sheet frame.
   */
  private applyIcon(img: Phaser.GameObjects.Image, icon: IconRef, sheetScale: number): void {
    if (icon.frame === -1) {
      img.setTexture(icon.texture);
      // generated icons are drawn @48px; bring them to roughly sheet-icon size
      img.setScale((sheetScale * 16) / Math.max(img.width, 1));
    } else {
      img.setTexture(icon.texture, icon.frame);
      img.setScale(sheetScale);
    }
  }

  /* -------------------------- transition -------------------------- */

  private descend(): void {
    // Don't start a run while the guide is open (ENTER/click should close it),
    // and never re-enter during the fade (ENTER autorepeat would stack
    // FADE_OUT_COMPLETE listeners and start the GameScene multiple times).
    if (this.transitioning || this.modalOpen()) return;
    const char = CHARACTERS[this.selected];
    // Block starting a run with a character that hasn't been unlocked yet.
    if (!MetaState.isCharacterUnlocked(char.id)) {
      Sound.play('uiDenied');
      this.flashLockedHint();
      return;
    }
    this.transitioning = true;
    Sound.play('uiConfirm');
    this.input.enabled = false;
    // Capture the payload NOW. `input.enabled = false` only gates POINTER
    // input — the keyboard plugin stays live through the fade, so a W/S press
    // buffered for the run start used to call changeCurse() and silently drop
    // the chosen curse level (and overwrite the registry) before the callback
    // below read `this.curse`.
    const payload = { characterId: char.id, curse: this.curse };
    this.cameras.main.fadeOut(320, 7, 7, 12);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.scene.start(SCENES.GAME, payload);
    });
  }

  /** Briefly flash a hint when the player tries to start as a locked hero. */
  private flashLockedHint(): void {
    this.lockHint?.destroy();
    this.lockHint = this.add
      .text(this.scale.width / 2, 900, '🔒 상점에서 해금하세요', {
        fontFamily: 'Cinzel, "Noto Serif KR", serif',
        fontStyle: '700',
        fontSize: '30px',
        color: hex(COLORS.BLOOD_LIGHT),
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.POPTEXT + 3);
    this.tweens.add({
      targets: this.lockHint,
      alpha: { from: 1, to: 0 },
      y: '-=30',
      duration: 1500,
      ease: 'Quad.Out',
      onComplete: () => {
        this.lockHint?.destroy();
        this.lockHint = undefined;
      },
    });
  }

  /* ----------------------------- best ----------------------------- */

  private loadBestMs(): number {
    // prefer the Phaser registry mirror, fall back to localStorage.
    const reg = this.registry.get(REGISTRY.BEST_TIME);
    if (typeof reg === 'number' && reg > 0) return reg;
    try {
      const raw = window.localStorage.getItem(REGISTRY.BEST_TIME);
      const n = raw ? parseInt(raw, 10) : 0;
      return Number.isFinite(n) ? n : 0;
    } catch {
      return 0;
    }
  }

  private loadBestScore(): number {
    const reg = this.registry.get(REGISTRY.BEST_SCORE);
    if (typeof reg === 'number' && reg > 0) return reg;
    try {
      const raw = window.localStorage.getItem(REGISTRY.BEST_SCORE);
      const n = raw ? parseInt(raw, 10) : 0;
      return Number.isFinite(n) ? n : 0;
    } catch {
      return 0;
    }
  }

  /* ----------------------------- loop ----------------------------- */

  update(_time: number, delta: number): void {
    // slowly pan the floor for a sense of descent
    this.bg.tilePositionX += delta * 0.004;
    this.bg.tilePositionY += delta * 0.012;

    const dt = delta / 1000;
    const W = this.scale.width;
    const H = GAME.HEIGHT;
    for (const w of this.wanderers) {
      const s = w.spr;
      if (!s.active) continue;
      // occasionally pick a new drift direction
      if (_time >= w.retargetAt) {
        w.vx = Phaser.Math.FloatBetween(-24, 24);
        w.vy = Phaser.Math.FloatBetween(-16, 16);
        w.retargetAt = _time + Phaser.Math.Between(1500, 3500);
      }
      s.x += w.vx * dt;
      s.y += w.vy * dt;
      // wrap softly inside the playfield
      if (s.x < 80) w.vx = Math.abs(w.vx);
      if (s.x > W - 80) w.vx = -Math.abs(w.vx);
      if (s.y < 260) w.vy = Math.abs(w.vy);
      if (s.y > H - 160) w.vy = -Math.abs(w.vy);
      if (w.vx !== 0) s.setFlipX(w.vx < 0);

      const shadow = s.getData('shadow') as Phaser.GameObjects.Image | undefined;
      if (shadow) shadow.setPosition(s.x, s.y + 28);
    }
  }
}

/** Format milliseconds as mm:ss. Exported for reuse by GameOverScene. */
export function formatTime(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}
