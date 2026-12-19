// Importers for the two common crossword file formats: Across Lite .puz (binary)
// and .ipuz (JSON). Both return an unprepared puzzle in the model's shape.

function readStrings(bytes, start, count, decode) {
  const out = [];
  let i = start;
  for (let k = 0; k < count; k++) {
    let j = i;
    while (j < bytes.length && bytes[j] !== 0) j++;
    out.push(decode(bytes.subarray(i, j)));
    i = j + 1;
  }
  return { strings: out, end: i };
}

/** Parse an Across Lite .puz file (ArrayBuffer or Uint8Array). */
export function parsePuz(buffer) {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const magic = new TextDecoder('latin1').decode(bytes.subarray(0x02, 0x0e));
  if (magic !== 'ACROSS&DOWN\0') throw new Error('Not a .puz file');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const version = new TextDecoder('latin1').decode(bytes.subarray(0x18, 0x1b));
  const width = bytes[0x2c];
  const height = bytes[0x2d];
  const numClues = view.getUint16(0x2e, true);
  const scrambled = view.getUint16(0x32, true);
  if (scrambled) throw new Error('This puzzle is scrambled (locked) and can’t be opened');
  const size = width * height;
  const solution = bytes.subarray(0x34, 0x34 + size);
  const utf8 = parseFloat(version) >= 2;
  const decoder = new TextDecoder(utf8 ? 'utf-8' : 'windows-1252');
  const decode = (b) => decoder.decode(b);
  const { strings, end } = readStrings(bytes, 0x34 + 2 * size, 3 + numClues + 1, decode);
  const [title, author, copyright] = strings;
  const clueList = strings.slice(3, 3 + numClues);
  const notes = strings[3 + numClues] || '';

  const cells = [];
  for (let i = 0; i < size; i++) {
    const ch = String.fromCharCode(solution[i]);
    cells.push({ solution: ch === '.' ? null : ch.toUpperCase() });
  }

  // Extra sections: GRBS + RTBL (rebus answers), GEXT (circled squares).
  let i = end;
  const sections = {};
  while (i + 8 <= bytes.length) {
    const name = new TextDecoder('latin1').decode(bytes.subarray(i, i + 4));
    const len = view.getUint16(i + 4, true);
    sections[name] = bytes.subarray(i + 8, i + 8 + len);
    i += 8 + len + 1;
  }
  if (sections.GRBS && sections.RTBL) {
    const table = {};
    for (const part of new TextDecoder('latin1').decode(sections.RTBL).split(';')) {
      const m = part.trim().match(/^(\d+):(.+)$/);
      if (m) table[Number(m[1])] = m[2].toUpperCase();
    }
    sections.GRBS.forEach((v, k) => {
      if (v && table[v - 1] && cells[k].solution) cells[k].solution = table[v - 1];
    });
  }
  if (sections.GEXT) sections.GEXT.forEach((v, k) => v & 0x80 && cells[k] && (cells[k].circle = true));

  // Clues are stored in cell order; at each numbered cell, across comes before down.
  const clues = { across: {}, down: {} };
  const open = (r, c) => r >= 0 && c >= 0 && r < height && c < width && cells[r * width + c].solution != null;
  let n = 0;
  let k = 0;
  for (let r = 0; r < height; r++) {
    for (let c = 0; c < width; c++) {
      if (!open(r, c)) continue;
      const a = !open(r, c - 1) && open(r, c + 1);
      const d = !open(r - 1, c) && open(r + 1, c);
      if (!a && !d) continue;
      n++;
      if (a) clues.across[n] = clueList[k++] ?? '';
      if (d) clues.down[n] = clueList[k++] ?? '';
    }
  }
  return { title: title || 'Untitled', author, copyright, notes, width, height, cells, clues };
}

function ipuzText(v) {
  if (v == null) return '';
  if (typeof v === 'string') return v;
  if (Array.isArray(v)) return ipuzText(v[1]);
  return v.clue ?? v.text ?? '';
}

function ipuzNumber(v) {
  if (Array.isArray(v)) return Number(v[0]);
  if (typeof v === 'object' && v) return Number(v.number);
  return NaN;
}

/** Parse an .ipuz puzzle (string or object). */
export function parseIpuz(input) {
  const j = typeof input === 'string' ? JSON.parse(input) : input;
  const kinds = [].concat(j.kind || []);
  if (!kinds.some((k) => String(k).includes('crossword'))) throw new Error('Not an ipuz crossword');
  const width = j.dimensions.width;
  const height = j.dimensions.height;
  const block = j.block ?? '#';
  const cells = [];
  for (let r = 0; r < height; r++) {
    for (let c = 0; c < width; c++) {
      const sol = j.solution?.[r]?.[c];
      const cell = j.puzzle?.[r]?.[c];
      const raw = typeof sol === 'object' && sol ? sol.value : sol;
      const isBlk = raw === block || raw === null || cell === block || (typeof cell === 'object' && cell?.cell === block);
      const style = typeof cell === 'object' && cell ? cell.style : null;
      cells.push({ solution: isBlk ? null : String(raw).toUpperCase(), circle: style?.shapebg === 'circle' || undefined });
    }
  }
  const clues = { across: {}, down: {} };
  for (const [key, list] of Object.entries(j.clues || {})) {
    const dir = key.toLowerCase().startsWith('across') ? 'across' : key.toLowerCase().startsWith('down') ? 'down' : null;
    if (!dir) continue;
    for (const v of list) {
      const num = ipuzNumber(v);
      if (Number.isFinite(num)) clues[dir][num] = ipuzText(v);
    }
  }
  return { title: j.title || 'Untitled', author: j.author || '', copyright: j.copyright || '', notes: j.notes || '', width, height, cells, clues };
}

/** Pick the parser by content: .puz is binary, .ipuz is JSON. */
export function parseFile(name, buffer) {
  const bytes = new Uint8Array(buffer);
  const looksJson = bytes[0] === 0x7b || /\.(ipuz|json)$/i.test(name);
  if (looksJson) {
    let text = new TextDecoder().decode(bytes).trim();
    // Some ipuz files are wrapped as JSONP: ipuz({...})
    if (text.startsWith('ipuz(')) text = text.slice(5, -1);
    return parseIpuz(text);
  }
  return parsePuz(bytes);
}
