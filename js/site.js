/* ImportGuard site shell + interactive tools */
(function () {
  'use strict';
  var IG = window.IG || (window.IG = {});
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(n) { return Number(n || 0).toLocaleString('en-US'); }

  var toastTimer;
  function toast(msg) {
    var el = $('#ig-toast');
    if (!el) { el = document.createElement('div'); el.id = 'ig-toast'; el.className = 'toast'; document.body.appendChild(el); }
    el.textContent = msg; el.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { el.classList.remove('show'); }, 3800);
  }
  IG.toast = toast;

  var SHIELD = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.5 20 6v5.5c0 5-3.2 8.6-8 10-4.8-1.4-8-5-8-10V6l8-3.5Z"/><path d="m8.6 12.2 2.3 2.3 4.6-4.7"/></svg>';

  function initChrome() {
    var page = location.pathname.split('/').pop() || 'index.html';
    var active = document.body.getAttribute('data-active') ||
      ({ 'index.html': 'Home', 'tools.html': 'Tools', 'guides.html': 'Guides', 'pricing.html': 'Pricing', 'about.html': 'About' })[page] || 'Home';
    var nav = [['index.html', 'Home'], ['tools.html', 'Tools'], ['guides.html', 'Guides'], ['pricing.html', 'Pricing'], ['about.html', 'About']];
    $$('#site-header').forEach(function (el) {
      el.className = 'site-header';
      el.innerHTML = '<div class="container nav">' +
        '<a class="brand" href="index.html"><span class="mark">' + SHIELD + '</span><span>ImportGuard<small>Data import intelligence</small></span></a>' +
        '<nav class="navlinks" id="ig-nav">' + nav.map(function (n) { return '<a href="' + n[0] + '"' + (n[1] === active ? ' class="active"' : '') + '>' + n[1] + '</a>'; }).join('') + '</nav>' +
        '<div class="nav-actions"><a class="btn primary sm" href="tools.html">Free tools →</a>' +
        '<button class="menu-toggle" id="ig-menu" aria-label="Menu">☰</button></div></div>';
    });
    $$('#site-footer').forEach(function (el) {
      el.className = 'site-footer';
      el.innerHTML = '<div class="container"><div class="footgrid">' +
        '<div><a class="brand" href="index.html"><span class="mark">' + SHIELD + '</span><span>ImportGuard<small>Data import intelligence</small></span></a>' +
        '<p style="margin-top:14px;max-width:310px">Diagnose, fix and validate your data before it breaks an import. Built for teams who would rather solve the problem than read another error message.</p></div>' +
        '<div><h4>Tools</h4><a href="validator.html">Universal validator</a><a href="shopify-csv-validator.html">Shopify validator</a><a href="column-mapper.html">Column mapper</a><a href="data-type-checker.html">Data type checker</a><a href="encoding-repair.html">Encoding repair</a></div>' +
        '<div><h4>Resources</h4><a href="guides.html">Import guides</a><a href="tools.html">All tools</a><a href="validator.html">Import readiness report</a><a href="pricing.html">Pricing</a></div>' +
        '<div><h4>Company</h4><a href="about.html">About</a><a href="about.html#privacy">Privacy first</a><a href="about.html#contact">Contact</a><a href="guides.html#faq">FAQ</a></div>' +
        '</div><div class="footbottom"><span>© ' + new Date().getFullYear() + ' ImportGuard. Prototype build.</span><span>Files are processed locally in your browser. Nothing is uploaded.</span></div></div>';
    });
    var menu = $('#ig-menu');
    if (menu) menu.onclick = function () { $('#ig-nav').classList.toggle('open'); };
  }

  function sampleFor(platform) {
    var samples = {
      generic: 'product_id,product_name,email,price,quantity,image_url,created_on\nP1001,Blue Widget,buyer@example.com,19.99,12,https://example.com/blue.jpg,2026-01-05\nP1001,Red Widget,not-an-email,$24.50,five,example.com/red.jpg,05/06/2026\nP1003, Green Widget ,another@example.com,0,,https://example.com/green.jpg,13/02/2026\n',
      shopify: 'Title,Handle,Body HTML,Vendor,Product Category,Type,Tags,Published,Option1 Name,Option1 Value,Variant SKU,Variant Price,Variant Inventory Qty,Image Src\nBlue Widget,blue-widget,"<p>Blue</p>",Acme,Home & Garden,Widgets,"blue, sale",TRUE,Color,Blue,SKU-001,19.99,12,https://example.com/blue.jpg\n,red-widget,"<p>Red</p>",Acme,Home & Garden,Widgets,red,TRUE,Color,Red,SKU-001,$24.50,five,example.com/red.jpg\nGreen Widget,green-widget,,Acme,Home & Garden,,green,FALSE,Size,M,SKU-003,0,,https://example.com/green.jpg\n',
      woocommerce: 'Name,SKU,Regular price,Stock,Category,Published,Images\nBlue Widget,W-001,19.99,12,Widgets,1,https://example.com/blue.jpg\nRed Widget,W-002,$24.50,five,Widgets,1,example.com/red.jpg\n,W-003,0,,Widgets,0,https://example.com/green.jpg\n',
      hubspot: 'Email,First Name,Last Name,Phone,Company\nana@example.com,Ana,Khan,+92 300 1234567,Acme\nnot-an-email,,Ali,3004567890,\n,a@example.com, Sara ,0551234567,Acme\n',
      salesforce: 'Last Name,Company,Email,Phone,Title\nKhan,Acme,khan@example.com,+92 300 1234567,Manager\n,Acme,not-an-email,3004567890,Owner\nAli,,ali@example.com,0551234567,\n',
      magento: 'sku,name,price,qty,product_type,attribute_set_code,image_url\nM-001,Blue Widget,19.99,12,simple,Default,https://example.com/blue.jpg\nM-001,Red Widget,$24.50,five,simple,Default,example.com/red.jpg\n,Green Widget,0,,simple,,\n'
    };
    return samples[platform] || samples.generic;
  }

  async function readFile(file) {
    if (/\.xlsx?$/i.test(file.name)) {
      if (!window.XLSX) throw new Error('Excel (.xlsx) support needs an internet connection. CSV files work offline.');
      var buf = await file.arrayBuffer();
      var wb = window.XLSX.read(buf, { type: 'array' });
      return window.XLSX.utils.sheet_to_csv(wb.Sheets[wb.SheetNames[0]]);
    }
    return await file.text();
  }

  function bindDrop(root, onFile) {
    var drop = $('.drop', root), input = $('input[type=file]', root);
    drop.onclick = function () { input.click(); };
    drop.onkeydown = function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } };
    input.onchange = function () { if (input.files && input.files[0]) onFile(input.files[0]); };
    ['dragenter', 'dragover'].forEach(function (evt) { drop.addEventListener(evt, function (e) { e.preventDefault(); drop.classList.add('drag'); }); });
    ['dragleave', 'drop'].forEach(function (evt) { drop.addEventListener(evt, function (e) { e.preventDefault(); drop.classList.remove('drag'); }); });
    drop.addEventListener('drop', function (e) { if (e.dataTransfer.files && e.dataTransfer.files[0]) onFile(e.dataTransfer.files[0]); });
  }

  /* ---------------- Universal / platform validator ---------------- */
  function renderValidator(root, opts) {
    opts = opts || {};
    var platform = opts.platform || 'generic';
    var locked = !!opts.platform;
    var p = IG.csv.profile(platform);
    var state = { text: '', name: '', result: null, filter: 'all' };

    root.innerHTML =
      '<div class="workbench"><div class="wb-head"><div><h2>' + (locked ? esc(p.label) + ' import validator' : 'Universal CSV import validator') + '</h2>' +
      '<p class="sub">Upload a file, choose the destination and get a downloadable import readiness report.</p></div>' +
      '<div class="wb-badge">● Privacy-first · runs locally</div></div><div class="wb-body">' +
      '<div class="field' + (locked ? ' hidden' : '') + '"><label for="ig-dest">Destination platform</label><select id="ig-dest">' +
      Object.keys(IG.csv.profiles).map(function (k) { return '<option value="' + k + '"' + (k === platform ? ' selected' : '') + '>' + esc(IG.csv.profiles[k].label) + '</option>'; }).join('') +
      '</select></div>' +
      '<div class="drop" tabindex="0"><div><div class="drop-icon">⇧</div><strong>Drop your CSV or Excel file here</strong><span>CSV, TSV, TXT or XLSX · processed in your browser</span></div></div>' +
      '<input type="file" accept=".csv,.tsv,.txt,.xlsx,.xls" class="hidden">' +
      '<div class="controls"><button class="btn primary" id="ig-run" disabled>Analyze file →</button>' +
      '<button class="btn" id="ig-sample">Use sample data</button><button class="btn ghost" id="ig-reset">Reset</button></div>' +
      '<p class="hint" id="ig-hint">Tip: try the sample file first — it deliberately contains errors so you can see how the report works.</p>' +
      '<div class="results hidden" id="ig-results"></div></div></div>';

    var results = $('#ig-results', root);
    function setFile(text, name) {
      state.text = text; state.name = name; state.result = null;
      results.classList.add('hidden');
      $('#ig-run', root).disabled = false;
      $('#ig-hint', root).textContent = name + ' · ' + (new Blob([text]).size / 1024).toFixed(1) + ' KB · ready to analyze';
    }
    bindDrop(root, function (file) {
      readFile(file).then(function (text) { setFile(text, file.name); })
        .catch(function (e) { toast(e.message || 'Could not read that file.'); });
    });
    $('#ig-sample', root).onclick = function () { setFile(sampleFor(locked ? platform : $('#ig-dest', root).value), 'sample_import.csv'); toast('Sample data loaded. Click Analyze file.'); };
    $('#ig-reset', root).onclick = function () {
      state.text = ''; state.result = null; results.classList.add('hidden');
      $('#ig-run', root).disabled = true; $('input[type=file]', root).value = '';
      $('#ig-hint', root).textContent = 'Upload a file or use the sample data to begin.';
    };
    $('#ig-run', root).onclick = function () {
      if (!state.text) return;
      try {
        var dest = locked ? platform : $('#ig-dest', root).value;
        var t = IG.csv.table(state.text);
        if (!t.headers.length) { toast('No headers found in this file.'); return; }
        state.result = IG.csv.analyze(t, dest);
        state.result.name = state.name;
        renderResults();
        results.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } catch (e) { console.error(e); toast('Analysis failed: ' + e.message); }
    };

    function renderResults() {
      var r = state.result, c = r.counts;
      var issues = r.issues.filter(function (i) { return state.filter === 'all' || i.severity === state.filter; });
      results.innerHTML =
        '<div class="summary">' +
        '<div class="stat"><span>Rows analyzed</span><b>' + fmt(c.rows) + '</b></div>' +
        '<div class="stat err"><span>Blocking errors</span><b>' + fmt(c.errors) + '</b></div>' +
        '<div class="stat bad"><span>Warnings</span><b>' + fmt(c.warnings) + '</b></div>' +
        '<div class="stat good"><span>Ready score</span><b>' + r.readiness + '%</b></div></div>' +
        '<div class="result-note"><b>' + esc(r.profile) + '</b> — ' + (c.errors ? 'This file needs correction before import.' : 'No blocking errors detected. Review warnings before import.') +
        ' ' + fmt(c.fixedCells) + ' cell(s) can be normalized automatically.</div>' +
        '<div class="controls"><button class="btn primary" id="ig-dl-fixed">↓ Download corrected CSV</button>' +
        '<button class="btn" id="ig-dl-report">↓ Download report</button>' +
        '<button class="btn ghost" id="ig-copy">Copy summary</button></div>' +
        '<div class="tabs"><button class="tab' + (state.filter === 'all' ? ' active' : '') + '" data-f="all">All issues</button>' +
        '<button class="tab' + (state.filter === 'error' ? ' active' : '') + '" data-f="error">Errors</button>' +
        '<button class="tab' + (state.filter === 'warning' ? ' active' : '') + '" data-f="warning">Warnings</button></div>' +
        (issues.length ?
          '<div class="tablewrap"><table><thead><tr><th>Severity</th><th>Check</th><th>Row</th><th>Column</th><th>What to fix</th><th>Value</th></tr></thead><tbody>' +
          issues.map(function (i) {
            return '<tr><td><span class="badge ' + (i.severity === 'error' ? 'error' : 'warn') + '">' + i.severity + '</span></td>' +
              '<td>' + esc(i.type) + '</td><td class="mono">' + esc(i.row) + '</td><td>' + esc(i.column) + '</td><td>' + esc(i.message) + '</td><td class="mono">' + esc(i.value) + '</td></tr>';
          }).join('') + '</tbody></table></div><p class="hint">Showing the first ' + issues.length + ' issues. Download the report for the full diagnostic log.</p>' :
          '<div class="empty-state">No issues in this category. 🎉</div>');
      results.classList.remove('hidden');

      $$('.tab', results).forEach(function (b) { b.onclick = function () { state.filter = b.getAttribute('data-f'); renderResults(); }; });
      $('#ig-dl-fixed', results).onclick = function () {
        var f = r.fixed;
        IG.csv.download('importguard_corrected_' + (state.name || 'file.csv').replace(/\.[^.]+$/, '') + '.csv', IG.csv.stringify(f.headers, f.rows, f.delimiter), 'text/csv;charset=utf-8');
        toast('Corrected CSV downloaded.');
      };
      $('#ig-dl-report', results).onclick = function () {
        var lines = [['severity', 'check', 'row', 'column', 'message', 'value']].concat(r.issues.map(function (i) { return [i.severity, i.type, i.row, i.column, i.message, i.value]; }));
        IG.csv.download('importguard_report.csv', IG.csv.stringify(lines[0], lines.slice(1)), 'text/csv;charset=utf-8');
        toast('Diagnostic report downloaded.');
      };
      $('#ig-copy', results).onclick = function () {
        var txt = 'ImportGuard report — ' + (state.name || 'file') + '\n' + r.profile + '\nRows: ' + c.rows + ' | Errors: ' + c.errors + ' | Warnings: ' + c.warnings + ' | Ready: ' + r.readiness + '%';
        if (navigator.clipboard) navigator.clipboard.writeText(txt).then(function () { toast('Summary copied.'); });
        else toast('Clipboard unavailable in this browser.');
      };
    }
  }

  /* ---------------- Column mapper ---------------- */
  var templates = {
    shopify: ['Title', 'Handle', 'Body HTML', 'Vendor', 'Product Category', 'Type', 'Tags', 'Published', 'Option1 Name', 'Option1 Value', 'Variant SKU', 'Variant Price', 'Variant Inventory Qty', 'Image Src'],
    woocommerce: ['Name', 'SKU', 'Regular price', 'Stock', 'Category', 'Published', 'Short description', 'Images'],
    hubspot: ['Email', 'First Name', 'Last Name', 'Phone Number', 'Company', 'Website'],
    salesforce: ['Last Name', 'First Name', 'Company', 'Email', 'Phone', 'Title', 'Street', 'City'],
    generic: ['ID', 'Name', 'Email', 'Phone', 'Price', 'Quantity', 'Date', 'URL']
  };

  function renderMapper(root) {
    var state = { table: null, name: '', map: {} };
    root.innerHTML =
      '<div class="workbench"><div class="wb-head"><div><h2>CSV column mapping studio</h2>' +
      '<p class="sub">Map your source columns to a destination template and download a ready-to-import file.</p></div>' +
      '<div class="wb-badge">● No data uploaded</div></div><div class="wb-body">' +
      '<div class="field"><label for="ig-template">Destination template</label><select id="ig-template">' +
      Object.keys(templates).map(function (k) { return '<option value="' + k + '">' + esc(IG.csv.profile(k).label) + '</option>'; }).join('') + '</select></div>' +
      '<div class="drop" tabindex="0"><div><div class="drop-icon">⇄</div><strong>Drop a source CSV or Excel file here</strong><span>The first row is treated as headers</span></div></div>' +
      '<input type="file" accept=".csv,.tsv,.txt,.xlsx,.xls" class="hidden">' +
      '<div class="controls"><button class="btn" id="ig-sample">Use sample data</button><button class="btn ghost" id="ig-reset">Reset</button></div>' +
      '<p class="hint" id="ig-hint">Mappings are suggested automatically by column name — change any of them with the dropdowns.</p>' +
      '<div class="results hidden" id="ig-results"></div></div></div>';

    var results = $('#ig-results', root);
    function setTable(text, name) {
      state.table = IG.csv.table(text); state.name = name; state.map = {};
      if (!state.table.headers.length) { toast('No headers found.'); return; }
      results.classList.add('hidden');
      $('#ig-hint', root).textContent = name + ' · ' + state.table.headers.length + ' columns · ' + state.table.rows.length + ' rows';
      suggest();
      render();
    }
    function suggest() {
      var dest = $('#ig-template', root).value, p = IG.csv.profile(dest);
      templates[dest].forEach(function (target) {
        var targetN = IG.csv.norm(target);
        for (var i = 0; i < state.table.headers.length; i++) {
          var src = state.table.headers[i], srcN = IG.csv.norm(src);
          var alias = p.aliases && p.aliases[srcN];
          if (srcN === targetN || (alias && IG.csv.norm(alias) === targetN)) { state.map[target] = src; return; }
        }
        for (var j = 0; j < state.table.headers.length; j++) {
          var s = IG.csv.norm(state.table.headers[j]);
          if (s && (s.indexOf(targetN) !== -1 || targetN.indexOf(s) !== -1) && s.length > 2) { state.map[target] = state.table.headers[j]; return; }
        }
      });
    }
    function render() {
      var dest = $('#ig-template', root).value;
      results.innerHTML =
        '<div class="result-note"><b>' + esc(IG.csv.profile(dest).label) + '</b> template · ' + templates[dest].length + ' destination fields. ' +
        Object.keys(state.map).filter(function (k) { return state.map[k]; }).length + ' fields mapped automatically.</div>' +
        '<div class="mapgrid">' + templates[dest].map(function (t) {
          return '<div class="maprow"><label>' + esc(t) + '</label><select data-target="' + esc(t) + '">' +
            '<option value="">— not mapped —</option>' + state.table.headers.map(function (h) { return '<option value="' + esc(h) + '"' + (state.map[t] === h ? ' selected' : '') + '>' + esc(h) + '</option>'; }).join('') +
            '</select><small>' + (state.map[t] ? 'Source: ' + esc(state.map[t]) : 'Optional / fill manually') + '</small></div>';
        }).join('') + '</div>' +
        '<div class="controls"><button class="btn primary" id="ig-apply">Apply mapping & preview →</button>' +
        '<button class="btn" id="ig-dl">↓ Download mapped CSV</button></div><div id="ig-preview"></div>';
      results.classList.remove('hidden');
      $$('select[data-target]', results).forEach(function (sel) {
        sel.onchange = function () {
          var t = sel.getAttribute('data-target');
          if (sel.value) state.map[t] = sel.value; else delete state.map[t];
          render();
        };
      });
      $('#ig-apply', results).onclick = preview;
      $('#ig-dl', results).onclick = function () {
        var m = build();
        IG.csv.download('importguard_mapped_' + $('#ig-template', root).value + '.csv', IG.csv.stringify(m.headers, m.rows), 'text/csv;charset=utf-8');
        toast('Mapped CSV downloaded.');
      };
      preview();
    }
    function build() {
      var d = $('#ig-template', root).value, target = templates[d];
      var rows = state.table.rows.map(function (r) {
        return target.map(function (t) {
          var src = state.map[t];
          if (!src) return '';
          var idx = state.table.headers.indexOf(src);
          return idx === -1 ? '' : (r[idx] == null ? '' : r[idx]);
        });
      });
      return { headers: target, rows: rows };
    }
    function preview() {
      var m = build(), el = $('#ig-preview', results);
      if (!el) return;
      el.innerHTML = '<div class="tablewrap" style="margin-top:16px"><table><thead><tr>' + m.headers.map(function (h) { return '<th>' + esc(h) + '</th>'; }).join('') + '</tr></thead><tbody>' +
        m.rows.slice(0, 5).map(function (r) { return '<tr>' + r.map(function (v) { return '<td class="mono">' + esc(String(v).slice(0, 40)) + '</td>'; }).join('') + '</tr>'; }).join('') +
        '</tbody></table></div><p class="hint">Preview: first ' + Math.min(5, m.rows.length) + ' of ' + m.rows.length + ' rows. Unmapped fields will be empty.</p>';
    }
    bindDrop(root, function (file) {
      readFile(file).then(function (text) { setTable(text, file.name); }).catch(function (e) { toast(e.message || 'Could not read file.'); });
    });
    $('#ig-template', root).onchange = function () { state.map = {}; if (state.table) { suggest(); render(); } };
    $('#ig-sample', root).onclick = function () { setTable(sampleFor($('#ig-template', root).value), 'sample_source.csv'); };
    $('#ig-reset', root).onclick = function () { state.table = null; results.classList.add('hidden'); $('input[type=file]', root).value = ''; $('#ig-hint', root).textContent = 'Upload a source file to begin.'; };
  }

  /* ---------------- Data type checker ---------------- */
  function renderTypeChecker(root) {
    var state = { table: null, name: '' };
    root.innerHTML =
      '<div class="workbench"><div class="wb-head"><div><h2>Data type & date checker</h2>' +
      '<p class="sub">Find mixed column types, numbers stored as text and inconsistent date formats.</p></div>' +
      '<div class="wb-badge">● Local analysis</div></div><div class="wb-body">' +
      '<div class="drop" tabindex="0"><div><div class="drop-icon">⌗</div><strong>Drop a CSV or Excel file here</strong><span>We profile every column and flag inconsistencies</span></div></div>' +
      '<input type="file" accept=".csv,.tsv,.txt,.xlsx,.xls" class="hidden">' +
      '<div class="controls"><button class="btn" id="ig-sample">Use sample data</button><button class="btn ghost" id="ig-reset">Reset</button></div>' +
      '<p class="hint" id="ig-hint">Numbers stored as text are the #1 cause of failed imports and broken formulas.</p>' +
      '<div class="results hidden" id="ig-results"></div></div></div>';
    var results = $('#ig-results', root);

    function kind(v) {
      if (/^-?\d+$/.test(v)) return 'integer';
      if (/^-?\d+[.,]\d+$/.test(v)) return 'decimal';
      if (IG.csv.parseDate(v)) return 'date';
      if (/^(true|false|yes|no|0|1)$/i.test(v)) return 'boolean';
      return 'text';
    }
    function setTable(text, name) {
      state.table = IG.csv.table(text); state.name = name;
      if (!state.table.headers.length) { toast('No headers found.'); return; }
      $('#ig-hint', root).textContent = name + ' · ' + state.table.headers.length + ' columns · ' + state.table.rows.length + ' rows';
      render();
    }
    function render() {
      var t = state.table, problems = 0;
      var details = t.headers.map(function (h, ci) {
        var counts = {}, sample = {}, nonempty = 0, dates = {};
        t.rows.forEach(function (r) {
          var v = String(r[ci] == null ? '' : r[ci]).trim();
          if (!v) return;
          nonempty++; var k = kind(v); counts[k] = (counts[k] || 0) + 1; sample[k] = v;
          var d = IG.csv.parseDate(v); if (d) dates[d.fmt] = (dates[d.fmt] || 0) + 1;
        });
        var keys = Object.keys(counts);
        var dominant = keys.sort(function (a, b) { return counts[b] - counts[a]; })[0] || 'empty';
        var issue = '', fixable = false;
        if (keys.length > 1) {
          issue = 'Mixed types: ' + keys.map(function (k) { return k + ' (' + counts[k] + ')'; }).join(', ');
          fixable = true; problems++;
        } else if ((dominant === 'integer' || dominant === 'decimal') && t.rows.some(function (r) { return /^\s|\s$/.test(String(r[ci] || '')); })) {
          issue = 'Numbers with extra whitespace'; fixable = true; problems++;
        } else if (dominant === 'date' && Object.keys(dates).length > 1) {
          issue = 'Mixed date formats: ' + Object.keys(dates).join(', '); fixable = true; problems++;
        }
        return { h: h, dominant: dominant, nonempty: nonempty, issue: issue, fixable: fixable, sample: sample[dominant] || '—' };
      });
      results.innerHTML =
        '<div class="summary"><div class="stat"><span>Columns</span><b>' + t.headers.length + '</b></div>' +
        '<div class="stat"><span>Rows</span><b>' + fmt(t.rows.length) + '</b></div>' +
        '<div class="stat bad"><span>Flagged columns</span><b>' + problems + '</b></div>' +
        '<div class="stat good"><span>Processing</span><b style="font-size:17px">Browser</b></div></div>' +
        '<div class="tablewrap" style="margin-top:16px"><table><thead><tr><th>Column</th><th>Detected</th><th>Filled</th><th>Example</th><th>Issue</th></tr></thead><tbody>' +
        details.map(function (d) {
          return '<tr><td><b>' + esc(d.h) + '</b></td><td><span class="badge ' + (d.issue ? 'warn' : 'ok') + '">' + esc(d.dominant) + '</span></td>' +
            '<td class="mono">' + d.nonempty + '</td><td class="mono">' + esc(d.sample) + '</td><td>' + (d.issue ? esc(d.issue) : '<span style="color:var(--dim)">Consistent</span>') + '</td></tr>';
        }).join('') + '</tbody></table></div>' +
        '<div class="controls"><button class="btn primary" id="ig-fix">Auto-fix & download CSV ↓</button></div>' +
        '<p class="hint">Auto-fix trims cells, converts numeric-looking text to clean numbers and normalizes dates to YYYY-MM-DD.</p>';
      results.classList.remove('hidden');
      $('#ig-fix', results).onclick = function () {
        var fixed = t.rows.map(function (r) {
          return r.map(function (cell) {
            var v = String(cell == null ? '' : cell).trim();
            if (!v) return '';
            var d = IG.csv.parseDate(v);
            if (d && /[\/\-.]/.test(v)) return d.iso;
            if (/^-?\d+[.,]\d+$/.test(v)) return v.replace(',', '.');
            if (/^-?\d+$/.test(v)) return v;
            return v;
          });
        });
        IG.csv.download('importguard_types_fixed.csv', IG.csv.stringify(t.headers, fixed, t.delimiter), 'text/csv;charset=utf-8');
        toast('Cleaned CSV downloaded.');
      };
    }
    bindDrop(root, function (file) { readFile(file).then(function (text) { setTable(text, file.name); }).catch(function (e) { toast(e.message || 'Could not read file.'); }); });
    $('#ig-sample', root).onclick = function () { setTable(sampleFor('generic'), 'sample_types.csv'); };
    $('#ig-reset', root).onclick = function () { state.table = null; results.classList.add('hidden'); $('input[type=file]', root).value = ''; $('#ig-hint', root).textContent = 'Upload a file to profile its columns.'; };
  }

  /* ---------------- Encoding repair ---------------- */
  function renderEncoding(root) {
    root.innerHTML =
      '<div class="workbench"><div class="wb-head"><div><h2>CSV encoding & formatting repair</h2>' +
      '<p class="sub">Fix mojibake, BOM marks, stray whitespace and mixed line endings.</p></div>' +
      '<div class="wb-badge">● Paste or upload</div></div><div class="wb-body">' +
      '<div class="field"><label>Upload a file (optional — you can also paste below)</label><input type="file" accept=".csv,.tsv,.txt,.xlsx,.xls" class="fileinput" style="width:100%;padding:10px;border:1px solid var(--line);border-radius:11px;background:#091221;color:var(--text)"></div>' +
      '<div class="checkrow"><input type="checkbox" id="ig-moji" checked><label for="ig-moji">Repair mojibake (e.g. <code>cafÃ©</code> → <code>café</code>)</label></div>' +
      '<div class="checkrow"><input type="checkbox" id="ig-bom" checked><label for="ig-bom">Remove UTF-8 BOM</label></div>' +
      '<div class="checkrow"><input type="checkbox" id="ig-trim" checked><label for="ig-trim">Trim spaces inside cells</label></div>' +
      '<div class="checkrow"><input type="checkbox" id="ig-lines" checked><label for="ig-lines">Normalize line endings to CRLF</label></div>' +
      '<div class="checkrow"><input type="checkbox" id="ig-empty" checked><label for="ig-empty">Remove completely empty rows</label></div>' +
      '<div class="grid two" style="margin-top:18px"><div><div class="field"><label>Before</label><textarea id="ig-before" spellcheck="false" placeholder="Paste messy CSV here…"></textarea></div></div>' +
      '<div><div class="field"><label>After (live preview)</label><textarea id="ig-after" spellcheck="false" readonly></textarea></div></div></div>' +
      '<div class="controls"><button class="btn primary" id="ig-dl">↓ Download repaired CSV</button>' +
      '<button class="btn" id="ig-copy">Copy cleaned text</button><button class="btn ghost" id="ig-sample">Use sample data</button></div>' +
      '<p class="hint" id="ig-hint">Changes are previewed live. Download keeps the original delimiter.</p></div></div>';

    var before = $('#ig-before', root), after = $('#ig-after', root);
    function trimField(field) {
      var t = field.trim();
      if (t.length >= 2 && t.charAt(0) === '"' && t.charAt(t.length - 1) === '"') return '"' + t.slice(1, -1).trim() + '"';
      return t;
    }
    function trimLine(line, delim) {
      var fields = [], cur = '', quoted = false;
      for (var i = 0; i < line.length; i++) {
        var ch = line.charAt(i);
        if (quoted) {
          cur += ch;
          if (ch === '"' && line.charAt(i + 1) === '"') cur += line.charAt(++i);
          else if (ch === '"') quoted = false;
        } else if (ch === '"' && cur === '') { quoted = true; cur += ch; }
        else if (ch === delim) { fields.push(trimField(cur)); cur = ''; }
        else cur += ch;
      }
      fields.push(trimField(cur));
      return fields.join(delim);
    }
    function fix() {
      var text = before.value;
      var d = IG.csv.detectDelimiter(text);
      if ($('#ig-bom', root).checked) text = text.replace(/^\uFEFF/, '');
      if ($('#ig-moji', root).checked) text = IG.csv.fixMojibake(text);
      text = text.replace(/\r\n|\r|\n/g, '\n');
      if ($('#ig-empty', root).checked) text = text.split('\n').filter(function (l) { return l.trim() !== ''; }).join('\n');
      if ($('#ig-trim', root).checked) text = text.split('\n').map(function (line) { return trimLine(line, d); }).join('\n');
      if ($('#ig-lines', root).checked) text = text.replace(/\n/g, '\r\n');
      return text;
    }
    function update() { after.value = fix(); }
    ['ig-moji', 'ig-bom', 'ig-trim', 'ig-lines', 'ig-empty'].forEach(function (id) { $('#' + id, root).onchange = update; });
    before.oninput = update;
    $('.fileinput', root).onchange = function (e) {
      var f = e.target.files[0]; if (!f) return;
      readFile(f).then(function (text) { before.value = text; update(); $('#ig-hint', root).textContent = f.name + ' loaded · preview updated'; }).catch(function (err) { toast(err.message || 'Could not read file.'); });
    };
    $('#ig-sample', root).onclick = function () {
      before.value = '\uFEFFproduct,name,note,price\nP1,CafÃ© Special,"  sweet  ",4.50\nP2,CrÃ¨me BrÃ»lÃ©e,rich,5.00\n\nP3,NAME,FIX ME,7.25\n';
      update(); toast('Sample messy data loaded.');
    };
    $('#ig-dl', root).onclick = function () {
      if (!after.value) { toast('Nothing to download yet.'); return; }
      IG.csv.download('importguard_repaired.csv', after.value, 'text/csv;charset=utf-8');
    };
    $('#ig-copy', root).onclick = function () {
      if (navigator.clipboard) navigator.clipboard.writeText(after.value).then(function () { toast('Cleaned text copied.'); });
      else toast('Clipboard unavailable.');
    };
    update();
  }

  function init() {
    initChrome();
    $$('[data-ig]').forEach(function (root) {
      var type = root.getAttribute('data-ig');
      if (type === 'validator') renderValidator(root, { platform: root.getAttribute('data-platform') || null });
      else if (type === 'mapper') renderMapper(root);
      else if (type === 'types') renderTypeChecker(root);
      else if (type === 'encoding') renderEncoding(root);
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
