import html2canvas from "html2canvas";
import jsPDF from "jspdf";

const PAGE_WIDTH = 210; // A4 in mm
const PAGE_HEIGHT = 297;

/** Salva un elemento della pagina come PDF A4, su più pagine se serve. */
export async function exportElementPdf(element: HTMLElement, filename: string) {
  const canvas = await html2canvas(element, {
    scale: 2,
    useCORS: true,
    backgroundColor: getComputedStyle(document.body).backgroundColor || "#ffffff",
    logging: false,
  });
  const image = canvas.toDataURL("image/png");
  const height = (canvas.height * PAGE_WIDTH) / canvas.width;
  const pdf = new jsPDF("p", "mm", "a4");
  for (let offset = 0; offset < height; offset += PAGE_HEIGHT) {
    if (offset > 0) pdf.addPage();
    pdf.addImage(image, "PNG", 0, -offset, PAGE_WIDTH, height);
  }
  pdf.save(filename);
}
