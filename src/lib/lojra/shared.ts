// Shared between the game pages and their server endpoints. Nothing here
// reveals an answer: puzzles are built and checked in src/lib/server/lojra/.

export const TARGET_COUNT = 23;

export const WORD_LENGTH = 5;
export const MAX_GUESSES = 6;

export type Mark = 'correct' | 'present' | 'absent';

/** On-screen keyboard rows. Albanian has no w; ë and ç get their own keys. */
export const KEYBOARD = [
  ['q', 'e', 'ë', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
  ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', 'ç'],
  ['enter', 'z', 'x', 'c', 'v', 'b', 'n', 'm', 'backspace'],
];

export const LETTERS = new Set(KEYBOARD.flat().filter((k) => k.length === 1));

/** The puzzle date in the player's own time zone, e.g. "2026-12-18". */
export function todayId(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** A fresh id for a practice round, e.g. "p-k3x9q2m7a1". */
export function practiceId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(10));
  return `p-${[...bytes].map((b) => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join('')}`;
}

export const isPractice = (id: string) => id.startsWith('p-');

export function lengthOf(word: string): number {
  return [...word].length;
}

export interface FjalePuzzle {
  id: string;
  /** Scrambled letters for each round; the intended words stay on the server. */
  rounds: string[][];
}

export interface FjaleCheck {
  ok: boolean;
  rare?: boolean;
}

export interface FjalaResult {
  /** Marks for every guess sent, in order. */
  marks: Mark[][];
  /** Index of the first guess that isn't a word, if any; nothing is scored past it. */
  invalid?: number;
  /** Only sent once all guesses are used up without a win. */
  answer?: string;
}

export interface Hint {
  /** A short definition with the word blanked out. */
  hint: string;
  /** The first letter, once a second hint is asked for. */
  first?: string;
}

export const MAX_HINT = 2;
