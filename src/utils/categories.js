import { addMonths } from './cards.js'

// Categories (categories.json) are shared by the whole app: every expense and income will
// point at one. They are either for expenses or for income.
export const CATEGORY_KINDS = ['expense', 'income']

export const KIND_LABELS = { expense: 'Gastos', income: 'Ingresos' }

// The icons a category can have, by name, grouped by theme. The first icon of each group is
// its main one: the form shows those and opens the whole list from a button. An icon can be in
// more than one group. The components map each name to its Lucide icon
// (components/categories/categoryIcons.js); the validator only accepts these.
export const ICON_GROUPS = [
  {
    key: 'finanzas',
    label: 'Finanzas',
    icons: [
      'banknote',
      'wallet',
      'credit-card',
      'landmark',
      'coins',
      'piggy-bank',
      'circle-dollar-sign',
      'hand-coins',
      'badge-dollar-sign',
      'bitcoin',
      'trending-up',
      'chart-line',
      'percent',
      'calculator',
      'vault',
      'scale',
      'briefcase',
    ],
  },
  {
    key: 'transporte',
    label: 'Transporte',
    icons: [
      'car',
      'car-front',
      'car-taxi-front',
      'bus',
      'bus-front',
      'train-front',
      'tram-front',
      'bike',
      'motorbike',
      'scooter',
      'plane',
      'plane-takeoff',
      'tickets-plane',
      'ship',
      'sailboat',
      'truck',
      'van',
      'caravan',
      'cable-car',
      'helicopter',
      'rocket',
      'fuel',
      'ev-charger',
      'parking-meter',
      'map-pin',
      'map-pinned',
    ],
  },
  {
    key: 'shopping',
    label: 'Shopping',
    icons: [
      'shopping-cart',
      'shopping-bag',
      'shopping-basket',
      'store',
      'package',
      'tags',
      'gift',
      'shirt',
      'glasses',
      'watch',
      'gem',
      'crown',
      'smartphone',
      'laptop',
      'tv',
      'camera',
      'gamepad',
      'joystick',
      'bot',
      'washing-machine',
    ],
  },
  {
    key: 'comida',
    label: 'Comida y bebida',
    icons: [
      'hamburger',
      'pizza',
      'utensils',
      'utensils-crossed',
      'coffee',
      'croissant',
      'sandwich',
      'soup',
      'salad',
      'egg-fried',
      'cheese',
      'beef',
      'drumstick',
      'fish',
      'ham',
      'carrot',
      'apple',
      'banana',
      'cherry',
      'grape',
      'citrus',
      'wheat',
      'cookie',
      'donut',
      'cake',
      'ice-cream-cone',
      'candy',
      'lollipop',
      'milk',
      'cup-soda',
      'beer',
      'wine',
      'martini',
      'chef-hat',
      'cooking-pot',
    ],
  },
  {
    key: 'casa',
    label: 'Casa',
    icons: [
      'house',
      'armchair',
      'sofa',
      'bed-double',
      'bath',
      'shower-head',
      'toilet',
      'lamp',
      'lamp-desk',
      'lightbulb',
      'refrigerator',
      'microwave',
      'fan',
      'blinds',
      'door-open',
      'key-round',
      'lock-keyhole',
      'hammer',
      'wrench',
      'paint-roller',
      'paintbrush',
      'brush-cleaning',
      'trash-2',
      'plug',
      'heater',
    ],
  },
  {
    key: 'salud',
    label: 'Salud',
    icons: [
      'heart-pulse',
      'pill',
      'pill-bottle',
      'hospital',
      'hand-heart',
      'cross',
      'ambulance',
      'stethoscope',
      'syringe',
      'thermometer',
      'activity',
      'brain',
      'eye',
      'ear',
      'bandage',
      'microscope',
      'dna',
      'cigarette',
    ],
  },
  {
    key: 'belleza',
    label: 'Belleza',
    icons: [
      'sparkles',
      'scissors',
      'spray-can',
      'brush',
      'palette',
      'flower-2',
      'flower',
      'mirror-round',
      'droplet',
      'smile',
      'heart',
      'sparkle',
    ],
  },
  {
    key: 'entretenimiento',
    label: 'Entretenimiento',
    icons: [
      'film',
      'clapperboard',
      'tv-minimal-play',
      'popcorn',
      'drama',
      'theater',
      'music',
      'headphones',
      'mic-vocal',
      'audio-lines',
      'piano',
      'guitar',
      'drum',
      'radio',
      'disc-3',
      'gamepad',
      'dices',
      'puzzle',
      'ticket',
      'party-popper',
    ],
  },
  {
    key: 'cuentas',
    label: 'Cuentas',
    icons: [
      'receipt',
      'receipt-text',
      'file-text',
      'file',
      'file-spreadsheet',
      'scroll-text',
      'zap',
      'wifi',
      'router',
      'smartphone',
      'phone',
      'droplets',
      'flame',
      'mail',
      'calendar-clock',
      'repeat',
    ],
  },
  {
    key: 'ejercicio',
    label: 'Ejercicio',
    icons: [
      'dumbbell',
      'biceps-flexed',
      'volleyball',
      'trophy',
      'medal',
      'goal',
      'target',
      'timer',
      'footprints',
      'person-standing',
      'swords',
      'waves',
      'mountain-snow',
    ],
  },
  {
    key: 'relajacion',
    label: 'Relajación',
    icons: [
      'tree-palm',
      'sun',
      'sunset',
      'moon',
      'umbrella',
      'tent',
      'mountain',
      'leaf',
      'sprout',
      'wind',
      'cloud',
    ],
  },
  {
    key: 'educacion',
    label: 'Educación',
    icons: [
      'graduation-cap',
      'school',
      'library',
      'book',
      'book-open-text',
      'notebook-text',
      'bookmark',
      'pencil',
      'pen-line',
      'backpack',
      'languages',
      'flask-conical',
      'atom',
      'globe',
      'ruler',
    ],
  },
  {
    key: 'familia',
    label: 'Familia',
    icons: [
      'baby',
      'users',
      'paw-print',
      'bone',
      'dog',
      'cat',
      'bird',
      'rabbit',
      'turtle',
      'squirrel',
      'toy-brick',
      'house-heart',
    ],
  },
  {
    key: 'otros',
    label: 'Otros',
    icons: [
      'tag',
      'circle-question-mark',
      'star',
      'flag',
      'box',
      'ellipsis',
    ],
  },
]

export const CATEGORY_ICONS = [...new Set(ICON_GROUPS.flatMap((group) => group.icons))]

// The main icon of each group.
export const MAIN_ICONS = ICON_GROUPS.map((group) => group.icons[0])

// The categories of one kind, in the order they were created.
export const categoriesOfKind = (categories, kind) => categories.filter((category) => category.kind === kind)

// A subcategory is a category with `parentId`: the id of a main category of its kind
// (Servicios → Luz). There is one level only: a subcategory has none of its own.
export const subcategoriesOf = (categories, id) => categories.filter((category) => category.parentId === id)

// The categories in the order they are listed: each main one followed by its subcategories.
// One whose parent is not among them counts as a main one.
export function categoryTree(categories) {
  const ids = new Set(categories.map((category) => category.id))
  return categories
    .filter((category) => !ids.has(category.parentId))
    .flatMap((category) => [category, ...subcategoriesOf(categories, category.id)])
}

// The categories with `id` moved right before `targetId` (or right `after` it). Both have
// to be siblings: of the same kind and under the same parent. Only the siblings change
// places, in the slots they had; the order they are saved in is the order they are listed
// in. The same list when it is not a move (not siblings, or already there).
export function placeCategory(categories, id, targetId, after = false) {
  const category = categories.find((candidate) => candidate.id === id)
  const target = categories.find((candidate) => candidate.id === targetId)
  const isSibling = (candidate) => candidate.kind === category.kind && candidate.parentId === category.parentId
  if (!category || !target || target === category || !isSibling(target)) return categories

  const siblings = categories.filter(isSibling)
  const placed = siblings.filter((candidate) => candidate !== category)
  placed.splice(placed.indexOf(target) + (after ? 1 : 0), 0, category)
  if (placed.every((candidate, index) => candidate === siblings[index])) return categories
  let next = 0
  return categories.map((candidate) => (isSibling(candidate) ? placed[next++] : candidate))
}

// "Servicios › Luz" for a subcategory; the name alone for a main one.
export function categoryLabel(category, categories) {
  const parent = categories.find((candidate) => candidate.id === category.parentId)
  return parent ? `${parent.name} › ${category.name}` : category.name
}

// Why `category` can't hang from its `parentId` among `categories` (all of them, with or
// without itself), or null.
export function findParentError(category, categories) {
  if (category.parentId === undefined) return null
  const parent = categories.find((candidate) => candidate.id === category.parentId)
  if (!parent || parent.id === category.id) return 'la categoría de la que depende no existe'
  if (parent.kind !== category.kind) return 'la categoría de la que depende es de otro tipo'
  if (parent.parentId !== undefined) return 'una subcategoría no puede tener subcategorías'
  if (subcategoriesOf(categories, category.id).length) return 'una categoría con subcategorías no puede ser subcategoría'
  return null
}

// Whether `name` is already taken by another category of the same kind and under the same
// parent (ignoring case and the one being edited, `exceptId`).
export const isNameTaken = (categories, { name, kind, parentId, exceptId }) =>
  categories.some(
    (category) =>
      category.id !== exceptId &&
      category.kind === kind &&
      category.parentId === parentId &&
      category.name.trim().toLowerCase() === name.trim().toLowerCase(),
  )

// The starter categories (`starters`, the ones a new app comes with) that are gone: the
// ones whose id is not there and whose name no main category of their kind has taken.
export const missingStarters = (categories, starters) =>
  starters.filter(
    (starter) =>
      !categories.some((category) => category.id === starter.id) &&
      !isNameTaken(categories, { name: starter.name, kind: starter.kind, parentId: undefined }),
  )

// What went through each category in `month` ('YYYY-MM'), by its id ('' for what has none):
// `{ pesos, usd }`. `cardSpending` is what the cards took that month in pesos, by category
// (monthSpending in utils/budget.js: the installments that fall due in it, the ones in
// dollars at the rate of their statement). The movements of the expense manager count on
// their day and in their currency: their dollars stay apart, nothing converts them.
export function monthByCategory(cardSpending, movements, month) {
  const cents = new Map()
  const add = (id, currency, amount) => {
    const entry = cents.get(id) ?? { pesos: 0, usd: 0 }
    entry[currency] += Math.round(amount * 100)
    cents.set(id, entry)
  }
  for (const [id, amount] of cardSpending) add(id, 'pesos', amount)
  for (const movement of movements) {
    if (movement.date.slice(0, 7) !== month) continue
    add(movement.categoryId ?? '', movement.currency === 'USD' ? 'usd' : 'pesos', movement.amount)
  }
  return new Map([...cents].map(([id, { pesos, usd }]) => [id, { pesos: pesos / 100, usd: usd / 100 }]))
}

// What a category took in one month (`byCategory`, from monthByCategory): `{ pesos, usd }`,
// each added up in cents. A main category counts its subcategories too.
export function categoryTotal(category, categories, byCategory) {
  const ids = [category.id, ...subcategoriesOf(categories, category.id).map((sub) => sub.id)]
  const cents = ids.reduce(
    (sum, id) => {
      const { pesos = 0, usd = 0 } = byCategory.get(id) ?? {}
      return { pesos: sum.pesos + Math.round(pesos * 100), usd: sum.usd + Math.round(usd * 100) }
    },
    { pesos: 0, usd: 0 },
  )
  return { pesos: cents.pesos / 100, usd: cents.usd / 100 }
}

// How a category did in a month against the one before (`current` and `previous`, from
// monthByCategory): `{ pesos, usd, previous: { pesos, usd }, change }`. A main category
// counts its subcategories too. `change` is how much its pesos moved, in %; null when the
// month before had none, since there is nothing to compare with.
export function categoryMonth(category, categories, current, previous) {
  const now = categoryTotal(category, categories, current)
  const before = categoryTotal(category, categories, previous)
  return { ...now, previous: before, change: before.pesos > 0 ? ((now.pesos - before.pesos) / before.pesos) * 100 : null }
}

// A whole list in a month (`categories` of one kind): every main category with its
// subcategories, as categoryMonth gives it, so it adds up to what the rows show.
export function kindMonth(categories, current, previous) {
  const months = categories.filter((category) => !category.parentId).map((category) => categoryMonth(category, categories, current, previous))
  const sum = (pick) => months.reduce((all, each) => all + Math.round(pick(each) * 100), 0) / 100
  const now = { pesos: sum((each) => each.pesos), usd: sum((each) => each.usd) }
  const before = { pesos: sum((each) => each.previous.pesos), usd: sum((each) => each.previous.usd) }
  return { ...now, previous: before, change: before.pesos > 0 ? ((now.pesos - before.pesos) / before.pesos) * 100 : null }
}

// The months from `from` to `to` ('YYYY-MM'), both included, the oldest first. Empty when
// `from` comes after `to`.
export function monthsBetween(from, to) {
  const months = []
  for (let month = from; month <= to; month = addMonths(month, 1)) months.push(month)
  return months
}

// Several months of monthByCategory added up into one, by category: `{ pesos, usd }`, in cents.
export function sumByCategory(maps) {
  const cents = new Map()
  for (const map of maps) {
    for (const [id, { pesos, usd }] of map) {
      const entry = cents.get(id) ?? { pesos: 0, usd: 0 }
      cents.set(id, { pesos: entry.pesos + Math.round(pesos * 100), usd: entry.usd + Math.round(usd * 100) })
    }
  }
  return new Map([...cents].map(([id, { pesos, usd }]) => [id, { pesos: pesos / 100, usd: usd / 100 }]))
}

// A period of the whole app, for the top of the statistics: what came in (`income`) and what
// went out (`expense`), each as kindMonth gives it, what was left (`saving`: `{ pesos, usd,
// share }`, `share` the % of the pesos that came in, null without any; and `previousSaving`)
// and where the expenses came from (`sources`: `{ cards, manager }`, each `{ pesos, usd }`).
// `current` and `previous` are monthByCategory (or sumByCategory) of the period and of the
// one it is compared with; `cards` and `manager`, the same as `current` for the cards alone and
// for the expense manager alone. Pesos and dollars are never added together.
export function periodTotals(categories, { current, previous, cards, manager }) {
  const income = kindMonth(categoriesOfKind(categories, 'income'), current, previous)
  const expenses = categoriesOfKind(categories, 'expense')
  const expense = kindMonth(expenses, current, previous)
  const none = new Map()
  const part = (byCategory) => {
    const { pesos, usd } = kindMonth(expenses, byCategory, none)
    return { pesos, usd }
  }
  const pesos = Math.round((income.pesos - expense.pesos) * 100) / 100
  const usd = Math.round((income.usd - expense.usd) * 100) / 100
  return {
    income,
    expense,
    saving: { pesos, usd, share: income.pesos > 0 ? (pesos / income.pesos) * 100 : null },
    previousSaving: {
      pesos: Math.round((income.previous.pesos - expense.previous.pesos) * 100) / 100,
      usd: Math.round((income.previous.usd - expense.previous.usd) * 100) / 100,
    },
    sources: { cards: part(cards), manager: part(manager) },
  }
}

// periodTotals of one month. `cardSpending` is what monthSpending gives for `month` and
// `movements` all of the expense manager.
export function monthTotals(categories, { cardSpending, movements, month, previous }) {
  return periodTotals(categories, {
    current: monthByCategory(cardSpending, movements, month),
    previous,
    cards: monthByCategory(cardSpending, [], month),
    manager: monthByCategory(new Map(), movements, month),
  })
}

// What a period took in each expense category (`byCategory`, from monthByCategory or
// sumByCategory) as expense movements in one currency ('ARS' or 'USD'), one per category
// with something: what the charts of the expense manager read (totalsByCategory). Only the
// expense categories there are, as the totals of the statistics count them.
export function categoryMovements(byCategory, categories, currency = 'ARS') {
  const expenses = new Set(categoriesOfKind(categories, 'expense').map((category) => category.id))
  const key = currency === 'USD' ? 'usd' : 'pesos'
  return [...byCategory]
    .filter(([id, amounts]) => expenses.has(id) && amounts[key] !== 0)
    .map(([categoryId, amounts]) => ({ type: 'expense', categoryId, amount: amounts[key] }))
}

// What the statistics count, cut to one source (`scope`): 'all', 'card:<id>' (only the
// expenses of that card) or 'account:<id>' (only the movements of the expense manager that
// went through that account). A card is not an account: its statements are paid from one,
// but its expenses count by the installments due, so they stay out of an account.
export function scopeSources(cardExpenses, movements, scope) {
  const [kind, id] = scope.split(':')
  if (kind === 'card') return { cardExpenses: cardExpenses.filter((expense) => expense.cardId === id), movements: [] }
  if (kind === 'account') return { cardExpenses: [], movements: movements.filter((movement) => movement.accountId === id) }
  return { cardExpenses, movements }
}

// The sources the statistics can be cut to, in the order of their screens: the cards with
// some expense, then the accounts some movement went through (`[{ scope, name, color }]`).
export function statsScopes(cards, accounts, cardExpenses, movements) {
  const usedCards = new Set(cardExpenses.map((expense) => expense.cardId))
  const usedAccounts = new Set(movements.map((movement) => movement.accountId))
  return [
    ...cards.filter((card) => usedCards.has(card.id)).map((card) => ({ scope: `card:${card.id}`, name: card.name, color: card.color })),
    ...accounts
      .filter((account) => usedAccounts.has(account.id))
      .map((account) => ({ scope: `account:${account.id}`, name: account.name, color: account.color })),
  ]
}

// How a category went month by month: one point per item of `months` (`[{ month, byCategory }]`,
// each from monthByCategory, oldest first), `{ month, pesos, usd }`. Each point is what
// categoryMonth gives for that month, so it matches the row of the list.
export function categorySeries(category, categories, months) {
  return months.map(({ month, byCategory }) => ({ month, ...categoryTotal(category, categories, byCategory) }))
}

// The average of `key` ('pesos' or 'usd') over the points of a series that have something:
// the empty months before the first one loaded would pull it down. Null when none has.
export function seriesAverage(series, key) {
  const filled = series.filter((point) => point[key] > 0)
  if (filled.length === 0) return null
  return Math.round(filled.reduce((sum, point) => sum + Math.round(point[key] * 100), 0) / filled.length) / 100
}

// Every expense and every income is filed under a category. What would be left without one
// (its category was deleted, or a backup did not bring it) goes to "Otros", the fallback of
// its kind, which is made again whenever it is needed and is not there. It can be renamed,
// changed and deleted like any other.
export const FALLBACK_CATEGORIES = {
  expense: { id: 'cat-otros-gastos', name: 'Otros', color: '#a3e635', icon: 'circle-question-mark', kind: 'expense' },
  income: { id: 'cat-otros-ingresos', name: 'Otros', color: '#22d3ee', icon: 'circle-question-mark', kind: 'income' },
}
const FALLBACK_NAMES = { expense: ['otros', 'otros gastos'], income: ['otros', 'otros ingresos'] }

// The category of `kind` that takes what has no other: the one with the id of the fallback,
// or a main one called "Otros" (or the name the starter one has). Undefined when there is none.
export function fallbackCategory(categories, kind) {
  const main = categories.filter((category) => category.kind === kind && category.parentId === undefined)
  const named = (category) => FALLBACK_NAMES[kind].includes(category.name.trim().toLowerCase())
  return (
    main.find((category) => category.id === FALLBACK_CATEGORIES[kind].id) ??
    main.find((category) => named(category) && !category.archived) ??
    main.find(named)
  )
}

// The categories with the fallback of `kind` ready to take things: `{ categories, fallback }`.
// It is added at the end when there is none, and brought back when it was archived. The same
// list when it was already there. `taken` are ids it can't use either (the ones of categories
// on their way out).
export function withFallback(categories, kind, taken = []) {
  const found = fallbackCategory(categories, kind)
  if (found && !found.archived) return { categories, fallback: found }
  if (found) {
    const { archived: _archived, ...fallback } = found
    return { categories: categories.map((category) => (category === found ? fallback : category)), fallback }
  }
  // Its id can be taken by one that was moved under another category, or to the other kind.
  let fallback = FALLBACK_CATEGORIES[kind]
  for (let copy = 2; taken.includes(fallback.id) || categories.some((category) => category.id === fallback.id); copy++) {
    fallback = { ...FALLBACK_CATEGORIES[kind], id: `${FALLBACK_CATEGORIES[kind].id}-${copy}` }
  }
  return { categories: [...categories, fallback], fallback }
}

// Files under the fallback of its kind everything that has no category, or one that is not
// there or is of the other kind. `lists` are the lists of things filed under a category, by
// any name; `kindOf` tells the kind of an item (a card expense is always an expense).
// Returns `{ categories, lists, moved }`: the lists that did not change are the same ones,
// and `moved` is how many items were filed.
export function fileUncategorized(categories, lists, kindOf = (item) => item.type ?? 'expense') {
  let current = categories
  let moved = 0
  const kindById = new Map(categories.map((category) => [category.id, category.kind]))
  const filed = Object.fromEntries(
    Object.entries(lists).map(([name, items]) => {
      let changed = false
      const next = items.map((item) => {
        const kind = kindOf(item)
        if (kindById.get(item.categoryId) === kind) return item
        const { categories: withIt, fallback } = withFallback(current, kind)
        current = withIt
        kindById.set(fallback.id, kind)
        changed = true
        moved += 1
        return { ...item, categoryId: fallback.id }
      })
      return [name, changed ? next : items]
    }),
  )
  return { categories: current, lists: filed, moved }
}

// What makes up the month of a category, one by one: the installments of the card expenses
// due in it (`installments`, from monthInstallments, in pesos) and the movements of the
// expense manager dated in `month`, in their currency. A main category brings the ones of
// its subcategories too. The newest first, a card expense by the day it was bought. Each is
// `{ id, source: 'card' | 'movement', date, description, amount, currency, categoryId }`,
// a card one with its `card` and, when it is paid in several, its `installment`
// (`{ number, count }`), and `inDollars` when its amount in pesos was in dollars. They add up to
// what categoryMonth gives.
export function categoryItems(category, categories, installments, movements, month) {
  const ids = new Set([category.id, ...subcategoriesOf(categories, category.id).map((sub) => sub.id)])
  const fromCards = installments
    .filter(({ expense }) => ids.has(expense.categoryId))
    .map(({ expense, card, number, amount }) => ({
      id: `${expense.id}-${number}`,
      source: 'card',
      date: expense.date,
      description: expense.description,
      amount,
      currency: 'ARS',
      categoryId: expense.categoryId,
      card,
      ...(expense.installments > 1 && { installment: { number, count: expense.installments } }),
      ...(expense.currency === 'USD' && { inDollars: true }),
    }))
  const fromMovements = movements
    .filter((movement) => ids.has(movement.categoryId) && movement.date.slice(0, 7) === month)
    .map(({ id, date, description, amount, currency = 'ARS', categoryId, inDollars }) => ({
      id,
      source: 'movement',
      date,
      description,
      amount,
      currency,
      categoryId,
      ...(inDollars && { inDollars }),
    }))
  return [...fromCards, ...fromMovements].sort((a, b) => b.date.localeCompare(a.date))
}

// Rules to file an expense on its own: a category can have `keywords` ("YPF", "Shell"), and
// a description that has one of them proposes that category. Texts are compared without
// minding capitals, accents or the spaces around.
export const normalizeText = (text) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()

// What a form's "YPF, Shell , ypf" becomes: each keyword trimmed, once.
export function parseKeywords(text) {
  const seen = new Set()
  return text
    .split(',')
    .map((keyword) => keyword.replace(/\s+/g, ' ').trim())
    .filter((keyword) => {
      const key = normalizeText(keyword)
      if (!key || seen.has(key)) return false
      seen.add(key)
      return true
    })
}

// A list of keywords as a category keeps it: texts with something in them, none twice.
export const areValidKeywords = (keywords) =>
  Array.isArray(keywords) &&
  keywords.length > 0 &&
  keywords.every((keyword) => typeof keyword === 'string' && normalizeText(keyword) !== '' && keyword === keyword.trim()) &&
  new Set(keywords.map(normalizeText)).size === keywords.length

// Why `category` can't keep its keywords among `categories`, or null: a keyword belongs to
// one category of its kind, or a description would have two places to go.
export function findKeywordError(category, categories) {
  const own = new Set((category.keywords ?? []).map(normalizeText))
  for (const other of categories) {
    if (other.id === category.id || other.kind !== category.kind) continue
    const taken = (other.keywords ?? []).find((keyword) => own.has(normalizeText(keyword)))
    if (taken) return `"${taken}" ya es una palabra clave de ${categoryLabel(other, categories)}`
  }
  return null
}

// The category a description proposes among `categories` (all of one kind), with the keyword
// that did it: `{ category, keyword }`, or null. The longest keyword wins, as the most
// specific one ("YPF Gas" over "YPF").
export function suggestCategory(description, categories) {
  const text = normalizeText(description ?? '')
  if (!text) return null
  let best = null
  for (const category of categories) {
    for (const keyword of category.keywords ?? []) {
      const key = normalizeText(keyword)
      if (key && text.includes(key) && (!best || key.length > best.length)) best = { category, keyword, length: key.length }
    }
  }
  return best && { category: best.category, keyword: best.keyword }
}

// What the rules would file among what has no category (or one that is gone): the card
// expenses under a category for expenses, each movement under one of its type.
// `[{ item, source: 'card' | 'movement', category, keyword }]`.
export function pendingByRules(categories, cardExpenses, movements) {
  const known = new Set(categories.map((category) => category.id))
  // An archived category proposes nothing.
  const active = activeCategories(categories)
  const ofKind = { expense: categoriesOfKind(active, 'expense'), income: categoriesOfKind(active, 'income') }
  const match = (item, source, kind) => {
    if (known.has(item.categoryId)) return []
    const found = suggestCategory(item.description, ofKind[kind])
    return found ? [{ item, source, ...found }] : []
  }
  return [
    ...cardExpenses.flatMap((expense) => match(expense, 'card', 'expense')),
    ...movements.flatMap((movement) => match(movement, 'movement', movement.type)),
  ]
}

// An archived category (`archived: true`) is one no longer in use: what was filed under it
// stays there, with its name and its totals, but the forms don't offer it and its keywords
// propose nothing. Archiving a main category takes its subcategories with it.
export const isArchived = (category, categories) =>
  category.archived === true ||
  categories.some((parent) => parent.id === category.parentId && parent.archived === true)

// The categories a form offers: the ones that are not archived, and `keepId`, the one an
// item being edited already has.
export const activeCategories = (categories, keepId) =>
  categories.filter((category) => category.id === keepId || !isArchived(category, categories))

// Why the category `fromId` can't be merged into `toId`, or null. They are two categories of
// one kind. One with subcategories only goes into a main one, which takes them: there is one
// level only, and two of them can't end up with the same name.
export function findMergeError(categories, fromId, toId) {
  const from = categories.find((category) => category.id === fromId)
  const to = categories.find((category) => category.id === toId)
  if (!from || !to) return 'la categoría no existe'
  if (from === to) return 'una categoría no se une con ella misma'
  if (from.kind !== to.kind) return 'solo se unen categorías del mismo tipo'
  const moving = subcategoriesOf(categories, fromId)
  if (moving.length === 0) return null
  if (to.parentId !== undefined) return 'una categoría con subcategorías solo se une a una categoría principal'
  const clash = moving.find((sub) => isNameTaken(categories, { name: sub.name, kind: sub.kind, parentId: toId }))
  return clash ? `las dos tienen una subcategoría "${clash.name}": unilas primero` : null
}

// The categories with `fromId` merged into `toId`: the first one is gone, and the second
// one has the keywords and the subcategories of both. What was filed under the first one
// moves apart, where it is kept. It takes a merge findMergeError lets through.
export function mergeCategories(categories, fromId, toId) {
  const from = categories.find((category) => category.id === fromId)
  return categories
    .filter((category) => category !== from)
    .map((category) => {
      if (category.parentId === fromId) return { ...category, parentId: toId }
      if (category.id !== toId || !from.keywords) return category
      return { ...category, keywords: parseKeywords([...(category.keywords ?? []), ...from.keywords].join(',')) }
    })
}

// Learning a rule from use: a category chosen by hand can keep a word of the description as
// a keyword of its own. `toKeyword` is free text as one keyword: a comma would split it.
export const toKeyword = (text) => text.replace(/,/g, ' ').replace(/\s+/g, ' ').trim()

// The category with one more keyword; the same one when it already has it, or there is none.
export function withKeyword(category, text) {
  const keyword = toKeyword(text)
  const has = (category.keywords ?? []).some((own) => normalizeText(own) === normalizeText(keyword))
  return !keyword || has ? category : { ...category, keywords: [...(category.keywords ?? []), keyword] }
}

// Why `category` can't learn the keyword `text` among `categories`, or null. A very short
// one would be in almost every description.
export function findLearnError(text, category, categories) {
  if (normalizeText(toKeyword(text)).length < 3) return 'La palabra clave necesita al menos 3 letras.'
  const taken = findKeywordError(withKeyword(category, text), categories)
  return taken ? `${taken}: una palabra clave va en una sola categoría.` : null
}

// Whether a form offers to learn a keyword: the category was chosen by hand, there is a
// description, and its keywords don't already bring that description to it.
export const canLearnKeyword = (description, category, categories) =>
  Boolean(category) && toKeyword(description) !== '' && suggestCategory(description, categories)?.category.id !== category.id
