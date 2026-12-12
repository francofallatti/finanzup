import { useCallback, useState } from 'react'
import { Download, Upload } from 'lucide-react'
import AppMenu, { MenuButton, SCREEN_ICONS, useAppMenu } from './components/AppMenu.jsx'
import BackupModal from './components/BackupModal.jsx'
import FullBackupModal from './components/FullBackupModal.jsx'
import { BACKUP_TEXTS, backupCounts } from './components/backupTexts.js'
import { downloadBackup, downloadFullBackup, lastBackups } from './services/backupLog.js'
import { restoreBackup } from './services/dataStore.js'
import { SCREENS } from './screens.js'
import { BACKUP_KINDS, backupFingerprint } from './utils/backup.js'

// What `open` holds while the backup of the whole app is the one open.
const FULL = 'full'
import { formatDate } from './utils/format.js'

const screenLabel = (kind) => SCREENS.find((screen) => screen.path === BACKUP_TEXTS[kind].path).label

// When the last backup of a kind was downloaded, and whether the data changed since.
function backupStatus(current, last) {
  if (!last) return { text: 'Nunca se descargó', tone: '' }
  const day = formatDate(new Date(last.date))
  let fresh = false
  try {
    fresh = backupFingerprint(current) === last.fingerprint
  } catch {
    // Data the backup can't hold: downloading it says why.
  }
  return fresh
    ? { text: `Al día · descargado el ${day}`, tone: ' is-fresh' }
    : { text: `Cambió desde el último, del ${day}`, tone: ' is-stale' }
}

// The settings screen (/settings). For now, the backups: the one file of the whole app, and
// the one of every screen in a list: what each holds, when its last one was downloaded, and
// its export and restore. `initial` holds
// the data of each kind of backup, by kind (`loadSettingsData`).
export default function SettingsApp({ initial }) {
  const [data, setData] = useState(initial)
  // When the last backup of each kind was downloaded in this browser.
  const [last, setLast] = useState(lastBackups)
  // The kind whose backup is open, to restore it.
  const [open, setOpen] = useState(null)
  const [error, setError] = useState('')
  const menu = useAppMenu()
  // The modal downloads too: what it left is read again when it closes.
  const close = useCallback(() => {
    setOpen(null)
    setLast(lastBackups())
  }, [])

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

  // The categories' backup warns about what a restore leaves without a category.
  const categorized = [...data.cards.expenses, ...data.movements.movements]

  return (
    <div className="app">
      <AppMenu menu={menu} current="/settings" />
      <header className="header">
        <div className="header__aside">
          <MenuButton menu={menu} />
        </div>
        <div className="header__total">
          <span className="label">Configuración</span>
        </div>
      </header>

      <section className="settings">
        <div className="categories__group">
          <div className="assets__toolbar">
            <h3>Backups</h3>
            <div className="assets__actions">
              <button type="button" className="add-button add-button--small" onClick={() => download(FULL)}>
                <Download size={14} /> Descargar todo
              </button>
              <button type="button" className="ghost-button settings__restore-all" onClick={() => setOpen(FULL)}>
                <Upload size={14} /> Restaurar todo
              </button>
            </div>
          </div>
          <p className="modal__hint">
            &quot;Descargar todo&quot; baja un solo CSV con toda la app, para guardar fuera de esta compu (por ejemplo en
            Drive); abajo, el de cada pantalla por separado. La fecha del último se recuerda en este navegador.
          </p>
          {error && <p className="modal__error">{error}</p>}

          <ul className="categories__list">
            {BACKUP_KINDS.map((kind) => {
              const Icon = SCREEN_ICONS[BACKUP_TEXTS[kind].path]
              const label = screenLabel(kind)
              const status = backupStatus(data[kind], last[kind])
              return (
                <li key={kind} className="categories__item settings__row">
                  <Icon size={20} className="settings__icon" aria-hidden="true" />
                  <div className="settings__main">
                    <strong>{label}</strong>
                    <span className="muted">{backupCounts(kind, data[kind])}</span>
                    <span className={`settings__status muted${status.tone}`}>{status.text}</span>
                  </div>
                  <div className="settings__actions">
                    <button
                      type="button"
                      className="ghost-button"
                      aria-label={`Descargar el backup de ${label}`}
                      onClick={() => download(kind)}
                    >
                      <Download size={14} /> Descargar
                    </button>
                    <button
                      type="button"
                      className="ghost-button"
                      aria-label={`Restaurar el backup de ${label}`}
                      onClick={() => setOpen(kind)}
                    >
                      <Upload size={14} /> Restaurar
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        </div>
      </section>

      {open === FULL && <FullBackupModal current={data} onRestore={restore} onClose={close} />}

      {open && open !== FULL && (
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
