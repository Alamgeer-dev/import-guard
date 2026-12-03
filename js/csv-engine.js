/* ImportGuard CSV engine — parsing, diagnostics, repair. Runs entirely in the browser. */
(function (global) {
  'use strict';
  var IG = global.IG || (global.IG = {});

  function detectDelimiter(text) {
    var line = (text || '').split(/\r?\n/).find(function (l) { return l.trim(); }) || '';
    var candidates = [',', ';', '\t', '|'], best = ',', max = 0;
    candidates.forEach(function (c) {
      var n = line.split(c).length - 1;
      if (n > max) { max = n; best = c; }
    });
    return best;
  }

  function parse(text, delimiter) {
    text = String(text || '').replace(/^\uFEFF/, '');
    var delim = delimiter || detectDelimiter(text);
    var rows = [], row = [], field = '', quoted = false;
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (quoted) {
        if (ch === '"' && text[i + 1] === '"') { field += '"'; i++; }
        else if (ch === '"') { quoted = false; }
        else { field += ch; }
      } else {
        if (ch === '"' && field === '') { quoted = true; }
        else if (ch === delim) { row.push(field); field = ''; }
        else if (ch === '\n') { row.push(field.replace(/\r$/, '')); rows.push(row); row = []; field = ''; }
        else { field += ch; }
      }
    }
    if (field !== '' || row.length) { row.push(field.replace(/\r$/, '')); rows.push(row); }
    return { delimiter: delim, rows: rows.filter(function (r) { return r.some(function (c) { return c.trim() !== ''; }); }) };
  }

  function table(text, delimiter) {
    var p = parse(text, delimiter);
    var rows = p.rows;
    if (!rows.length) return { headers: [], rows: [], delimiter: p.delimiter };
    return { headers: rows[0].map(function (h) { return h.trim(); }), rows: rows.slice(1), delimiter: p.delimiter };
  }

  function escapeCell(v) {
    var s = v == null ? '' : String(v);
    return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  function stringify(headers, rows, delimiter) {
    var d = delimiter || ',';
    return [headers].concat(rows).map(function (r) {
      return r.map(escapeCell).join(d);
    }).join('\r\n');
  }

  function norm(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]/g, ''); }

  var profiles = {
    generic: {
      label: 'Generic CSV / Excel (any platform)',
      required: [], aliases: {}, email: ['email', 'emailaddress', 'mail'],
      url: ['imageurl', 'url', 'website', 'link', 'imagesrc'],
      price: ['price', 'amount', 'cost', 'total'],
      qty: ['quantity', 'qty', 'stock', 'inventory'],
      id: ['id', 'sku', 'variantsku', 'productsku', 'code', 'identifier'],
      date: ['date', 'createdat', 'updatedat', 'createdon', 'birthdate']
    },
    shopify: {
      label: 'Shopify Products',
      required: ['Title', 'Handle', 'Body HTML', 'Vendor', 'Product Category', 'Type', 'Tags', 'Published', 'Option1 Name', 'Option1 Value', 'Variant SKU', 'Variant Price', 'Variant Inventory Qty', 'Image Src'],
      aliases: { producttitle: 'Title', title: 'Title', producthandle: 'Handle', handle: 'Handle', bodyhtml: 'Body HTML', description: 'Body HTML', vendor: 'Vendor', productcategory: 'Product Category', category: 'Product Category', producttype: 'Type', type: 'Type', tags: 'Tags', published: 'Published', option1name: 'Option1 Name', option1value: 'Option1 Value', variantsku: 'Variant SKU', sku: 'Variant SKU', variantprice: 'Variant Price', price: 'Variant Price', variantinventoryqty: 'Variant Inventory Qty', inventoryqty: 'Variant Inventory Qty', quantity: 'Variant Inventory Qty', imagesrc: 'Image Src', imageurl: 'Image Src', image: 'Image Src' },
      email: ['email'], url: ['imagesrc', 'imageurl', 'url'],
      price: ['variantprice', 'price', 'compareatprice'],
      qty: ['variantinventoryqty', 'inventoryqty', 'quantity'],
      id: ['variantsku', 'sku', 'handle'], date: ['createdat', 'updatedat']
    },
    woocommerce: {
      label: 'WooCommerce Products',
      required: ['Name', 'SKU', 'Regular price', 'Stock', 'Category', 'Published'],
      aliases: { name: 'Name', productname: 'Name', title: 'Name', sku: 'SKU', productsku: 'SKU', regularprice: 'Regular price', price: 'Regular price', stock: 'Stock', stockquantity: 'Stock', qty: 'Stock', categories: 'Category', category: 'Category', published: 'Published', status: 'Published', description: 'Description', shortdescription: 'Short description', images: 'Images', imageurl: 'Images' },
      email: ['email'], url: ['images', 'imageurl', 'producturl'],
      price: ['regularprice', 'price', 'saleprice'], qty: ['stock', 'stockquantity', 'qty'],
      id: ['sku', 'productssku', 'id'], date: ['datecreated', 'datemodified']
    },
    hubspot: {
      label: 'HubSpot Contacts',
      required: ['Email', 'First Name', 'Last Name'],
      aliases: { email: 'Email', emailaddress: 'Email', workemail: 'Email', firstname: 'First Name', fname: 'First Name', lastname: 'Last Name', lname: 'Last Name', phone: 'Phone Number', mobile: 'Mobile Phone', company: 'Company', companyname: 'Company', lifecyclestage: 'Lifecycle Stage' },
      email: ['email', 'emailaddress', 'workemail'], url: ['website', 'linkedinurl', 'companywebsite'],
      price: [], qty: [], id: ['email', 'recordid'], date: ['createdate', 'lastmodifieddate']
    },
    salesforce: {
      label: 'Salesforce Leads / Contacts',
      required: ['Last Name', 'Company', 'Email'],
      aliases: { lastname: 'Last Name', lname: 'Last Name', firstname: 'First Name', fname: 'First Name', company: 'Company', accountname: 'Company', email: 'Email', emailaddress: 'Email', phone: 'Phone', title: 'Title', leadstatus: 'Lead Status', street: 'Street', city: 'City', country: 'Country' },
      email: ['email', 'emailaddress'], url: ['website'], price: [], qty: [],
      id: ['email', 'id'], date: ['createddate', 'lastmodifieddate']
    },
    magento: {
      label: 'Magento Products',
      required: ['sku', 'name', 'price', 'qty', 'product_type', 'attribute_set_code'],
      aliases: { sku: 'sku', productsku: 'sku', name: 'name', productname: 'name', price: 'price', qty: 'qty', quantity: 'qty', producttype: 'product_type', type: 'product_type', attributesetcode: 'attribute_set_code', attributeset: 'attribute_set_code', categories: 'categories', category: 'categories', weight: 'weight', imageurl: 'image_url', imagesrc: 'image_url' },
      email: [], url: ['imageurl', 'imagesrc', 'producturl'], price: ['price', 'specialprice'],
      qty: ['qty', 'quantity'], id: ['sku'], date: ['createdat', 'updatedat']
    }
  };

  function profile(key) { return profiles[key] || profiles.generic; }
  function resolve(header, p) {
    var n = norm(header);
    if (p.aliases && p.aliases[n]) return p.aliases[n];
    return header;
  }
  function matches(header, list) { return list.indexOf(norm(header)) !== -1; }

  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  var URL_RE = /^https?:\/\/\S+/i;
  var NUM_RE = /^-?\d+(?:[.,]\d+)?$/;

  function parseDate(value) {
    var s = String(value || '').trim();
    var m;
    if (/^\d{4}-\d{1,2}-\d{1,2}$/.test(s)) {
      m = s.split('-'); return { iso: pad(m[0], 4) + '-' + pad(m[1], 2) + '-' + pad(m[2], 2), fmt: 'YYYY-MM-DD' };
    }
    if ((m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/))) {
      var a = +m[1], b = +m[2], y = m[3], mo = a, day = b;
      if (a > 12 && b <= 12) { mo = b; day = a; }
      if (mo < 1 || mo > 12 || day < 1 || day > 31) return null;
      return { iso: y + '-' + pad(mo, 2) + '-' + pad(day, 2), fmt: 'DD/MM/YYYY' };
    }
    var d = new Date(s);
    if (!isNaN(d.getTime()) && /[a-z]/i.test(s)) {
      return { iso: d.getFullYear() + '-' + pad(d.getMonth() + 1, 2) + '-' + pad(d.getDate(), 2), fmt: 'Text date' };
    }
    return null;
  }
  function pad(v, n) { return String(v).padStart(n, '0'); }

  function hasMojibake(s) { return /[ÃÂâðï][\u0080-\u00BF\u2018-\u201E\u20AC]/m.test(s); }
  function fixMojibake(s) {
    if (!hasMojibake(s)) return s;
    try {
      var out = [], chars = Array.from(s);
      for (var i = 0; i < chars.length; i++) {
        var cp = chars[i].codePointAt(0);
        if (cp > 255) return s;
        out.push(cp & 0xff);
      }
      var fixed = new TextDecoder('utf-8').decode(new Uint8Array(out));
      return fixed.indexOf('\uFFFD') === -1 && fixed.length <= s.length ? fixed : s;
    } catch (e) { return s; }
  }

  function analyze(input, platform, maxIssues) {
    var p = profile(platform);
    var headers = (input.headers || []).slice();
    var rows = (input.rows || []).map(function (r) { return r.slice(); });
    var issues = [], counts = { rows: rows.length, errors: 0, warnings: 0, fixedCells: 0 };
    var limit = maxIssues || 150;
    var resolved = headers.map(function (h) { return resolve(h, p); });

    function add(severity, type, row, column, message, value) {
      counts[severity === 'error' ? 'errors' : 'warnings']++;
      if (issues.length < limit) issues.push({ severity: severity, type: type, row: row, column: column, message: message, value: value == null ? '' : String(value).slice(0, 90) });
    }
    function colOf(canonical) {
      for (var i = 0; i < resolved.length; i++) if (resolved[i] === canonical) return i;
      return -1;
    }
    function hasField(canonical) {
      return resolved.some(function (r) { return norm(r) === norm(canonical); });
    }

    // Structural checks
    var seenHeaders = {};
    headers.forEach(function (h, i) {
      if (!String(h).trim()) add('error', 'Empty header', '—', 'Column ' + (i + 1), 'A column has no header name. Rename it before import.');
      var n = norm(h);
      if (n && seenHeaders[n]) add('error', 'Duplicate column', '—', h, 'This column appears more than once.');
      seenHeaders[n] = true;
    });
    p.required.forEach(function (req) {
      if (!hasField(req)) add('error', 'Missing required field', '—', req, 'Destination requires the field "' + req + '".');
    });
    if (!rows.length) add('error', 'No data rows', '—', '—', 'The file contains headers but no data rows.');

    // Per-column format detection
    var dateFormats = resolved.map(function () { return {}; });
    var idSeen = {};
    var fixedRows = rows.map(function (row, ri) { return row.slice(); });

    rows.forEach(function (row, ri) {
      var line = ri + 2;
      if (row.length !== headers.length) {
        add(row.length < headers.length ? 'error' : 'warning', 'Column count', String(line), '—',
          'Row has ' + row.length + ' values but the header has ' + headers.length + ' columns.');
      }
      headers.forEach(function (header, ci) {
        var raw = row[ci] == null ? '' : String(row[ci]);
        var v = raw;
        var clean = fixMojibake(v).trim().replace(/\s+/g, ' ');
        if (clean !== v) { counts.fixedCells++; fixedRows[ri][ci] = clean; }

        if (hasMojibake(v)) add('warning', 'Encoding issue', String(line), header, 'Corrupted characters detected (mojibake). Auto-fix applied.', v);
        if (raw !== raw.trim() && raw.trim()) add('warning', 'Extra whitespace', String(line), header, 'Leading or trailing spaces removed.', v);

        var canonical = resolved[ci];
        var n = norm(header);

        if (matches(header, p.email) || norm(canonical) === 'email') {
          if (clean && !EMAIL_RE.test(clean)) add('error', 'Invalid email', String(line), header, 'This value is not a valid email address.', v);
        }
        if (matches(header, p.url) || norm(canonical) === 'imagesrc') {
          if (clean && !URL_RE.test(clean)) add('error', 'Invalid URL', String(line), header, 'Image/link values should start with http:// or https://.', v);
        }
        if (matches(header, p.price)) {
          var price = clean.replace(/[$£€,\s]/g, '');
          if (clean && (!NUM_RE.test(price) || parseFloat(price.replace(',', '.')) < 0)) add('error', 'Invalid price', String(line), header, 'Price must be a non-negative number.', v);
          else if (price !== clean) { fixedRows[ri][ci] = price; counts.fixedCells++; }
        }
        if (matches(header, p.qty)) {
          if (clean && !/^\d+$/.test(clean.replace(/,/g, ''))) add('error', 'Invalid quantity', String(line), header, 'Quantity must be a whole number (0, 1, 2...).', v);
        }
        if (p.id.some(function (x) { return norm(x) === n || norm(x) === norm(canonical); })) {
          if (clean) {
            var key = norm(canonical) + '::' + clean.toLowerCase();
            if (idSeen[key]) add('error', 'Duplicate identifier', String(line), header, 'Duplicate value already used in an earlier row.', v);
            idSeen[key] = true;
          }
        }
        if (p.required.some(function (r) { return norm(r) === norm(canonical); })) {
          if (!clean) add('error', 'Empty required value', String(line), header, 'Required field is empty in this row.', v);
        }

        var isDate = matches(header, p.date) || norm(canonical) === 'date';
        if (isDate && clean) {
          var d = parseDate(clean);
          if (!d) add('error', 'Invalid date', String(line), header, 'Date value could not be recognised.', v);
          else {
            dateFormats[ci][d.fmt] = (dateFormats[ci][d.fmt] || 0) + 1;
            if (d.iso !== clean) { fixedRows[ri][ci] = d.iso; counts.fixedCells++; }
          }
        }
      });
    });

    // Mixed types / numbers stored as text, done per column
    headers.forEach(function (header, ci) {
      var kinds = {}, examples = {};
      rows.forEach(function (row, ri) {
        var v = String(row[ci] == null ? '' : row[ci]).trim();
        if (!v) return;
        var kind = /^-?\d+$/.test(v) ? 'integer' : /^-?\d+[.,]\d+$/.test(v) ? 'decimal' : parseDate(v) ? 'date' : /^(true|false|yes|no)$/i.test(v) ? 'boolean' : 'text';
        kinds[kind] = (kinds[kind] || 0) + 1;
        examples[kind] = v;
      });
      var keys = Object.keys(kinds);
      if (keys.length > 1) {
        var textKeys = keys.filter(function (k) { return k === 'text'; });
        if (textKeys.length && (kinds.integer || kinds.decimal)) {
          add('warning', 'Mixed data types', 'Column', header, 'Column mixes numbers and text. ' + (kinds.integer || 0) + ' numeric / ' + (kinds.text || 0) + ' text values.');
        }
      }
      var fmts = Object.keys(dateFormats[ci]);
      if (fmts.length > 1) add('warning', 'Mixed date formats', 'Column', header, 'Multiple date formats found: ' + fmts.join(', ') + '. Normalized to YYYY-MM-DD.');
    });

    var ready = counts.rows ? Math.max(0, Math.round((1 - counts.errors / Math.max(1, counts.rows)) * 100)) : 0;
    return { issues: issues, counts: counts, fixed: { headers: headers, rows: fixedRows, delimiter: input.delimiter || ',' }, readiness: ready, profile: p.label };
  }

  function download(filename, content, mime) {
    var blob = new Blob([content], { type: mime || 'text/plain;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  IG.csv = {
    detectDelimiter: detectDelimiter, parse: parse, table: table, stringify: stringify,
    analyze: analyze, profiles: profiles, profile: profile, parseDate: parseDate,
    fixMojibake: fixMojibake, download: download, norm: norm
  };
})(window);
