import { json } from '@sveltejs/kit';
import type { FjaleCheck, FjalePuzzle } from '#lib/lojra/shared.js';
import { badRequest, checkPuzzleId, useSecret } from '#lib/server/lojra/fjalor.js';
import { checkFjale, fjalePuzzle } from '#lib/server/lojra/fjale.js';
import type { RequestHandler } from './$types';

// Runs as a Cloudflare Function: the intended words never leave the server.
export const prerender = false;

/** Today's scrambled letters, one set per round. */
export const GET: RequestHandler = ({ url, platform }) => {
  useSecret(platform);
  const id = checkPuzzleId(url.searchParams.get('data'));
  if (!id) return badRequest('Kjo lojë nuk është e disponueshme.');
  const body: FjalePuzzle = { id, rounds: fjalePuzzle(id).map((r) => r.letters) };
  return json(body, { headers: { 'cache-control': 'public, max-age=3600' } });
};

/** Check one arrangement: { data, raundi, fjala }. */
export const POST: RequestHandler = async ({ request, platform }) => {
  useSecret(platform);
  const input = await request.json().catch(() => null);
  const id = checkPuzzleId(input?.data);
  const round = Number(input?.raundi);
  if (!id || !Number.isInteger(round) || typeof input?.fjala !== 'string') {
    return badRequest('Kërkesë e pavlefshme.');
  }
  const body: FjaleCheck = checkFjale(id, round, input.fjala.toLowerCase());
  return json(body);
};
