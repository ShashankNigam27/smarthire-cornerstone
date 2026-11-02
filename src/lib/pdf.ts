// The PDF libraries are loaded only when someone exports, so they stay out of the main bundle.
export interface PdfReport {
  filename: string
  title: string
  subtitle: string
  note?: string
  header: string[]
  rows: (string | number)[][]
}

// jsPDF's built-in fonts only cover Latin-1, so anything else is replaced rather than printed as garbage.
const safe = (v: string | number) => String(v).replace(/[^\x20-\x7e -ÿ]/g, '?')

export async function downloadPdf(report: PdfReport) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')])
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' })
  const margin = 40

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(18)
  doc.setTextColor(31, 41, 55)
  doc.text(safe(report.title), margin, 48)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10)
  doc.setTextColor(75, 85, 99)
  doc.text(safe(report.subtitle), margin, 66)

  autoTable(doc, {
    startY: 82,
    head: [report.header.map(safe)],
    body: report.rows.map((r) => r.map(safe)),
    margin: { left: margin, right: margin, bottom: 40 },
    styles: { font: 'helvetica', fontSize: 9, cellPadding: 5, textColor: [31, 41, 55], lineColor: [229, 231, 235], lineWidth: 0.5 },
    headStyles: { fillColor: [31, 41, 55], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [249, 250, 251] },
    didDrawPage: () => {
      const page = doc.getNumberOfPages()
      doc.setFontSize(8)
      doc.setTextColor(107, 114, 128)
      doc.text(safe(report.note ?? 'Scores are a decision aid. The recruiter makes the final call.'), margin, doc.internal.pageSize.getHeight() - 20)
      doc.text(`Page ${page}`, doc.internal.pageSize.getWidth() - margin, doc.internal.pageSize.getHeight() - 20, { align: 'right' })
    },
  })

  doc.save(report.filename)
}
