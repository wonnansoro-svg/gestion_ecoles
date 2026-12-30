import type jsPDF from 'jspdf';

/** Opens the print dialog on a PDF without leaving the page. */
export function printPdf(doc: jsPDF) {
  const url = URL.createObjectURL(doc.output('blob'));
  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  frame.src = url;
  frame.onload = () => {
    try {
      frame.contentWindow!.focus();
      frame.contentWindow!.print();
    } catch {
      window.open(url, '_blank');
    }
  };
  document.body.appendChild(frame);
  // The dialog keeps reading the document: clean up long after.
  setTimeout(() => {
    frame.remove();
    URL.revokeObjectURL(url);
  }, 10 * 60_000);
}
