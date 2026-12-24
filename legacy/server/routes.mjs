import { routeFromRows } from '../../src/domain/track.js';

// The CLI decodes Google's TCX. This parser consumes its fixed-column stream
// in memory; no coordinates are logged or sent to a map service.
export function parseTrackCsv(text) {
  const rows = []; let row = [], cell = '', quoted = false;
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (char === '"') {
      if (quoted && text[index + 1] === '"') { cell += '"'; index++; }
      else quoted = !quoted;
    } else if (char === ',' && !quoted) { row.push(cell); cell = ''; }
    else if (char === '\n' && !quoted) { row.push(cell.replace(/\r$/, '')); if (row.some(Boolean)) rows.push(row); row = []; cell = ''; }
    else cell += char;
  }
  if (quoted) throw new Error('Incomplete track stream');
  if (row.length || cell) { row.push(cell.replace(/\r$/, '')); if (row.some(Boolean)) rows.push(row); }
  const header = rows.shift()?.map(value => value.replace(/^\uFEFF/, '')) ?? [];
  if (!['time', 'latitude_deg', 'longitude_deg'].every(key => header.includes(key))) throw new Error('Invalid track columns');
  return routeFromRows(rows.map(cells => {
    const row = Object.fromEntries(header.map((key, index) => [key, cells[index]]));
    return { ...row, group: `${row.activity}/${row.lap}` };
  }));
}
