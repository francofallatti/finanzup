import { useMemo, useState } from 'react'
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react'
import AppMenu, { MenuButton, useAppMenu } from './components/AppMenu.jsx'
import CategoryIcon from './components/categories/CategoryIcon.jsx'
import CategoryDetail from './components/stats/CategoryDetail.jsx'
import { useCardDollars } from './hooks/useCardDollars.js'
import { monthInstallments, monthSpending } from './utils/budget.js'
import { addMonths, monthOf } from './utils/cards.js'
import { formatChange, formatMonth, formatPesosAndDollars } from './utils/format.js'
import { localDay } from './utils/validation.js'
import {
  CATEGORY_KINDS,
  KIND_LABELS,
  categoriesOfKind,
  categoryItems,
  categoryLabel,
  categoryMonth,
  categorySeries,
  categoryTree,
  isArchived,
  monthByCategory,
  subcategoriesOf,
} from './utils/categories.js'

const monthLabel = (month) => formatMonth(new Date(`${month}-15T12:00`))
// How many months the chart in the side panel of a category goes back, the one on screen included.
const TREND_MONTHS = 12
const hasAmounts = ({ pesos, usd }) => pesos > 0 || usd > 0

// What a category (or a whole list) took in the month, with how it moved against the one
// before. `spent` is `{ pesos, usd, previous, change }`. More is bad news for an expense and
// good news for an income, and the color says so.
function MonthAmount({ spent, kind, previousLabel }) {
  if (!hasAmounts(spent) && !hasAmounts(spent.previous)) return null
  const before = `${previousLabel}: ${formatPesosAndDollars(spent.previous.pesos, spent.previous.usd)}`
  const rose = spent.change > 0
  const tone = spent.change === null || spent.change === 0 ? 'muted' : rose === (kind === 'income') ? 'up' : 'down'
  return (
    <span className="categories__spent" title={before}>
      {formatPesosAndDollars(spent.pesos, spent.usd)}
      {spent.change !== null && <span className={tone}>{formatChange(spent.change)}</span>}
      {spent.change === null && hasAmounts(spent) && <span className="muted">nuevo</span>}
    </span>
  )
}

// The statistics screen (/stats): the numbers that would crowd the other screens. It has no
// document of its own and edits nothing: it reads the categories, the expenses of the cards
// and the movements of the expense manager. For now it is the categories with what went
// through each one in the month on screen (what the categories screen used to show).
export default function StatsApp({ initial }) {
  const { categories, cards, cardExpenses, movements } = initial
  const today = localDay()
  // The month whose totals are shown, as 'YYYY-MM'.
  const [month, setMonth] = useState(() => monthOf(today))
  const { withDollars, dollarKinds, dollars } = useCardDollars(cards, cardExpenses)
  // What went through each category in the month on screen and in the one before.
  const [current, previous] = useMemo(
    () =>
      [month, addMonths(month, -1)].map((each) =>
        monthByCategory(monthSpending(cardExpenses, cards, each, today, dollars), movements, each),
      ),
    [month, cardExpenses, cards, movements, today, dollars],
  )
  const missingRate = withDollars && dollarKinds.some((kind) => !dollars[kind])
  // The card installments that fall due in the month on screen, as they count in its amounts.
  const installments = useMemo(
    () => monthInstallments(cardExpenses, cards, month, today, dollars),
    [cardExpenses, cards, month, today, dollars],
  )
  // How many expenses or incomes each category has in the month on screen, by its id: each
  // card installment due in it, and each movement of the manager dated in it. The same ones
  // its amount adds up and its side panel lists.
  const usage = useMemo(() => {
    const counts = new Map()
    const inMonth = movements.filter((movement) => movement.date.slice(0, 7) === month)
    for (const { categoryId } of [...installments.map(({ expense }) => expense), ...inMonth]) {
      counts.set(categoryId, (counts.get(categoryId) ?? 0) + 1)
    }
    return counts
  }, [installments, movements, month])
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
      detail ? categoryItems(detail, detailKind, installments, movements, month) : [],
    [detail, detailKind, installments, movements, month],
  )
  // How the open category went in the months up to the one on screen: what each month counts,
  // worked out only while a panel is open.
  const detailSeries = useMemo(() => {
    if (!detail) return []
    const months = Array.from({ length: TREND_MONTHS }, (_, index) => addMonths(month, index - TREND_MONTHS + 1))
    const byMonth = months.map((each) => ({
      month: each,
      byCategory: monthByCategory(monthSpending(cardExpenses, cards, each, today, dollars), movements, each),
    }))
    return categorySeries(detail, detailKind, byMonth)
  }, [detail, detailKind, month, cardExpenses, cards, movements, today, dollars])
  const menu = useAppMenu()
  // The name of a row: it opens what makes up the month of that category.
  const nameButton = (category, label = category.name) => (
    <button
      type="button"
      className="categories__name categories__open"
      title={`Ver qué hay en ${monthLabel(month)}`}
      onClick={() => setDetailId(category.id)}
    >
      {label}
    </button>
  )
  const previousLabel = `En ${monthLabel(addMonths(month, -1))}`

  return (
    <div className="app">
      <AppMenu menu={menu} current="/stats" />
      <header className="header">
        <div className="header__aside">
          <MenuButton menu={menu} />
        </div>
        <div className="header__total">
          <span className="label">Estadísticas</span>
          <div className="budget-month categories__month">
            <button type="button" className="icon-button" aria-label="Mes anterior" onClick={() => setMonth(addMonths(month, -1))}>
              <ChevronLeft size={18} />
            </button>
            <span className="label">Montos de {monthLabel(month)}</span>
            <button type="button" className="icon-button" aria-label="Mes siguiente" onClick={() => setMonth(addMonths(month, 1))}>
              <ChevronRight size={18} />
            </button>
          </div>
          {missingRate && <span className="label down">Sin cotización del dólar: los gastos en US$ de las tarjetas no cuentan</span>}
        </div>
      </header>

      <section className="categories">
        {CATEGORY_KINDS.map((kind) => {
          const ofKind = categoriesOfKind(categories, kind)
          // The archived ones go apart, below the list, with the subcategories of an archived one.
          const active = ofKind.filter((category) => !isArchived(category, ofKind))
          const archived = categoryTree(ofKind.filter((category) => isArchived(category, ofKind)))
          const showsArchived = archivedOpen.has(kind)
          const countLabel = (count) =>
            `${count} ${kind === 'income' ? (count === 1 ? 'ingreso' : 'ingresos') : count === 1 ? 'gasto' : 'gastos'}`
          const list = categoryTree(active).filter(
            (category) => !ofKind.some((parent) => parent.id === category.parentId) || expanded.has(category.parentId),
          )
          // The whole list in the month: every main category with its subcategories.
          const months = ofKind.filter((category) => !category.parentId).map((category) => categoryMonth(category, ofKind, current, previous))
          const sum = (pick) => Math.round(months.reduce((all, each) => all + pick(each) * 100, 0)) / 100
          const before = { pesos: sum((each) => each.previous.pesos), usd: sum((each) => each.previous.usd) }
          const whole = {
            pesos: sum((each) => each.pesos),
            usd: sum((each) => each.usd),
            previous: before,
            change: before.pesos > 0 ? ((sum((each) => each.pesos) - before.pesos) / before.pesos) * 100 : null,
          }
          return (
            <div key={kind} className="categories__group">
              <div className="assets__toolbar">
                <h3>
                  {KIND_LABELS[kind]} <MonthAmount spent={whole} kind={kind} previousLabel={previousLabel} />
                </h3>
              </div>

              {list.length === 0 ? (
                archived.length === 0 && (
                  <p className="categories__empty">Todavía no hay categorías de {KIND_LABELS[kind].toLowerCase()}.</p>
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
                        <MonthAmount spent={categoryMonth(category, ofKind, current, previous)} kind={kind} previousLabel={previousLabel} />
                        {count > 0 && (
                          <span
                            className="categories__count"
                            title={
                              inSubcategories > 0 ? `${own} en la categoría y ${inSubcategories} en sus subcategorías` : `En ${monthLabel(month)}`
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
                            <MonthAmount spent={categoryMonth(category, ofKind, current, previous)} kind={kind} previousLabel={previousLabel} />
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
          monthLabel={monthLabel(month)}
          onPickMonth={setMonth}
          previousLabel={previousLabel}
          onClose={() => setDetailId(null)}
        />
      )}
    </div>
  )
}
