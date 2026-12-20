import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { autoFiles, createAutoBackup, prepareFolder, suggestedFolders } from './autoBackup.js'
import { parseFullBackupCsv } from '../src/utils/backup.js'

let root
let dataDir
let dir
const card = { id: 'c1', name: 'Visa', limit: 500000, color: '#60a5fa' }
const write = (name, content) => fs.writeFileSync(path.join(dataDir, name), JSON.stringify(content))

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'auto-'))
  dataDir = path.join(root, 'data')
  dir = path.join(root, 'drive')
  fs.mkdirSync(dataDir)
  fs.mkdirSync(dir)
  write('cards.json', [card])
  write('card-expenses.json', [])
})

afterEach(() => fs.rmSync(root, { recursive: true, force: true }))

// A clock that moves one second each time it is read, so each file has its own name.
const ticking = () => {
  let time = new Date(2026, 11, 20, 14, 30, 0).getTime()
  return () => new Date((time += 1000))
}

describe('createAutoBackup', () => {
  it('writes the backup of the whole app to the folder, only when the data changed', () => {
    const backup = createAutoBackup({ dataDir, readConfig: () => ({ dir, keep: 10 }), now: ticking() })
    const first = backup.run()
    expect(first).toBe('finanzup-backup-2026-12-20T14-30-01.csv')
    const { full } = parseFullBackupCsv(fs.readFileSync(path.join(dir, first), 'utf8'))
    expect(full.cards.cards).toEqual([card])

    // The same data: nothing new.
    expect(backup.run()).toBe(first)
    expect(autoFiles(dir)).toEqual([first])

    write('cards.json', [card, { ...card, id: 'c2', name: 'Master' }])
    expect(backup.run()).not.toBe(first)
    expect(autoFiles(dir)).toHaveLength(2)
    expect(backup.status()).toMatchObject({ lastFile: autoFiles(dir)[0], error: '', upToDate: true })
    write('card-expenses.json', [{ id: 'e1', cardId: 'c1', date: '2026-12-01', description: 'Kiosco', amount: 100, installments: 1 }])
    expect(backup.status().upToDate).toBe(false)
  })

  it('keeps the newest ones, and leaves alone a backup downloaded by hand', () => {
    fs.writeFileSync(path.join(dir, 'finanzup-backup-2026-12-01.csv'), 'a mano')
    const backup = createAutoBackup({ dataDir, readConfig: () => ({ dir, keep: 2 }), now: ticking() })
    for (let n = 2; n <= 5; n += 1) {
      write('cards.json', Array.from({ length: n }, (_, index) => ({ ...card, id: `c${index}` })))
      backup.run()
    }
    expect(autoFiles(dir)).toEqual(['finanzup-backup-2026-12-20T14-30-04.csv', 'finanzup-backup-2026-12-20T14-30-03.csv'])
    expect(fs.existsSync(path.join(dir, 'finanzup-backup-2026-12-01.csv'))).toBe(true)
  })

  it('does not write it again after a restart when nothing changed', () => {
    const now = ticking()
    createAutoBackup({ dataDir, readConfig: () => ({ dir, keep: 10 }), now }).run()
    createAutoBackup({ dataDir, readConfig: () => ({ dir, keep: 10 }), now }).run()
    expect(autoFiles(dir)).toHaveLength(1)
  })

  it('writes it a while after the last save', async () => {
    const backup = createAutoBackup({ dataDir, readConfig: () => ({ dir, keep: 10 }), delay: 20 })
    backup.schedule()
    backup.schedule()
    expect(autoFiles(dir)).toEqual([])
    await new Promise((resolve) => setTimeout(resolve, 60))
    expect(autoFiles(dir)).toHaveLength(1)
  })

  it('does nothing while it is off, and says why it could not write', () => {
    const off = createAutoBackup({ dataDir, readConfig: () => null })
    expect(off.run()).toBeNull()
    const gone = path.join(root, 'gone')
    const broken = createAutoBackup({ dataDir, readConfig: () => ({ dir: gone, keep: 10 }) })
    expect(broken.run()).toBeNull()
    expect(broken.status().error).toMatch(/No se encuentra la carpeta/)
  })
})

describe('prepareFolder', () => {
  it('creates the last folder of the path, and refuses one it cannot use', () => {
    expect(prepareFolder(path.join(dir, 'FinanzUp'))).toBe(path.join(dir, 'FinanzUp'))
    expect(fs.existsSync(path.join(dir, 'FinanzUp'))).toBe(true)
    expect(() => prepareFolder(path.join(root, 'no', 'existe'))).toThrow(/No existe la carpeta/)
    expect(() => prepareFolder('relativa')).toThrow(/ruta completa/)
    expect(() => prepareFolder(path.join(dataDir, 'cards.json'))).toThrow(/no es una carpeta/)
  })
})

describe('suggestedFolders', () => {
  it('offers a FinanzUp folder inside the ones that sync to the cloud that are there', () => {
    const home = path.join(root, 'home')
    const there = new Set([path.join(home, 'Dropbox'), path.join(home, 'OneDrive')])
    const found = suggestedFolders({ env: { OneDrive: path.join(home, 'OneDrive') }, home, exists: (dir) => there.has(dir) })
    expect(found).toEqual([
      { name: 'OneDrive', dir: path.join(home, 'OneDrive', 'FinanzUp') },
      { name: 'Dropbox', dir: path.join(home, 'Dropbox', 'FinanzUp') },
    ])
  })
})
