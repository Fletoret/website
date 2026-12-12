import { getAuthorsIndex, getFAQ } from '#lib/db.js'

export function load() {
  return {
    faqEntries: getFAQ(),
    authorsIndex: getAuthorsIndex(),
  }
}
