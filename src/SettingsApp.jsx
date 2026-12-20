import { useCallback, useEffect, useState } from 'react'
import { ChartSpline, ChevronDown, ChevronRight, CreditCard, DollarSign, Download, Eraser, ExternalLink, FileSpreadsheet, FolderSync, History, FlaskConical, KeyRound, Pencil, Plus, RefreshCw, Shapes, Store, Trash2, Upload } from 'lucide-react'
import AppMenu, { MenuButton, SCREEN_ICONS, STATUS_COLORS, STATUS_LABELS, useAppMenu } from './components/AppMenu.jsx'
import AutoBackupModal from './components/AutoBackupModal.jsx'
import BackupModal from './components/BackupModal.jsx'
import ConfirmButton from './components/ConfirmButton.jsx'
import MerchantModal from './components/merchants/MerchantModal.jsx'
import MerchantTrialModal from './components/merchants/MerchantTrialModal.jsx'
import ExternalImportModal from './components/ExternalImportModal.jsx'
import FinnhubKeyModal from './components/FinnhubKeyModal.jsx'
import FullBackupModal from './components/FullBackupModal.jsx'
import CopiesModal from './components/CopiesModal.jsx'
import ResetModal from './components/ResetModal.jsx'
import { BACKUP_TEXTS, backupCounts } from './components/backupTexts.js'
import { downloadBackup, downloadFullBackup, lastBackups } from './services/backupLog.js'
import { CONNECTION_CHECKS, runConnectionChecks } from './services/connectionChecks.js'
import { deleteCopies, deleteItems, loadAutoBackup, loadCopies, saveAutoBackup, loadSettingsData, resetData, restoreBackup, restoreCopy, restoreStarterCategories, saveItem, saveSettings, updateItem } from './services/dataStore.js'
import { LATEST_RELEASE_URL, fetchLatestVersion } from './services/releases.js'
import { getFinnhubKey, isFinnhubKeyAccepted, setFinnhubKey } from './services/finnhubQuotes.js'
import { APP_NAME, SCREENS } from './screens.js'
import { BACKUP_KINDS, backupFingerprint } from './utils/backup.js'
import { DEFAULT_TOTAL_DOLLAR, TOTAL_DOLLARS, TOTAL_DOLLAR_KEY, totalDollar } from './utils/accounts.js'
import { CARD_DOLLAR_KEY, DOLLAR_NAMES, dollarKind } from './utils/cards.js'
import { missingStarters } from './utils/categories.js'
import { readPreference, savePreference } from './services/preferences.js'
import { formatDate, formatDateTime } from './utils/format.js'
import { compareVersions } from './utils/version.js'
import { STARTER_CATEGORIES } from '../server/starterCategories.js'
import { listed } from './components/backupTexts.js'

// What `open` holds while the backup of the whole app, the form of the key or the one to
// start over is the one open.
const FULL = 'full'
const KEY = 'key'
const RESET = 'reset'
const COPIES = 'copies'
const AUTO = 'auto'
const MERCHANT = 'merchant'
const TRIAL = 'trial'
const IMPORT = 'import'

const screenLabel = (kind) => SCREENS.find((screen) => screen.path === BACKUP_TEXTS[kind].path).label

// When the last backup of a kind was downloaded, and whether the data changed since:
// `state` is 'never', 'fresh' or 'stale'.
function backupStatus(current, last) {
  if (!last) return { state: 'never', text: 'Nunca se descargó' }
  const day = formatDate(new Date(last.date))
  let fresh = false
  try {
    fresh = backupFingerprint(current) === last.fingerprint
  } catch {
    // Data the backup can't hold: downloading it says why.
  }
  return fresh
    ? { state: 'fresh', text: `Al día · descargado el ${day}` }
    : { state: 'stale', text: `Cambió desde el último, del ${day}` }
}

// The one of the whole app is as up to date as the screen that is least.
function fullStatus(statuses) {
  if (statuses.every(({ state }) => state === 'fresh')) return { state: 'fresh', text: 'Al día · todas las pantallas tienen su último backup' }
  if (statuses.every(({ state }) => state === 'never')) return { state: 'never', text: 'Nunca se descargó' }
  return { state: 'stale', text: 'Hay cambios que no están en ningún backup' }
}

// How the automatic backup stands (`auto`: what the server says; undefined while asking,
// null when it didn't answer).
function autoStatus(auto) {
  if (auto === undefined) return { state: 'never', text: 'Consultando…' }
  if (auto === null) return { state: 'stale', text: 'No se pudo consultar' }
  if (!auto.on) return { state: 'never', text: 'Apagado' }
  if (auto.error) return { state: 'stale', text: auto.error }
  if (auto.pending) return { state: 'never', text: 'Guarda los últimos cambios en unos segundos' }
  if (!auto.lastAt) return { state: 'never', text: 'Todavía no guardó ninguno' }
  const when = formatDateTime(new Date(auto.lastAt))
  return auto.upToDate ? { state: 'fresh', text: `Al día · el último, del ${when}` } : { state: 'stale', text: `El último es del ${when}` }
}

// How this copy of the app (`version`, null in the dev server) stands against the last
// release published (`latest`: undefined while asking, null when GitHub didn't answer).
function versionStatus(version, latest) {
  if (latest === undefined) return { state: 'never', text: 'Buscando la última versión publicada…' }
  if (latest === null) return { state: 'never', text: 'No se pudo consultar la última versión publicada' }
  if (!version) return { state: 'never', text: `Última publicada: ${latest}` }
  return compareVersions(version, latest) < 0
    ? { state: 'stale', text: `Hay una más nueva: ${latest}`, newer: true }
    : { state: 'fresh', text: 'Es la última publicada' }
}

// A row of the list of backups: what it is, how up to date, and its two buttons.
function BackupRow({ icon, name, holds, status, onDownload, onRestore }) {
  const Icon = icon
  return (
    <li className="settings__row">
      <Icon size={20} className="settings__icon" aria-hidden="true" />
      <div className="settings__main">
        <strong>{name}</strong>
        <span className="muted">{holds}</span>
        <span className={`settings__status muted is-${status.state}`}>{status.text}</span>
      </div>
      <div className="settings__actions">
        <button type="button" className="ghost-button" aria-label={`Descargar el backup de ${name}`} onClick={onDownload}>
          <Download size={14} /> Descargar
        </button>
        <button type="button" className="ghost-button" aria-label={`Restaurar el backup de ${name}`} onClick={onRestore}>
          <Upload size={14} /> Restaurar
        </button>
      </div>
    </li>
  )
}

// The settings screen (/settings), laid out as lists on the page. The backups: the one file
// of the whole app and the one of every screen, with what each holds, when its last one was
// downloaded, and its export and restore. And the connections: every service the app talks
// to, asked on entering whether it answers, with the Finnhub key. `initial` holds the data
// of each kind of backup, by kind (`loadSettingsData`).
export default function SettingsApp({ initial }) {
  const [data, setData] = useState(initial)
  // When the last backup of each kind was downloaded in this browser.
  const [last, setLast] = useState(lastBackups)
  // What is open: the kind whose backup is being restored, FULL, KEY or RESET.
  const [open, setOpen] = useState(null)
  // The dollar the total of the accounts is added up at: read by that screen, per browser.
  const [accountsDollar, setAccountsDollar] = useState(() =>
    totalDollar(readPreference(TOTAL_DOLLAR_KEY, DEFAULT_TOTAL_DOLLAR)),
  )
  const changeAccountsDollar = (next) => {
    setAccountsDollar(next)
    savePreference(TOTAL_DOLLAR_KEY, next)
  }
  // The dollar a new card starts with: read by the form of a card, per browser.
  const [cardDollar, setCardDollar] = useState(() =>
    dollarKind({ dollar: readPreference(CARD_DOLLAR_KEY, 'card') }),
  )
  const changeCardDollar = (next) => {
    setCardDollar(next)
    savePreference(CARD_DOLLAR_KEY, next)
  }
  const [error, setError] = useState('')
  const [finnhubKey, setKey] = useState(getFinnhubKey)
  // What each service answered, by its id; the ones still missing are being asked.
  const [results, setResults] = useState({})
  // The last release published: undefined while asking, null when GitHub didn't answer.
  const [latest, setLatest] = useState(undefined)
  const [restoring, setRestoring] = useState(false)
  // The name of a shop being edited (null for a new one), and whether their list is unfolded.
  const [editingMerchant, setEditingMerchant] = useState(null)
  const [merchantsOpen, setMerchantsOpen] = useState(false)
  const menu = useAppMenu()
  useEffect(() => {
    fetchLatestVersion().then(setLatest, () => setLatest(null))
  }, [])
  // The automatic backup, asked on entering and after anything that may have changed the data.
  const [auto, setAuto] = useState(undefined)
  const loadAuto = useCallback(() => {
    loadAutoBackup().then(setAuto, () => setAuto(null))
  }, [])
  useEffect(loadAuto, [loadAuto])
  // While it waits to write the last changes, it is asked again once they should be there.
  useEffect(() => {
    if (!auto?.pending) return undefined
    const timer = setTimeout(loadAuto, 16000)
    return () => clearTimeout(timer)
  }, [auto, loadAuto])
  const saveAuto = async (config) => {
    setAuto(await saveAutoBackup(config))
    setOpen(null)
  }

  // The modal downloads too: what it left is read again when it closes.
  const close = useCallback(() => {
    setOpen(null)
    setLast(lastBackups())
    loadAuto()
  }, [loadAuto])

  const checkConnections = useCallback(() => {
    setResults({})
    runConnectionChecks(finnhubKey, (id, result) => setResults((prev) => ({ ...prev, [id]: result })))
  }, [finnhubKey])
  // On entering, and again when the key changes.
  useEffect(checkConnections, [checkConnections])

  // `kind` is one of them, or FULL for the one file with them all.
  const download = (kind) => {
    try {
      if (kind === FULL) downloadFullBackup(data)
      else downloadBackup(data[kind])
      setError('')
    } catch (downloadError) {
      setError(downloadError.message)
    }
    setLast(lastBackups())
  }

  // Reads the data again after a restore: the server may have filed under "Otros" what the
  // backup left without its category, so what it wrote is not always what was sent.
  const refresh = async () => {
    const fresh = await loadSettingsData()
    setData((prev) => ({ ...prev, ...fresh }))
  }

  const restore = async (backup) => {
    await restoreBackup(backup)
    await refresh()
  }

  // Starts over the screens of `kinds`: they are left as the server says a new app has them.
  const reset = async (kinds) => {
    const { full } = await resetData(kinds)
    setData((prev) => ({ ...prev, ...full }))
  }

  // Loads what was imported from another app: it is saved as a restore of the screens it
  // touches (categories, accounts and movements), so it is checked whole and what there was
  // is copied to backups/ first.
  const importExternal = async ({ full }) => {
    await restoreBackup({ full }, 'import')
    await refresh()
  }

  // Goes back to a copy kept before a restore, an import or a reset: the screens are left
  // with what the server says the copy had.
  const returnToCopy = async (id) => {
    await restoreCopy(id)
    await refresh()
  }

  // Brings back the starter categories that were deleted, after the ones there are.
  const restoreStarters = async () => {
    setRestoring(true)
    try {
      const { categories } = await restoreStarterCategories()
      setData((prev) => ({ ...prev, categories: { ...prev.categories, categories } }))
      setError('')
    } catch (restoreError) {
      setError(restoreError.message)
    }
    setRestoring(false)
  }

  const setMerchants = (change) =>
    setData((prev) => ({ ...prev, categories: { ...prev.categories, merchants: change(prev.categories.merchants) } }))
  const openMerchant = (merchant) => {
    setEditingMerchant(merchant)
    setOpen(MERCHANT)
  }
  // Adds the name of a shop, or changes the one being edited.
  const saveMerchant = async (merchant) => {
    if (editingMerchant) {
      await updateItem('/api/merchants', merchant.id, { name: merchant.name, patterns: merchant.patterns })
      setMerchants((list) => list.map((item) => (item.id === merchant.id ? merchant : item)))
    } else {
      await saveItem('/api/merchants', merchant)
      setMerchants((list) => [...list, merchant])
    }
    // What was just saved is left in sight.
    setMerchantsOpen(true)
    setOpen(null)
  }
  const removeMerchant = async (id) => {
    try {
      await deleteItems('/api/merchants', [id])
      setMerchants((list) => list.filter((item) => item.id !== id))
      setError('')
    } catch (removeError) {
      setError(removeError.message)
    }
  }

  // '' removes it. Throws with the reason when it can't be saved.
  const saveKey = async (key) => {
    if (key && !(await isFinnhubKeyAccepted(key))) {
      throw new Error('Finnhub no acepta esa key. Revisá que esté completa.')
    }
    await saveSettings({ finnhubKey: key })
    setFinnhubKey(key)
    setKey(key)
    setOpen(null)
  }

  // The categories' backup warns about what a restore leaves without a category.
  const categorized = [...data.cards.expenses, ...data.movements.movements]
  const statuses = Object.fromEntries(BACKUP_KINDS.map((kind) => [kind, backupStatus(data[kind], last[kind])]))
  // An automatic backup with the data as they are now counts as having the whole app saved.
  const overall = auto?.upToDate
    ? { state: 'fresh', text: `Al día · backup automático del ${formatDateTime(new Date(auto.lastAt))}` }
    : fullStatus(Object.values(statuses))
  const missing = missingStarters(data.categories.categories, STARTER_CATEGORIES)
  const release = versionStatus(data.version, latest)
  const { merchants } = data.categories
  const connections = CONNECTION_CHECKS.map(({ id, name, source, use }) => ({
    id,
    name,
    source,
    use,
    ...(results[id] ?? { status: 'connecting', label: 'Probando…' }),
  }))

  return (
    <div className="app">
      <AppMenu menu={menu} current="/settings" connections={connections} />
      <header className="header">
        <div className="header__aside">
          <MenuButton menu={menu} connections={connections} />
        </div>
        <div className="header__total">
          <span className="label">Configuración</span>
        </div>
      </header>

      <div className="settings">
        <section className="settings__section">
          <div className="assets__toolbar">
            <h3>Backups</h3>
          </div>
          <p className="modal__hint">
            Para guardar fuera de esta compu (por ejemplo en Drive). La fecha del último se recuerda en este navegador.
          </p>
          {error && <p className="modal__error">{error}</p>}

          <ul className="settings__list">
            <li className="settings__row">
              <FolderSync size={20} className="settings__icon" aria-hidden="true" />
              <div className="settings__main">
                <strong>Backup automático</strong>
                <span className="muted">
                  {auto?.on
                    ? `En ${auto.dir} · guarda los últimos ${auto.keep}`
                    : 'El de toda la app, solo, en una carpeta que se sincroniza con la nube (Drive, OneDrive, Dropbox)'}
                </span>
                <span className={`settings__status muted is-${autoStatus(auto).state}`}>{autoStatus(auto).text}</span>
              </div>
              <div className="settings__actions">
                <button type="button" className="ghost-button" disabled={!auto} onClick={() => setOpen(AUTO)}>
                  {auto?.on ? (
                    <>
                      <Pencil size={14} /> Cambiar
                    </>
                  ) : (
                    <>
                      <FolderSync size={14} /> Activar
                    </>
                  )}
                </button>
              </div>
            </li>
            <BackupRow
              icon={ChartSpline}
              name={`Completo · ${APP_NAME}`}
              holds="Toda la app en un solo archivo"
              status={overall}
              onDownload={() => download(FULL)}
              onRestore={() => setOpen(FULL)}
            />
            {BACKUP_KINDS.map((kind) => (
              <BackupRow
                key={kind}
                icon={SCREEN_ICONS[BACKUP_TEXTS[kind].path]}
                name={screenLabel(kind)}
                holds={backupCounts(kind, data[kind])}
                status={statuses[kind]}
                onDownload={() => download(kind)}
                onRestore={() => setOpen(kind)}
              />
            ))}
          </ul>
        </section>

        <section className="settings__section">
          <div className="assets__toolbar">
            <h3>Conexiones</h3>
            <div className="assets__actions">
              <button type="button" className="ghost-button settings__small" onClick={checkConnections}>
                <RefreshCw size={14} /> Probar de nuevo
              </button>
            </div>
          </div>
          <p className="modal__hint">Los servicios de los que la app saca cotizaciones, y si responden ahora.</p>

          <ul className="settings__list">
            {connections.map(({ id, name, source, use, status, label, detail, hint }) => (
              <li key={id} className="settings__row" title={hint}>
                <span className="connection__dot settings__dot" style={{ background: STATUS_COLORS[status] }} />
                <div className="settings__main">
                  <strong>
                    {name} <span className="muted">· {source}</span>
                  </strong>
                  <span className="muted">{use}</span>
                  <span className="settings__status muted">
                    {label ?? STATUS_LABELS[status]}
                    {detail && ` · ${detail}`}
                  </span>
                </div>
                {id === 'finnhub' && (
                  <div className="settings__actions">
                    <button type="button" className="ghost-button" onClick={() => setOpen(KEY)}>
                      <KeyRound size={14} /> {finnhubKey ? 'Cambiar o quitar la key' : 'Cargar key'}
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>

        <section className="settings__section">
          <div className="assets__toolbar">
            <h3>Monedas y dólar</h3>
          </div>
          <ul className="settings__list">
            <li className="settings__row">
              <DollarSign size={20} className="settings__icon" aria-hidden="true" />
              <div className="settings__main">
                <strong>Dólar del total de las cuentas</strong>
                <span className="muted">
                  A cuál se suman los pesos y los dólares en la pantalla de cuentas. Se recuerda en este navegador.
                </span>
              </div>
              <div className="settings__actions">
                <select
                  className="settings__select"
                  aria-label="Dólar del total de las cuentas"
                  value={accountsDollar}
                  onChange={(event) => changeAccountsDollar(event.target.value)}
                >
                  {TOTAL_DOLLARS.map(({ key, label }) => (
                    <option key={key} value={key}>
                      Dólar {label}
                    </option>
                  ))}
                </select>
              </div>
            </li>
            <li className="settings__row">
              <CreditCard size={20} className="settings__icon" aria-hidden="true" />
              <div className="settings__main">
                <strong>Dólar de una tarjeta nueva</strong>
                <span className="muted">
                  Con cuál arranca «Gastos en dólares» al agregar una tarjeta: tarjeta si los pagás en pesos, oficial
                  si los pagás con tus dólares. Las que ya están no cambian. Se recuerda en este navegador.
                </span>
              </div>
              <div className="settings__actions">
                <select
                  className="settings__select"
                  aria-label="Dólar de una tarjeta nueva"
                  value={cardDollar}
                  onChange={(event) => changeCardDollar(event.target.value)}
                >
                  {Object.entries(DOLLAR_NAMES).map(([key, label]) => (
                    <option key={key} value={key}>
                      Dólar {label}
                    </option>
                  ))}
                </select>
              </div>
            </li>
          </ul>
        </section>

        <section className="settings__section">
          <div className="assets__toolbar">
            <h3>Tarjetas de crédito</h3>
          </div>

          <ul className="settings__list">
            <li className="settings__row">
              <CreditCard size={20} className="settings__icon" aria-hidden="true" />
              <div className="settings__main">
                <strong>Gestionar descripción</strong>
                <span className="muted">
                  El resumen nombra el mismo consumo de varias formas («UBR PENDING», «UBER TRIP»). Editar con qué
                  descripción se guarda cada uno.
                </span>
                {merchants.length > 0 && (
                  <button
                    type="button"
                    className="categories__toggle settings__fold"
                    aria-expanded={merchantsOpen}
                    onClick={() => setMerchantsOpen((shown) => !shown)}
                  >
                    {merchantsOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                    {merchants.length === 1 ? '1 descripción' : `${merchants.length} descripciones`}
                  </button>
                )}
              </div>
              <div className="settings__actions">
                <button type="button" className="ghost-button" disabled={!merchants.length} onClick={() => setOpen(TRIAL)}>
                  <FlaskConical size={14} /> Probar
                </button>
                <button type="button" className="ghost-button" onClick={() => openMerchant(null)}>
                  <Plus size={14} /> Agregar
                </button>
              </div>
            </li>
            {merchantsOpen &&
              merchants.map((merchant) => (
                <li key={merchant.id} className="settings__row settings__row--sub">
                  <Store size={18} className="settings__icon" aria-hidden="true" />
                  <div className="settings__main">
                    <strong>{merchant.name}</strong>
                    <span className="muted">{merchant.patterns.join(' · ')}</span>
                  </div>
                  <div className="settings__actions">
                    <button
                      type="button"
                      className="icon-button"
                      aria-label={`Editar ${merchant.name}`}
                      onClick={() => openMerchant(merchant)}
                    >
                      <Pencil size={16} />
                    </button>
                    <ConfirmButton
                      className="order__delete"
                      ariaLabel={`Quitar ${merchant.name}`}
                      confirmLabel="¿Quitar?"
                      onConfirm={() => removeMerchant(merchant.id)}
                    >
                      <Trash2 size={16} />
                    </ConfirmButton>
                  </div>
                </li>
              ))}
          </ul>
        </section>

        <section className="settings__section">
          <div className="assets__toolbar">
            <h3>Datos</h3>
          </div>
          <ul className="settings__list">
            <li className="settings__row">
              <Eraser size={20} className="settings__icon" aria-hidden="true" />
              <div className="settings__main">
                <strong>Empezar de cero</strong>
                <span className="muted">
                  Vacía una pantalla o toda la app. Lo que había queda guardado en «Copias anteriores».
                </span>
              </div>
              <div className="settings__actions">
                <button type="button" className="ghost-button" onClick={() => setOpen(RESET)}>
                  <Eraser size={14} /> Elegir qué vaciar
                </button>
              </div>
            </li>
            <li className="settings__row">
              <History size={20} className="settings__icon" aria-hidden="true" />
              <div className="settings__main">
                <strong>Copias anteriores</strong>
                <span className="muted">
                  Cómo estaban los datos antes de cada restauración, importación o vaciado, para volver a ese momento.
                </span>
              </div>
              <div className="settings__actions">
                <button type="button" className="ghost-button" onClick={() => setOpen(COPIES)}>
                  <History size={14} /> Ver las copias
                </button>
              </div>
            </li>
            <li className="settings__row">
              <FileSpreadsheet size={20} className="settings__icon" aria-hidden="true" />
              <div className="settings__main">
                <strong>Importar de otra app</strong>
                <span className="muted">
                  Trae los gastos, los ingresos y las transferencias del .xlsx que exporta «Gestor de gastos:
                  Ingresos», eligiendo a qué categoría y a qué cuenta va cada cosa.
                </span>
              </div>
              <div className="settings__actions">
                <button type="button" className="ghost-button" onClick={() => setOpen(IMPORT)}>
                  <Upload size={14} /> Importar
                </button>
              </div>
            </li>
            <li className="settings__row">
              <Shapes size={20} className="settings__icon" aria-hidden="true" />
              <div className="settings__main">
                <strong>Categorías de arranque</strong>
                <span className="muted">Las {STARTER_CATEGORIES.length} que trae una app nueva. Las que tenés no se tocan.</span>
                <span className={`settings__status muted is-${missing.length ? 'stale' : 'fresh'}`}>
                  {missing.length
                    ? `${missing.length === 1 ? 'Falta' : 'Faltan'} ${listed(missing.map((category) => category.name))}`
                    : 'Están todas'}
                </span>
              </div>
              {missing.length > 0 && (
                <div className="settings__actions">
                  <button type="button" className="ghost-button" disabled={restoring} onClick={restoreStarters}>
                    <RefreshCw size={14} /> {missing.length === 1 ? 'Volver a crearla' : 'Volver a crearlas'}
                  </button>
                </div>
              )}
            </li>
          </ul>
        </section>

        <section className="settings__section">
          <div className="assets__toolbar">
            <h3>Acerca de</h3>
          </div>
          <ul className="settings__list">
            <li className="settings__row">
              <ChartSpline size={20} className="settings__icon" aria-hidden="true" />
              <div className="settings__main">
                <strong>
                  {APP_NAME} <span className="muted">· {data.version ?? 'copia de desarrollo'}</span>
                </strong>
                <span className={`settings__status muted is-${release.state}`}>{release.text}</span>
              </div>
              <div className="settings__actions">
                <a className="ghost-button" href={LATEST_RELEASE_URL} target="_blank" rel="noreferrer">
                  <ExternalLink size={14} /> {release.newer ? 'Descargar la nueva' : 'Ver la última'}
                </a>
              </div>
            </li>
          </ul>
        </section>
      </div>

      {open === RESET && (
        <ResetModal
          current={data}
          backedUp={overall.state === 'fresh'}
          onDownload={() => download(FULL)}
          onReset={reset}
          onClose={close}
        />
      )}
      {open === AUTO && auto && <AutoBackupModal state={auto} onSave={saveAuto} onClose={close} />}
      {open === COPIES && <CopiesModal load={loadCopies} onRestore={returnToCopy} onDelete={deleteCopies} onClose={close} />}
      {open === FULL && <FullBackupModal current={data} onRestore={restore} onClose={close} />}
      {open === MERCHANT && (
        <MerchantModal editing={editingMerchant} merchants={merchants} onSubmit={saveMerchant} onClose={close} />
      )}
      {open === IMPORT && (
        <ExternalImportModal
          current={{
            ...data.categories,
            ...data.accounts,
            ...data.movements,
            cards: data.cards.cards,
            cardExpenses: data.cards.expenses,
          }}
          onImport={importExternal}
          onClose={close}
        />
      )}
      {open === TRIAL && <MerchantTrialModal merchants={merchants} onClose={close} />}
      {open === KEY && <FinnhubKeyModal currentKey={finnhubKey} onSave={saveKey} onClose={close} />}

      {BACKUP_KINDS.includes(open) && (
        <BackupModal
          {...data[open]}
          expenses={open === 'categories' ? categorized : data[open].expenses}
          existingCategories={data.categories.categories}
          onRestore={restore}
          onClose={close}
        />
      )}
    </div>
  )
}
