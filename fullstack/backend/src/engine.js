/* ImportGuard CSV engine — shared server-side port of js/csv-engine.js plus the
 * mapper, type-checker and encoding-repair logic from the static site.
 * No DOM access; pure functions only.
 */

export function detectDelimiter(text) {
  const line = String(text || '').split(/\r?\n/).find((l) => l.trim()) || '';
  const candidates = [',', ';', '\t', '|'];
  let best = ',';
  let max = 0;
  for (const c of candidates) {
    const n = line.split(c).length - 1;
    if (n > max) { max = n; best = c; }
  }
  return best;
}

export function parse(text, delimiter) {
  text = String(text || '').replace(/^\uFEFF/, '');
  const delim = delimiter || detectDelimiter(text);
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') { quoted = false; }
      else { field += ch; }
    } else if (ch === '"' && field === '') {
      quoted = true;
    } else if (ch === delim) {
      row.push(field); field = '';
    } else if (ch === '\n') {
      row.push(field.replace(/\r$/, '')); rows.push(row); row = []; field = '';
    } else {
      field += ch;
    }
  }
  if (field !== '' || row.length) { row.push(field.replace(/\r$/, '')); rows.push(row); }
  return {
    delimiter: delim,
    rows: rows.filter((r) => r.some((c) => String(c).trim() !== '')),
  };
}

export function table(text, delimiter) {
  const p = parse(text, delimiter);
  if (!p.rows.length) return { headers: [], rows: [], delimiter: p.delimiter };
  return {
    headers: p.rows[0].map((h) => String(h).trim()),
    rows: p.rows.slice(1),
    delimiter: p.delimiter,
  };
}

function escapeCell(v) {
  const s = v == null ? '' : String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function stringify(headers, rows, delimiter) {
  const d = delimiter || ',';
  return [headers, ...rows]
    .map((r) => r.map(escapeCell).join(d))
    .join('\r\n');
}

export function norm(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

export const profiles = {
  generic: {
    label: 'Generic CSV / Excel (any platform)',
    required: [],
    aliases: {},
    email: ['email', 'emailaddress', 'mail'],
    url: ['imageurl', 'url', 'website', 'link', 'imagesrc'],
    price: ['price', 'amount', 'cost', 'total'],
    qty: ['quantity', 'qty', 'stock', 'inventory'],
    id: ['id', 'sku', 'variantsku', 'productsku', 'code', 'identifier'],
    date: ['date', 'createdat', 'updatedat', 'createdon', 'birthdate'],
  },
  shopify: {
    label: 'Shopify Products',
    required: ['Title', 'Handle', 'Body HTML', 'Vendor', 'Product Category', 'Type', 'Tags', 'Published', 'Option1 Name', 'Option1 Value', 'Variant SKU', 'Variant Price', 'Variant Inventory Qty', 'Image Src'],
    aliases: { producttitle: 'Title', title: 'Title', producthandle: 'Handle', handle: 'Handle', bodyhtml: 'Body HTML', description: 'Body HTML', vendor: 'Vendor', productcategory: 'Product Category', category: 'Product Category', producttype: 'Type', type: 'Type', tags: 'Tags', published: 'Published', option1name: 'Option1 Name', option1value: 'Option1 Value', variantsku: 'Variant SKU', sku: 'Variant SKU', variantprice: 'Variant Price', price: 'Variant Price', variantinventoryqty: 'Variant Inventory Qty', inventoryqty: 'Variant Inventory Qty', quantity: 'Variant Inventory Qty', imagesrc: 'Image Src', imageurl: 'Image Src', image: 'Image Src' },
    email: ['email'], url: ['imagesrc', 'imageurl', 'url'],
    price: ['variantprice', 'price', 'compareatprice'],
    qty: ['variantinventoryqty', 'inventoryqty', 'quantity'],
    id: ['variantsku', 'sku', 'handle'], date: ['createdat', 'updatedat'],
  },
  woocommerce: {
    label: 'WooCommerce Products',
    required: ['Name', 'SKU', 'Regular price', 'Stock', 'Category', 'Published'],
    aliases: { name: 'Name', productname: 'Name', title: 'Name', sku: 'SKU', productsku: 'SKU', regularprice: 'Regular price', price: 'Regular price', stock: 'Stock', stockquantity: 'Stock', qty: 'Stock', categories: 'Category', category: 'Category', published: 'Published', status: 'Published', description: 'Description', shortdescription: 'Short description', images: 'Images', imageurl: 'Images' },
    email: ['email'], url: ['images', 'imageurl', 'producturl'],
    price: ['regularprice', 'price', 'saleprice'], qty: ['stock', 'stockquantity', 'qty'],
    id: ['sku', 'productssku', 'id'], date: ['datecreated', 'datemodified'],
  },
  hubspot: {
    label: 'HubSpot Contacts',
    required: ['Email', 'First Name', 'Last Name'],
    aliases: { email: 'Email', emailaddress: 'Email', workemail: 'Email', firstname: 'First Name', fname: 'First Name', lastname: 'Last Name', lname: 'Last Name', phone: 'Phone Number', mobile: 'Mobile Phone', company: 'Company', companyname: 'Company', lifecyclestage: 'Lifecycle Stage' },
    email: ['email', 'emailaddress', 'workemail'], url: ['website', 'linkedinurl', 'companywebsite'],
    price: [], qty: [], id: ['email', 'recordid'], date: ['createdate', 'lastmodifieddate'],
  },
  salesforce: {
    label: 'Salesforce Leads / Contacts',
    required: ['Last Name', 'Company', 'Email'],
    aliases: { lastname: 'Last Name', lname: 'Last Name', firstname: 'First Name', fname: 'First Name', company: 'Company', accountname: 'Company', email: 'Email', emailaddress: 'Email', phone: 'Phone', title: 'Title', leadstatus: 'Lead Status', street: 'Street', city: 'City', country: 'Country' },
    email: ['email', 'emailaddress'], url: ['website'], price: [], qty: [],
    id: ['email', 'id'], date: ['createddate', 'lastmodifieddate'],
  },
  magento: {
    label: 'Magento Products',
    required: ['sku', 'name', 'price', 'qty', 'product_type', 'attribute_set_code'],
    aliases: { sku: 'sku', productsku: 'sku', name: 'name', productname: 'name', price: 'price', qty: 'qty', quantity: 'qty', producttype: 'product_type', type: 'product_type', attributesetcode: 'attribute_set_code', attributeset: 'attribute_set_code', categories: 'categories', category: 'categories', weight: 'weight', imageurl: 'image_url', imagesrc: 'image_url' },
    email: [], url: ['imageurl', 'imagesrc', 'producturl'], price: ['price', 'specialprice'],
    qty: ['qty', 'quantity'], id: ['sku'], date: ['createdat', 'updatedat'],
  },
};

export const templates = {
  shopify: ['Title', 'Handle', 'Body HTML', 'Vendor', 'Product Category', 'Type', 'Tags', 'Published', 'Option1 Name', 'Option1 Value', 'Variant SKU', 'Variant Price', 'Variant Inventory Qty', 'Image Src'],
  woocommerce: ['Name', 'SKU', 'Regular price', 'Stock', 'Category', 'Published', 'Short description', 'Images'],
  hubspot: ['Email', 'First Name', 'Last Name', 'Phone Number', 'Company', 'Website'],
  salesforce: ['Last Name', 'First Name', 'Company', 'Email', 'Phone', 'Title', 'Street', 'City'],
  magento: ['sku', 'name', 'price', 'qty', 'product_type', 'attribute_set_code', 'categories', 'weight', 'image_url'],
  generic: ['ID', 'Name', 'Email', 'Phone', 'Price', 'Quantity', 'Date', 'URL'],
};

export function profile(key) {
  return profiles[key] || profiles.generic;
}

function resolve(header, p) {
  const n = norm(header);
  if (p.aliases && p.aliases[n]) return p.aliases[n];
  return header;
}

function matches(header, list) {
  return Array.isArray(list) && list.indexOf(norm(header)) !== -1;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const URL_RE = /^https?:\/\/\S+/i;
const NUM_RE = /^-?\d+(?:[.,]\d+)?$/;

function pad(v, n) { return String(v).padStart(n, '0'); }

export function parseDate(value) {
  const s = String(value || '').trim();
  let m;
  if (/^\d{4}-\d{1,2}-\d{1,2}$/.test(s)) {
    m = s.split('-');
    return { iso: `${pad(m[0], 4)}-${pad(m[1], 2)}-${pad(m[2], 2)}`, fmt: 'YYYY-MM-DD' };
  }
  if ((m = s.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})$/))) {
    const a = +m[1];
    const b = +m[2];
    const y = m[3];
    let mo = a;
    let day = b;
    if (a > 12 && b <= 12) { mo = b; day = a; }
    if (mo < 1 || mo > 12 || day < 1 || day > 31) return null;
    return { iso: `${y}-${pad(mo, 2)}-${pad(day, 2)}`, fmt: 'DD/MM/YYYY' };
  }
  const d = new Date(s);
  if (!Number.isNaN(d.getTime()) && /[a-z]/i.test(s)) {
    return { iso: `${d.getFullYear()}-${pad(d.getMonth() + 1, 2)}-${pad(d.getDate(), 2)}`, fmt: 'Text date' };
  }
  return null;
}

const CP1252_BYTES = {
  0x20AC: 0x80, 0x201A: 0x82, 0x0192: 0x83, 0x201E: 0x84, 0x2026: 0x85,
  0x2020: 0x86, 0x2021: 0x87, 0x02C6: 0x88, 0x2030: 0x89, 0x0160: 0x8A,
  0x2039: 0x8B, 0x0152: 0x8C, 0x017D: 0x8E, 0x2018: 0x91, 0x2019: 0x92,
  0x201C: 0x93, 0x201D: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97,
  0x02DC: 0x98, 0x2122: 0x99, 0x0161: 0x9A, 0x203A: 0x9B, 0x0153: 0x9C,
  0x017E: 0x9E, 0x0178: 0x9F,
};

const MOJIBAKE_LEAD = /[ÃÂâðï]/;
const MOJIBAKE_TRAIL = /[\u0080-\u00BF\u0152\u0153\u0178\u017D\u017E\u0160\u0161\u0192\u02C6\u02DC\u2020\u2021\u2026\u2030\u2039\u203A\u20AC\u2122\u2018-\u201E\u2013\u2014\u2022]/;

export function hasMojibake(s) {
  if (typeof s !== 'string' || !s) return false;
  for (let i = 0; i < s.length - 1; i++) {
    if (MOJIBAKE_LEAD.test(s.charAt(i)) && MOJIBAKE_TRAIL.test(s.charAt(i + 1))) return true;
  }
  return false;
}

export function fixMojibake(s) {
  s = String(s || '');
  if (!hasMojibake(s)) return s;
  try {
    const out = [];
    for (const ch of Array.from(s)) {
      const cp = ch.codePointAt(0);
      if (cp <= 255) out.push(cp);
      else if (CP1252_BYTES[cp] !== undefined) out.push(CP1252_BYTES[cp]);
      else return s;
    }
    const fixed = new TextDecoder('utf-8', { fatal: false }).decode(new Uint8Array(out));
    return fixed.indexOf('\uFFFD') === -1 && fixed.length <= s.length ? fixed : s;
  } catch {
    return s;
  }
}

const CONTROL_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;
const FORMULA_RE = /^[=+@\t\r]/;
const PLAIN_NUMBER_RE = /^-?\d+(?:[.,]\d+)?$/;

/**
 * True when decoded text still contains a meaningful amount of binary control
 * bytes. Used to reject PDFs, images and other non-CSV uploads with a clear
 * message instead of "validating" binary noise.
 */
export function looksBinary(text) {
  const s = String(text ?? '');
  if (!s) return false;
  const sample = s.length > 40000 ? s.slice(0, 40000) : s;
  let bad = 0;
  for (const ch of sample) {
    if (CONTROL_RE.test(ch)) bad++;
  }
  return bad > 0 && bad / sample.length > 0.01;
}

/** Spreadsheet formula-injection characters, without flagging negative numbers. */
export function hasFormulaRisk(value) {
  const s = String(value ?? '');
  if (!s) return false;
  if (PLAIN_NUMBER_RE.test(s.trim())) return false;
  return FORMULA_RE.test(s) || (s[0] === '-' && /[A-Za-z(]/.test(s[1] || ''));
}

export function detectKind(v) {
  if (/^-?\d+$/.test(v)) return 'integer';
  if (/^-?\d+[.,]\d+$/.test(v)) return 'decimal';
  if (parseDate(v)) return 'date';
  if (/^(true|false|yes|no)$/i.test(v)) return 'boolean';
  return 'text';
}

export function analyze(input, platform, maxIssues = 150) {
  const p = profile(platform);
  const headers = (input.headers || []).slice();
  const rows = (input.rows || []).map((r) => r.slice());
  const issues = [];
  const counts = { rows: rows.length, errors: 0, warnings: 0, fixedCells: 0 };
  const limit = maxIssues || 150;
  const resolved = headers.map((h) => resolve(h, p));

  function add(severity, type, row, column, message, value) {
    counts[severity === 'error' ? 'errors' : 'warnings']++;
    if (issues.length < limit) {
      issues.push({
        severity, type, row, column, message,
        value: value == null ? '' : String(value).slice(0, 90),
      });
    }
  }
  function hasField(canonical) {
    return resolved.some((r) => norm(r) === norm(canonical));
  }

  // Pad fixed rows so corrections line up with headers.
  const fixedRows = rows.map((row) => {
    const copy = row.slice();
    while (copy.length < headers.length) copy.push('');
    return copy;
  });

  // Structural checks
  const seenHeaders = {};
  headers.forEach((h, i) => {
    if (!String(h).trim()) add('error', 'Empty header', '—', `Column ${i + 1}`, 'A column has no header name. Rename it before import.');
    if (hasFormulaRisk(h)) add('warning', 'Formula in header', '—', h, 'This header starts with a character a spreadsheet may interpret as a formula.', h);
    const n = norm(h);
    if (n && seenHeaders[n]) add('error', 'Duplicate column', '—', h, 'This column appears more than once.');
    seenHeaders[n] = true;
  });
  if (looksBinary([...headers, ...rows.slice(0, 50).flat()].join(','))) {
    add('error', 'Binary content', '—', '—', 'This file contains binary data rather than readable CSV text. Export it as CSV or TSV first.');
  }
  p.required.forEach((req) => {
    if (!hasField(req)) add('error', 'Missing required field', '—', req, `Destination requires the field "${req}".`);
  });
  if (!rows.length) add('error', 'No data rows', '—', '—', 'The file contains headers but no data rows.');

  const dateFormats = resolved.map(() => ({}));
  const idSeen = {};

  rows.forEach((row, ri) => {
    const line = ri + 2;
    if (row.length !== headers.length) {
      add(row.length < headers.length ? 'error' : 'warning', 'Column count', String(line), '—',
        `Row has ${row.length} values but the header has ${headers.length} columns.`);
    }
    headers.forEach((header, ci) => {
      const raw = row[ci] == null ? '' : String(row[ci]);
      const clean = fixMojibake(raw).trim().replace(/\s+/g, ' ');
      if (clean !== raw) { counts.fixedCells++; fixedRows[ri][ci] = clean; }

      if (hasMojibake(raw)) add('warning', 'Encoding issue', String(line), header, 'Corrupted characters detected (mojibake). Auto-fix applied.', raw);
      if (raw !== raw.trim() && raw.trim()) add('warning', 'Extra whitespace', String(line), header, 'Leading or trailing spaces removed.', raw);
      if (hasFormulaRisk(raw)) add('warning', 'Formula injection risk', String(line), header, 'This value starts with a character a spreadsheet may interpret as a formula. Review it before opening or importing the file.', raw);

      const canonical = resolved[ci];
      const n = norm(header);

      if (matches(header, p.email) || norm(canonical) === 'email') {
        if (clean && !EMAIL_RE.test(clean)) add('error', 'Invalid email', String(line), header, 'This value is not a valid email address.', raw);
      }
      if (matches(header, p.url) || norm(canonical) === 'imagesrc') {
        if (clean && !URL_RE.test(clean)) add('error', 'Invalid URL', String(line), header, 'Image/link values should start with http:// or https://.', raw);
      }
      if (matches(header, p.price)) {
        const price = clean.replace(/[$£€,\s]/g, '');
        if (clean && (!NUM_RE.test(price) || parseFloat(price.replace(',', '.')) < 0)) {
          add('error', 'Invalid price', String(line), header, 'Price must be a non-negative number.', raw);
        } else if (price !== clean) {
          fixedRows[ri][ci] = price;
          counts.fixedCells++;
        }
      }
      if (matches(header, p.qty)) {
        if (clean && !/^\d+$/.test(clean.replace(/,/g, ''))) add('error', 'Invalid quantity', String(line), header, 'Quantity must be a whole number (0, 1, 2...).', raw);
      }
      if (p.id.some((x) => norm(x) === n || norm(x) === norm(canonical))) {
        if (clean) {
          const key = `${norm(canonical)}::${clean.toLowerCase()}`;
          if (idSeen[key]) add('error', 'Duplicate identifier', String(line), header, 'Duplicate value already used in an earlier row.', raw);
          idSeen[key] = true;
        }
      }
      if (p.required.some((r) => norm(r) === norm(canonical))) {
        if (!clean) add('error', 'Empty required value', String(line), header, 'Required field is empty in this row.', raw);
      }

      const isDate = matches(header, p.date) || norm(canonical) === 'date';
      if (isDate && clean) {
        const d = parseDate(clean);
        if (!d) {
          add('error', 'Invalid date', String(line), header, 'Date value could not be recognised.', raw);
        } else {
          dateFormats[ci][d.fmt] = (dateFormats[ci][d.fmt] || 0) + 1;
          if (d.iso !== clean) { fixedRows[ri][ci] = d.iso; counts.fixedCells++; }
        }
      }
    });
  });

  // Mixed types / numbers stored as text, per column
  headers.forEach((header, ci) => {
    const kinds = {};
    rows.forEach((row) => {
      const v = String(row[ci] == null ? '' : row[ci]).trim();
      if (!v) return;
      const kind = detectKind(v);
      kinds[kind] = (kinds[kind] || 0) + 1;
    });
    if (kinds.text && (kinds.integer || kinds.decimal)) {
      add('warning', 'Mixed data types', 'Column', header,
        `Column mixes numbers and text. ${(kinds.integer || 0) + (kinds.decimal || 0)} numeric / ${kinds.text} text values.`);
    }
    const fmts = Object.keys(dateFormats[ci]);
    if (fmts.length > 1) add('warning', 'Mixed date formats', 'Column', header, `Multiple date formats found: ${fmts.join(', ')}. Normalized to YYYY-MM-DD.`);
  });

  const readiness = counts.rows
    ? Math.max(0, Math.round((1 - counts.errors / Math.max(1, counts.rows)) * 100))
    : 0;

  return {
    rows: counts.rows,
    errors: counts.errors,
    warnings: counts.warnings,
    fixedCells: counts.fixedCells,
    readiness,
    profile: p.label,
    issues,
    correctedCsv: stringify(headers, fixedRows, input.delimiter || ','),
  };
}

export function suggestMapping(sourceHeaders, templateKey) {
  const key = templates[templateKey] ? templateKey : 'generic';
  const targets = templates[key];
  const p = profile(key);
  const map = {};
  for (const target of targets) {
    const targetN = norm(target);
    let found = null;
    for (const src of sourceHeaders) {
      const srcN = norm(src);
      const alias = p.aliases && p.aliases[srcN];
      if (srcN === targetN || (alias && norm(alias) === targetN)) { found = src; break; }
    }
    if (!found) {
      for (const src of sourceHeaders) {
        const s = norm(src);
        if (s && s.length > 2 && (s.includes(targetN) || targetN.includes(s))) { found = src; break; }
      }
    }
    if (found) map[target] = found;
  }
  return map;
}

export function applyMapping(sourceHeaders, sourceRows, templateKey, mapping) {
  const targets = templates[templateKey] ? templates[templateKey] : templates.generic;
  const rows = sourceRows.map((row) => targets.map((target) => {
    const header = mapping[target];
    if (!header) return '';
    const idx = sourceHeaders.indexOf(header);
    return idx === -1 ? '' : (row[idx] == null ? '' : row[idx]);
  }));
  return { headers: targets.slice(), rows };
}

export function profileTypes(t) {
  return t.headers.map((h, ci) => {
    const kinds = {};
    const samples = {};
    const dates = {};
    let filled = 0;
    t.rows.forEach((r) => {
      const v = String(r[ci] == null ? '' : r[ci]).trim();
      if (!v) return;
      filled++;
      const k = detectKind(v);
      kinds[k] = (kinds[k] || 0) + 1;
      samples[k] = v;
      const d = parseDate(v);
      if (d) dates[d.fmt] = (dates[d.fmt] || 0) + 1;
    });
    const keys = Object.keys(kinds);
    const dominant = keys.sort((a, b) => kinds[b] - kinds[a])[0] || 'empty';
    let issue = '';
    let fixable = false;
    if (keys.length > 1) {
      issue = `Mixed types: ${keys.map((k) => `${k} (${kinds[k]})`).join(', ')}`;
      fixable = true;
    } else if ((dominant === 'integer' || dominant === 'decimal') &&
               t.rows.some((r) => /^\s|\s$/.test(String(r[ci] || '')))) {
      issue = 'Numbers with extra whitespace';
      fixable = true;
    } else if (dominant === 'date' && Object.keys(dates).length > 1) {
      issue = `Mixed date formats: ${Object.keys(dates).join(', ')}`;
      fixable = true;
    }
    return {
      name: h,
      detected: dominant,
      filled,
      example: samples[dominant] || '—',
      issue,
      fixable,
    };
  });
}

export function fixTypes(t) {
  const rows = t.rows.map((row) => row.map((cell) => {
    const v = String(cell == null ? '' : cell).trim();
    if (!v) return '';
    const d = parseDate(v);
    if (d && /[/\-.]/.test(v)) return d.iso;
    if (/^-?\d+[.,]\d+$/.test(v)) return v.replace(',', '.');
    return v;
  }));
  return { headers: t.headers.slice(), rows, delimiter: t.delimiter || ',' };
}

function trimField(field) {
  const t = field.trim();
  if (t.length >= 2 && t[0] === '"' && t[t.length - 1] === '"') return `"${t.slice(1, -1).trim()}"`;
  return t;
}

function trimLine(line, delim) {
  const fields = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line.charAt(i);
    if (quoted) {
      if (ch === '"' && line.charAt(i + 1) === '"') { cur += '"'; i++; }
      else if (ch === '"') { quoted = false; cur += ch; }
      else cur += ch;
    } else if (ch === '"' && cur === '') {
      quoted = true; cur += ch;
    } else if (ch === delim) {
      fields.push(trimField(cur)); cur = '';
    } else {
      cur += ch;
    }
  }
  fields.push(trimField(cur));
  return fields.join(delim);
}

export function repairEncoding(text, options = {}) {
  const opts = {
    fixMojibake: true,
    removeBom: true,
    trimCells: true,
    normalizeLines: true,
    removeEmptyRows: true,
    ...options,
  };
  let out = String(text ?? '');
  const delim = detectDelimiter(out);
  if (opts.removeBom) out = out.replace(/^\uFEFF/, '');
  if (opts.fixMojibake) out = fixMojibake(out);
  out = out.replace(/\r\n|\r|\n/g, '\n');
  if (opts.removeEmptyRows) out = out.split('\n').filter((l) => l.trim() !== '').join('\n');
  if (opts.trimCells) out = out.split('\n').map((line) => trimLine(line, delim)).join('\n');
  if (opts.normalizeLines) out = out.replace(/\n/g, '\r\n');
  return out;
}
