import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { writeJson } from './jsonFile.js'

let dir
let file
const read = (name) => fs.readFileSync(name, 'utf8')

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'json-file-'))
  file = path.join(dir, 'items.json')
})
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }))

describe('writeJson', () => {
  it('writes the document and leaves nothing else behind', () => {
    writeJson(file, [{ id: 'a' }])
    expect(read(file)).toBe('[\n  {\n    "id": "a"\n  }\n]\n')
    writeJson(file, [])
    expect(read(file)).toBe('[]\n')
    expect(fs.readdirSync(dir)).toEqual(['items.json'])
  })

  it('keeps what the file had, when asked to: only the last one', () => {
    writeJson(file, [1], { backup: true })
    expect(fs.readdirSync(dir)).toEqual(['items.json'])
    writeJson(file, [1, 2], { backup: true })
    expect(read(`${file}.bak`)).toBe('[\n  1\n]\n')
    writeJson(file, [1, 2, 3], { backup: true })
    expect(read(`${file}.bak`)).toBe('[\n  1,\n  2\n]\n')
    expect(fs.readdirSync(dir).sort()).toEqual(['items.json', 'items.json.bak'])
  })

  it('keeps a broken file as it was, too', () => {
    fs.writeFileSync(file, '[{ "id": ')
    writeJson(file, [], { backup: true })
    expect(read(`${file}.bak`)).toBe('[{ "id": ')
  })

  it('leaves the file alone when the value can not be written', () => {
    writeJson(file, [1])
    const loop = {}
    loop.self = loop
    expect(() => writeJson(file, loop, { backup: true })).toThrow()
    expect(read(file)).toBe('[\n  1\n]\n')
    expect(fs.readdirSync(dir)).toEqual(['items.json'])
  })
})
