import { GAME } from './balance';

const MIN_AR = 16 / 9; // never narrower than 16:9 (portrait clamps up to this)
const MAX_AR = 21 / 9; // cap ultra-wide so the world doesn't get too zoomed-out
/** Pixel budget: beyond 4K, extra pixels cost much and show little. */
const MAX_RENDER_HEIGHT = 2160;
const MIN_RENDER_HEIGHT = 240; // a minimised window can report a height of 0

/** Canvas size in physical pixels for a window of the given CSS size. */
export function renderSize(cssWidth: number, cssHeight: number, pixelRatio: number): { width: number; height: number } {
  const w = cssWidth || GAME.WIDTH;
  const h = cssHeight || GAME.HEIGHT;
  const aspect = Math.min(MAX_AR, Math.max(MIN_AR, w / h));
  const shownHeight = Math.min(h, w / aspect); // Scale.FIT letterboxes the rest
  const height = Math.min(MAX_RENDER_HEIGHT, Math.max(MIN_RENDER_HEIGHT, Math.round(shownHeight * pixelRatio)));
  return { width: Math.round(height * aspect), height };
}
