/**
 * Saving a note as a PDF on the web. The desktop app writes the file itself. A page can open the
 * browser's print window, where "Save as PDF" is one of the choices.
 */

/** The page's own copy of a font: the server's content policy blocks the ones inside the document. */
function fontFace(family) {
  for (const sheet of document.styleSheets) {
    for (const rule of sheet.cssRules) {
      if (!(rule instanceof CSSFontFaceRule)) continue;
      const file = rule.style.getPropertyValue('src').match(/url\(["']?([^"')]+-latin-wght-[^"')]+)/)?.[1];
      if (file && rule.style.getPropertyValue('font-family').includes(`${family} Variable`)) {
        return new URL(file, sheet.href ?? location.href).href;
      }
    }
  }
  return null;
}

export function webDocument(html) {
  return html
    .replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, '')
    .replace(/@font-face\s*{[^}]*font-family: '([^']+)'[^}]*}/g, (_all, family) => {
      const file = fontFace(family);
      return file ? `@font-face { font-family: '${family}'; src: url(${file}) format('woff2'); font-weight: 100 900; }` : '';
    });
}

export async function printNote(html, filename) {
  document.querySelector('iframe[data-print]')?.remove();
  const frame = document.createElement('iframe');
  frame.dataset.print = '';
  frame.title = 'Note to print';
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
  document.body.append(frame);
  const page = frame.contentDocument;
  page.open();
  page.write(webDocument(html));
  page.close();
  await Promise.all([...page.fonts].map((font) => font.load().catch(() => {})));
  await Promise.all([...page.images].map((image) => image.decode().catch(() => {})));
  // Chrome suggests the top page's title as the name of the file.
  const title = document.title;
  document.title = filename.replace(/\.pdf$/i, '');
  frame.contentWindow.addEventListener('afterprint', () => { document.title = title; }, { once: true });
  frame.contentWindow.focus();
  frame.contentWindow.print();
}

/** A text file the browser downloads. */
export function download(filename, text, type = 'text/markdown') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  Object.assign(document.createElement('a'), { href: url, download: filename }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
