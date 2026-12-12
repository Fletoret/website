import { getEntries } from '#lib/db.js';
import { getUrlParts } from '#lib/utils.js';
import { error, isHttpError } from '@sveltejs/kit';

export function load({ url }) {
  let author;

  try {
    author = getUrlParts(url.pathname)[0];
    const { chapters, books, authorInfo } = getEntries(author, true);

    if (!authorInfo) {
      throw error(404, `Author '${author}' not found`);
    }

    return {
      chapters,
      books,
      authorInfo,
    };
  } catch (e) {
    // SvelteKit 3 routes every error through handleError, so re-catching the
    // HttpError we just threw turns the 404 into an unhandled 500.
    if (isHttpError(e)) throw e;
    console.error('Error loading author:', e);
    throw error(404, `Author '${author}' not found`);
  }
}
