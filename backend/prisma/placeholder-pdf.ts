/** One-page PDF, clearly marked as a dummy document. ASCII text only. */
export function placeholderPdf(label: string): Buffer {
  const escape = (text: string) => text.replace(/[\\()]/g, '\\$&');
  const line = (y: number, size: number, text: string) =>
    `BT /F1 ${size} Tf 60 ${y} Td (${escape(text)}) Tj ET`;
  const content = [
    line(760, 24, 'DOKUMEN DUMMY'),
    line(725, 14, label),
    line(700, 11, 'Data fiktif untuk demo SIJABFU. Bukan dokumen asli.'),
  ].join('\n');

  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets = objects.map((body, i) => {
    const offset = pdf.length;
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
    return offset;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  pdf += offsets.map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('');
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;

  return Buffer.from(pdf, 'latin1');
}
