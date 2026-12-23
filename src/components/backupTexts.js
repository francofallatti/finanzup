// How the texts name each kind of backup: BackupModal and the settings screen read them.

export const plural = (count, [one, many]) => `${count} ${count === 1 ? one : many}`

// "a, b y c"
export const listed = (parts) =>
  parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(', ')} y ${parts.at(-1)}`

const FEMININE = { fresh: ['nueva', 'nuevas'], different: ['distinta', 'distintas'] }
const MASCULINE = { fresh: ['nuevo', 'nuevos'], different: ['distinto', 'distintos'] }

// "2 nuevas, 1 distinta y 3 que no están en el backup", or null when nothing changes.
function describeChanges({ added, changed, removed }, { fresh, different }) {
  const parts = [
    added && plural(added, fresh),
    changed && plural(changed, different),
    removed && `${removed} que no ${removed === 1 ? 'está' : 'están'} en el backup`,
  ].filter(Boolean)
  return parts.length ? listed(parts) : null
}

// The lists each backup holds (`key` in the backup) and how the texts name them (`single`:
// it is not counted in what the backup holds: the one income of the budget, the parts of
// the target allocation). `lost` is
// the list whose items missing from the backup get a warning, `foreign` what is said when
// its file is chosen for another kind and `path` the screen it belongs to.
export const BACKUP_TEXTS = {
  portfolio: {
    title: 'Backup del portfolio',
    path: '/portfolio',
    lists: [
      { key: 'transactions', name: ['transacción', 'transacciones'], label: 'Transacciones', words: FEMININE },
      { key: 'assets', name: ['activo', 'activos'], label: 'Activos', words: MASCULINE },
      { key: 'targets', name: ['objetivo', 'objetivos'], label: 'Asignación objetivo', words: FEMININE, single: true },
    ],
    lost: 'transactions',
    holds: 'del catálogo: todo lo necesario para reconstruir el portfolio',
    replaces: 'las transacciones y el catálogo',
    foreign: 'Es un backup del portfolio: se restaura desde el backup del portfolio, en su pantalla o en Configuración.',
  },
  cards: {
    title: 'Backup de las tarjetas',
    path: '/credit-card',
    lists: [
      { key: 'cards', name: ['tarjeta', 'tarjetas'], label: 'Tarjetas', words: FEMININE },
      { key: 'expenses', name: ['gasto', 'gastos'], label: 'Gastos', words: MASCULINE },
      { key: 'recurring', name: ['gasto que se repite', 'gastos que se repiten'], label: 'Gastos que se repiten', words: MASCULINE, single: true },
      { key: 'spending', name: ['límite de gasto', 'límites de gasto'], label: 'Límite de gasto mensual', words: MASCULINE, single: true },
    ],
    lost: 'expenses',
    holds: 'todo lo necesario para reconstruir las tarjetas',
    replaces: 'las tarjetas y sus gastos',
    foreign: 'Es un backup de las tarjetas: se restaura desde el backup de las tarjetas, en su pantalla o en Configuración.',
  },
  categories: {
    title: 'Backup de las categorías',
    path: '/categories',
    lists: [
      { key: 'categories', name: ['categoría', 'categorías'], label: 'Categorías', words: FEMININE },
      { key: 'merchants', name: ['descripción de gasto', 'descripciones de gastos'], label: 'Descripciones de los gastos', words: FEMININE, single: true },
    ],
    lost: 'categories',
    holds: 'las de gastos y las de ingresos, y las descripciones de los gastos',
    replaces: 'las categorías y las descripciones de los gastos',
    foreign: 'Es un backup de las categorías: se restaura desde el backup de las categorías, en su pantalla o en Configuración.',
  },
  accounts: {
    title: 'Backup de las cuentas',
    path: '/accounts',
    lists: [
      { key: 'accounts', name: ['cuenta', 'cuentas'], label: 'Cuentas', words: FEMININE },
      { key: 'transfers', name: ['transferencia', 'transferencias'], label: 'Transferencias', words: FEMININE },
    ],
    lost: 'accounts',
    holds: 'todo lo necesario para reconstruir los saldos',
    replaces: 'las cuentas y sus transferencias',
    foreign: 'Es un backup de las cuentas: se restaura desde el backup de las cuentas, en su pantalla o en Configuración.',
  },
  movements: {
    title: 'Backup del gestor de gastos',
    path: '/',
    lists: [
      { key: 'movements', name: ['movimiento', 'movimientos'], label: 'Movimientos', words: MASCULINE },
      { key: 'repeating', name: ['movimiento que se repite', 'movimientos que se repiten'], label: 'Movimientos que se repiten', words: MASCULINE, single: true },
    ],
    lost: 'movements',
    holds: 'los gastos y los ingresos de todos los meses',
    replaces: 'los movimientos',
    foreign: 'Es un backup del gestor de gastos: se restaura desde el backup del gestor de gastos, en su pantalla o en Configuración.',
  },
  budget: {
    title: 'Backup del presupuesto',
    path: '/budget',
    lists: [
      { key: 'groups', name: ['parte', 'partes'], label: 'Partes', words: FEMININE },
      { key: 'budget', name: ['ingreso del mes', 'ingresos del mes'], label: 'Ingreso del mes', words: MASCULINE, single: true },
    ],
    lost: 'groups',
    holds: 'el ingreso del mes y cómo se reparte',
    replaces: 'el ingreso del mes y las partes del presupuesto',
    foreign: 'Es un backup del presupuesto: se restaura desde el backup del presupuesto, en su pantalla o en Configuración.',
  },
}

// "3 tarjetas y 12 gastos": what a backup (or a summary of one) holds.
export const backupCounts = (kind, source) =>
  listed(
    BACKUP_TEXTS[kind].lists
      .filter(({ single }) => !single)
      .map(({ key, name }) => plural(source[key].total ?? source[key].length, name)),
  )

// What restoring a backup of `kind` changes, list by list (`summary`, from `summarizeRestore`):
// `[{ label, text }]`, empty when it is the same as what there is.
export const backupChanges = (kind, summary) =>
  BACKUP_TEXTS[kind].lists
    .map(({ key, label, words }) => ({ label, text: describeChanges(summary[key], words) }))
    .filter(({ text }) => text)
