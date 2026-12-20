import { json } from '@sveltejs/kit';
import { MAX_GUESSES } from '#lib/lojra/shared.js';
import { badRequest, checkPuzzleId, useSecret } from '#lib/server/lojra/fjalor.js';
import { fjalaHint, scoreFjala } from '#lib/server/lojra/fjala.js';
import type { RequestHandler } from './$types';

// Runs as a Cloudflare Function: the answer never leaves the server.
export const prerender = false;

/** Score every guess so far: { data, provat: string[] }. Or ask for a hint: { data, ndihme: 1 | 2 }. */
export const POST: RequestHandler = async ({ request, platform }) => {
  useSecret(platform);
  const input = await request.json().catch(() => null);
  const id = checkPuzzleId(input?.data);
  if (id && input?.ndihme !== undefined) return json(fjalaHint(id, Number(input.ndihme)));
  const guesses: unknown = input?.provat;
  if (
    !id ||
    !Array.isArray(guesses) ||
    guesses.length > MAX_GUESSES ||
    !guesses.every((g) => typeof g === 'string' && g.length <= 12)
  ) {
    return badRequest('Kërkesë e pavlefshme.');
  }
  return json(scoreFjala(id, (guesses as string[]).map((g) => g.toLowerCase())));
};
