// Builds the word list the /lojra games check answers against. It is bundled
// into the server code only, so no word list or answer ever reaches the
// browser. Only 4–6 letter words are kept, which is everything both games
// use; the full lexicon would be too big (and too slow to parse) for a
// Cloudflare function.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

// Kept outside static/ so the full lexicon isn't published with the site.
const SOURCE = 'data/words_frequency.txt';
export const LOJRA_DATA = 'src/lib/server/lojra/generated/fjalor.txt';
const ALBANIAN = /^[abcçdeëfghijklmnopqrstuvxyz]+$/;

export function buildLojraData() {
  // The full list is kept out of git; without it, use the committed copy.
  if (!existsSync(SOURCE)) {
    if (!existsSync(LOJRA_DATA)) throw new Error(`lojra-data: neither ${SOURCE} nor ${LOJRA_DATA} exists`);
    return null;
  }
  const lines = [];
  for (const line of readFileSync(SOURCE, 'utf-8').split('\n').slice(1)) {
    const [word, freq] = line.split('\t');
    const len = [...(word ?? '')].length;
    if (!word || len < 4 || len > 6 || !ALBANIAN.test(word)) continue;
    const n = Number(freq) || 0;
    lines.push(n > 0 ? `${word}\t${n}` : word);
  }
  mkdirSync('src/lib/server/lojra/generated', { recursive: true });
  writeFileSync(LOJRA_DATA, lines.join('\n'));
  return lines.length;
}
