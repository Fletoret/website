import { lengthOf, TARGET_COUNT } from '#lib/lojra/shared.js';
import { answerWords, hintFor, lexicon, seeded } from './fjalor.js';

/** Word lengths per round: the puzzle gets longer as it goes. */
const LENGTHS = [...Array(8).fill(4), ...Array(8).fill(5), ...Array(7).fill(6)] as number[];
/** Accepted words rarer than this light up the square in the stronger colour. */
const RARE_FREQ = 150;
const TARGET_FREQ = 300;

if (LENGTHS.length !== TARGET_COUNT) throw new Error('LENGTHS must have TARGET_COUNT rounds');

interface Round {
  letters: string[];
  target: string;
}

/** Same letters, any order: "ishte" and "thesi" share a key. */
function anagramKey(word: string): string {
  return [...word].sort().join('');
}

const puzzles = new Map<string, Round[]>();

export function fjalePuzzle(id: string): Round[] {
  const cached = puzzles.get(id);
  if (cached) return cached;

  const rand = seeded('fjale', id);
  const pools = new Map(
    [...new Set(LENGTHS)].map((len) => [len, answerWords(len, TARGET_FREQ)] as const),
  );
  const used = new Set<string>();

  const rounds = LENGTHS.map((len) => {
    const pool = pools.get(len)!;
    let pick = pool[Math.floor(rand() * pool.length)];
    for (let i = 0; i < 50 && used.has(anagramKey(pick.word)); i++) {
      pick = pool[Math.floor(rand() * pool.length)];
    }
    used.add(anagramKey(pick.word));

    const letters = [...pick.word];
    // Shuffle until the letters don't already spell the word.
    for (let tries = 0; tries < 10 && letters.join('') === pick.word; tries++) {
      for (let i = letters.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [letters[i], letters[j]] = [letters[j], letters[i]];
      }
    }
    return { letters, target: pick.word };
  });

  // A server instance only ever sees a couple of live days.
  if (puzzles.size > 4) puzzles.clear();
  puzzles.set(id, rounds);
  return rounds;
}

/** Any real word that uses exactly the round's letters counts, not just the intended one. */
export function checkFjale(id: string, round: number, word: string) {
  const r = fjalePuzzle(id)[round];
  if (!r || lengthOf(word) !== r.letters.length) return { ok: false };
  if (anagramKey(word) !== anagramKey(r.target)) return { ok: false };
  const entry = lexicon().byWord.get(word);
  if (!entry) return { ok: false };
  return { ok: true, rare: entry.freq < RARE_FREQ };
}

export function fjaleHint(id: string, round: number, level: number) {
  const r = fjalePuzzle(id)[round];
  return r ? hintFor(r.target, level) : null;
}

/** Giving up on a round reveals its intended word. */
export function fjaleReveal(id: string, round: number): string | null {
  return fjalePuzzle(id)[round]?.target ?? null;
}
