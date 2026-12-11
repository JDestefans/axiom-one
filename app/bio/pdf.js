export async function pdfLines(bytes) {
  const pdfjs = await import('pdfjs-dist');
  const worker = new Worker(new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url), { type: 'module' });
  const pdfWorker = new pdfjs.PDFWorker({ port: worker });
  const task = pdfjs.getDocument({ data: bytes, worker: pdfWorker, isEvalSupported: false, useSystemFonts: false });
  try {
    const pdf = await task.promise;
    const lines = [];
    for (let i = 1; i <= Math.min(pdf.numPages, 20); i++) {
      const page = await pdf.getPage(i);
      const text = await page.getTextContent();
      let line = [];
      let previousY;
      for (const item of text.items) {
        if (!('str' in item)) continue;
        const y = item.transform[5];
        if (line.length && Math.abs(y - previousY) > 2) { lines.push(line.join(' ')); line = []; }
        line.push(item.str);
        previousY = y;
        if (item.hasEOL) { lines.push(line.join(' ')); line = []; }
      }
      if (line.length) lines.push(line.join(' '));
    }
    return { lines, truncated: pdf.numPages > 20 };
  } finally {
    await task.destroy();
    pdfWorker.destroy();
    worker.terminate();
  }
}
