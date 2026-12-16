// Reads the sheets of an .xlsx file without a library: the file is a zip of XML, the browser
// (and Node) inflate it on their own (`DecompressionStream`) and the XML of a sheet is plain
// enough to read with patterns. Only what an import needs: the values, not the styles.

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }

const decode = (text) =>
  text.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (whole, name) => {
    if (name[0] !== '#') return ENTITIES[name] ?? whole
    return String.fromCodePoint(name[1].toLowerCase() === 'x' ? parseInt(name.slice(2), 16) : Number(name.slice(1)))
  })

const attribute = (tag, name) => new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(tag)?.[1]

// The text of a string of the file: its runs one after the other, without the phonetic ones.
const stringOf = (xml) =>
  [...xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((match) => decode(match[1])).join('')

async function inflate(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

// The files of a zip, by name: each one a function that resolves to its text.
function unzip(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let end = bytes.length - 22
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end -= 1
  if (end < 0) throw new Error('El archivo no es un .xlsx')

  const files = new Map()
  let at = view.getUint32(end + 16, true)
  for (let index = 0; index < view.getUint16(end + 10, true); index += 1) {
    const method = view.getUint16(at + 10, true)
    const size = view.getUint32(at + 20, true)
    const nameLength = view.getUint16(at + 28, true)
    const local = view.getUint32(at + 42, true)
    const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength))
    files.set(name, async () => {
      const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true)
      const data = bytes.subarray(start, start + size)
      return new TextDecoder().decode(method === 0 ? data : await inflate(data))
    })
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true)
  }
  return files
}

// "BC" → 54: the place of a column, from 0.
const columnIndex = (letters) => [...letters].reduce((sum, letter) => sum * 26 + letter.charCodeAt(0) - 64, 0) - 1

function cellValue(tag, body, strings) {
  const type = attribute(tag, 't')
  if (type === 'inlineStr') return stringOf(body)
  const raw = /<v\b[^>]*>([\s\S]*?)<\/v>/.exec(body)?.[1]
  if (raw === undefined) return ''
  if (type === 's') return strings[Number(raw)] ?? ''
  if (type === 'str' || type === 'e') return decode(raw)
  if (type === 'b') return raw === '1'
  return Number(raw)
}

// The rows of a sheet: each one a list with the value of every column, '' where there is none.
function sheetRows(xml, strings) {
  return [...xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)].map(([, body]) => {
    const row = []
    for (const [, tag, inner = ''] of body.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const column = columnIndex(/^[A-Z]+/.exec(attribute(tag, 'r') ?? '')?.[0] ?? '')
      if (column < 0) continue
      while (row.length < column) row.push('')
      row[column] = cellValue(tag, inner, strings)
    }
    return row
  })
}

// The sheets of an .xlsx given as its bytes (a Uint8Array), in the order of the file:
// `[{ name, rows }]`. A text is a string, a number a number (a date is the number Excel keeps:
// the days since 30/12/1899) and an empty cell is ''. Throws when it isn't an .xlsx.
export async function readXlsx(bytes) {
  const files = unzip(bytes)
  const text = async (name) => (files.has(name) ? files.get(name)() : null)
  const workbook = await text('xl/workbook.xml')
  const links = await text('xl/_rels/workbook.xml.rels')
  if (!workbook || !links) throw new Error('El archivo no es un .xlsx')

  const targets = new Map(
    [...links.matchAll(/<Relationship\b([^>]*?)\/?>/g)].map(([, tag]) => [attribute(tag, 'Id'), attribute(tag, 'Target')]),
  )
  const shared = (await text('xl/sharedStrings.xml')) ?? ''
  const strings = [...shared.matchAll(/<si\b[^>]*?(?:\/>|>([\s\S]*?)<\/si>)/g)].map(([, body = '']) => stringOf(body))

  const sheets = []
  for (const [, tag] of workbook.matchAll(/<sheet\b([^>]*?)\/?>/g)) {
    const target = targets.get(attribute(tag, 'r:id')) ?? ''
    const xml = await text(target.startsWith('/') ? target.slice(1) : `xl/${target}`)
    if (xml) sheets.push({ name: decode(attribute(tag, 'name') ?? ''), rows: sheetRows(xml, strings) })
  }
  return sheets
}
