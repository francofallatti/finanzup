import { useCallback, useEffect, useState } from 'react'
import { ChartSpline, Download, Eraser, KeyRound, RefreshCw, Upload } from 'lucide-react'
import AppMenu, { MenuButton, SCREEN_ICONS, STATUS_COLORS, STATUS_LABELS, useAppMenu } from './components/AppMenu.jsx'
import BackupModal from './components/BackupModal.jsx'
import FinnhubKeyModal from './components/FinnhubKeyModal.jsx'
import FullBackupModal from './components/FullBackupModal.jsx'
import ResetModal from './components/ResetModal.jsx'
import { BACKUP_TEXTS, backupCounts } from './components/backupTexts.js'
import { downloadBackup, downloadFullBackup, lastBackups } from './services/backupLog.js'
import { CONNECTION_CHECKS, runConnectionChecks } from './services/connectionChecks.js'
import { resetData, restoreBackup, saveSettings } from './services/dataStore.js'
import { getFinnhubKey, isFinnhubKeyAccepted, setFinnhubKey } from './services/finnhubQuotes.js'
import { APP_NAME, SCREENS } from './screens.js'
import { BACKUP_KINDS, backupFingerprint } from './utils/backup.js'
import { formatDate } from './utils/format.js'

// What `open` holds while the backup of the whole app, the form of the key or the one to
// start over is the one open.
const FULL = 'full'
const KEY = 'key'
const RESET = 'reset'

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
  const [error, setError] = useState('')
  const [finnhubKey, setKey] = useState(getFinnhubKey)
  // What each service answered, by its id; the ones still missing are being asked.
  const [results, setResults] = useState({})
  const menu = useAppMenu()
  // The modal downloads too: what it left is read again when it closes.
  const close = useCallback(() => {
    setOpen(null)
    setLast(lastBackups())
  }, [])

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

  const restore = async (backup) => {
    await restoreBackup(backup)
    setData((prev) => ({ ...prev, ...(backup.full ?? { [open]: backup }) }))
  }

  // Starts over the screens of `kinds`: they are left as the server says a new app has them.
  const reset = async (kinds) => {
    const { full } = await resetData(kinds)
    setData((prev) => ({ ...prev, ...full }))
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
  const overall = fullStatus(Object.values(statuses))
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
            <h3>Datos</h3>
          </div>
          <ul className="settings__list">
            <li className="settings__row">
              <Eraser size={20} className="settings__icon" aria-hidden="true" />
              <div className="settings__main">
                <strong>Empezar de cero</strong>
                <span className="muted">
                  Vacía una pantalla o toda la app. Lo que había queda guardado en la carpeta backups/.
                </span>
              </div>
              <div className="settings__actions">
                <button type="button" className="ghost-button" onClick={() => setOpen(RESET)}>
                  <Eraser size={14} /> Elegir qué vaciar
                </button>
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
      {open === FULL && <FullBackupModal current={data} onRestore={restore} onClose={close} />}
      {open === KEY && <FinnhubKeyModal currentKey={finnhubKey} onSave={saveKey} onClose={close} />}

      {open && open !== FULL && open !== KEY && open !== RESET && (
        <BackupModal
          {...data[open]}
          expenses={open === 'categories' ? categorized : data[open].expenses}
          onRestore={restore}
          onClose={close}
        />
      )}
    </div>
  )
}
