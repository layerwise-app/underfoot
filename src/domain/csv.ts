/** CSV that opens safely in a spreadsheet: a cell that would start a formula
 * gets a leading apostrophe, so it stays text. */
export function csvCell(value: unknown): string {
  let text = value == null ? '' : String(value);
  if (/^[\s]*[=+\-@\t\r|%]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) || text !== text.trim()
    ? `"${text.replace(/"/g, '""')}"`
    : text;
}

export function toCsv(rows: Array<Record<string, unknown>>): string {
  const head = Object.keys(rows[0] ?? {});
  return (
    '\uFEFF' +
    [head, ...rows.map((row) => head.map((key) => row[key]))]
      .map((cells) => cells.map(csvCell).join(','))
      .join('\r\n') +
    '\r\n'
  );
}
