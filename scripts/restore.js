// npm run restore -- <backup.csv>
// Restores a backup without the app: the way back when a broken JSON keeps it from opening.
import fs from 'node:fs'
import { parseAnyBackupCsv } from '../src/utils/backup.js'
import { describeBackup, restoreData } from './restoreData.js'

const [file] = process.argv.slice(2)
if (!file) {
  console.error('Uso: npm run restore -- <backup.csv>')
  process.exit(1)
}

try {
  const backup = parseAnyBackupCsv(fs.readFileSync(file, 'utf8'))
  const keptIn = restoreData(backup)
  console.log(`Restaurado: ${describeBackup(backup)}.`)
  console.log(`Los archivos anteriores quedaron en ${keptIn}`)
} catch (error) {
  console.error(error.code === 'ENOENT' ? `No existe el archivo ${file}` : error.message)
  process.exit(1)
}
