/**
 * Font stacks. The gothic title face sets the mood but has thin strokes and
 * all-capital Latin letters, so anything meant to be READ (descriptions, stats,
 * buttons, hints) uses the plain body face. main.ts loads the files.
 */
/** Titles and names, 32px and up. */
export const FONT_TITLE = 'Cinzel, "Noto Serif KR", serif';
/** Everything smaller. Loaded in weights 500 (the default) and 700. */
export const FONT_BODY = '"Noto Sans KR", sans-serif';
/** Retro numerals on the HUD and the results screen; Latin and digits only. */
export const FONT_PIXEL = '"Press Start 2P", "Noto Sans KR", monospace';

declare const __KOREAN_GLYPHS__: string;

/**
 * Faces to load before the first text is drawn, each with sample text naming the
 * characters needed. Canvas text is not redrawn when a font arrives later.
 */
export const FONT_FACES: ReadonlyArray<readonly [font: string, sample?: string]> = [
  ['16px "Press Start 2P"'],
  ['700 16px "Cinzel"'],
  ['700 16px "Noto Serif KR"', __KOREAN_GLYPHS__],
  ['500 16px "Noto Sans KR"', `${__KOREAN_GLYPHS__} Aa0·×—•←↑→↓−▲▶▼◀◆★`],
  ['700 16px "Noto Sans KR"', `${__KOREAN_GLYPHS__} Aa0·×—•←↑→↓−▲▶▼◀◆★`],
];
