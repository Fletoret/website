import { json } from '@sveltejs/kit';
import type { FjaleCheck, FjalePuzzle } from '#lib/lojra/shared.js';
import { badRequest, checkPuzzleId, useSecret } from '#lib/server/lojra/fjalor.js';
import { checkFjale, fjaleHint, fjalePuzzle, fjaleReveal } from '#lib/server/lojra/fjale.js';
import type { RequestHandler } from './$types';

// Runs as a Cloudflare Function: the intended words never leave the server.
export const prerender = false;

/**
 * Today's scrambled letters, one set per round. Not cached by the browser:
 * once the word pools change (a deploy), cached letters would no longer match
 * the rounds the server checks against, and right answers would be refused.
 */
export const GET: RequestHandler = ({ url, platform }) => {
  useSecret(platform);
  const id = checkPuzzleId(url.searchParams.get('data'));
  if (!id) return badRequest('Kjo lojë nuk është e disponueshme.');
  const body: FjalePuzzle = { id, rounds: fjalePuzzle(id).map((r) => r.letters) };
  return json(body, { headers: { 'cache-control': 'no-cache' } });
};

/**
 * Check one arrangement: { data, raundi, fjala }. Or ask for a hint,
 * { data, raundi, ndihme: 1 | 2 }, or give up on the round, { data, raundi, kaloj: true }.
 */
export const POST: RequestHandler = async ({ request, platform }) => {
  useSecret(platform);
  const input = await request.json().catch(() => null);
  const id = checkPuzzleId(input?.data);
  const round = Number(input?.raundi);
  if (!id || !Number.isInteger(round)) return badRequest('Kërkesë e pavlefshme.');
  if (input?.ndihme !== undefined) {
    const hint = fjaleHint(id, round, Number(input.ndihme));
    return hint ? json(hint) : badRequest('Kërkesë e pavlefshme.');
  }
  if (input?.kaloj === true) {
    const word = fjaleReveal(id, round);
    return word ? json({ word }) : badRequest('Kërkesë e pavlefshme.');
  }
  if (typeof input?.fjala !== 'string') return badRequest('Kërkesë e pavlefshme.');
  const body: FjaleCheck = checkFjale(id, round, input.fjala.toLowerCase());
  return json(body);
};
