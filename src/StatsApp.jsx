import { useMemo, useState } from 'react'
import { ArrowRight, ChevronDown, ChevronLeft, ChevronRight, Columns2 } from 'lucide-react'
import AppMenu, { MenuButton, useAppMenu } from './components/AppMenu.jsx'
import CategoryIcon from './components/categories/CategoryIcon.jsx'
import CategoryDetail from './components/stats/CategoryDetail.jsx'
import Overview from './components/stats/Overview.jsx'
import PartsHistory from './components/stats/PartsHistory.jsx'
import SpendingChart from './components/cards/SpendingChart.jsx'
import CategoryChart from './components/movements/CategoryChart.jsx'
import MonthlyChart from './components/movements/MonthlyChart.jsx'
import { useCardDollars } from './hooks/useCardDollars.js'
import { readPreference, savePreference } from './services/preferences.js'
import { monthInstallments, monthSpending } from './utils/budget.js'
import { addMonths, monthOf } from './utils/cards.js'
import { formatARS, formatChange, formatMonth, formatPesosAndDollars, formatUSD } from './utils/format.js'
import { localDay } from './utils/validation.js'
import {
  CATEGORY_KINDS,
  KIND_LABELS,
  categoriesOfKind,
  categoryItems,
  categoryLabel,
  categoryMonth,
  categoryMovements,
  categorySeries,
  categoryTree,
  isArchived,
  kindMonth,
  monthByCategory,
  monthsBetween,
  periodTotals,
  scopeSources,
  sumByCategory,
  statsScopes,
  subcategoriesOf,
} from './utils/categories.js'

const monthLabel = (month) => formatMonth(new Date(`${month}-15T12:00`))
// How a range of months reads: "dic 26", or "oct 26 – dic 26".
const periodLabel = (from, to) => (from === to ? monthLabel(to) : `${monthLabel(from)} – ${monthLabel(to)}`)
// The lengths of a period that are one click away; 'custom' picks where it starts.
const SPANS = [
  { value: 1, label: 'Mes' },
  { value: 3, label: '3 meses' },
  { value: 6, label: '6 meses' },
  { value: 12, label: '12 meses' },
  { value: 'custom', label: 'Desde…' },
]
// How many months the chart of the months shows at least.
const CHART_MONTHS = 6
// How many months the chart in the side panel of a category goes back, the one on screen included.
const TREND_MONTHS = 12
const HIDE_EMPTY_KEY = 'stats-hide-empty'
// How many months back the month to compare with can go.
const COMPARE_MONTHS = 36
const hasAmounts = ({ pesos, usd }) => pesos > 0 || usd > 0

// The tone of a change: more is good news for an income and bad news for an expense.
const toneOf = (change, kind) => (change === null || change === 0 ? 'muted' : change > 0 === (kind === 'income') ? 'up' : 'down')

// What a category took in the month, with how it moved against the month it is compared
// with. `spent` is `{ pesos, usd, previous, change }`. More is bad news for an expense and
// good news for an income, and the color says so. With `side` (comparing two months) the
// other month's amount goes first, in plain sight.
function MonthAmount({ spent, kind, previousLabel, side = false }) {
  if (!hasAmounts(spent) && !hasAmounts(spent.previous)) return null
  const before = `${previousLabel}: ${formatPesosAndDollars(spent.previous.pesos, spent.previous.usd)}`
  const tone = toneOf(spent.change, kind)
  return (
    <span className="categories__spent" title={before}>
      {side && (
        <>
          <span className="categories__other">{formatPesosAndDollars(spent.previous.pesos, spent.previous.usd)}</span>
          <ArrowRight size={12} className="muted" aria-hidden="true" />
        </>
      )}
      {formatPesosAndDollars(spent.pesos, spent.usd)}
      {spent.change !== null && <span className={tone}>{formatChange(spent.change)}</span>}
      {spent.change === null && hasAmounts(spent) && <span className="muted">nuevo</span>}
    </span>
  )
}

// The top of the screen: what came in, what went out and what was left in the month of the
// whole app (`totals`, from periodTotals), each against the period it is compared with
// (`against`: "el mes anterior", or its name). With `side` (comparing two months) each card
// also says what that month had.
// With `onlyExpenses` (a card: it has nothing but expenses) only the expenses are shown.
function MonthTotals({ totals, previousLabel, against, side = false, onlyExpenses = false }) {
  const { income, expense, saving, sources } = totals
  const versus = (spent, kind) => (
    <>
      {spent.change !== null ? (
        <span className={toneOf(spent.change, kind)} title={`${previousLabel}: ${formatPesosAndDollars(spent.previous.pesos, spent.previous.usd)}`}>
          {formatChange(spent.change)} vs. {against}
        </span>
      ) : (
        hasAmounts(spent) && <span className="muted">Nada en {against}</span>
      )}
      {side && (
        <span className="muted">
          {previousLabel}: {formatPesosAndDollars(spent.previous.pesos, spent.previous.usd)}
        </span>
      )}
    </>
  )
  // More went out than came in, in every currency: said without the minus, the label says it.
  // When pesos and dollars go opposite ways, each carries its sign.
  const short = saving.pesos <= 0 && saving.usd <= 0 && (saving.pesos < 0 || saving.usd < 0)
  const mixed = saving.pesos * saving.usd < 0
  const signed = (value, text) => `${value > 0 ? '+' : value < 0 ? '-' : ''}${text}`
  const savingText = short
    ? formatPesosAndDollars(-saving.pesos, -saving.usd)
    : mixed
      ? `${signed(saving.pesos, formatARS(Math.abs(saving.pesos)))} y ${signed(saving.usd, `US${formatUSD(Math.abs(saving.usd))}`)}`
      : formatPesosAndDollars(saving.pesos, saving.usd)
  const savingTone = short || (mixed && saving.pesos < 0) ? 'down' : 'up'
  return (
    <section className="stats-totals" aria-label="Totales del período">
      {!onlyExpenses && (
        <div className="stats-totals__card">
          <span className="label">Ingresos</span>
          <strong>{formatPesosAndDollars(income.pesos, income.usd)}</strong>
          {versus(income, 'income')}
        </div>
      )}
      <div className="stats-totals__card">
        <span className="label">Gastos</span>
        <strong>{formatPesosAndDollars(expense.pesos, expense.usd)}</strong>
        {versus(expense, 'expense')}
        {hasAmounts(sources.cards) && hasAmounts(sources.manager) && (
          <span className="stats-totals__sources muted">
            Tarjetas {formatPesosAndDollars(sources.cards.pesos, sources.cards.usd)} · Gestor{' '}
            {formatPesosAndDollars(sources.manager.pesos, sources.manager.usd)}
          </span>
        )}
      </div>
      {!onlyExpenses && (
        <div className="stats-totals__card">
          <span className="label">{short ? 'Gastaste de más' : 'Ahorro'}</span>
          <strong className={savingTone}>{savingText}</strong>
          {side && (
            <span className="muted">
              {previousLabel}: {formatPesosAndDollars(totals.previousSaving.pesos, totals.previousSaving.usd)}
            </span>
          )}
          {saving.share !== null && saving.share >= 0 && <span className="muted">{Math.round(saving.share)}% de lo que entró</span>}
          {short && <span className="muted">Salió más de lo que entró</span>}
        </div>
      )}
    </section>
  )
}

// The statistics screen (/stats): the numbers that would crowd the other screens. It has no
// document of its own and edits nothing: it reads the categories, the expenses of the cards
// and the movements of the expense manager. For now it is the categories with what went
// through each one in the month on screen (what the categories screen used to show).
export default function StatsApp({ initial }) {
  const { categories, cards, accounts = [] } = initial
  // The sources the screen can be cut to (a card, or an account of the expense manager), and
  // the one on screen: 'all', 'card:<id>' or 'account:<id>'. Everything below counts only it.
  const scopes = useMemo(
    () => statsScopes(cards, accounts, initial.cardExpenses, initial.movements),
    [cards, accounts, initial.cardExpenses, initial.movements],
  )
  const [scope, setScope] = useState('all')
  const onCard = scope.startsWith('card:')
  const { cardExpenses, movements } = useMemo(
    () => scopeSources(initial.cardExpenses, initial.movements, scope),
    [initial.cardExpenses, initial.movements, scope],
  )
  // Whether the categories with nothing in the month leave the lists; remembered.
  const [hideEmpty, setHideEmpty] = useState(() => readPreference(HIDE_EMPTY_KEY, 'false') === 'true')
  const toggleHideEmpty = () => {
    savePreference(HIDE_EMPTY_KEY, String(!hideEmpty))
    setHideEmpty(!hideEmpty)
  }
  const today = localDay()
  // The month whose totals are shown, as 'YYYY-MM'.
  // The period on screen ends in `month`; `span` says how many months it takes (1, 3, 6 or 12),
  // or 'custom' to start it in `customFrom`. The arrows move it all.
  const [month, setMonth] = useState(() => monthOf(today))
  const [span, setSpan] = useState(1)
  const [customFrom, setCustomFrom] = useState(() => addMonths(monthOf(today), -2))
  const from = span === 'custom' ? (customFrom < month ? customFrom : month) : addMonths(month, -(span - 1))
  const months = useMemo(() => monthsBetween(from, month), [from, month])
  const length = months.length
  // Comparing two periods side by side: the month the other one ends in ('YYYY-MM'), or null to
  // compare with the period right before, as always. It stays put while the arrows move.
  const [compareWith, setCompareWith] = useState(null)
  const otherEnd = compareWith && compareWith !== month ? compareWith : addMonths(from, -1)
  const otherFrom = addMonths(otherEnd, -(length - 1))
  const otherMonths = useMemo(() => monthsBetween(otherFrom, otherEnd), [otherFrom, otherEnd])
  const side = compareWith !== null
  const lastMonths = Array.from({ length: COMPARE_MONTHS + 1 }, (_, index) => addMonths(monthOf(today), -index))
  const compareOptions = lastMonths.filter((each) => each !== month)
  const { withDollars, dollarKinds, dollars } = useCardDollars(cards, initial.cardExpenses)
  // What went through each category in one month, all of it and by source, worked out once.
  const byMonth = useMemo(() => {
    const cache = new Map()
    return (each) => {
      if (!cache.has(each)) {
        const spending = monthSpending(cardExpenses, cards, each, today, dollars)
        cache.set(each, {
          all: monthByCategory(spending, movements, each),
          cards: monthByCategory(spending, [], each),
          manager: monthByCategory(new Map(), movements, each),
        })
      }
      return cache.get(each)
    }
  }, [cardExpenses, cards, movements, today, dollars])
  // What went through each category in the period on screen and in the one it is compared with.
  const current = useMemo(() => sumByCategory(months.map((each) => byMonth(each).all)), [months, byMonth])
  const previous = useMemo(() => sumByCategory(otherMonths.map((each) => byMonth(each).all)), [otherMonths, byMonth])
  // What the cards alone took in the period and in the one it is compared with.
  const cardPart = useMemo(() => sumByCategory(months.map((each) => byMonth(each).cards)), [months, byMonth])
  const previousCardPart = useMemo(() => sumByCategory(otherMonths.map((each) => byMonth(each).cards)), [otherMonths, byMonth])
  // The period of the whole app: what came in, what went out and what was left.
  const totals = useMemo(
    () =>
      periodTotals(categories, {
        current,
        previous,
        cards: cardPart,
        manager: sumByCategory(months.map((each) => byMonth(each).manager)),
      }),
    [categories, current, previous, cardPart, months, byMonth],
  )
  const missingRate = withDollars && dollarKinds.some((kind) => !dollars[kind])
  // The card installments that fall due in each month of the period, as they count in its amounts.
  const installmentsByMonth = useMemo(
    () => months.map((each) => [each, monthInstallments(cardExpenses, cards, each, today, dollars)]),
    [months, cardExpenses, cards, today, dollars],
  )
  // How many expenses or incomes each category has in the period on screen, by its id: each
  // card installment due in it, and each movement of the manager dated in it. The same ones
  // its amount adds up and its side panel lists.
  const usage = useMemo(() => {
    const counts = new Map()
    const inPeriod = movements.filter((movement) => movement.date.slice(0, 7) >= from && movement.date.slice(0, 7) <= month)
    const due = installmentsByMonth.flatMap(([, installments]) => installments.map(({ expense }) => expense))
    for (const { categoryId } of [...due, ...inPeriod]) {
      counts.set(categoryId, (counts.get(categoryId) ?? 0) + 1)
    }
    return counts
  }, [installmentsByMonth, movements, from, month])
  // The charts: what each month of the last ones took (at least CHART_MONTHS, the whole period
  // when it is longer), and what each expense category took in the period, in one currency.
  const chartMonths = useMemo(() => monthsBetween(addMonths(month, -(Math.max(CHART_MONTHS, length) - 1)), month), [month, length])
  const monthPoints = useMemo(
    () =>
      chartMonths.map((each) => {
        const none = new Map()
        const income = kindMonth(categoriesOfKind(categories, 'income'), byMonth(each).all, none)
        const expense = kindMonth(categoriesOfKind(categories, 'expense'), byMonth(each).all, none)
        return { month: each, income, expense }
      }),
    [chartMonths, categories, byMonth],
  )
  const chartCurrencies = ['ARS', ...(monthPoints.some(({ income, expense }) => income.usd !== 0 || expense.usd !== 0) || totals.expense.usd !== 0 ? ['USD'] : [])]
  const [chartCurrency, setChartCurrency] = useState('ARS')
  const charted = chartCurrencies.includes(chartCurrency) ? chartCurrency : 'ARS'
  const key = charted === 'USD' ? 'usd' : 'pesos'
  const series = monthPoints.map(({ month: each, income, expense }) => ({
    month: each,
    income: income[key],
    expense: expense[key],
    balance: Math.round((income[key] - expense[key]) * 100) / 100,
  }))
  const chartToggle = chartCurrencies.length > 1 && (
    <div className="segmented" role="group" aria-label="Moneda del gráfico">
      {chartCurrencies.map((currency) => (
        <button key={currency} type="button" aria-pressed={charted === currency} onClick={() => setChartCurrency(currency)}>
          {currency}
        </button>
      ))}
    </div>
  )
  // The ids of the categories whose subcategories are shown: they start folded.
  const [expanded, setExpanded] = useState(() => new Set())
  // The kinds whose archived categories are in sight: they start folded.
  const [archivedOpen, setArchivedOpen] = useState(() => new Set())
  const toggled = (key) => (prev) => {
    const next = new Set(prev)
    if (!next.delete(key)) next.add(key)
    return next
  }
  // The id of the category whose month is open in the side panel.
  const [detailId, setDetailId] = useState(null)
  const detail = categories.find((category) => category.id === detailId)
  const detailKind = useMemo(() => (detail ? categoriesOfKind(categories, detail.kind) : []), [categories, detail])
  const detailItems = useMemo(
    () =>
      detail
        ? installmentsByMonth
            .flatMap(([each, installments]) => categoryItems(detail, detailKind, installments, movements, each))
            .sort((a, b) => b.date.localeCompare(a.date))
        : [],
    [detail, detailKind, installmentsByMonth, movements],
  )
  // How the open category went in the months up to the one on screen: what each month counts,
  // worked out only while a panel is open.
  const detailSeries = useMemo(() => {
    if (!detail) return []
    const months = Array.from({ length: TREND_MONTHS }, (_, index) => addMonths(month, index - TREND_MONTHS + 1))
    return categorySeries(
      detail,
      detailKind,
      months.map((each) => ({ month: each, byCategory: byMonth(each).all })),
    )
  }, [detail, detailKind, month, byMonth])
  const menu = useAppMenu()
  // What the menu lists: the quotes the net worth asks for.
  const [connections, setConnections] = useState([])
  const overviewData = useMemo(
    () => ({ accounts: [], transfers: [], recurring: [], assets: [], transactions: [], ...initial }),
    [initial],
  )
  // The name of a row: it opens what makes up the month of that category.
  const nameButton = (category, label = category.name) => (
    <button
      type="button"
      className="categories__name categories__open"
      title={`Ver qué hay en ${period}`}
      onClick={() => setDetailId(category.id)}
    >
      {label}
    </button>
  )
  const period = periodLabel(from, month)
  const otherPeriod = periodLabel(otherFrom, otherEnd)
  const previousLabel = `En ${otherPeriod}`
  const against =
    otherEnd !== addMonths(from, -1) ? otherPeriod : length === 1 ? 'el mes anterior' : `los ${length} meses anteriores`
  const inPeriodWord = length === 1 ? 'este mes' : 'en el período'

  return (
    <div className="app">
      <AppMenu menu={menu} current="/stats" connections={connections} />
      <header className="header">
        <div className="header__aside">
          <MenuButton menu={menu} connections={connections} />
        </div>
        <div className="header__total">
          <span className="label">Estadísticas</span>
          <div className="budget-month categories__month">
            <button type="button" className="icon-button" aria-label="Mes anterior" onClick={() => setMonth(addMonths(month, -1))}>
              <ChevronLeft size={18} />
            </button>
            <span className="label">Montos de {period}</span>
            <button type="button" className="icon-button" aria-label="Mes siguiente" onClick={() => setMonth(addMonths(month, 1))}>
              <ChevronRight size={18} />
            </button>
            <button
              type="button"
              className="stats-compare__toggle"
              aria-pressed={side}
              title="Ver cada monto al lado del de otro período"
              onClick={() => setCompareWith(side ? null : addMonths(from, -1))}
            >
              <Columns2 size={14} />
              Comparar
            </button>
          </div>
          <div className="stats-period">
            <div className="segmented" role="group" aria-label="Cuántos meses">
              {SPANS.map((each) => (
                <button key={each.value} type="button" aria-pressed={span === each.value} onClick={() => {
                    // "Desde…" starts where the period on screen starts.
                    if (each.value === 'custom' && span !== 'custom') setCustomFrom(from)
                    setSpan(each.value)
                  }}
                >
                  {each.label}
                </button>
              ))}
            </div>
            {span === 'custom' && (
              <select value={from} onChange={(event) => setCustomFrom(event.target.value)} aria-label="Primer mes del período">
                {lastMonths
                  .filter((each) => each <= month)
                  .map((each) => (
                    <option key={each} value={each}>
                      {monthLabel(each)}
                    </option>
                  ))}
              </select>
            )}
          </div>
          {side && (
            <label className="stats-compare">
              <span className="label">con</span>
              <select value={otherEnd} onChange={(event) => setCompareWith(event.target.value)} aria-label="Período con el que se compara">
                {compareOptions.map((each) => (
                  <option key={each} value={each}>
                    {periodLabel(addMonths(each, -(length - 1)), each)}
                  </option>
                ))}
              </select>
            </label>
          )}
          {missingRate && <span className="label down">Sin cotización del dólar: los gastos en US$ de las tarjetas no cuentan</span>}
        </div>
      </header>

      <Overview data={overviewData} today={today} dollars={dollars} onConnections={setConnections} />

      {scopes.length > 0 && (
        <div className="stats-filters">
          <div className="stats-filters__scopes" role="group" aria-label="Qué contar">
            {[{ scope: 'all', name: 'Todo' }, ...scopes].map((each) => (
              <button
                key={each.scope}
                type="button"
                className="stats-filters__scope"
                aria-pressed={scope === each.scope}
                onClick={() => setScope(each.scope)}
              >
                {each.color && <span className="stats-filters__dot" style={{ background: each.color }} aria-hidden="true" />}
                {each.name}
              </button>
            ))}
          </div>
          <label className="stats-filters__empty">
            <input type="checkbox" checked={hideEmpty} onChange={toggleHideEmpty} />
            Ocultar las que están en 0
          </label>
        </div>
      )}
      {scope !== 'all' && (
        <p className="stats-filters__note muted">
          {onCard
            ? 'Solo las cuotas de esta tarjeta que vencen en el mes.'
            : 'Solo los gastos e ingresos del gestor que pasaron por esta cuenta. Los resúmenes de tarjeta pagados desde ella no se cuentan: sus gastos están en cada tarjeta.'}
        </p>
      )}

      <MonthTotals totals={totals} previousLabel={previousLabel} against={against} side={side} onlyExpenses={onCard} />

      {!onCard && (
        <section className="charts stats-charts">
          <MonthlyChart series={series} month={month} currency={charted} actions={chartToggle} />
          <CategoryChart
            movements={categoryMovements(current, categories, charted)}
            previous={categoryMovements(previous, categories, charted)}
            previousLabel={otherPeriod}
            categories={categories}
            currency={charted}
            actions={chartToggle}
            emptyText={`No hay gastos ${inPeriodWord}.`}
          />
        </section>
      )}

      {cardExpenses.length > 0 && (
        <section className="charts stats-charts" aria-label="Tarjetas">
          <SpendingChart
            expenses={cardExpenses}
            cards={cards}
            today={today}
            dollars={dollars}
            scope={onCard ? cards.find((card) => `card:${card.id}` === scope)?.name : 'Tarjetas'}
          />
          <CategoryChart
            title="Tarjetas por categoría"
            movements={categoryMovements(cardPart, categories)}
            previous={categoryMovements(previousCardPart, categories)}
            previousLabel={otherPeriod}
            categories={categories}
            emptyText={`No hay cuotas que venzan ${inPeriodWord}.`}
          />
        </section>
      )}

      {scope === 'all' && initial.budget && <PartsHistory data={overviewData} today={today} month={month} onPick={setMonth} />}

      <section className={`categories${side ? ' categories--compare' : ''}`}>
        {CATEGORY_KINDS.filter((kind) => !onCard || kind === 'expense').map((kind) => {
          const ofKind = categoriesOfKind(categories, kind)
          // With "Ocultar las que están en 0", a category with nothing in the month (nor in its
          // subcategories) leaves the list.
          const shown = (category) => {
            if (!hideEmpty) return true
            const { pesos, usd } = categoryMonth(category, ofKind, current, previous)
            const ids = [category.id, ...subcategoriesOf(ofKind, category.id).map((sub) => sub.id)]
            return pesos !== 0 || usd !== 0 || ids.some((id) => usage.has(id))
          }
          // The archived ones go apart, below the list, with the subcategories of an archived one.
          const active = ofKind.filter((category) => !isArchived(category, ofKind) && shown(category))
          const archived = categoryTree(ofKind.filter((category) => isArchived(category, ofKind) && shown(category)))
          const hidden = ofKind.filter((category) => !category.parentId && !shown(category)).length
          const showsArchived = archivedOpen.has(kind)
          const countLabel = (count) =>
            `${count} ${kind === 'income' ? (count === 1 ? 'ingreso' : 'ingresos') : count === 1 ? 'gasto' : 'gastos'}`
          const list = categoryTree(active).filter(
            (category) => !ofKind.some((parent) => parent.id === category.parentId) || expanded.has(category.parentId),
          )
          return (
            <div key={kind} className="categories__group">
              <div className="assets__toolbar">
                <h3>
                  {KIND_LABELS[kind]}
                </h3>
                {side && (
                  <span className="stats-compare__columns muted">
                    {otherPeriod} <ArrowRight size={12} aria-hidden="true" /> {period}
                  </span>
                )}
                {hidden > 0 && (
                  <span className="muted">{hidden === 1 ? `1 sin nada ${inPeriodWord}` : `${hidden} sin nada ${inPeriodWord}`}</span>
                )}
              </div>

              {list.length === 0 ? (
                archived.length === 0 && (
                  <p className="categories__empty">
                    {hidden > 0
                      ? `Ninguna tuvo ${kind === 'income' ? 'ingresos' : 'gastos'} ${inPeriodWord}.`
                      : `Todavía no hay categorías de ${KIND_LABELS[kind].toLowerCase()}.`}
                  </p>
                )
              ) : (
                <ul className="categories__list">
                  {list.map((category) => {
                    // `own` are the expenses filed right under it; a main category shows them
                    // together with the ones of its subcategories.
                    const own = usage.get(category.id) ?? 0
                    // An archived subcategory still counts in its category, but is listed apart.
                    const subcategories = subcategoriesOf(active, category.id)
                    const inSubcategories = subcategoriesOf(ofKind, category.id).reduce((all, sub) => all + (usage.get(sub.id) ?? 0), 0)
                    const count = own + inSubcategories
                    const open = expanded.has(category.id)
                    return (
                      <li key={category.id} className={`categories__item${category.parentId ? ' categories__item--sub' : ''}`}>
                        <CategoryIcon icon={category.icon} color={category.color} />
                        {nameButton(category)}
                        {subcategories.length > 0 && (
                          <button
                            type="button"
                            className="categories__toggle"
                            aria-expanded={open}
                            onClick={() => setExpanded(toggled(category.id))}
                          >
                            {subcategories.length} {subcategories.length === 1 ? 'subcategoría' : 'subcategorías'}
                            {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                          </button>
                        )}
                        <MonthAmount spent={categoryMonth(category, ofKind, current, previous)} kind={kind} previousLabel={previousLabel} side={side} />
                        {count > 0 && (
                          <span
                            className="categories__count"
                            title={
                              inSubcategories > 0 ? `${own} en la categoría y ${inSubcategories} en sus subcategorías` : `En ${period}`
                            }
                          >
                            {countLabel(count)}
                          </span>
                        )}
                      </li>
                    )
                  })}
                </ul>
              )}

              {archived.length > 0 && (
                <div className="categories__archived">
                  <button
                    type="button"
                    className="categories__toggle"
                    aria-expanded={showsArchived}
                    onClick={() => setArchivedOpen(toggled(kind))}
                  >
                    {archived.length === 1 ? '1 archivada' : `${archived.length} archivadas`}
                    {showsArchived ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                  </button>
                  {showsArchived && (
                    <ul className="categories__list">
                      {archived.map((category) => {
                        const count = [category, ...subcategoriesOf(ofKind, category.id)].reduce(
                          (all, each) => all + (usage.get(each.id) ?? 0),
                          0,
                        )
                        return (
                          <li key={category.id} className="categories__item categories__item--archived">
                            <CategoryIcon icon={category.icon} color={category.color} />
                            {nameButton(category, categoryLabel(category, ofKind))}
                            <MonthAmount spent={categoryMonth(category, ofKind, current, previous)} kind={kind} previousLabel={previousLabel} side={side} />
                            {count > 0 && <span className="categories__count">{countLabel(count)}</span>}
                          </li>
                        )
                      })}
                    </ul>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </section>

      {detail && (
        <CategoryDetail
          category={detail}
          categories={detailKind}
          items={detailItems}
          spent={categoryMonth(detail, detailKind, current, previous)}
          series={detailSeries}
          month={month}
          monthLabel={period}
          onPickMonth={setMonth}
          previousLabel={previousLabel}
          onClose={() => setDetailId(null)}
        />
      )}
    </div>
  )
}
