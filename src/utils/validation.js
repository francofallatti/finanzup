// What the write endpoints (server/api.js) accept in each JSON document.
import { ACCOUNT_CURRENCIES, PORTFOLIO_DOLLARS, PORTFOLIO_LINKS } from './accounts.js'
import { CATEGORY_ICONS, CATEGORY_KINDS, areValidKeywords } from './categories.js'
import { areValidPatterns } from './merchants.js'
import { CARD_NETWORKS } from './cards.js'

// Local date, with the time of day when it's known.
const TRANSACTION_DATE = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/
// `#rrggbb`, the only format the native color picker understands.
const HEX_COLOR = /^#[0-9a-f]{6}$/i

// Real numbers only: '5' > 0 is true in JavaScript, but a quantity saved as text breaks the sums.
const isNumber = (value) => typeof value === 'number' && Number.isFinite(value)
const isAmount = (value) => typeof value === 'number' && Number.isFinite(value) && value >= 0
const isPositive = (value) => isAmount(value) && value > 0
const isText = (value) => typeof value === 'string' && value.length > 0
const isOptional = (value, check) => value === undefined || check(value)

// Today as 'YYYY-MM-DD' in local time, the way transactions are dated.
export function localDay(date = new Date()) {
  const pad = (number) => String(number).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

// A date in one of the two formats that exists and isn't after `today`: a transaction
// dated in the future would count as held now, but the history would ignore it.
const isValidDate = (date, today) =>
  typeof date === 'string' &&
  TRANSACTION_DATE.test(date) &&
  !Number.isNaN(new Date(date.length === 10 ? `${date}T00:00` : date).getTime()) &&
  date.slice(0, 10) <= today

export function isValidTransaction(transaction, today = localDay()) {
  if (!isText(transaction.id) || !isValidDate(transaction.date, today)) return false

  switch (transaction.type) {
    case 'deposit':
    case 'withdrawal':
      return isPositive(transaction.amount)
    // A split turns every `oldShares` held into `newShares`.
    case 'split':
      return (
        isText(transaction.symbol) &&
        isPositive(transaction.newShares) &&
        isPositive(transaction.oldShares) &&
        transaction.newShares !== transaction.oldShares
      )
    // Income is paid either in cash (`amount`, USD) or in kind (`quantity` of `symbol`), never both.
    // `source` (optional) is the asset that generated it, when it was paid in another one.
    case 'income': {
      const { amount, quantity } = transaction
      const inCash = isPositive(amount) && quantity === undefined
      const inKind = isPositive(quantity) && amount === undefined
      return isText(transaction.symbol) && (inCash || inKind) && isOptional(transaction.source, isText)
    }
    case 'buy':
    case 'sell':
      return (
        isText(transaction.symbol) &&
        isPositive(transaction.quantity) &&
        isPositive(transaction.price) &&
        isOptional(transaction.fee, isAmount) &&
        [undefined, 'cash', 'external', 'usdt'].includes(transaction.funding) &&
        [undefined, 'cash', 'usdt'].includes(transaction.proceeds)
      )
    default:
      return false
  }
}

// The limits of a part of the budget (optional, never empty): the most some of its categories
// can take, `{ categoryId, amount }`, one per category.
const areValidLimits = (limits, categoryIds) =>
  Array.isArray(limits) &&
  limits.length > 0 &&
  limits.every(
    (limit) =>
      limit !== null &&
      typeof limit === 'object' &&
      Object.keys(limit).sort().join() === 'amount,categoryId' &&
      categoryIds.includes(limit.categoryId) &&
      isPositive(limit.amount),
  ) &&
  allDifferent(limits.map((limit) => limit.categoryId))

const YEAR_MONTH = /^\d{4}-(0[1-9]|1[0-2])$/

// What makes a part of the budget one for saving (utils/savings.js): it is filled by the
// account `accountId` or by what is left `since` a month, one of the two, and it can have a
// `goal` and the month it is for (`by`). It has no categories.
const isValidSaving = (saving, group) =>
  saving !== null &&
  typeof saving === 'object' &&
  Object.keys(saving).every((key) => ['accountId', 'since', 'goal', 'by'].includes(key)) &&
  (saving.accountId === undefined) !== (saving.since === undefined) &&
  isOptional(saving.accountId, isText) &&
  isOptional(saving.since, (month) => YEAR_MONTH.test(month)) &&
  isOptional(saving.goal, isPositive) &&
  isOptional(saving.by, (month) => saving.goal !== undefined && YEAR_MONTH.test(month)) &&
  group.categoryIds.length === 0

// A part of the budget: its categories count against its fixed `amount` or its `percent`
// of the income, exactly one of the two.
const isValidBudgetGroup = (group) =>
  group !== null &&
  typeof group === 'object' &&
  isText(group.id) &&
  isText(group.name) &&
  HEX_COLOR.test(group.color) &&
  (group.amount === undefined) !== (group.percent === undefined) &&
  isOptional(group.amount, isPositive) &&
  isOptional(group.percent, (percent) => isPositive(percent) && percent <= 100) &&
  Array.isArray(group.categoryIds) &&
  group.categoryIds.every(isText) &&
  isOptional(group.limits, (limits) => areValidLimits(limits, group.categoryIds)) &&
  isOptional(group.saving, (saving) => isValidSaving(saving, group))

const allDifferent = (values) => new Set(values).size === values.length

// The parts of a month. A category is in one of them at most.
const areValidGroups = (groups) =>
  Array.isArray(groups) &&
  groups.every(isValidBudgetGroup) &&
  allDifferent(groups.map((group) => group.id)) &&
  allDifferent(groups.flatMap((group) => group.categoryIds))

// The parts of the past months (optional, never empty), the oldest first, each up to a month.
const areValidPastGroups = (past) =>
  Array.isArray(past) &&
  past.length > 0 &&
  past.every(
    (each, index) =>
      each !== null &&
      typeof each === 'object' &&
      Object.keys(each).sort().join() === 'groups,until' &&
      YEAR_MONTH.test(each.until) &&
      (index === 0 || each.until > past[index - 1]?.until) &&
      areValidGroups(each.groups),
  )

// The budget (budget.json): the income of a month, the parts it is split in and the ones
// the past months had (utils/budgetMonths.js).
export const isValidBudget = (budget) =>
  budget !== null &&
  typeof budget === 'object' &&
  Object.keys(budget).every((key) => ['income', 'groups', 'past'].includes(key)) &&
  isAmount(budget.income) &&
  areValidGroups(budget.groups) &&
  isOptional(budget.past, areValidPastGroups)

// The target allocation of the portfolio (targets.json): none (an empty list), or parts that
// add up to 100%, all by asset type or all by asset, each one once.
const TARGET_TYPES = ['crypto', 'stock', 'cash']
export const isValidTargets = (targets) =>
  Array.isArray(targets) &&
  targets.every(
    (target) =>
      target !== null &&
      typeof target === 'object' &&
      Object.keys(target).sort().join() === 'key,kind,percent' &&
      ['type', 'asset'].includes(target.kind) &&
      target.kind === targets[0].kind &&
      isText(target.key) &&
      (target.kind === 'asset' || TARGET_TYPES.includes(target.key)) &&
      isPositive(target.percent) &&
      target.percent <= 100,
  ) &&
  allDifferent(targets.map((target) => target.key)) &&
  (targets.length === 0 || Math.abs(targets.reduce((sum, target) => sum + target.percent, 0) - 100) < 0.01)

// The Finnhub key as text; empty means there is none. Nothing else is kept in the settings.
// The monthly spending limit of the cards (card-spending.json): none (an empty list) or one,
// `{ monthly }`, in pesos. It is the user's own budget, apart from the limit of each card.
export const isValidSpending = (spending) =>
  Array.isArray(spending) &&
  spending.length <= 1 &&
  spending.every(
    (limit) =>
      limit !== null && typeof limit === 'object' && Object.keys(limit).join() === 'monthly' && isPositive(limit.monthly),
  )

export const isValidSettings = (settings) =>
  settings !== null &&
  typeof settings === 'object' &&
  Object.keys(settings).join() === 'finnhubKey' &&
  typeof settings.finnhubKey === 'string' &&
  /^[\w-]{0,100}$/.test(settings.finnhubKey)

// The automatic backup (`autoBackup` in settings.json): the folder it writes the backup of
// the whole app to, and how many of its files it keeps there.
export const isValidAutoBackup = (config) =>
  config !== null &&
  typeof config === 'object' &&
  Object.keys(config).sort().join() === 'dir,keep' &&
  typeof config.dir === 'string' &&
  config.dir.trim().length > 0 &&
  config.dir.length <= 500 &&
  Number.isInteger(config.keep) &&
  config.keep >= 1 &&
  config.keep <= 100

// A stock also bought in Argentina has the `ratio` of its Argentine units (CEDEARs, or
// local shares per ADR) per share, and `localSymbol` when it trades there under another ticker.
// Only stocks have a ratio.
export const isValidAsset = (asset) =>
  isText(asset.symbol) &&
  isText(asset.name) &&
  ['crypto', 'stock'].includes(asset.type) &&
  isOptional(asset.category, (category) => typeof category === 'string') &&
  isAmount(asset.price) &&
  HEX_COLOR.test(asset.color) &&
  isOptional(asset.ratio, (ratio) => asset.type === 'stock' && isPositive(ratio)) &&
  isOptional(asset.localSymbol, isText)

// A credit card (cards.json): its limit is in pesos and `last4` (optional) are the last
// four digits of its number, the only part of it that is ever kept. `closingDay` and
// `dueDay` are the usual days of the month, and `statements` the real dates of the
// statements that have them loaded, one per month at most. `payments` are the statements
// marked as paid, with the day it was done.
const isDayOfMonth = (day) => Number.isInteger(day) && day >= 1 && day <= 31

// A day that exists: JavaScript reads 31/11 as 01/12, so it has to come back the same.
const isDay = (date) => {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false
  const parsed = new Date(`${date}T00:00:00Z`)
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date
}

// The real dates of one statement of a card: `month` ('YYYY-MM') names it, `closing` is the
// day it closes (in that month, or a few days into the one before or after) and `due` the
// day it is paid, after it closes. They can be in the future: the bank announces them.
const isStatement = (statement) =>
  typeof statement?.month === 'string' &&
  /^\d{4}-(0[1-9]|1[0-2])$/.test(statement.month) &&
  isDay(statement.closing) &&
  isDay(statement.due) &&
  statement.due > statement.closing &&
  Math.abs(monthsBetween(statement.month, statement.closing.slice(0, 7))) <= 1

const monthsBetween = (from, to) => {
  const index = (month) => Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7))
  return index(to) - index(from)
}

const isStatementList = (statements) =>
  Array.isArray(statements) &&
  statements.every(isStatement) &&
  new Set(statements.map((statement) => statement.month)).size === statements.length

// The payment of a statement: `month` names it and `date` is the day it was paid, never
// in the future. One per month at most. `pesos` and `usd` are what was paid of each
// currency when it wasn't all of it. `rate` is the pesos per dollar its dollars were paid
// at and `dollar` which one that was: the card one, the official one or another.
// `accountId` is the account it was paid from; nothing checks that it exists, and one that
// does not (or is not in pesos) just does not count. `expenses` is how it goes to the expense
// manager: as one expense (`total`) or as each expense of the statement (`detail`). `time`
// is when it was loaded (HH:mm), which orders its expenses in their day there.
const isTime = (time) => typeof time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(time)

const isPayment = (payment) =>
  typeof payment?.month === 'string' &&
  /^\d{4}-(0[1-9]|1[0-2])$/.test(payment.month) &&
  isDay(payment.date) &&
  payment.date <= localDay() &&
  isOptional(payment.time, isTime) &&
  isOptional(payment.pesos, isAmount) &&
  isOptional(payment.usd, isAmount) &&
  isOptional(payment.rate, isPositive) &&
  isOptional(payment.dollar, (dollar) => ['card', 'official', 'other'].includes(dollar)) &&
  isOptional(payment.accountId, isText) &&
  // The account in dollars its dollars came out of, in dollars: then they have no rate.
  isOptional(payment.usdAccountId, isText) &&
  !(payment.usdAccountId !== undefined && payment.rate !== undefined) &&
  isOptional(payment.expenses, (expenses) => ['total', 'detail'].includes(expenses))

const isPaymentList = (payments) =>
  Array.isArray(payments) &&
  payments.every(isPayment) &&
  new Set(payments.map((payment) => payment.month)).size === payments.length

export const isValidCard = (card) =>
  isText(card.id) &&
  isText(card.name) &&
  isPositive(card.limit) &&
  HEX_COLOR.test(card.color) &&
  isOptional(card.last4, (last4) => typeof last4 === 'string' && /^\d{4}$/.test(last4)) &&
  isOptional(card.closingDay, isDayOfMonth) &&
  isOptional(card.dueDay, isDayOfMonth) &&
  isOptional(card.statements, isStatementList) &&
  isOptional(card.payments, isPaymentList) &&
  // Without it, the dollars count at the card dollar.
  isOptional(card.dollar, (dollar) => dollar === 'official') &&
  // The mark on the card. Without it, the name says.
  isOptional(card.network, (network) => CARD_NETWORKS.includes(network)) &&
  // The day it closes and the day it is paid go together.
  (card.closingDay === undefined) === (card.dueDay === undefined)

const MAX_INSTALLMENTS = 120

// An expense made with a card (card-expenses.json): the whole `amount`, in pesos or in
// dollars with `currency: 'USD'`, paid in `installments` monthly ones (1 is a single
// payment). Dated by day, never in the future. `categoryId` (optional) is its category.
// A negative amount is a refund: money the card gives back, which takes away from what is owed.
export const isValidCardExpense = (expense, today = localDay()) =>
  isText(expense.id) &&
  isText(expense.cardId) &&
  typeof expense.date === 'string' &&
  expense.date.length === 10 &&
  isValidDate(expense.date, today) &&
  isText(expense.description) &&
  isNumber(expense.amount) &&
  expense.amount !== 0 &&
  Number.isInteger(expense.installments) &&
  expense.installments >= 1 &&
  expense.installments <= MAX_INSTALLMENTS &&
  isOptional(expense.currency, (currency) => currency === 'USD') &&
  // The category it belongs to (categories.json); the API checks that it exists.
  isOptional(expense.categoryId, isText) &&
  // The rule that charged it, if it is one that repeats (card-recurring.json).
  isOptional(expense.recurringId, isText) &&
  // One imported from a statement keeps what the statement called it and its voucher, which
  // tell it apart when the statement is imported again.
  isOptional(expense.statementText, isText) &&
  isOptional(expense.voucher, isText)

// An expense that repeats every month (card-recurring.json): what is charged on `day`, and
// `last`, the month of the last charge made.
export const isValidRecurring = (rule) =>
  isText(rule.id) &&
  isText(rule.cardId) &&
  isText(rule.description) &&
  isPositive(rule.amount) &&
  isOptional(rule.currency, (currency) => currency === 'USD') &&
  isOptional(rule.categoryId, isText) &&
  isDayOfMonth(rule.day) &&
  typeof rule.last === 'string' &&
  /^\d{4}-(0[1-9]|1[0-2])$/.test(rule.last)

export const MOVEMENT_TYPES = ['income', 'expense']

// A movement of the expense manager (movements.json): money that came in (`income`) or went
// out (`expense`), in pesos. Dated by day, never in the future. `categoryId` (optional) is
// its category; the API checks that it exists and is of the movement's kind. `accountId`
// (optional) is the account it left or went into; the API checks that it exists and is in
// pesos.
export const isValidMovement = (movement, today = localDay()) =>
  isText(movement.id) &&
  typeof movement.date === 'string' &&
  movement.date.length === 10 &&
  isValidDate(movement.date, today) &&
  // When it was loaded (HH:mm, local), which orders it in its day; none counts as noon.
  isOptional(movement.time, isTime) &&
  MOVEMENT_TYPES.includes(movement.type) &&
  isPositive(movement.amount) &&
  isText(movement.description) &&
  isOptional(movement.categoryId, isText) &&
  isOptional(movement.accountId, isText) &&
  isOptional(movement.currency, (currency) => currency === 'USD') &&
  // The rule that loaded it, if it is one that repeats (movement-recurring.json).
  isOptional(movement.recurringId, isText)

// A movement that repeats every month (movement-recurring.json): what is loaded on `day`, and
// `last`, the month of the last one loaded.
export const isValidMovementRule = (rule) =>
  isText(rule.id) &&
  MOVEMENT_TYPES.includes(rule.type) &&
  isText(rule.description) &&
  isPositive(rule.amount) &&
  isOptional(rule.currency, (currency) => currency === 'USD') &&
  isOptional(rule.categoryId, isText) &&
  isOptional(rule.accountId, isText) &&
  isDayOfMonth(rule.day) &&
  typeof rule.last === 'string' &&
  /^\d{4}-(0[1-9]|1[0-2])$/.test(rule.last)

// An account (accounts.json): where money is, in its `currency`. `balance` is what was loaded
// by hand, without its transfers: what it has is that plus what they moved, so it can be
// below 0 (an account that got money from another and then had its balance corrected down).
// `reserved` marks money set aside: it is there, but not to be spent.
// `icon`, when it has one, is one of CATEGORY_ICONS.
// `portfolio` ties it to a part of the portfolio (a key of PORTFOLIO_LINKS), which is where its
// balance comes from then. The portfolio is in dollars: an account in pesos tied to it also
// has `dollar`, the one it counts at (a key of PORTFOLIO_DOLLARS).
export const isValidAccount = (account) =>
  isText(account.id) &&
  isText(account.name) &&
  HEX_COLOR.test(account.color) &&
  ACCOUNT_CURRENCIES.includes(account.currency) &&
  isNumber(account.balance) &&
  isOptional(account.reserved, (reserved) => reserved === true) &&
  // How much it is meant to get to, in its currency.
  isOptional(account.goal, isPositive) &&
  isOptional(account.icon, (icon) => CATEGORY_ICONS.includes(icon)) &&
  isOptional(account.portfolio, (portfolio) => PORTFOLIO_LINKS.some((link) => link.key === portfolio)) &&
  // The dollar goes with an account in pesos tied to the portfolio, and only with it.
  (account.portfolio !== undefined && account.currency === 'ARS'
    ? PORTFOLIO_DOLLARS.some((dollar) => dollar.key === account.dollar)
    : account.dollar === undefined)

// A transfer between two accounts (transfers.json): `amount` left `fromId`, in its currency,
// and went into `toId`. `received` is what got there when the two are in different
// currencies (pesos that bought dollars); the API checks that it is there only then, and
// that both accounts exist. Dated by day, never in the future.
export const isValidTransfer = (transfer, today = localDay()) =>
  isText(transfer.id) &&
  typeof transfer.date === 'string' &&
  transfer.date.length === 10 &&
  isValidDate(transfer.date, today) &&
  isText(transfer.fromId) &&
  isText(transfer.toId) &&
  transfer.fromId !== transfer.toId &&
  isPositive(transfer.amount) &&
  isOptional(transfer.received, isPositive) &&
  // The dollars it is in the portfolio, between two accounts in pesos, one of them tied to it.
  isOptional(transfer.usd, isPositive)

// A category (categories.json): `kind` says whether it is for expenses or for income, and
// `icon` is one of CATEGORY_ICONS. A subcategory has `parentId`; the API checks that it fits.
// `keywords` are the texts that file an expense under it on their own (see suggestCategory).
// A merchant (merchants.json): the `name` an imported expense is saved under when its text
// has one of the `patterns` (see matchMerchant). The API checks that it shares none.
export const isValidMerchant = (merchant) =>
  isText(merchant.id) && isText(merchant.name) && merchant.name === merchant.name.trim() && areValidPatterns(merchant.patterns)

export const isValidCategory = (category) =>
  isText(category.id) &&
  isText(category.name) &&
  HEX_COLOR.test(category.color) &&
  CATEGORY_ICONS.includes(category.icon) &&
  CATEGORY_KINDS.includes(category.kind) &&
  isOptional(category.parentId, isText) &&
  isOptional(category.keywords, areValidKeywords) &&
  isOptional(category.archived, (archived) => archived === true)
