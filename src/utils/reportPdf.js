export async function downloadReportPdf({ filename, title, subtitle, headers, rows }) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ])
  const document = new jsPDF({ orientation: 'landscape' })
  document.setFontSize(18)
  document.text(title, 14, 18)
  document.setFontSize(10)
  document.setTextColor(90)
  document.text(subtitle, 14, 25)
  autoTable(document, {
    head: [headers],
    body: rows,
    startY: 32,
    styles: { fontSize: 9, cellPadding: 2.5 },
    headStyles: { fillColor: [22, 48, 89] },
    alternateRowStyles: { fillColor: [244, 247, 251] },
    margin: { left: 14, right: 14 },
  })
  document.save(filename)
}
