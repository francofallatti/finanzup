// Writes a JSON document so that a crash can't leave it half written: the text goes to a
// file next to it (`<file>.tmp`) and is then swapped in, which the file system does in one
// step. With `backup`, what the file had goes to `<file>.bak` first: the way back from a
// write that left it wrong.
import fs from 'node:fs'

export function writeJson(file, value, { backup = false } = {}) {
  // Turned into text before anything is touched: a value that can't be leaves the file alone.
  const text = JSON.stringify(value, null, 2) + '\n'
  if (backup && fs.existsSync(file)) fs.copyFileSync(file, `${file}.bak`)
  fs.writeFileSync(`${file}.tmp`, text)
  fs.renameSync(`${file}.tmp`, file)
}
