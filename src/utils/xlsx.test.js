import { Buffer } from 'node:buffer'
import { deflateRawSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { readXlsx } from './xlsx.js'

// A zip with `files` (`{ name: text }`), deflated or stored, as a Uint8Array.
function zip(files, { stored = false } = {}) {
  const locals = []
  const central = []
  let offset = 0
  for (const [name, text] of Object.entries(files)) {
    const nameBytes = Buffer.from(name)
    const data = stored ? Buffer.from(text) : deflateRawSync(Buffer.from(text))
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(stored ? 0 : 8, 8)
    local.writeUInt32LE(data.length, 18)
    local.writeUInt16LE(nameBytes.length, 26)
    const entry = Buffer.alloc(46)
    entry.writeUInt32LE(0x02014b50, 0)
    entry.writeUInt16LE(stored ? 0 : 8, 10)
    entry.writeUInt32LE(data.length, 20)
    entry.writeUInt16LE(nameBytes.length, 28)
    entry.writeUInt32LE(offset, 42)
    locals.push(local, nameBytes, data)
    central.push(entry, nameBytes)
    offset += 30 + nameBytes.length + data.length
  }
  const directory = Buffer.concat(central)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(Object.keys(files).length, 10)
  end.writeUInt32LE(directory.length, 12)
  end.writeUInt32LE(offset, 16)
  return new Uint8Array(Buffer.concat([...locals, directory, end]))
}

const BOOK = {
  'xl/workbook.xml':
    '<workbook><sheets><sheet name="Gastos &amp; m&#225;s" sheetId="1" r:id="rId1"/><sheet name="Vacía" sheetId="2" r:id="rId2"/></sheets></workbook>',
  'xl/_rels/workbook.xml.rels':
    '<Relationships><Relationship Id="rId1" Type="x" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="x" Target="/xl/worksheets/sheet2.xml"/></Relationships>',
  'xl/sharedStrings.xml':
    '<sst><si><t>Fecha</t></si><si><r><t>Caf&#233; </t></r><r><t xml:space="preserve">&lt;doble&gt;</t></r></si><si><t/></si></sst>',
  'xl/worksheets/sheet1.xml':
    '<worksheet><sheetData>' +
    '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="inlineStr"><is><t>Monto</t></is></c></row>' +
    '<row r="2"><c r="A2" s="2"><v>46368.0</v></c><c r="B2" t="s"><v>1</v></c><c r="C2"><v>2443.5</v></c><c r="D2" s="1"/><c r="E2" t="s"><v>2</v></c></row>' +
    '</sheetData></worksheet>',
  'xl/worksheets/sheet2.xml': '<worksheet><sheetData/></worksheet>',
}

describe('readXlsx', () => {
  it('reads the values of every sheet, in the order of the file', async () => {
    expect(await readXlsx(zip(BOOK))).toEqual([
      {
        name: 'Gastos & más',
        rows: [
          ['Fecha', '', 'Monto'],
          [46368, 'Café <doble>', 2443.5, '', ''],
        ],
      },
      { name: 'Vacía', rows: [] },
    ])
  })

  it('reads files kept without compressing', async () => {
    const [sheet] = await readXlsx(zip(BOOK, { stored: true }))
    expect(sheet.rows[1][1]).toBe('Café <doble>')
  })

  it('rejects what is not an .xlsx', async () => {
    await expect(readXlsx(new TextEncoder().encode('fecha;monto\n01/02/2026;10'))).rejects.toThrow('no es un .xlsx')
    await expect(readXlsx(zip({ 'notas.txt': 'hola' }))).rejects.toThrow('no es un .xlsx')
  })
})
