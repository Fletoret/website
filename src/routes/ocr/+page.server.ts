import { getOcrBooks } from '#lib/ocr.js';

export function load() {
  return { books: getOcrBooks() };
}
