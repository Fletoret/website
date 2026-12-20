// Builds the word list the /lojra games check answers against. It is bundled
// into the server code only, so no word list or answer ever reaches the
// browser. Only 4–6 letter words are kept, which is everything both games
// use; the full lexicon would be too big (and too slow to parse) for a
// Cloudflare function.
//
// It also builds the hint list: a short, masked definition for each common
// word that has one in the dictionary dump at data/fjalori/ (one
// {WORD}.json per headword, kept out of git). Only words with a hint are
// picked as answers.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

// Kept outside static/ so the full lexicon isn't published with the site.
const SOURCE = 'data/words_frequency.txt';
const DICTIONARY = 'data/fjalori';
export const LOJRA_DATA = 'src/lib/server/lojra/generated/fjalor.txt';
export const LOJRA_HINTS = 'src/lib/server/lojra/generated/ndihma.txt';
const ALBANIAN = /^[abcçdeëfghijklmnopqrstuvxyz]+$/;
/** Lowest frequency either game picks answers from; keep in sync with fjale.ts. */
const HINT_FREQ = 300;
const HINT_WORDS = 12;

export function buildLojraData() {
  // The full list is kept out of git; without it, use the committed copy.
  if (!existsSync(SOURCE)) {
    if (!existsSync(LOJRA_DATA)) throw new Error(`lojra-data: neither ${SOURCE} nor ${LOJRA_DATA} exists`);
    return null;
  }
  const lines = [];
  const common = [];
  for (const line of readFileSync(SOURCE, 'utf-8').split('\n').slice(1)) {
    const [word, freq] = line.split('\t');
    const len = [...(word ?? '')].length;
    if (!word || len < 4 || len > 6 || !ALBANIAN.test(word)) continue;
    const n = Number(freq) || 0;
    lines.push(n > 0 ? `${word}\t${n}` : word);
    if (n >= HINT_FREQ) common.push(word);
  }
  mkdirSync('src/lib/server/lojra/generated', { recursive: true });
  writeFileSync(LOJRA_DATA, lines.join('\n'));
  if (existsSync(DICTIONARY)) writeFileSync(LOJRA_HINTS, buildHints(common).join('\n'));
  else if (!existsSync(LOJRA_HINTS)) throw new Error(`lojra-data: neither ${DICTIONARY} nor ${LOJRA_HINTS} exists`);
  return lines.length;
}

/** @param {string[]} words */
function buildHints(words) {
  const out = [];
  for (const word of words) {
    const file = `${DICTIONARY}/${word.toUpperCase()}.json`;
    if (!existsSync(file)) continue;
    let entry;
    try {
      entry = JSON.parse(readFileSync(file, 'utf-8'));
    } catch {
      continue;
    }
    for (const /** @type {any} */ e of entry?.entries ?? []) {
      const hint = (e.definitions ?? []).map((/** @type {any} */ d) => hintFrom(d?.definition_text, word)).find(Boolean);
      if (hint) {
        out.push(`${word}\t${hint}`);
        break;
      }
    }
  }
  return out;
}

/**
 * The first clause of a definition, trimmed to a few words, with anything
 * that looks like the word itself (or a form of it) blanked out. Returns
 * null when too little is left to be a fair hint.
 *
 * @param {unknown} text
 * @param {string} word
 * @returns {string | null}
 */
export function hintFrom(text, word) {
  if (typeof text !== 'string') return null;
  let t = text
    .replace(/\([^)]*\)/g, ' ') // Latin names, usage notes
    // Leftover inflection tables: ". ~ Ë , ~ ËT Këpushë."
    .replace(/^[^A-ZÇËa-zçë~]*(?:~\s?[A-ZÇËÁÉÍÓÚ]*[\s.,]*)*/, '')
    .replace(/\s+([,.;:])/g, '$1')
    .replace(/^Edhe\s+/, '');
  // Short clauses ("Bëj aluzion;") read better with the next one attached.
  const clauses = t.split(/[;:]/);
  t = clauses[0];
  for (const c of clauses.slice(1)) {
    if (t.trim().split(/\s+/).length >= 5) break;
    t += `,${c}`;
  }
  t = t
    .replace(/\.\s.*$/, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[\s,.\-–]+$/, '');
  const stem = [...word].slice(0, Math.max(3, [...word].length - 2)).join('');
  let words = t.split(' ');
  let masked = 0;
  const cut = words.length > HINT_WORDS;
  if (cut) words = [...words.slice(0, HINT_WORDS), '…'];
  words = words.map((w) => {
    const bare = w.toLowerCase().replace(/[^a-zçë]/g, '');
    if (bare.startsWith(stem)) {
      masked++;
      return w.replace(/[a-zçëA-ZÇË]+/, '…');
    }
    return w;
  });
  if (masked > 2 || words.length - masked - (cut ? 1 : 0) < 3) return null;
  t = words.join(' ');
  if (!/^[A-ZÇËa-zçë…]/.test(t)) return null;
  return t[0].toUpperCase() + t.slice(1);
}
