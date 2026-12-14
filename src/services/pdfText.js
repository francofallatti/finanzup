// The text of a PDF as it is placed on each page: what utils/statementImport.js reads a
// statement from. The library that opens it is loaded only when a file is chosen, so the
// screen doesn't carry it.
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

// `[[{ text, x, right, y }]]`: one list per page, each text with where it starts, where it
// ends and how far down the page it is. Throws when the file is not a PDF it can open.
export async function readPdfText(file) {
  const pdfjs = await import('pdfjs-dist')
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) })
  let pdf
  try {
    pdf = await task.promise
  } catch (error) {
    throw new Error(
      error?.name === 'PasswordException' ? 'El PDF tiene contraseña: guardalo sin contraseña y probá de nuevo.' : 'No se pudo abrir el archivo: no es un PDF.',
      { cause: error },
    )
  }

  const pages = []
  try {
    for (let number = 1; number <= pdf.numPages; number += 1) {
      const page = await pdf.getPage(number)
      const { height } = page.getViewport({ scale: 1 })
      const { items } = await page.getTextContent()
      pages.push(
        items.map((item) => ({
          text: item.str,
          x: item.transform[4],
          right: item.transform[4] + item.width,
          // The PDF counts from the bottom of the page.
          y: height - item.transform[5],
        })),
      )
    }
  } finally {
    // Frees the worker's copy of the file.
    task.destroy()
  }
  return pages
}
