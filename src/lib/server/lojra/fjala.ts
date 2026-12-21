import { MAX_GUESSES, WORD_LENGTH, type FjalaResult, type Mark } from '#lib/lojra/shared.js';
import { answerWords, deckDay, dealt, hintFor, lexicon, seeded } from './fjalor.js';

const ANSWER_FREQ = 500;

let pool: string[] | undefined;

function answerFor(id: string): string {
  pool ??= answerWords(WORD_LENGTH, ANSWER_FREQ)
    .map((w) => w.word)
    .sort();
  // Daily answers are dealt so none repeats until the whole pool is used;
  // practice rounds and days before the deck stay random.
  const day = deckDay(id);
  if (day !== null) return dealt('fjala', pool, day);
  return pool[Math.floor(seeded('fjala', id)() * pool.length)];
}

/** Wordle scoring: exact matches first, then leftover letters, so repeats aren't over-counted. */
function score(guess: string, answer: string): Mark[] {
  const g = [...guess];
  const a = [...answer];
  const marks: Mark[] = g.map(() => 'absent');
  const left = new Map<string, number>();

  g.forEach((c, i) => {
    if (c === a[i]) marks[i] = 'correct';
    else left.set(a[i], (left.get(a[i]) ?? 0) + 1);
  });
  g.forEach((c, i) => {
    if (marks[i] === 'correct') return;
    const n = left.get(c) ?? 0;
    if (n > 0) {
      marks[i] = 'present';
      left.set(c, n - 1);
    }
  });
  return marks;
}

/**
 * Score a whole game so far. The client sends every guess each time, so the
 * server keeps no state. The answer is sent once the guesses run out
 * without a win. Because nothing is stored, anyone can get it by sending six
 * throwaway words; that only spoils their own game.
 */
export function scoreFjala(id: string, guesses: string[]): FjalaResult {
  const answer = answerFor(id);
  const { byWord } = lexicon();
  const marks: Mark[][] = [];

  for (const [i, guess] of guesses.slice(0, MAX_GUESSES).entries()) {
    if ([...guess].length !== WORD_LENGTH || !byWord.has(guess)) return { marks, invalid: i };
    marks.push(score(guess, answer));
    if (guess === answer) return { marks };
  }

  return marks.length >= MAX_GUESSES ? { marks, answer } : { marks };
}

export function fjalaHint(id: string, level: number) {
  return hintFor(answerFor(id), level);
}
