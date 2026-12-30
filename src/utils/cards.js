// Calculations of the credit cards page. Nothing derived is saved: what is in use, what
// falls due each month and the chart series all come from the expenses (card-expenses.json)
// and the closing and due days of their cards (cards.json).
// Amounts are pesos; an expense made in dollars is converted statement by statement, at the
// dollar each one was paid at (statementRate). Months are 'YYYY-MM' and days 'YYYY-MM-DD',
// local, compared as text.

export const monthOf = (date) => date.slice(0, 7)

export function addMonths(month, count) {
  const [year, number] = month.split('-').map(Number)
  const index = year * 12 + (number - 1) + count
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`
}

// Day `day` of `month` as 'YYYY-MM-DD', or its last day when the month is shorter (the 31st
// of a card is the 28th in February).
const dayIn = (month, day) => {
  const [year, number] = month.split('-').map(Number)
  const last = new Date(Date.UTC(year, number, 0)).getUTCDate()
  return `${month}-${String(Math.min(day, last)).padStart(2, '0')}`
}

// The statement of `card` named `month`: the day it closes and the day it is paid.
// - With its real dates saved (`card.statements`), those: the bank moves them a few days
//   every month, so they are loaded from each statement.
// - Otherwise an estimate (`estimated`) from the card's fixed days: it closes on the closing
//   day of `month` and is paid on the due day, of that same month when it comes after the
//   closing day and of the next one otherwise (closes the 25th, due the 5th).
// - A card without those days closes and is paid at the end of the month.
// A statement keeps the name of the month its estimate closes in, even when the real
// closing lands a few days into the month before or after.
export function statementOf(month, card) {
  const saved = card?.statements?.find((statement) => statement.month === month)
  if (saved) return { month, closing: saved.closing, due: saved.due, estimated: false }
  if (!card?.closingDay) return { month, closing: dayIn(month, 31), due: dayIn(month, 31), estimated: true }
  return {
    month,
    closing: dayIn(month, card.closingDay),
    due: dayIn(card.dueDay > card.closingDay ? month : addMonths(month, 1), card.dueDay),
    estimated: true,
  }
}

// The statement a purchase made on `date` goes on: the first one that closes that day or
// later. It starts looking a month back, because a real closing can land in the next month.
export function statementMonth(date, card) {
  let month = addMonths(monthOf(date), -1)
  while (statementOf(month, card).closing < date) month = addMonths(month, 1)
  return month
}

// The day the statement named `month` is paid.
export const dueDate = (month, card) => statementOf(month, card).due

// The statement a purchase made `today` would go on.
export const openStatement = (card, today) => statementOf(statementMonth(today, card), card)

// The statements of `card` that still run on estimated dates and matter on `today`: the
// last one that closed, while it is not due, and the open one, oldest first. Their real
// dates are worth loading: a purchase made around the closing day can be on the wrong one.
// Empty for a card without a closing day, which has nothing to estimate.
export function estimatedStatements(card, today) {
  if (!card.closingDay) return []
  const open = openStatement(card, today)
  const closed = statementOf(addMonths(open.month, -1), card)
  return [...(closed.due >= today ? [closed] : []), open].filter((statement) => statement.estimated)
}

// The payment of the statement named `month` of `card` (`card.payments`:
// `{ month, date, pesos?, usd?, dollar?, rate?, accountId? }`), or null when it wasn't made by `today`.
// A statement can be paid before it is due.
export const paymentOf = (card, month, today) => {
  const payment = card?.payments?.find((item) => item.month === month)
  return payment && payment.date <= today ? payment : null
}

// The day that statement was paid, or null.
export const paidOn = (card, month, today) => paymentOf(card, month, today)?.date ?? null

// A payment that says how much was paid (`pesos`, `usd`) covers a part of its statement;
// without amounts it covers all of it.
export const isPartialPayment = (payment) => payment?.pesos !== undefined || payment?.usd !== undefined

// How each dollar is called: "dólar tarjeta", "dólar oficial".
export const DOLLAR_NAMES = { card: 'tarjeta', official: 'oficial' }

// The networks a card can be of: the mark drawn on it.
export const CARD_NETWORKS = ['visa', 'mastercard', 'amex']

const NETWORK_HINTS = [
  ['visa', /visa/],
  ['mastercard', /master/],
  ['amex', /amex|american/],
]

// The network of a card: the one chosen in its form (`network`) or, without it, the one its
// name gives away ("Visa Banco"). null when neither says.
export const cardNetwork = (card) =>
  card.network ?? NETWORK_HINTS.find(([, hint]) => hint.test(card.name.toLowerCase()))?.[0] ?? null

// Which dollar the expenses in dollars of `card` count at: 'card' (the card dollar, for who
// pays them in pesos) or 'official' (`card.dollar`). It is the one a statement counts at
// until it is paid; each payment then says which one it was paid at.
export const dollarKind = (card) => (card?.dollar === 'official' ? 'official' : 'card')

// Where the dollar a new card starts with is remembered, per browser (`localStorage`): it is
// chosen in the settings and read by the form of a card. Anything else saved there counts as
// the card dollar (dollarKind).
export const CARD_DOLLAR_KEY = 'new-card-dollar'

// The rate of `day` in a history (a Map of 'YYYY-MM-DD' to pesos per dollar), or of the last
// day before it that has one (weekends and holidays have none). null when there is none.
const DAYS_BACK = 10
export function rateOn(history, day) {
  if (!history) return null
  for (let back = 0; back <= DAYS_BACK; back++) {
    const rate = history.get(addDays(day, -back))
    if (rate) return rate
  }
  return null
}

// The pesos per dollar the dollars of the statement `month` of `card` count at on `today`:
// - the one of its payment (`rate`), which is what the bank charged;
// - otherwise, once it is paid (marked as paid, or past its due day), the rate of that day;
// - otherwise today's.
// `dollars` is `{ card, official, history? }`: today's rate of each kind (see dollarKind)
// and `history`, the past ones, as a Map per kind (see rateOn). null without any rate.
export function statementRate(card, month, today, dollars) {
  const saved = paymentOf(card, month, today)?.rate
  if (saved) return saved
  const kind = dollarKind(card)
  const due = dueDate(month, card)
  const paid = paidOn(card, month, today) ?? (due < today ? due : null)
  return (paid && rateOn(dollars?.history?.[kind], paid)) || (dollars?.[kind] ?? null)
}

// The rate of each statement of `card`, as installmentPlan takes it.
export const ratesOf = (card, today, dollars) => (month) => statementRate(card, month, today, dollars)

// The statements of `card` that closed before `today`, from the one of its first expense,
// as `{ month, closing, due }` with the dates they have now (real or estimated). Saving them
// in the card before its closing or due day changes keeps the past as it was: an estimate
// follows the card's days, so otherwise old purchases would move to another statement.
export function closedStatements(card, expenses, today) {
  const own = expenses.filter((expense) => expense.cardId === card.id)
  if (!own.length) return []
  const first = own.map((expense) => statementMonth(expense.date, card)).sort()[0]
  const closed = []
  for (let month = first; statementOf(month, card).closing < today; month = addMonths(month, 1)) {
    const { closing, due } = statementOf(month, card)
    closed.push({ month, closing, due })
  }
  return closed
}

// A refund is an expense with a negative amount: what the card gives back. Its installments
// are negative too, so it takes away from its statement, from what is owed and from every
// total that adds the expenses up.
export const isRefund = (expense) => expense.amount < 0

// What a duplicate loaded by mistake looks like: another expense of the same card, in the same
// calendar month, for the same amount in the same currency. `expenses` are all of them; the
// one with the id of `expense` (the one being edited) does not count. The newest match, or null.
export function findDuplicate(expense, expenses) {
  const currency = expense.currency ?? 'ARS'
  const matches = expenses.filter(
    (other) =>
      other.id !== expense.id &&
      other.cardId === expense.cardId &&
      (other.currency ?? 'ARS') === currency &&
      other.amount === expense.amount &&
      other.date.slice(0, 7) === expense.date.slice(0, 7),
  )
  return matches.sort((a, b) => b.date.localeCompare(a.date))[0] ?? null
}

// The installments of an expense: one per statement of its card, from the one the purchase
// goes on. `month` is the statement's and `due` the day it is paid. They are worked out in
// cents and the last one takes what the division leaves, so they add up to the amount exactly.
// The amounts are in the currency of the expense. With `rateOf` (the pesos per dollar of a
// statement, by its month: see ratesOf), the ones of an expense in dollars come in pesos,
// each at the rate of its statement and to the cent; without a rate they count as 0.
export function installmentPlan({ date, amount, installments = 1, currency }, card, rateOf) {
  const cents = Math.round(amount * 100)
  const each = Math.floor(cents / installments)
  const first = statementMonth(date, card)
  const convert = Boolean(rateOf) && currency === 'USD'
  return Array.from({ length: installments }, (_, index) => {
    const month = addMonths(first, index)
    const own = index === installments - 1 ? cents - each * (installments - 1) : each
    return {
      number: index + 1,
      month,
      due: dueDate(month, card),
      amount: (convert ? Math.round(own * (rateOf(month) ?? 0)) : own) / 100,
    }
  })
}

// The table of expenses: what the open statement has, as the bank lists it.

// The statement that is open on `today` for `cards`: the earliest of theirs, as each card
// closes on its own day (one that closes the 5th is already on next month's). Without cards,
// the month of `today`.
export const openMonth = (cards, today) =>
  cards.map((card) => statementMonth(today, card)).sort()[0] ?? monthOf(today)

// The installments `expenses` have on the statement named `month` (or, given a function of
// the card, on the statement it names for each card: with every card, each one's open
// statement): `{ expense, card, number, amount }`, with `amount` that of the installment, in the currency of the expense, the newest
// purchase first (the same day, the one loaded last). `pesos` and `usd` are what they add up
// to, to the cent. An expense whose card is gone counts as of a card without days.
export function statementRows(expenses, cards, month) {
  const rows = expenses
    .flatMap((expense, index) => {
      const card = cards.find((item) => item.id === expense.cardId)
      const wanted = typeof month === 'function' ? month(card) : month
      const installment = installmentPlan(expense, card).find((item) => item.month === wanted)
      return installment ? [{ expense, card, index, number: installment.number, amount: installment.amount }] : []
    })
    .sort((a, b) => b.expense.date.localeCompare(a.expense.date) || b.index - a.index)
  const total = (currency) =>
    Math.round(
      rows
        .filter((row) => (row.expense.currency === 'USD') === (currency === 'USD'))
        .reduce((cents, row) => cents + Math.round(row.amount * 100), 0),
    ) / 100
  return { rows: rows.map(({ index, ...row }) => row), pesos: total('ARS'), usd: total('USD') }
}

const sum = (amounts) => Math.round(amounts.reduce((total, amount) => total + amount * 100, 0)) / 100

// Where an expense of `card` stands on the day `today`: an installment counts as paid once
// its due day is past, or from the day its statement was marked as paid, so the others are
// still owed (`remaining`, what it takes of the card's limit). `due` is what is paid this
// calendar month (already or not) and `dueNext` the next one; `dueOwed` and `dueNextOwed`
// are the part of each still owed. `current` is the number of the first installment still owed
// (the last one once it's all paid) and `lastDue` the day the last one is paid.
// With `rateOf` an expense in dollars is counted in pesos (see installmentPlan).
export function expenseStatus(expense, card, today, rateOf) {
  const plan = installmentPlan(expense, card, rateOf)
  const owed = plan.filter((installment) => installment.due >= today && !paidOn(card, installment.month, today))
  const month = monthOf(today)
  const dueIn = (target, list = plan) =>
    sum(list.filter((installment) => monthOf(installment.due) === target).map((installment) => installment.amount))
  return {
    installmentAmount: plan[0].amount,
    paid: plan.length - owed.length,
    current: Math.min(plan.length - owed.length + 1, plan.length),
    remaining: sum(owed.map((installment) => installment.amount)),
    due: dueIn(month),
    dueOwed: dueIn(month, owed),
    dueNext: dueIn(addMonths(month, 1)),
    dueNextOwed: dueIn(addMonths(month, 1), owed),
    finished: owed.length === 0,
    lastDue: plan.at(-1).due,
  }
}

export const hasDollars = (expenses) => expenses.some((expense) => expense.currency === 'USD')

// How full something is, as a % between 0 and 100 (a card over its limit shows full).
// From this share of the limit on, the meters and the bars turn red.
export const NEARLY_FULL = 90

export const usedShare = (used, limit) => (limit > 0 ? Math.min(Math.max((used / limit) * 100, 0), 100) : 0)

const byId = (cards) => new Map(cards.map((card) => [card.id, card]))

// What a list of expenses adds up to: still owed, and paid this month and the next one,
// each with the part of it still owed. Each expense in its own currency, or, with `dollars`
// (see statementRate; null counts the dollars as 0), all of them in pesos.
const owedOf = (expenses, cardOf, today, dollars) => {
  const statuses = expenses.map((expense) => {
    const card = cardOf.get(expense.cardId)
    return expenseStatus(expense, card, today, dollars === undefined ? undefined : ratesOf(card, today, dollars))
  })
  return {
    used: sum(statuses.map((status) => status.remaining)),
    due: sum(statuses.map((status) => status.due)),
    dueOwed: sum(statuses.map((status) => status.dueOwed)),
    dueNext: sum(statuses.map((status) => status.dueNext)),
    dueNextOwed: sum(statuses.map((status) => status.dueNextOwed)),
  }
}

const NOTHING = { pesos: 0, usd: 0 }

// What the statement `month` of `card` adds up to in each currency (`pesos`, `usd`): its
// installments plus what was left unpaid of the one before (`carried`).
export function statementBalance(card, expenses, month, today) {
  const of = (inDollars) =>
    sum(
      expenses
        .filter((expense) => expense.cardId === card.id && (expense.currency === 'USD') === inDollars)
        .flatMap((expense) =>
          installmentPlan(expense, card)
            .filter((installment) => installment.month === month)
            .map((installment) => installment.amount),
        ),
    )
  const carried = unpaidOf(card, expenses, addMonths(month, -1), today)
  return { pesos: sum([of(false), carried.pesos]), usd: sum([of(true), carried.usd]), carried }
}

// What was left unpaid of the statement `month`, in each currency: nothing unless it was
// paid in part. It goes on to the next statement.
export function unpaidOf(card, expenses, month, today) {
  const payment = paymentOf(card, month, today)
  if (!isPartialPayment(payment)) return NOTHING
  const { pesos, usd } = statementBalance(card, expenses, month, today)
  const left = (total, paid) => Math.max(sum([total, -(paid ?? total)]), 0)
  return { pesos: left(pesos, payment.pesos), usd: left(usd, payment.usd) }
}

// What is financed on `today`: what was left of the statements of `card` paid in part,
// while the statement it went on to (`month`, paid on `due`) is not paid nor past its due day.
export function financedOf(card, expenses, today) {
  return (card.payments ?? [])
    .filter((payment) => isPartialPayment(payment) && payment.date <= today)
    .map((payment) => {
      const month = addMonths(payment.month, 1)
      return { month, due: dueDate(month, card), ...unpaidOf(card, expenses, payment.month, today) }
    })
    .filter((item) => !paidOn(card, item.month, today) && item.due >= today && (item.pesos > 0 || item.usd > 0))
}

// The statement `month` of `card` on `today`: its dates, what it adds up to in each
// currency (`pesos`, `usd`, with `carried` from the one before), its payment (`payment`,
// and `paid`, the day), what the payment left unpaid (`unpaid`), whether it is still to
// fall due (`pending`: once its due day is past it counts as paid anyway) and the pesos
// per dollar its dollars count at (`rate`, see statementRate).
export function statementSummary(card, expenses, month, today, dollars = null) {
  const payment = paymentOf(card, month, today)
  const statement = statementOf(month, card)
  return {
    ...statement,
    ...statementBalance(card, expenses, month, today),
    payment,
    paid: payment?.date ?? null,
    unpaid: unpaidOf(card, expenses, month, today),
    pending: statement.due >= today,
    rate: statementRate(card, month, today, dollars),
  }
}

// The payments of statements that were made from an account (`accountId` in the payment), up
// to `today`: `{ id, card, month, date, accountId, amount }`. `amount` is everything that was
// paid, in pesos: the pesos of the statement, or the part of them that was paid, plus its
// dollars at the rate they were paid at (statementRate; without any, they count 0).
export function accountPayments(cards, expenses, today, dollars = null) {
  return cards.flatMap((card) =>
    (card.payments ?? [])
      .filter((payment) => payment.accountId !== undefined && payment.date <= today)
      .flatMap((payment) => {
        const { pesos, usd, rate } = statementSummary(card, expenses, payment.month, today, dollars)
        const paidPesos = payment.pesos ?? pesos
        const paidUsd = payment.usd ?? usd
        const base = { id: `${card.id}-${payment.month}`, card, month: payment.month, date: payment.date }
        // Its dollars paid from an account in dollars: each currency out of its own account.
        if (payment.usdAccountId !== undefined && paidUsd > 0) {
          return [
            ...(paidPesos > 0 ? [{ ...base, accountId: payment.accountId, currency: 'ARS', amount: paidPesos }] : []),
            { ...base, id: `${base.id}-usd`, accountId: payment.usdAccountId, currency: 'USD', amount: paidUsd },
          ]
        }
        return [
          {
            ...base,
            accountId: payment.accountId,
            currency: 'ARS',
            amount: Math.round((paidPesos + paidUsd * (rate ?? 0)) * 100) / 100,
          },
        ]
      }),
  )
}

// How the payment of a statement goes to the expense manager (`expenses` in the payment): as
// one expense for everything paid, or as each expense of the statement. Without it, it doesn't.
export const PAYMENT_EXPENSES = ['total', 'detail']

// The payments of statements that go to the expense manager, up to `today`, as the expenses
// they are there: `{ id, date, time?, type: 'expense', amount, card, month, accountId?, categoryId? }`,
// dated on the day of the payment and in pesos, the dollars at the rate they were paid at
// (as in accountPayments). With `expenses: 'total'` a payment is one expense for everything
// paid. With `'detail'`, one per installment of the statement (`expense` and `number`), under
// the category of its expense, plus what came from the statement before (`carried: true`).
// A payment of a part is always one expense: its installments would add up to more than was paid.
export function paymentMovements(cards, expenses, today, dollars = null) {
  return cards.flatMap((card) =>
    (card.payments ?? [])
      .filter((payment) => payment.expenses !== undefined && payment.date <= today)
      .flatMap((payment) => {
        const { month, date, time, accountId, usdAccountId } = payment
        const { pesos, usd, rate, carried } = statementSummary(card, expenses, month, today, dollars)
        // Its dollars paid from an account in dollars stay in dollars, out of that account.
        const apart = usdAccountId !== undefined
        const inPesos = (amount, dollarAmount) =>
          Math.round((amount + (apart ? 0 : dollarAmount * (rate ?? 0))) * 100) / 100
        const id = `payment-${card.id}-${month}`
        const base = { date, ...(time && { time }), type: 'expense', card, month, ...(accountId !== undefined && { accountId }) }
        const inDollars = { currency: 'USD', accountId: usdAccountId }
        // The dollars of a whole (or carried) amount, as their own expense when they are apart.
        const dollarPart = (suffix, dollarAmount, extra = {}) =>
          apart ? [{ ...base, ...inDollars, id: `${id}${suffix}-usd`, amount: dollarAmount, ...extra }] : []
        if (payment.expenses !== 'detail' || isPartialPayment(payment)) {
          const paidUsd = payment.usd ?? usd
          return [{ ...base, id, amount: inPesos(payment.pesos ?? pesos, paidUsd) }, ...dollarPart('', paidUsd)]
        }
        const installments = expenses
          .filter((expense) => expense.cardId === card.id)
          .flatMap((expense) => {
            const own = apart && expense.currency === 'USD'
            return installmentPlan(expense, card, own ? undefined : () => rate)
              .filter((installment) => installment.month === month)
              .map((installment) => ({
                ...base,
                ...(own && inDollars),
                id: `${id}-${expense.id}`,
                amount: installment.amount,
                expense,
                number: installment.number,
                ...(expense.categoryId !== undefined && { categoryId: expense.categoryId }),
              }))
          })
        return [
          ...installments,
          { ...base, id: `${id}-carried`, amount: inPesos(carried.pesos, carried.usd), carried: true },
          ...dollarPart('-carried', carried.usd, { carried: true }),
        ]
      })
      // A refund stays, in negative: without it the detail would add up to more than was paid.
      .filter((movement) => movement.amount !== 0),
  )
}

// The last statement of `card` that closed before `today`, the one that is paid next.
export const closedStatement = (card, expenses, today, dollars = null) =>
  statementSummary(card, expenses, addMonths(statementMonth(today, card), -1), today, dollars)

// Every statement of `card` that closed before `today`, the newest first (statementSummary).
export const statementHistory = (card, expenses, today, dollars = null) =>
  closedStatements(card, expenses, today)
    .map(({ month }) => statementSummary(card, expenses, month, today, dollars))
    .reverse()

// What the `expenses` of `cards` add up to against `limit`.
// The limit is one, in pesos: `used`, `due` and `dueNext` have the dollars converted at
// the rate of each statement (`dollars`, see statementRate). What is owed in each currency,
// the way the bank's statement lists it, is in `pesos` and `usd`. What was left of a
// statement paid in part (`financed`) is owed too, and falls due with the next statement.
// `upcoming` are the charges of the expenses that repeat still to come (see upcomingCharges):
// they are not bought yet, so they take nothing of the limit, but they count in what is paid
// this month and the next one.
const usageOf = (limit, expenses, cards, today, dollars, upcoming = []) => {
  const cardOf = byId(cards)
  const inDollars = (expense) => expense.currency === 'USD'
  const carries = cards.flatMap((card) => financedOf(card, expenses, today).map((item) => ({ ...item, card })))
  const month = monthOf(today)
  const withCarries = (owed, amountOf, coming) => {
    const dueIn = (target) => sum(carries.filter((item) => monthOf(item.due) === target).map(amountOf))
    const now = dueIn(month)
    const next = dueIn(addMonths(month, 1))
    return {
      used: sum([owed.used, ...carries.map(amountOf)]),
      due: sum([owed.due, now, coming.due]),
      dueOwed: sum([owed.dueOwed, now, coming.dueOwed]),
      dueNext: sum([owed.dueNext, next, coming.dueNext]),
      dueNextOwed: sum([owed.dueNextOwed, next, coming.dueNextOwed]),
    }
  }
  const converted = (item) =>
    item.pesos + Math.round(item.usd * (statementRate(item.card, item.month, today, dollars) ?? 0) * 100) / 100
  const all = withCarries(owedOf(expenses, cardOf, today, dollars), converted, owedOf(upcoming, cardOf, today, dollars))
  const inPesos = (list) => list.filter((expense) => !inDollars(expense))
  return {
    limit,
    ...all,
    available: limit - all.used,
    pesos: withCarries(owedOf(inPesos(expenses), cardOf, today), (item) => item.pesos, owedOf(inPesos(upcoming), cardOf, today)),
    usd: withCarries(
      owedOf(expenses.filter(inDollars), cardOf, today),
      (item) => item.usd,
      owedOf(upcoming.filter(inDollars), cardOf, today),
    ),
    financed: { pesos: sum(carries.map((item) => item.pesos)), usd: sum(carries.map((item) => item.usd)) },
  }
}

// Each card with what it has in use on `today` (`used`), what is left of its limit
// (`available`, negative when over it), what is paid this month and the next one (`due`,
// `dueNext`), all in pesos with the dollars at `dollars` (see statementRate; null: they
// count as 0); the same
// three per currency (`pesos`, `usd`), what is financed (`financed`), how many expenses it
// has, the statement that is
// open (`statement`), the last one that closed (`closed`, see closedStatement) and the ones
// whose dates are still an estimate (`toConfirm`, see estimatedStatements). `upcoming` (see
// upcomingCharges) adds to `due` and `dueNext` what the expenses that repeat will charge.
export function cardUsage(cards, expenses, today, dollars = null, upcoming = []) {
  return cards.map((card) => {
    const own = expenses.filter((expense) => expense.cardId === card.id)
    return {
      ...card,
      ...usageOf(
        card.limit,
        own,
        [card],
        today,
        dollars,
        upcoming.filter((expense) => expense.cardId === card.id),
      ),
      expenseCount: own.length,
      statement: openStatement(card, today),
      closed: closedStatement(card, own, today, dollars),
      toConfirm: estimatedStatements(card, today),
    }
  })
}

// The same, for every card together. Expenses of a card that no longer exists don't count.
export function totalUsage(cards, expenses, today, dollars = null, upcoming = []) {
  const cardOf = byId(cards)
  const limit = sum(cards.map((card) => card.limit))
  const ofCards = (list) => list.filter((expense) => cardOf.has(expense.cardId))
  return usageOf(limit, ofCards(expenses), cards, today, dollars, ofCards(upcoming))
}

// What the cards were owed at the end of `day`, a past one, in each currency: the installments
// of what was bought by then that were still to be paid, and what was financed. To be set
// against what the accounts had that day, so it leaves out the statements settled by `today`
// without a payment from an account: no account shows that money leaving, as if it was
// already gone, and counting them too would take it twice.
export function pastDebt(cards, expenses, day, today) {
  const settledApart = (card, month) => {
    const payment = paymentOf(card, month, today)
    return payment ? payment.accountId === undefined : dueDate(month, card) < today
  }
  const owed = { pesos: [], usd: [] }
  for (const card of cards) {
    const own = expenses.filter((expense) => expense.cardId === card.id && expense.date <= day)
    for (const expense of own) {
      for (const { month, due, amount } of installmentPlan(expense, card)) {
        if (due < day || paidOn(card, month, day) || settledApart(card, month)) continue
        owed[expense.currency === 'USD' ? 'usd' : 'pesos'].push(amount)
      }
    }
    for (const { month, pesos, usd } of financedOf(card, own, day)) {
      if (settledApart(card, month)) continue
      owed.pesos.push(pesos)
      owed.usd.push(usd)
    }
  }
  return { pesos: sum(owed.pesos), usd: sum(owed.usd) }
}

const addTo = (totals, key, amount) => totals.set(key, (totals.get(key) ?? 0) + amount)

// 'YYYY-MM-DD' moved `count` days, on the calendar (no time zone involved).
const addDays = (day, count) => {
  const date = new Date(`${day}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + count)
  return date.toISOString().slice(0, 10)
}

// How long before a purchase, and after one of its installments is due, the same expense may
// have been written down by hand in the expense manager: the day it was made, or when its
// statement was paid. And how far off its amount may be the very day of the purchase (a tip,
// a figure rounded by eye). Both imports use them: from another app and from a statement.
export const MATCH_DAYS = { before: 3, beforeDue: 45, afterDue: 20 }
export const LOOSE_MATCH = 0.02

// When and for how much `expense` of `card` may show up as an expense loaded by hand: one
// slot per installment (`part`, from installmentPlan), from the purchase (or a while before it
// is due) until a while after it is due, and `near`, the day it is most likely. The first one
// also takes the whole amount.
export const matchSlots = (expense, card) =>
  installmentPlan(expense, card ?? {}).map((part, index) => ({
    part,
    from: index === 0 ? addDays(expense.date, -MATCH_DAYS.before) : addDays(part.due, -MATCH_DAYS.beforeDue),
    to: addDays(part.due, MATCH_DAYS.afterDue),
    near: index === 0 ? expense.date : part.due,
    amounts: index === 0 ? [part.amount, expense.amount] : [part.amount],
  }))

// What was bought in `month` ('YYYY-MM') with every card: each purchase made that month, at
// its full amount whatever its installments, since it is what the month's spending limit is
// measured against. In pesos: with `dollars` (see statementRate) the expenses in dollars
// count at the rate of their statements; without a rate they count as 0.
export function monthPurchases(expenses, month, today, cards = [], dollars = null) {
  const cardOf = byId(cards)
  return sum(
    expenses
      .filter((expense) => monthOf(expense.date) === month)
      .flatMap((expense) => {
        const card = cardOf.get(expense.cardId)
        return installmentPlan(expense, card, ratesOf(card, today, dollars)).map((installment) => installment.amount)
      }),
  )
}

// Where the month's spending stands against the limit the user set for it (`limit`, in
// pesos): `share` is how full it is (0 to 100), `left` what is still free (negative once it
// is over) and `over` whether it went past it.
export const spendingProgress = (spent, limit) => ({
  spent,
  limit,
  share: usedShare(spent, limit),
  left: sum([limit, -spent]),
  over: spent > limit,
})

export const SPENDING_VIEWS = [
  { key: 'day', label: 'Día' },
  { key: 'month', label: 'Mes' },
  { key: 'year', label: 'Año' },
]
const DAYS_SHOWN = 30
const MONTHS_SHOWN = 6

// The points of the spending chart, `{ key, amount, upcoming }`, oldest first:
// - 'day': what was bought each day of the last 30, at its full amount.
// - 'month': the installments paid in each month (by their due day), from the first one (or
//   six months back) to the last one already committed. Months after the current one are
//   `upcoming`.
// - 'year': the same, per year.
// `cards` give each expense its closing and due days. Empty without expenses.
// With `dollars` (see statementRate) the expenses in dollars count in pesos, each
// installment at the rate of its statement; without it, every amount counts as it is.
export function spendingSeries(expenses, view, today, cards = [], dollars) {
  if (!expenses.length) return []
  const totals = new Map()
  const cardOf = byId(cards)
  const planOf = (expense) => {
    const card = cardOf.get(expense.cardId)
    return installmentPlan(expense, card, dollars === undefined ? undefined : ratesOf(card, today, dollars))
  }

  if (view === 'day') {
    for (const expense of expenses) {
      addTo(totals, expense.date.slice(0, 10), sum(planOf(expense).map((installment) => installment.amount)))
    }
    return Array.from({ length: DAYS_SHOWN }, (_, index) => {
      const key = addDays(today, index - DAYS_SHOWN + 1)
      return { key, amount: sum([totals.get(key) ?? 0]), upcoming: false }
    })
  }

  const current = view === 'year' ? today.slice(0, 4) : monthOf(today)
  for (const expense of expenses) {
    for (const { due, amount } of planOf(expense)) {
      addTo(totals, view === 'year' ? due.slice(0, 4) : monthOf(due), amount)
    }
  }
  const keys = [...totals.keys()].sort()
  const next = (key) => (view === 'year' ? String(Number(key) + 1) : addMonths(key, 1))
  const earliest = view === 'year' ? current : addMonths(current, 1 - MONTHS_SHOWN)
  const first = keys[0] < earliest ? keys[0] : earliest
  const last = keys.at(-1) > current ? keys.at(-1) : current

  const points = []
  for (let key = first; key <= last; key = next(key)) {
    points.push({ key, amount: sum([totals.get(key) ?? 0]), upcoming: key > current })
  }
  return points
}

// Expenses that repeat (card-recurring.json): a subscription, an automatic debit. Each rule
// is `{ id, cardId, description, amount, currency?, categoryId?, day, last }`: what is
// charged every month on `day` (the last day of a month that doesn't have it), and `last`,
// the month ('YYYY-MM') of the last charge made. Each charge is a plain expense of its own,
// with `recurringId` pointing at its rule, so changing the rule never changes the past.

const monthAfter = (month) => {
  const [year, number] = month.split('-').map(Number)
  return number === 12 ? `${year + 1}-01` : `${year}-${String(number + 1).padStart(2, '0')}`
}

// The day a rule charges in `month`: its `day`, or the last one of a shorter month.
export function recurringDate(month, day) {
  const [year, number] = month.split('-').map(Number)
  const lastDay = new Date(year, number, 0).getDate()
  return `${month}-${String(Math.min(day, lastDay)).padStart(2, '0')}`
}

// The charges the rules owe up to `today`: one expense per month after each rule's `last`
// whose day has come, also the ones of the months the app was closed. `added` are the new
// expenses and `rules` the rules with their `last` moved; `changed` says whether any moved.
// A rule whose card is gone charges nothing. The id of a charge is fixed by its rule and
// month, so one that is already there (after a restore) is not added twice.
export function recurringCharges(rules, expenses, cards, today) {
  const taken = new Set(expenses.map((expense) => expense.id))
  const cardIds = new Set(cards.map((card) => card.id))
  const added = []
  const next = rules.map((rule) => {
    if (!cardIds.has(rule.cardId)) return rule
    let { last } = rule
    for (let month = monthAfter(last); recurringDate(month, rule.day) <= today; month = monthAfter(month)) {
      const id = `${rule.id}-${month}`
      if (!taken.has(id)) {
        added.push({
          id,
          cardId: rule.cardId,
          date: recurringDate(month, rule.day),
          description: rule.description,
          amount: rule.amount,
          installments: 1,
          ...(rule.currency && { currency: rule.currency }),
          ...(rule.categoryId && { categoryId: rule.categoryId }),
          recurringId: rule.id,
        })
      }
      last = month
    }
    return last === rule.last ? rule : { ...rule, last }
  })
  return { added, rules: next, changed: next.some((rule, index) => rule !== rules[index]) }
}

// The charges the rules will make after `today` and up to the end of the next month, as
// expenses: nothing is saved (an expense can't have a future date), they only tell what is
// paid this month and the next one. The rules come as the server leaves them, with every
// charge up to today already made.
export function upcomingCharges(rules, cards, today) {
  const until = recurringDate(addMonths(monthOf(today), 1), 31)
  return recurringCharges(rules, [], cards, until).added.filter((expense) => expense.date > today)
}

// The rule an expense starts when it is marked as one that repeats: charged on its day,
// from the month after its own.
export const recurringRule = (id, expense) => ({
  id,
  cardId: expense.cardId,
  description: expense.description,
  amount: expense.amount,
  ...(expense.currency && { currency: expense.currency }),
  ...(expense.categoryId && { categoryId: expense.categoryId }),
  day: Number(expense.date.slice(8)),
  last: expense.date.slice(0, 7),
})

// Whether `expense` is the last charge of its rule: editing that one changes what comes.
export const isLastCharge = (expense, expenses) =>
  expenses.every(
    (other) => other.id === expense.id || other.recurringId !== expense.recurringId || other.date <= expense.date,
  )
