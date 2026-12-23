import html2canvas from "html2canvas";
import jsPDF from "jspdf";
import { addHeader } from "@/lib/coachExportPdf";
import type { PdfBrand } from "@/lib/brand";

const PAGE_WIDTH = 210; // A4 in mm
const PAGE_HEIGHT = 297;
const HEADER = 28;

/** Salva un elemento della pagina come PDF A4, su più pagine se serve. Con un marchio, in cima c'è la sua fascia. */
export async function exportElementPdf(element: HTMLElement, filename: string, header?: { title: string; subtitle: string; brand: PdfBrand | null }) {
  const canvas = await html2canvas(element, {
    scale: 2,
    useCORS: true,
    backgroundColor: getComputedStyle(document.body).backgroundColor || "#ffffff",
    logging: false,
  });
  const image = canvas.toDataURL("image/png");
  const height = (canvas.height * PAGE_WIDTH) / canvas.width;
  const pdf = new jsPDF("p", "mm", "a4");
  const top = header?.brand ? HEADER : 0;
  for (let offset = 0; offset < height; offset += PAGE_HEIGHT - top) {
    if (offset > 0) pdf.addPage();
    // La fascia si disegna dopo: copre la parte di immagine già stampata nella pagina prima.
    pdf.addImage(image, "PNG", 0, top - offset, PAGE_WIDTH, height);
    if (header?.brand) addHeader(pdf, header.title, header.subtitle, header.brand);
  }
  pdf.save(filename);
}
