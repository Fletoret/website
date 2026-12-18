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

let opening: Promise<IDBDatabase> | undefined;

function open(): Promise<IDBDatabase> {
  opening ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore(STORE, { keyPath: ['game', 'id'] }).createIndex('game', 'game');
    };
    req.onsuccess = () => resolve(req.result);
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
