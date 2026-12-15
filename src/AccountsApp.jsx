import { useCallback, useMemo, useState } from 'react'
import { ArrowLeftRight, ArrowRight, ChartSpline, GripHorizontal, Lock, Pencil, Plus, Trash2 } from 'lucide-react'
import AppMenu, { MenuButton, useAppMenu } from './components/AppMenu.jsx'
import BackupModal from './components/BackupModal.jsx'
import ConfirmButton from './components/ConfirmButton.jsx'
import CurrencyToggle from './components/CurrencyToggle.jsx'
import AccountDetail from './components/accounts/AccountDetail.jsx'
import AccountsHistory from './components/accounts/AccountsHistory.jsx'
import AccountModal from './components/accounts/AccountModal.jsx'
import TransferModal from './components/accounts/TransferModal.jsx'
import CategoryIcon from './components/categories/CategoryIcon.jsx'
import { useCardDollars } from './hooks/useCardDollars.js'
import { useLiveQuotes } from './hooks/useLiveQuotes.js'
import { useDollarRates } from './hooks/useMoney.js'
import { readPreference } from './services/preferences.js'
import { deleteItems, loadTransactions, reorderItems, restoreBackup, saveItem, updateItem } from './services/dataStore.js'
import { getFinnhubKey } from './services/finnhubQuotes.js'
import {
  DEFAULT_ACCOUNT_ICON,
  DEFAULT_TOTAL_DOLLAR,
  PORTFOLIO_DOLLARS,
  TOTAL_DOLLAR_KEY,
  dollarName,
  totalDollar,
  PORTFOLIO_LINKS,
  accountEntries,
  accountsSummary,
  currentBalance,
  goalProgress,
  moveAccount,
  sortTransfers,
  transferReceived,
} from './utils/accounts.js'
import { accountPayments } from './utils/cards.js'
import { NEUTRAL_COLOR } from './utils/colors.js'
import { formatARS, formatIsoDate, formatPesosAndDollars, formatUSD } from './utils/format.js'
import {
  applyQuotes,
  buildHoldings,
  filterByGroup,
  getAssetsWithMetrics,
  getGroupTypes,
  quotedAssets,
  sumValues,
} from './utils/portfolio.js'
import { localDay } from './utils/validation.js'

// The currency the totals show in, remembered per browser. It starts in pesos.
const CURRENCY_KEY = 'accounts-currency'
const readCurrency = () => {
  try {
    return localStorage.getItem(CURRENCY_KEY) === 'USD' ? 'USD' : 'ARS'
  } catch {
    return 'ARS'
  }
}

const dollars = (value) => `US${formatUSD(value)}`
const moneyIn = (currency) => (currency === 'USD' ? dollars : formatARS)

// An account in the list of transfers: its icon and its name.
function AccountName({ account }) {
  return (
    <>
      <CategoryIcon icon={account?.icon ?? DEFAULT_ACCOUNT_ICON} color={account?.color ?? NEUTRAL_COLOR} small />
      <span className="movements__description">{account?.name ?? 'Cuenta borrada'}</span>
    </>
  )
}

// The accounts screen (/accounts): where the money is, account by account, and the total of
// them all in pesos or in dollars ("USD | ARS", as in the portfolio), at the dollar chosen
// in the settings screen (the official one to start with), and the transfers between them. It keeps its own documents (accounts.json and
// transfers.json); the cards with their expenses and the movements of the expense manager
// (`initial.cards`, `initial.cardExpenses`, `initial.movements`) are only here to know what
// else went through each account, and the portfolio (`initial.assets`, `initial.transactions`)
// to know what the accounts tied to it are worth.
export default function AccountsApp({ initial }) {
  const [accounts, setAccounts] = useState(initial.accounts)
  const [transfers, setTransfers] = useState(initial.transfers)
  // The transactions of the portfolio: a transfer with a side in it loads some.
  const [transactions, setTransactions] = useState(initial.transactions)
  // null when closed; `transfer` is the one being edited and `fromId` the account a new one leaves.
  const [transferModal, setTransferModal] = useState(null)
  const closeTransferModal = useCallback(() => setTransferModal(null), [])
  // The id of the account whose movements are open in the side panel.
  const [detailId, setDetailId] = useState(null)
  const closeDetail = useCallback(() => setDetailId(null), [])
  const [currency, setCurrency] = useState(readCurrency)
  // null when closed; `account` is the one being edited.
  const [modal, setModal] = useState(null)
  const [error, setError] = useState('')
  // While the accounts are being put in order, each card is dragged instead of showing its buttons.
  const [sorting, setSorting] = useState(false)
  // The card being dragged (`id`) and where it would land: on the card `over`, `after` it or before.
  const [drag, setDrag] = useState(null)
  const menu = useAppMenu()
  const closeModal = useCallback(() => setModal(null), [])
  const [backupOpen, setBackupOpen] = useState(false)
  const closeBackup = useCallback(() => setBackupOpen(false), [])

  // The rate only matters once there are pesos to turn into dollars, or dollars into pesos.
  const { rates, failed } = useDollarRates(accounts.length > 0)
  // Which dollar adds up the total: chosen in the settings screen.
  const [dollarKind] = useState(() => totalDollar(readPreference(TOTAL_DOLLAR_KEY, DEFAULT_TOTAL_DOLLAR)))
  const rate = rates?.[dollarKind] ?? null
  // What else went through the accounts: the payments of card statements, in pesos, and the
  // movements of the expense manager, each in its currency. One filed under an account in
  // another currency doesn't count.
  const { dollars: cardDollars } = useCardDollars(initial.cards, initial.cardExpenses)
  const entries = useMemo(() => {
    const currencyOf = new Map(accounts.map((account) => [account.id, account.currency]))
    const payments = accountPayments(initial.cards, initial.cardExpenses, localDay(), cardDollars)
    return accountEntries(payments, initial.movements).filter(
      (entry) => currencyOf.get(entry.accountId) === (entry.movement?.currency ?? 'ARS'),
    )
  }, [accounts, initial.cards, initial.cardExpenses, initial.movements, cardDollars])
  // The accounts tied to the portfolio have what their part of it is worth now, so the page
  // quotes what those parts hold, as the portfolio does: every crypto, and the stocks held.
  const linkedKeys = PORTFOLIO_LINKS.map((link) => link.key)
    .filter((key) => accounts.some((account) => account.portfolio === key))
    .join(',')
  const quotedCatalog = useMemo(() => {
    const types = linkedKeys ? linkedKeys.split(',').flatMap(getGroupTypes) : []
    return quotedAssets(initial.assets, transactions).filter((asset) => types.includes(asset.type))
  }, [linkedKeys, initial.assets, transactions])
  const stocksLinked = linkedKeys.split(',').includes('stock')
  const { quotes, cryptoStatus, stockStatus, failedStocks } = useLiveQuotes(quotedCatalog, stocksLinked ? getFinnhubKey() : '')
  // What each part of the portfolio is worth, in dollars (the cash goes with the stocks), and
  // today's rates, for the accounts tied to it in pesos.
  const linked = useMemo(() => {
    const assets = getAssetsWithMetrics(buildHoldings(applyQuotes(initial.assets, quotes), transactions))
    return {
      ...Object.fromEntries(PORTFOLIO_LINKS.map(({ key }) => [key, sumValues(filterByGroup(assets, key))])),
      rates,
    }
  }, [initial.assets, transactions, quotes, rates])
  const summary = useMemo(
    () => accountsSummary(accounts, rate, currency, transfers, entries, linked),
    [accounts, rate, currency, transfers, entries, linked],
  )
  // The accounts that take a stretch of the bar of the total: the ones with something in them.
  const distribution = summary.items.filter((item) => item.share > 0)
  // Whether an account has movements: its currency stays, since their amounts are in it.
  const inUse = (id) =>
    transfers.some((transfer) => transfer.fromId === id || transfer.toId === id) ||
    entries.some((entry) => entry.accountId === id)
  const money = moneyIn(currency)
  const detail = accounts.find((account) => account.id === detailId)

  const changeCurrency = (next) => {
    setCurrency(next)
    try {
      localStorage.setItem(CURRENCY_KEY, next)
    } catch {
      // Not remembered; the currency still changes for this visit.
    }
  }

  const saveAccount = async (account) => {
    if (modal.account) {
      const { id, ...fields } = account
      await updateItem('/api/accounts', id, {
        ...fields,
        reserved: fields.reserved ?? null,
        goal: fields.goal ?? null,
        portfolio: fields.portfolio ?? null,
        dollar: fields.dollar ?? null,
      })
      setAccounts((prev) => prev.map((item) => (item.id === id ? account : item)))
    } else {
      await saveItem('/api/accounts', account)
      setAccounts((prev) => [...prev, account])
    }
    setModal(null)
  }

  const deleteAccount = async (id) => {
    setError('')
    try {
      await deleteItems('/api/accounts', [id])
      setAccounts((prev) => prev.filter((account) => account.id !== id))
    } catch (deleteError) {
      setError(deleteError.message)
    }
  }

  const saveTransfer = async (transfer) => {
    if (transferModal.transfer) {
      const { id, ...fields } = transfer
      await updateItem('/api/transfers', id, { ...fields, received: fields.received ?? null, usd: fields.usd ?? null })
      setTransfers((prev) => prev.map((item) => (item.id === id ? transfer : item)))
    } else {
      await saveItem('/api/transfers', transfer)
      setTransfers((prev) => [...prev, transfer])
    }
    setTransferModal(null)
    await refreshPortfolio()
  }

  // A transfer with a side in the portfolio changed its transactions: the accounts tied to it
  // are worth something else. If they can't be read, they stay as they were until a reload.
  const refreshPortfolio = () => loadTransactions().then(setTransactions, () => {})

  // Throws with the reason when it can't be deleted: the side panel shows it itself.
  const deleteTransferOrThrow = async (id) => {
    await deleteItems('/api/transfers', [id])
    setTransfers((prev) => prev.filter((transfer) => transfer.id !== id))
    await refreshPortfolio()
  }

  const deleteTransfer = async (id) => {
    setError('')
    try {
      await deleteTransferOrThrow(id)
    } catch (deleteError) {
      setError(deleteError.message)
    }
  }

  // On which side of `account` the dragged one would land, or null when it can't go there.
  // The cards go in a grid, so it is the half of the card the pointer is on, left or right.
  const landingOn = (account, event) => {
    if (!drag || drag.id === account.id) return null
    const { left, width } = event.currentTarget.getBoundingClientRect()
    return { after: event.clientX > left + width / 2 }
  }

  const dragOver = (account) => (event) => {
    const landing = landingOn(account, event)
    if (!landing) return
    // Without this the browser doesn't let it be dropped here.
    event.preventDefault()
    setDrag((prev) =>
      prev.over === account.id && prev.after === landing.after ? prev : { ...prev, over: account.id, after: landing.after },
    )
  }

  // Saves the new order. The list changes at once and goes back if it can't be saved.
  const drop = (account) => async (event) => {
    const landing = landingOn(account, event)
    setDrag(null)
    if (!landing) return
    event.preventDefault()
    const next = moveAccount(accounts, drag.id, account.id, landing.after)
    if (next === accounts) return
    setError('')
    setAccounts(next)
    try {
      await reorderItems('/api/accounts', next.map((item) => item.id))
    } catch (moveError) {
      setAccounts(accounts)
      setError(moveError.message)
    }
  }

  // Replaces every account and every transfer with the ones in a backup.
  const restore = async (backup) => {
    await restoreBackup(backup)
    setAccounts(backup.accounts)
    setTransfers(backup.transfers)
  }

  const connections = [
    {
      name: 'Dólar de hoy',
      source: 'dolarapi',
      ...(accounts.length > 0
        ? { status: failed ? 'error' : rates ? 'live' : 'connecting' }
        : { status: 'idle', label: 'En pausa', hint: 'Se pide cuando hay alguna cuenta' }),
    },
    // The quotes of the portfolio, only for the parts some account is tied to.
    ...(linkedKeys.split(',').includes('crypto') ? [{ name: 'Cripto', source: 'Binance', status: cryptoStatus }] : []),
    ...(stocksLinked
      ? [
          {
            name: 'Acciones',
            source: 'Finnhub',
            status: stockStatus,
            detail: failedStocks.length ? `sin ${failedStocks.slice(0, 3).join(', ')}` : null,
            hint:
              stockStatus === 'disabled'
                ? 'Sin key de Finnhub (se carga desde el portfolio): las acciones van a su último precio'
                : failedStocks.length
                  ? `No se pudo cotizar: ${failedStocks.join(', ')}. Siguen con su último precio.`
                  : undefined,
          },
        ]
      : []),
  ]

  return (
    <div className="app">
      <AppMenu menu={menu} current="/accounts" connections={connections} />
      <header className="header">
        <div className="header__aside">
          <MenuButton menu={menu} connections={connections} />
          <CurrencyToggle
            currency={currency}
            rates={rates}
            failed={failed}
            onChange={changeCurrency}
            kind={dollarKind}
            name={dollarName(dollarKind)}
          />
        </div>

        <div className="header__total">
          <span className="label">Total de mis cuentas</span>
          <div className="header__value">
            <strong>
              {summary.total === null ? formatPesosAndDollars(summary.pesos, summary.usd) : money(summary.total)}
            </strong>
          </div>
          {summary.total === null && (
            <span className={`label${failed ? ' down' : ''}`}>
              {failed || rates ? 'Falta la cotización de algún dólar: no se puede sumar todo junto' : 'Cargando el dólar…'}
            </span>
          )}
        </div>

        {/* Only with money set aside: without it, what is available is the total. */}
        {accounts.some((account) => account.reserved) && (
          <div className="gain-card gain-card--neutral">
            <span className="label">Disponible</span>
            <strong>{summary.available === null ? '—' : money(summary.available)}</strong>
            <dl className="gain-card__breakdown">
              <div>
                <dt title="Lo que hay en las cuentas marcadas como reservadas: suma en el total, pero no es para gastar">
                  Reservado
                </dt>
                <dd>{summary.reserved === null ? '—' : money(summary.reserved)}</dd>
              </div>
            </dl>
          </div>
        )}
      </header>

      {error && <p className="modal__error">{error}</p>}

      <section className="budget">
        {/* How the total is split: one stretch per account, in its color. */}
        {distribution.length > 0 && (
          <div className="accounts-split">
            <div className="accounts-split__bar">
              {distribution.map(({ account, value, share }) => (
                <span
                  key={account.id}
                  style={{ flexGrow: share, background: account.color }}
                  title={`${account.name}: ${money(value)} · ${share.toFixed(1)}%`}
                />
              ))}
            </div>
            <ul className="accounts-split__legend">
              {distribution.map(({ account, share }) => (
                <li key={account.id}>
                  <span className="accounts-split__dot" style={{ background: account.color }} />
                  {account.name} <span className="muted">{share.toFixed(1)}%</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="assets__toolbar">
          <h3>Cuentas</h3>
          <div className="assets__actions">
            {accounts.length > 1 && (
              <button
                type="button"
                className="ghost-button categories__sort"
                aria-pressed={sorting}
                onClick={() => {
                  setDrag(null)
                  setSorting(!sorting)
                }}
              >
                {sorting ? 'Listo' : 'Ordenar'}
              </button>
            )}
            <button type="button" className="ghost-button" onClick={() => setBackupOpen(true)}>
              Backup
            </button>
            {accounts.length > 1 && (
              <button type="button" className="ghost-button" onClick={() => setTransferModal({ transfer: null })}>
                <ArrowLeftRight size={16} /> Transferir
              </button>
            )}
            <button type="button" className="add-button" onClick={() => setModal({ account: null })}>
              <Plus size={16} /> Agregar cuenta
            </button>
          </div>
        </div>

        {accounts.length === 0 && (
          <p className="categories__empty">
            Creá una cuenta por cada lugar donde tenés plata (el banco, los dólares, las inversiones, la cripto, un fondo
            de emergencia) y cargale su saldo, o hacé que lo tome del portfolio. El total las suma todas.
          </p>
        )}

        <div className="budget__groups">
          {summary.items.map(({ account, balance, value }) => {
            const inDollars = account.currency === 'USD'
            const own = inDollars ? dollars : formatARS
            const progress = goalProgress(account, balance)
            const landing = drag?.over === account.id ? (drag.after ? ' is-drop-after' : ' is-drop-before') : ''
            return (
              <article
                key={account.id}
                className={`budget-group account-card${sorting ? ' is-sortable' : ''}${
                  drag?.id === account.id ? ' is-dragging' : ''
                }${landing}`}
                // The card opens its movements; while they are being put in order, it is dragged.
                onClick={sorting ? undefined : () => setDetailId(account.id)}
                draggable={sorting}
                onDragStart={(event) => {
                  // Firefox only starts a drag that carries something.
                  event.dataTransfer.setData('text/plain', account.id)
                  event.dataTransfer.effectAllowed = 'move'
                  setDrag({ id: account.id, over: null, after: false })
                }}
                onDragOver={sorting ? dragOver(account) : undefined}
                onDrop={sorting ? drop(account) : undefined}
                onDragEnd={() => setDrag(null)}
              >
                <div className="budget-group__header">
                  {sorting && <GripHorizontal size={16} className="categories__grip" aria-hidden="true" />}
                  <CategoryIcon icon={account.icon ?? DEFAULT_ACCOUNT_ICON} color={account.color} />
                  <h4>
                    {sorting ? (
                      account.name
                    ) : (
                      // The card takes the click; this is the way in from the keyboard.
                      <button type="button" className="account-card__name" title="Ver movimientos">
                        {account.name}
                      </button>
                    )}
                  </h4>
                  {account.reserved && (
                    <span className="account-badge" title="Suma en el total, pero no en lo disponible">
                      <Lock size={11} /> Reservada
                    </span>
                  )}
                  {account.portfolio && (
                    <span
                      className="account-badge"
                      title={`Su saldo es lo que vale ahora esa parte del portfolio: ${PORTFOLIO_LINKS.find(
                        (link) => link.key === account.portfolio,
                      ).label.toLowerCase()}${
                        account.dollar
                          ? `, al dólar ${PORTFOLIO_DOLLARS.find((dollar) => dollar.key === account.dollar).label} de hoy`
                          : ''
                      }`}
                    >
                      <ChartSpline size={11} /> Portfolio
                    </span>
                  )}
                  {!sorting && (
                    <span className="order__actions" onClick={(event) => event.stopPropagation()}>
                      <button
                        type="button"
                        className="order__delete order__edit"
                        aria-label={`Editar ${account.name}`}
                        onClick={() => setModal({ account })}
                      >
                        <Pencil size={16} />
                      </button>
                      <ConfirmButton
                        className="order__delete"
                        ariaLabel={`Quitar ${account.name}`}
                        confirmLabel="¿Quitar?"
                        onConfirm={() => deleteAccount(account.id)}
                      >
                        <Trash2 size={16} />
                      </ConfirmButton>
                    </span>
                  )}
                </div>

                <p className="budget-group__amounts account-card__amounts">
                  {/* Without a balance: tied to the portfolio in pesos, and its dollar has no rate yet. */}
                  <strong title={balance === null ? 'Sin cotización de su dólar' : undefined}>
                    {balance === null ? '—' : inDollars ? dollars(balance) : formatARS(balance)}
                  </strong>
                  {/* What it counts as in the total, when that is in the other currency. */}
                  {account.currency !== currency && value !== null && (
                    <span className="muted" title={`Al dólar ${dollarName(dollarKind)} de hoy`}>
                      ≈ {money(value)}
                    </span>
                  )}
                </p>
                {progress && (
                  <>
                    <div
                      className="budget-group__bar account-card__goal"
                      role="img"
                      aria-label={`${Math.round(progress.share)}% del objetivo de ${account.name}`}
                    >
                      <span style={{ width: `${progress.share}%`, background: account.color }} />
                    </div>
                    <p className={`budget-group__left${progress.reached ? ' up' : ''}`}>
                      {progress.reached
                        ? `Objetivo alcanzado: ${own(progress.goal)}`
                        : `${Math.round(progress.share)}% de ${own(progress.goal)} · faltan ${own(progress.left)}`}
                    </p>
                  </>
                )}
              </article>
            )
          })}
        </div>
      </section>

      <AccountsHistory
        accounts={accounts}
        transfers={transfers}
        entries={entries}
        today={localDay()}
        currency={currency}
        rate={rate}
        rateName={dollarName(dollarKind)}
      />

      {transfers.length > 0 && (
        <section className="assets">
          <div className="assets__toolbar">
            <h3>Transferencias</h3>
          </div>
          <ul className="movements__list movements__day transfers">
            {sortTransfers(transfers).map((transfer) => {
              const from = accounts.find((account) => account.id === transfer.fromId)
              const to = accounts.find((account) => account.id === transfer.toId)
              const label = `${from?.name ?? '?'} a ${to?.name ?? '?'}`
              return (
                <li key={transfer.id} className="movements__item">
                  <div className="movements__main">
                    <span className="transfer__accounts">
                      <AccountName account={from} />
                      <ArrowRight size={14} className="muted" aria-label="a" />
                      <AccountName account={to} />
                    </span>
                    <span className="muted">{formatIsoDate(transfer.date)}</span>
                  </div>
                  <strong>
                    {moneyIn(from?.currency)(transfer.amount)}
                    {transfer.received !== undefined && ` → ${moneyIn(to?.currency)(transferReceived(transfer))}`}
                  </strong>
                  <div className="order__actions">
                    <button
                      type="button"
                      className="order__edit"
                      aria-label={`Editar la transferencia de ${label}`}
                      onClick={() => setTransferModal({ transfer })}
                    >
                      <Pencil size={14} />
                    </button>
                    <ConfirmButton
                      className="order__delete"
                      ariaLabel={`Borrar la transferencia de ${label}`}
                      confirmLabel="¿Borrar?"
                      onConfirm={() => deleteTransfer(transfer.id)}
                    >
                      <Trash2 size={14} />
                    </ConfirmButton>
                  </div>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {/* It hides while a form is open over it and comes back when the form closes. */}
      {detail && !transferModal && (
        <AccountDetail
          account={detail}
          accounts={accounts}
          transfers={transfers}
          entries={entries}
          value={detail.portfolio ? currentBalance(detail, transfers, entries, linked) : undefined}
          onClose={closeDetail}
          onTransfer={() => setTransferModal({ transfer: null, fromId: detail.id })}
          onEditTransfer={(transfer) => setTransferModal({ transfer })}
          onDeleteTransfer={deleteTransferOrThrow}
        />
      )}

      {backupOpen && (
        <BackupModal accounts={accounts} transfers={transfers} onRestore={restore} onClose={closeBackup} />
      )}
      {modal && (
        <AccountModal
          editing={modal.account}
          accounts={accounts}
          // What its movements add to the balance by hand, also for one tied to the portfolio.
          moved={
            modal.account
              ? currentBalance({ ...modal.account, portfolio: undefined }, transfers, entries) - modal.account.balance
              : 0
          }
          linked={linked}
          inUse={modal.account ? inUse(modal.account.id) : false}
          onSubmit={saveAccount}
          onClose={closeModal}
        />
      )}
      {transferModal && (
        <TransferModal
          editing={transferModal.transfer}
          fromId={transferModal.fromId}
          accounts={accounts}
          transfers={transfers}
          entries={entries}
          linked={linked}
          rate={rate}
          rateName={dollarName(dollarKind)}
          onSubmit={saveTransfer}
          onClose={closeTransferModal}
        />
      )}
    </div>
  )
}
