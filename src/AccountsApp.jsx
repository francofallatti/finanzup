import { useCallback, useMemo, useState } from 'react'
import { GripHorizontal, Lock, Pencil, Plus, Trash2 } from 'lucide-react'
import AppMenu, { MenuButton, useAppMenu } from './components/AppMenu.jsx'
import BackupModal from './components/BackupModal.jsx'
import ConfirmButton from './components/ConfirmButton.jsx'
import CurrencyToggle from './components/CurrencyToggle.jsx'
import AccountModal from './components/accounts/AccountModal.jsx'
import CategoryIcon from './components/categories/CategoryIcon.jsx'
import { useDollarRates } from './hooks/useMoney.js'
import { deleteItems, reorderItems, restoreBackup, saveItem, updateItem } from './services/dataStore.js'
import { DEFAULT_ACCOUNT_ICON, accountsSummary, moveAccount } from './utils/accounts.js'
import { formatARS, formatPesosAndDollars, formatUSD } from './utils/format.js'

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

// The accounts screen (/accounts): where the money is, account by account, and the total of
// them all in pesos or in dollars ("USD | ARS", as in the portfolio), at the official
// dollar. It keeps its own document (accounts.json).
export default function AccountsApp({ initial }) {
  const [accounts, setAccounts] = useState(initial.accounts)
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
  const rate = rates?.official ?? null
  const summary = useMemo(() => accountsSummary(accounts, rate, currency), [accounts, rate, currency])
  const money = moneyIn(currency)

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
      await updateItem('/api/accounts', id, { ...fields, reserved: fields.reserved ?? null })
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

  // Replaces every account with the ones in a backup.
  const restore = async (backup) => {
    await restoreBackup(backup)
    setAccounts(backup.accounts)
  }

  const connections = [
    {
      name: 'Dólar de hoy',
      source: 'dolarapi',
      ...(accounts.length > 0
        ? { status: failed ? 'error' : rates ? 'live' : 'connecting' }
        : { status: 'idle', label: 'En pausa', hint: 'Se pide cuando hay alguna cuenta' }),
    },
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
            kind="official"
            name="oficial"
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
              {failed || rates ? 'Sin cotización del dólar oficial: no se puede sumar todo junto' : 'Cargando el dólar…'}
            </span>
          )}
        </div>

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
            <div>
              <dt>En pesos</dt>
              <dd>{formatARS(summary.pesos)}</dd>
            </div>
            <div>
              <dt>En dólares</dt>
              <dd>{dollars(summary.usd)}</dd>
            </div>
          </dl>
        </div>
      </header>

      {error && <p className="modal__error">{error}</p>}

      <section className="budget">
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
            <button type="button" className="add-button" onClick={() => setModal({ account: null })}>
              <Plus size={16} /> Agregar cuenta
            </button>
          </div>
        </div>

        {accounts.length === 0 && (
          <p className="categories__empty">
            Creá una cuenta por cada lugar donde tenés plata (el banco, los dólares, las inversiones, la cripto, un fondo
            de emergencia) y cargale su saldo. El total las suma todas en dólares.
          </p>
        )}

        <div className="budget__groups">
          {summary.items.map(({ account, value, share }) => {
            const inDollars = account.currency === 'USD'
            const landing = drag?.over === account.id ? (drag.after ? ' is-drop-after' : ' is-drop-before') : ''
            return (
              <article
                key={account.id}
                className={`budget-group account-card${sorting ? ' is-sortable' : ''}${
                  drag?.id === account.id ? ' is-dragging' : ''
                }${landing}`}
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
                  <h4>{account.name}</h4>
                  {account.reserved && (
                    <span className="account-badge" title="Suma en el total, pero no en lo disponible">
                      <Lock size={11} /> Reservada
                    </span>
                  )}
                  {!sorting && (
                    <>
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
                    </>
                  )}
                </div>

                <p className="budget-group__amounts">
                  <strong>{inDollars ? dollars(account.balance) : formatARS(account.balance)}</strong>
                </p>
                {/* What it counts as in the total, when that is in the other currency. */}
                {account.currency !== currency && value !== null && (
                  <p className="budget-group__left">{money(value)} al dólar oficial</p>
                )}
                {share !== null && (
                  <>
                    <div className="budget-group__bar">
                      <span style={{ width: `${share}%`, background: account.color }} />
                    </div>
                    <p className="budget-group__left">{share.toFixed(1)}% del total</p>
                  </>
                )}
              </article>
            )
          })}
        </div>
      </section>

      {backupOpen && <BackupModal accounts={accounts} onRestore={restore} onClose={closeBackup} />}
      {modal && <AccountModal editing={modal.account} accounts={accounts} onSubmit={saveAccount} onClose={closeModal} />}
    </div>
  )
}
