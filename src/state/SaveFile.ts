/**
 * SaveFile — the player's progress as a portable file, so it can be backed up or
 * moved to another browser / device (it otherwise lives in localStorage). The
 * file is encoded so it can't simply be edited; see saveCodec.
 */
import { BUILD } from '../config/buildInfo';
import { MAX_CURSE, SCORE } from '../config/balance';
import { CONSUMABLES, POWERUPS } from '../content/powerups';
import { REGISTRY } from '../types';
import { MetaState, readMetaSave, type MetaSave } from './MetaState';
import { decodeSave, encodeSave } from './saveCodec';

const FORMAT = 1;

export interface Progress {
  meta: MetaSave;
  bestTimeMs: number;
  bestScore: number;
}

function readNumber(key: string): number {
  try {
    const n = parseInt(window.localStorage.getItem(key) ?? '', 10);
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

function writeNumber(key: string, n: number): void {
  if (n > 0) window.localStorage.setItem(key, String(Math.floor(n)));
  else window.localStorage.removeItem(key);
}

export function currentProgress(): Progress {
  return {
    meta: MetaState.snapshot(),
    bestTimeMs: readNumber(REGISTRY.BEST_TIME),
    bestScore: readNumber(REGISTRY.BEST_SCORE),
  };
}

export function serializeProgress(p: Progress, now = new Date()): string {
  return encodeSave(
    JSON.stringify({
      format: FORMAT,
      exportedAt: now.toISOString(),
      build: BUILD.commit,
      scoreFormula: SCORE.FORMULA_VERSION,
      ...p,
    })
  );
}

/** Read an exported file. Refuses anything it could only import partially. */
export function parseProgress(text: string): { progress: Progress } | { error: string } {
  const decoded = decodeSave(text);
  if ('error' in decoded) {
    return {
      error:
        decoded.error === 'foreign'
          ? '이 게임의 저장 파일이 아닙니다.'
          : '저장 파일이 변경되었거나 손상되어 가져올 수 없습니다.',
    };
  }
  const f = JSON.parse(decoded.text) as Record<string, unknown>; // intact, so our own JSON
  if (typeof f.format !== 'number' || f.format > FORMAT)
    return { error: '더 새로운 버전에서 만든 파일입니다. 게임을 새로고침한 뒤 다시 시도하세요.' };

  const { save, damaged } = readMetaSave(f.meta);
  const time = f.bestTimeMs;
  const score = f.bestScore;
  if (damaged || !isAttainable(save) || !isRecord(time) || !isRecord(score))
    return { error: '저장 파일에 올바르지 않은 값이 있어 가져올 수 없습니다.' };

  // A score made under another formula isn't comparable (see BootScene).
  const comparable = f.scoreFormula === SCORE.FORMULA_VERSION;
  return { progress: { meta: save, bestTimeMs: time, bestScore: comparable ? score : 0 } };
}

/** Whether the shop / curse levels are within what the game can actually reach. */
function isAttainable(m: MetaSave): boolean {
  return (
    Number.isSafeInteger(m.gold) &&
    m.maxCurseCleared <= MAX_CURSE &&
    Object.entries(m.powerups).every(([id, level]) => level <= POWERUPS[id].maxLevel) &&
    Object.entries(m.consumables).every(([id, held]) => id in CONSUMABLES && held <= 1)
  );
}

function isRecord(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0;
}

/** Overwrite the stored progress. Returns false if the storage refused it. */
export function applyProgress(p: Progress): boolean {
  if (!MetaState.replace(p.meta)) return false;
  try {
    writeNumber(REGISTRY.BEST_TIME, p.bestTimeMs);
    writeNumber(REGISTRY.BEST_SCORE, p.bestScore);
  } catch {
    return false;
  }
  return true;
}
