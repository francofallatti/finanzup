// Every expense and every income is filed under a category. This puts under "Otros", the
// fallback of its kind (made when it is not there), whatever the documents of `dataDir` hold
// without one: the expenses of the cards, the movements and the rules of the ones that
// repeat. It runs when the server starts and after every restore, which are the ways left
// for something to end without its category (data from before it was asked for, or a backup
// that does not bring the categories its expenses name).
import fs from 'node:fs'
import path from 'node:path'
import { fileUncategorized } from '../src/utils/categories.js'
import { writeJson } from './jsonFile.js'

const CATEGORIES_FILE = 'categories.json'
// The documents whose items are filed under a category.
export const CATEGORIZED = ['card-expenses.json', 'card-recurring.json', 'movements.json', 'movement-recurring.json']

// Returns how many items were filed. `write` saves a document (`writeJson` by default).
export function fileUncategorizedData(dataDir, write = writeJson) {
  const read = (name) => JSON.parse(fs.readFileSync(path.join(dataDir, name), 'utf8'))
  if (!fs.existsSync(path.join(dataDir, CATEGORIES_FILE))) return 0
  const names = CATEGORIZED.filter((name) => fs.existsSync(path.join(dataDir, name)))
  const lists = Object.fromEntries(names.map((name) => [name, read(name)]))
  const categories = read(CATEGORIES_FILE)
  const filed = fileUncategorized(categories, lists)
  if (filed.categories !== categories) write(path.join(dataDir, CATEGORIES_FILE), filed.categories)
  for (const name of names) if (filed.lists[name] !== lists[name]) write(path.join(dataDir, name), filed.lists[name])
  return filed.moved
}
