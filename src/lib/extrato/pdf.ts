/**
 * Extrai o texto de um PDF no navegador (pdf.js carregado sob demanda).
 * Cada item de texto vira um pedaço separado por espaço; quebras de linha do PDF viram "\n".
 */
export async function extrairTextoPdf(bytes: ArrayBuffer): Promise<string> {
  const pdfjs = await import('pdfjs-dist');
  if (!pdfjs.GlobalWorkerOptions.workerSrc) {
    pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();
  }
  const doc = await pdfjs.getDocument({ data: new Uint8Array(bytes) }).promise;
  try {
    const paginas: string[] = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const pagina = await doc.getPage(n);
      const conteudo = await pagina.getTextContent();
      let texto = '';
      for (const item of conteudo.items) {
        if (!('str' in item)) continue;
        texto += item.str + (item.hasEOL ? '\n' : ' ');
      }
      paginas.push(texto);
    }
    return paginas.join('\n');
  } finally {
    await doc.destroy();
  }
}
