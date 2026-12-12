import * as fs from 'fs';
import { globSync } from 'glob';
import { parse, parseBlogPost, parseFAQ } from '#lib/markdown.js';
import type { Post, BlogPost, FAQ, Author, ExtendedBookType } from '#lib/types.js';
import { addTrailingSlash } from '#lib/utils.js';
import CONFIG from '#lib/config.js';
import { epubHref } from '#lib/epub.js';
import { personSchema } from '#lib/schema.js';
import { expandEditions, languageOf } from '#lib/editions.js';

/**
 * Markdown in `autore/` that is not a chapter: a book's README.md holds notes
 * for contributors (`proofreadingNotes` in the index) and is read on GitHub.
 */
export const NOT_CHAPTERS = { ignore: '**/README.md' };

const sortedPosts = (posts: Post[]) => {
  return posts.sort(function (a: Post, b: Post) {
    return a.order - b.order;
  });
};

const sortedFAQ = (posts: FAQ[]) => {
  return posts.sort(function (a: FAQ, b: FAQ) {
    return a.order - b.order;
  });
};

/**
 * Lay out the chapters of a book in reading order.
 *
 * Chapters come out of `groupBy` in whatever order glob walked the filesystem,
 * which is not guaranteed to be meaningful. Books that number `order`
 * continuously across their sections (e.g. Juvenilja, Vjersha) get the right
 * sequence from the lowest `order` in each chapter. The sort is stable, so
 * books that restart `order` inside every section keep the order their
 * chapters were discovered in.
 */
const sortedChapters = (chapters: Record<string, Post[]>) => {
  const firstOrder = (posts: Post[]) =>
    posts.reduce((min, post) => Math.min(min, post.order), Infinity);

  return Object.fromEntries(
    Object.entries(chapters).sort(
      ([, a], [, b]) => firstOrder(a) - firstOrder(b),
    ),
  );
};

const groupBy = function <T extends Record<string, unknown>>(
  xs: T[],
  key: keyof T,
): Record<string, T[]> {
  return xs.reduce(function (rv: Record<string, T[]>, x: T) {
    const groupKey = String(x[key]);
    (rv[groupKey] = rv[groupKey] || []).push(x);
    return rv;
  }, {});
};

export function getAuthorsIndex(excludeEmpty = false): Map<string, Author> {
  const INDEX_AUTHORS_FILEPATH = 'autore/index.json';
  const idx: Record<string, Author> = JSON.parse(
    fs.readFileSync(INDEX_AUTHORS_FILEPATH, 'utf-8'),
  );

  Object.keys(idx).forEach((name) => {
    const author = idx[name];
    author.thumbnailWebp = author.thumbnail.replace('.avif', '.webp');
  });

  const authorIndex: Map<string, Author> = new Map();

  for (const entry of Object.values(idx)) {
    if (entry.books) {
      // Language editions become books of their own (src/lib/editions.ts).
      const books = expandEditions(entry.books);
      entry.books = books;
      for (const book of books) {
        book.author = personSchema(entry);
        book.inLanguage = languageOf(book);
        if (book.folder) {
          book.url = addTrailingSlash(`${CONFIG.info.base_url}/${book.folder}`);
        }
        if (book.thumbnail) {
          book.thumbnailWebp = book.thumbnail.replace('.avif', '.webp');
        }
        // Free to read online; with an EPUB, also a downloadable e-book edition.
        book.isAccessibleForFree = true;
        if (book.epub && book.folder) {
          book.workExample = {
            '@type': 'Book',
            name: `${book.name} (EPUB)`,
            bookFormat: 'https://schema.org/EBook',
            encodingFormat: 'application/epub+zip',
            inLanguage: book.inLanguage,
            isAccessibleForFree: true,
            url: `${CONFIG.info.base_url}${epubHref(book.folder)}`,
          };
        }
        const compiler = book.compiledBy ? idx[book.compiledBy] : undefined;
        if (compiler) {
          book.compilerName = compiler.name;
          book.editor = personSchema(compiler);
        }
        if (book.translatedBy) {
          // Fletoret's own translations are credited to the project, not a person.
          book.translator =
            book.translatedBy === CONFIG.info.title
              ? { '@type': 'Organization', name: book.translatedBy, url: `${CONFIG.info.base_url}/` }
              : { '@type': 'Person', name: book.translatedBy };
        }
        // Translations point at the original, the original at its translations.
        const others = (book.editions ?? []).filter((e) => e.folder !== book.folder);
        const asBook = (e: (typeof others)[number]) => ({
          '@type': 'Book' as const,
          name: e.name,
          inLanguage: e.inLanguage,
          url: addTrailingSlash(`${CONFIG.info.base_url}/${e.folder}`),
        });
        if (book.original) {
          book.workTranslation = others.map(asBook);
        } else {
          const original = others.find((e) => e.original);
          if (original) book.translationOfWork = asBook(original);
        }
      }
    }

    if (excludeEmpty) {
      if (entry?.progressState !== 'missing') {
        authorIndex.set(entry.folder, entry);
      }
    } else {
      authorIndex.set(entry.folder, entry);
    }
  }

  return authorIndex;
}

export function getAuthorInfo(authorName: string): Author | undefined {
  const index = getAuthorsIndex();

  if (index.has(authorName)) {
    const author = index.get(authorName);

    if (!author) {
      throw new Error(`Author ${authorName} not found in index.`);
    }

    // Add trailing slash to author folder if not present
    author.folder = addTrailingSlash(author?.folder || '');

    for (const book of author?.books || []) {
      if (book.thumbnail) {
        book.thumbnailWebp = book.thumbnail.replace('.avif', '.webp');
      }
    }

    return author;
  }

  return;
}

function loadEntriesInFolder(author: string, globPattern: string): Post[] {
  const entries: Post[] = [];
  const filepaths = globSync(globPattern, NOT_CHAPTERS);
  const index = getAuthorsIndex();
  const authorIndex = index.get(author);

  if (!authorIndex) {
    return entries;
  }

  filepaths.forEach((filepath: string) => {
    const content = fs.readFileSync(filepath, 'utf-8');
    const entry = parse(author, content, filepath, authorIndex);

    if (entry) {
      entries.push(entry);
    }
  });

  return entries;
}

export function getAllEntries(author: string): Post[] {
  const entries: Post[] = loadEntriesInFolder(
    author,
    `autore/${author}/**/*.md`,
  );
  return entries;
}

/**
 * The same chapter in the other language editions of its book
 * (src/lib/editions.ts), for a link between the two texts. Chapters are
 * matched by position, not title: the part they sit in (in reading order) and
 * their `order` inside it. `posts` is every chapter of the author.
 */
export function getEditionCounterparts(post: Post, posts: Post[], book?: ExtendedBookType) {
  const inBook = (folder: string) =>
    posts.filter((p) => p.relativeUrlBook === addTrailingSlash(folder));
  const position = (chapters: Post[], chapter: Post) => [
    Object.keys(sortedChapters(groupBy(chapters, 'parent'))).indexOf(chapter.parent),
    chapter.order,
  ];

  const [part, order] = position(inBook(post.relativeUrlBook), post);
  return (book?.editions ?? [])
    .filter((edition) => addTrailingSlash(edition.folder) !== post.relativeUrlBook)
    .flatMap((edition) => {
      const chapters = inBook(edition.folder);
      const match = chapters.find((c) => {
        const [p, o] = position(chapters, c);
        return p === part && o === order;
      });
      return match
        ? [{ lang: match.lang, title: match.title, relativeUrl: match.relativeUrl, original: edition.original }]
        : [];
    });
}

export function getRandomEntry(): Post | undefined {
  const filepaths = globSync('autore/**/*.md', NOT_CHAPTERS);
  const randomFilePath =
    filepaths[Math.floor(Math.random() * filepaths.length)];
  const content = fs.readFileSync(randomFilePath, 'utf-8');

  const author = randomFilePath.split('/')[1];

  const index = getAuthorsIndex();
  const authorIndex = index.get(author);

  if (!authorIndex) {
    return undefined;
  }

  const entry = parse(author, content, randomFilePath, authorIndex);

  return entry;
}

export function getBookEntries(author: string, book: string) {
  const entries: Post[] = loadEntriesInFolder(
    author,
    `autore/${author}/${book}/**/*.md`,
  );
  return entries;
}

export function getAllBlogEntries() {
  let entries: BlogPost[] = [];

  const filepaths = globSync('blog/*.md');

  filepaths.forEach((filepath: string) => {
    const content = fs.readFileSync(filepath, 'utf-8');
    const entry = parseBlogPost(content);
    if (entry) {
      entries.push(entry);
    }
  });

  return entries.sort(function (a, b) {
    var keyA = new Date(a.date),
      keyB = new Date(b.date);
    // Compare the 2 dates
    if (keyA < keyB) return 1;
    if (keyA > keyB) return -1;
    return 0;
  });
}

export const getEntries = (
  author: string,
  dropUnusedAttributes = false,
  publishedOnly = false,
) => {
  let authorInfo = getAuthorInfo(author);
  let entries = getAllEntries(author);
  if (publishedOnly) {
    entries = entries.filter((p: Post) => p.published == true);
  }

  const _books = [];
  for (const book of authorInfo?.books || []) {
    // An edition is reached from its work's profile, not listed beside it.
    if (book.editionOf) continue;
    // console.log(author, book?.folder.split('/')[1]);
    const bp = getBookEntries(author, book?.folder.split('/')[1]);
    const bookEntries = sortedPosts(bp);

    if (book.thumbnail) {
      book.thumbnailWebp = book.thumbnail.replace('.avif', '.webp');
    }

    if (dropUnusedAttributes) {
      for (const e of bookEntries) {
        e.html = '';
        e.body = '';
      }
    }

    if (book.publishedFletoret) {
      _books.push([book, sortedChapters(groupBy(bookEntries, 'parent'))]);
    }
  }

  // Books this author compiled but didn't write are listed here too, read from
  // their own author's folder (see `ExtendedBookType.compiledBy`).
  for (const owner of getAuthorsIndex().values()) {
    for (const book of owner.books ?? []) {
      if (book.compiledBy !== author || !book.publishedFletoret || book.editionOf) continue;
      const [ownerFolder, bookFolder] = book.folder.split('/');
      const bookEntries = sortedPosts(getBookEntries(ownerFolder, bookFolder));
      if (dropUnusedAttributes) {
        for (const e of bookEntries) {
          e.html = '';
          e.body = '';
        }
      }
      _books.push([book, sortedChapters(groupBy(bookEntries, 'parent'))]);
    }
  }

  const chapters = groupBy(entries, 'parent');

  for (let [parent, _entries] of Object.entries(chapters)) {
    _entries = sortedPosts(_entries);
    if (dropUnusedAttributes) {
      for (const e of entries) {
        e.html = '';
        e.body = '';
      }
    }
  }

  return { chapters: sortedChapters(chapters), books: _books, authorInfo };
};

export const getEntriesForBook = (
  author: string,
  book: string,
  dropUnusedAttributes = false,
  publishedOnly = false,
) => {
  const bookFolder = `${author}/${book}`;
  const nestedBookFolder = `${author}/p/${book}`;

  const entries = getAllEntries(author).filter(
    (p: Post) =>
      p.relativeUrl.startsWith(bookFolder) ||
      p.relativeUrl.startsWith(nestedBookFolder),
  );

  for (const entry of entries) {
    if (dropUnusedAttributes) {
      entry.html = '';
      entry.body = '';
    }
  }

  let authorInfo = getAuthorInfo(author);
  const bookInfo = authorInfo?.books?.filter((x) => x.folder === bookFolder)[0];

  // const book = groupBy(entries, "grandparent");
  const chapters = groupBy(entries, 'parent');

  for (let [_, _entries] of Object.entries(chapters)) {
    _entries = sortedPosts(_entries);
  }

  return { chapters: sortedChapters(chapters), authorInfo, bookInfo };
};

export const getFAQ = (): FAQ[] => {
  let entries: FAQ[] = [];

  const filepaths = globSync(`faq/**/*.md`);

  filepaths.forEach((filepath: string) => {
    const content = fs.readFileSync(filepath, 'utf-8');
    const entry = parseFAQ(content);
    if (entry) {
      entries.push(entry);
    }
  });

  return sortedFAQ(entries);
};
