import { DEFAULT_ALPHABET } from "./morse";

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Generates a printable A4 Morse code reference sheet (letters, numbers,
 * punctuation, accented Latin) as a downloadable PDF. Uses dynamic import of
 * jspdf so the main bundle stays light until requested.
 */
export async function downloadMorseReferencePdf(): Promise<void> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const marginX = 48;
  let y = 56;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.text("Relay — Morse Code Reference", marginX, y);
  y += 24;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(90);
  doc.text(
    "Developed by Mohsen Jafari (mh3n.com) from Dahgan (dahgan.com) · Brand identity by Parsegan (parsegan.com)",
    marginX,
    y
  );
  y += 26;
  doc.setTextColor(20);

  const columns = 4;
  const colWidth = (595 - marginX * 2) / columns;
  const rowHeight = 22;
  let col = 0;
  let rowStartY = y;

  doc.setFontSize(11);
  DEFAULT_ALPHABET.forEach((symbol, i) => {
    const x = marginX + col * colWidth;
    doc.setFont("helvetica", "bold");
    doc.text(symbol.char, x, rowStartY);
    doc.setFont("courier", "normal");
    doc.text(symbol.code, x + 24, rowStartY);

    col++;
    if (col >= columns) {
      col = 0;
      rowStartY += rowHeight;
    }
    if (rowStartY > 780 && i < DEFAULT_ALPHABET.length - 1) {
      doc.addPage();
      rowStartY = 56;
    }
  });

  doc.save("morse-code-reference.pdf");
}
