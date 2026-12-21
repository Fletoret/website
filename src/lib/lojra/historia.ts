// Finished games, kept in IndexedDB so results outlive the per-day progress in
// localStorage. Everything here is best-effort: if IndexedDB is unavailable
// (private mode, old browser) the games still work, just without stats.
import { isPractice } from './shared.js';

export type Game = 'fjale' | 'fjala';

export interface GameResult {
  game: Game;
  /** The puzzle date ("2026-12-18") or a practice id ("p-…"). */
  id: string;
  won: boolean;
  /** 23 fjalë: seconds taken. Fjala: guesses used. */
  score: number;
  finishedAt: number;
}

export interface Stats {
  played: number;
  won: number;
  /** Consecutive daily wins up to and including the latest daily puzzle played. */
  streak: number;
  /** Lowest score among wins (fastest time, or fewest guesses). */
  best: number | null;
}

const DB = 'fletoret-lojra';
const STORE = 'rezultatet';
/**
 * 2: daily puzzles moved to dealt decks (src/lib/server/lojra/fjalor.ts), so
 * every daily answer changed, today's included. Results and saved progress
 * from before no longer match any puzzle, and everyone starts fresh.
 */
const VERSION = 2;

/**
 * Per-day progress saved before version 2. The games now read v3/v5 keys, so
 * this is only tidying; a practice round's pointer is left alone, since
 * without its old progress it simply starts fresh.
 */
const OLD_PROGRESS = /^(fjala:v2:|rrenje:v4:)/;

function forgetOldProgress() {
  try {
    for (const key of Object.keys(localStorage)) {
      if (OLD_PROGRESS.test(key)) localStorage.removeItem(key);
    }
  } catch {
    // Storage blocked: the new keys already ignore anything left behind.
  }
}

let opening: Promise<IDBDatabase> | undefined;

function open(): Promise<IDBDatabase> {
  opening ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, VERSION);
    req.onupgradeneeded = (e) => {
      const db = req.result;
      // Wipe rather than migrate: old results belong to puzzles that no
      // longer exist.
      if (db.objectStoreNames.contains(STORE)) db.deleteObjectStore(STORE);
      db.createObjectStore(STORE, { keyPath: ['game', 'id'] }).createIndex('game', 'game');
      if (e.oldVersion > 0) forgetOldProgress();
    };
    req.onsuccess = () => {
      // Let a newer tab upgrade the database instead of being blocked by this one.
      req.result.onversionchange = () => req.result.close();
      resolve(req.result);
    };
    req.onerror = () => reject(req.error);
  });
  return opening;
}

/** Record a finished game. Saving the same game twice just overwrites it. */
export async function saveResult(result: GameResult): Promise<void> {
  try {
    const db = await open();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(result);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Stats are a nicety; never let them break a game.
  }
}

export async function results(game: Game): Promise<GameResult[]> {
  try {
    const db = await open();
    return await new Promise((resolve, reject) => {
      const req = db.transaction(STORE).objectStore(STORE).index('game').getAll(game);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

const dayNumber = (id: string) => Math.round(Date.parse(`${id}T00:00:00Z`) / 86_400_000);

export function stats(all: GameResult[]): Stats {
  const wins = all.filter((r) => r.won);
  const daily = all
    .filter((r) => !isPractice(r.id))
    .sort((a, b) => dayNumber(b.id) - dayNumber(a.id));

  let streak = 0;
  for (const [i, r] of daily.entries()) {
    if (!r.won || (i > 0 && dayNumber(daily[i - 1].id) - dayNumber(r.id) !== 1)) break;
    streak++;
  }

  return {
    played: all.length,
    won: wins.length,
    streak,
    best: wins.length ? Math.min(...wins.map((r) => r.score)) : null,
  };
}
