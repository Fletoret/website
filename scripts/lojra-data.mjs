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
//
// The frequency list misses many inflected forms ("rafti", "malit"), so two
// optional sources add more accepted guesses, with no frequency, so they are
// never answers: data/forms.txt (inflection patterns per lemma) and
// data/dictionary.json (the dictionary's headwords).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

// Kept outside static/ so the full lexicon isn't published with the site.
const SOURCE = 'data/words_frequency.txt';
const DICTIONARY = 'data/fjalori';
const FORMS = 'data/forms.txt';
const HEADWORDS = 'data/dictionary.json';
export const LOJRA_DATA = 'src/lib/server/lojra/generated/fjalor.txt';
export const LOJRA_HINTS = 'src/lib/server/lojra/generated/ndihma.txt';
const ALBANIAN = /^[abcçdeëfghijklmnopqrstuvxyz]+$/;
/** Lowest frequency either game picks answers from; keep in sync with fjale.ts. */
const HINT_FREQ = 25;
const HINT_WORDS = 12;
/** Words a cut-short hint shouldn't end on. */
const DANGLING = new Set(['a', 'dhe', 'e', 'i', 'me', 'në', 'nga', 'një', 'ose', 'për', 'që', 'si', 'së', 'të', 'te', 'tek', 'mbi', 'pa', 'apo', 'por']);

export function buildLojraData() {
  // The full list is kept out of git; without it, use the committed copy.
  if (!existsSync(SOURCE)) {
    if (!existsSync(LOJRA_DATA)) throw new Error(`lojra-data: neither ${SOURCE} nor ${LOJRA_DATA} exists`);
    return null;
  }
  const lines = [];
  const common = [];
  const seen = new Set();
  /** @param {string | undefined} word */
  const fits = (word) => {
    const len = [...(word ?? '')].length;
    return !!word && len >= 4 && len <= 6 && ALBANIAN.test(word) && !seen.has(word);
  };
  for (const line of readFileSync(SOURCE, 'utf-8').split('\n').slice(1)) {
    const [word, freq] = line.split('\t');
    if (!fits(word)) continue;
    seen.add(word);
    const n = Number(freq) || 0;
    lines.push(n > 0 ? `${word}\t${n}` : word);
    if (n >= HINT_FREQ) common.push(word);
  }
  const forms = inflectedForms();
  // Appended rather than merged in: the answer pools keep this file's order,
  // and the daily decks are dealt by index into them.
  for (const word of [...[...forms.values()].flat(), ...headwords()]) {
    if (!fits(word)) continue;
    seen.add(word);
    lines.push(word);
  }
  mkdirSync('src/lib/server/lojra/generated', { recursive: true });
  writeFileSync(LOJRA_DATA, lines.join('\n'));
  if (existsSync(DICTIONARY)) writeFileSync(LOJRA_HINTS, buildHints(common, forms).join('\n'));
  else if (!existsSync(LOJRA_HINTS)) throw new Error(`lojra-data: neither ${DICTIONARY} nor ${LOJRA_HINTS} exists`);
  return lines.length;
}

/**
 * Every form in data/forms.txt. The file opens with one line of suffixes per
 * inflection pattern, then lists `lemma<TAB>pattern line (0-based)`. A suffix
 * like `2ri` means: drop the lemma's last 2 letters, then add "ri" (libër →
 * libri). Keyed by lemma; each list starts with the lemma itself.
 *
 * @returns {Map<string, string[]>}
 */
function inflectedForms() {
  /** @type {Map<string, string[]>} */
  const out = new Map();
  if (!existsSync(FORMS)) return out;
  const rows = readFileSync(FORMS, 'utf-8').split('\n');
  const patterns = [];
  for (const row of rows) {
    const tab = row.indexOf('\t');
    if (tab < 0) {
      // Blank lines are still patterns until the lemma list starts.
      if (out.size === 0) patterns.push(row.trim().split(/\s+/).filter(Boolean));
      continue;
    }
    const lemma = [...row.slice(0, tab)];
    const list = [lemma.join('')];
    for (const suffix of patterns[Number(row.slice(tab + 1))] ?? []) {
      const [, drop, ending] = /** @type {RegExpMatchArray} */ (suffix.match(/^(\d*)(.*)$/));
      list.push(lemma.slice(0, lemma.length - Number(drop || 0)).join('') + ending);
    }
    out.set(list[0], [...(out.get(list[0]) ?? []), ...list]);
  }
  return out;
}

/** The headwords of data/dictionary.json, which also covers words that don't inflect. */
function headwords() {
  if (!existsSync(HEADWORDS)) return [];
  return Object.keys(JSON.parse(readFileSync(HEADWORDS, 'utf-8')));
}

/**
 * @param {string[]} words
 * @param {Map<string, string[]>} forms
 */
function buildHints(words, forms) {
  // A word's family: the forms of every lemma it is a form of, so "anës"
  // also blanks "anë".
  /** @type {Map<string, string[][]>} */
  const lemmasOf = new Map();
  for (const list of forms.values()) {
    for (const form of new Set(list)) lemmasOf.set(form, [...(lemmasOf.get(form) ?? []), list]);
  }
  const out = [];
  for (const word of words) {
    const family = (lemmasOf.get(word) ?? []).flat();
    // Most inflected forms ("ditën", "fundi") have no entry of their own, so
    // they borrow their lemma's definition ("ditë"); the whole family is
    // blanked, so the lemma doesn't give the form away.
    const lemmas = [word, ...(lemmasOf.get(word) ?? []).map((list) => list[0])];
    const hint = [...new Set(lemmas)].map((lemma) => hintOf(lemma, word, family)).find(Boolean);
    if (hint) out.push(`${word}\t${hint}`);
  }
  return out;
}

/**
 * A hint for `word` from the dictionary entry of `lemma` (often the word itself).
 *
 * @param {string} lemma
 * @param {string} word
 * @param {string[]} family
 * @returns {string | null}
 */
function hintOf(lemma, word, family) {
  const file = `${DICTIONARY}/${lemma.toUpperCase()}.json`;
  if (!existsSync(file)) return null;
  let entry;
  try {
    entry = JSON.parse(readFileSync(file, 'utf-8'));
  } catch {
    return null;
  }
  // A file also holds look-alikes without the diacritics (VEZË.json opens
  // with "veze", a stepchild), and homonyms in no useful order: the egg
  // comes after a blacksmith's peg. The everyday sense is usually the one
  // with the most definitions.
  const senses = (entry?.entries ?? [])
    .filter((/** @type {any} */ e) => typeof e?.headword !== 'string' || e.headword.toLowerCase() === lemma)
    .sort((/** @type {any} */ a, /** @type {any} */ b) => (b.definitions?.length ?? 0) - (a.definitions?.length ?? 0));
  for (const /** @type {any} */ e of senses) {
    const texts = (e.definitions ?? []).map((/** @type {any} */ d) => d?.definition_text);
    // A 4-letter word's 3-letter stem often belongs to another word
    // ("lar" blanked "largësi" for "lart", so the hint read like nonsense).
    // Within one sense entry, prefer a definition with no such blank.
    const strict = [...word].length === 4;
    const hint =
      (strict && texts.map((/** @type {unknown} */ t) => hintFrom(t, word, family, true)).find(Boolean)) ||
      texts.map((/** @type {unknown} */ t) => hintFrom(t, word, family)).find(Boolean);
    if (hint) return hint;
  }
  return null;
}

/** A bit of a leftover inflection table: "~ËT", "NÉTËT", "PÁSH/Ë,~A", "A,". */
const INFLECTION = /^(?=.*(?:~|[A-ZÇËÁÉÍÓÚ]{2}|^[A-ZÇË],$))[~A-ZÇËÁÉÍÓÚ/…[\],.;]+$/;

/**
 * Drop the inflection table some definitions open with: ". ~ Ë , ~ ËT
 * Këpushë.", "Dhe ~ ËRA, ~ ËRAT", "NET, NÉTËT Koha që kur erret…".
 *
 * @param {string} text
 */
function stripInflections(text) {
  const tokens = text.trim().split(/\s+/);
  let i = 0;
  let dropped = false;
  while (i < tokens.length) {
    const tok = tokens[i];
    // The next token that isn't bare punctuation.
    const next = tokens.slice(i + 1).find((t) => !/^[.,;:]+$/.test(t)) ?? '';
    if (/^[.,;:]+$/.test(tok)) {
      i++;
      continue;
    }
    if (INFLECTION.test(tok)) dropped = true;
    else if (/^dhe$/i.test(tok) && (dropped || INFLECTION.test(next))) dropped = true;
    // A lone ending: the "Ë" in ". ~ Ë , ~ ËT", the "A" in "A , ~ AT".
    else if (/^[A-ZÇËÁÉÍÓÚ]$/.test(tok) && (dropped || next.includes('~'))) dropped = true;
    else break;
    i++;
  }
  return tokens.slice(i).join(' ');
}

/**
 * The first clause of a definition, trimmed to a few words, with anything
 * that looks like the word itself (or a form of it) blanked out. Returns
 * null when too little is left to be a fair hint.
 *
 * @param {unknown} text
 * @param {string} word
 * @param {string[]} [forms] the word's inflected forms, from data/forms.txt
 * @param {boolean} [strict]
 * @returns {string | null}
 */
export function hintFrom(text, word, forms = [], strict = false) {
  if (typeof text !== 'string') return null;
  let t = stripInflections(text.replace(/\([^)]*\)/g, ' ')) // Latin names, usage notes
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
  // Blank the word, its forms and anything that shares its stem. The stem
  // also catches unrelated words ("lar" hides "largësi" for "lart"), so
  // `strict` refuses a definition with any blank that isn't surely the word.
  const own = new Set(forms);
  const stem = [...word].slice(0, Math.max(3, [...word].length - 2)).join('');
  /** @param {string} w */
  const bare = (w) => w.toLowerCase().replace(/[^a-zçë]/g, '');
  /** @param {string} w */
  const isSure = (w) => own.has(bare(w)) || bare(w).startsWith(word);
  /** @param {string} w */
  const isOwn = (w) => isSure(w) || bare(w).startsWith(stem);
  let words = t.split(' ');
  const cut = words.length > HINT_WORDS;
  if (cut) words = words.slice(0, HINT_WORDS);
  // Counted before the cut is tidied, so trimming can't rescue a hint
  // that gives too much away.
  const masked = words.filter(isOwn).length;
  if (masked > 2 || words.length - masked < 3) return null;
  if (cut) {
    // End on a content word: "…tjetër në …" reads like another blank.
    while (words.length > 3 && (DANGLING.has(bare(words[words.length - 1])) || isOwn(words[words.length - 1]))) words.pop();
    words[words.length - 1] = words[words.length - 1].replace(/[,;:]+$/, '');
  }
  if (strict && words.some((w) => isOwn(w) && !isSure(w))) return null;
  words = words.map((w) => (isOwn(w) ? w.replace(/[a-zçëA-ZÇË]+/, '…') : w));
  if (cut) words.push('…');
  t = words.join(' ');
  if (!/^[A-ZÇËa-zçë…]/.test(t)) return null;
  return t[0].toUpperCase() + t.slice(1);
}
