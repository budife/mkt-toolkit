/* File Diff — compare two file versions and show what changed.
 *
 * Supports text/code, .docx/.odt (JSZip), .xlsx/.xls (SheetJS) and .pdf
 * (pdf.js) by turning each into plain text first, then running the line diff
 * in diff-engine.js. Everything runs locally; files never leave the browser.
 */
(function () {
  'use strict';

  var state = {
    oldFile: null,
    newFile: null,
    oldName: '',
    newName: '',
    oldKind: '',
    newKind: '',
    oldVisual: '',
    newVisual: '',
    visualKind: '',
    result: null,
    visualMeta: null,
    visualRendered: false,
    mode: 'text'
  };

  var els = {};

  function $(id) { return document.getElementById(id); }

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }

  function humanSize(bytes) {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1048576) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / 1048576).toFixed(2) + ' MB';
  }

  function setStatus(message, isError) {
    els.status.textContent = message;
    els.status.classList.toggle('is-error', !!isError);
  }

  function syncCompactNames() {
    if (!els.compactOld || !els.compactNew) return;
    els.compactOld.textContent = state.oldName || '';
    els.compactNew.textContent = state.newName || '';
  }

  function collapseControls() {
    if (!els.controls || !els.compact) return;
    if (!state.oldFile || !state.newFile) return;
    syncCompactNames();
    els.controls.hidden = true;
    els.compact.hidden = false;
    if (els.expand) {
      els.expand.textContent = 'Ubah File ▾';
      els.expand.setAttribute('aria-expanded', 'false');
    }
  }

  function expandControls() {
    if (!els.controls || !els.compact) return;
    els.controls.hidden = false;
    els.compact.hidden = true;
    if (els.expand) {
      els.expand.textContent = 'Expand';
      els.expand.setAttribute('aria-expanded', 'true');
    }
  }

  function toggleControls() {
    if (!els.controls || !els.compact) return;
    if (!els.controls.hidden) collapseControls();
    else expandControls();
  }

  function enterFullscreen() {
    if (!els.results || !els.fullscreen) return;
    if (els.results.classList.contains('is-fullscreen')) return;
    els.results.classList.add('is-fullscreen');
    els.fullscreen.setAttribute('aria-pressed', 'true');
    els.fullscreen.textContent = '⛶ Exit Fullscreen';
    els.fullscreen.title = 'Keluar dari layar penuh (Esc)';
  }

  function exitFullscreen() {
    if (!els.results || !els.fullscreen) return;
    els.results.classList.remove('is-fullscreen');
    els.fullscreen.setAttribute('aria-pressed', 'false');
    els.fullscreen.textContent = '⛶ Fullscreen';
    els.fullscreen.title = 'Layar penuh hasil';
  }

  function toggleFullscreen() {
    if (!els.results || !els.fullscreen) return;
    if (els.results.classList.contains('is-fullscreen')) exitFullscreen();
    else enterFullscreen();
  }

  function loadLibrary(src) {
    if (window.MKT_LOAD_LIB) return window.MKT_LOAD_LIB(src);
    return Promise.resolve();
  }

  function ensureLib(src, globalName) {
    if (window[globalName]) return Promise.resolve();
    return loadLibrary(src);
  }

  /* ---------- extraction ---------- */

  function readText(file) {
    return file.arrayBuffer().then(function (buffer) {
      return new TextDecoder('utf-8').decode(buffer);
    });
  }

  function docxText(buffer) {
    return ensureLib('libs/jszip.min.js', 'JSZip').then(function () {
      return new Promise(function (resolve, reject) {
        var zip = new JSZip();
        zip.loadAsync(buffer).then(function (loaded) {
          var entry = loaded.file('word/document.xml');
          if (!entry) return reject(new Error('Tidak ada word/document.xml di file ini.'));
          return entry.async('string').then(function (xml) {
            var parser = new DOMParser();
            var doc = parser.parseFromString(xml, 'application/xml');
            var parts = [];
            var paragraphs = doc.getElementsByTagName('w:p');
            for (var i = 0; i < paragraphs.length; i += 1) {
              var text = '';
              var nodes = paragraphs[i].getElementsByTagName('w:t');
              for (var j = 0; j < nodes.length; j += 1) text += nodes[j].textContent;
              if (text.trim() !== '') parts.push(text);
            }
            if (!parts.length) {
              var body = doc.getElementsByTagName('w:body')[0];
              if (body) parts.push(body.textContent.replace(/\s+/g, ' ').trim());
            }
            resolve(parts.join('\n'));
          });
        }, reject);
      });
    });
  }

  function sheetText(buffer) {
    return ensureLib('libs/xlsx.full.min.js', 'XLSX').then(function () {
      var workbook = window.XLSX.read(new Uint8Array(buffer), { type: 'array' });
      return window.MKT_DIFF.workbookToText(workbook, window.XLSX);
    });
  }

  function pdfText(buffer) {
    return ensureLib('libs/pdf.worker.min.js', 'pdfjsWorker')
      .then(function () { return ensureLib('libs/pdf.min.js', 'pdfjsLib'); })
      .then(function () {
        var loadingTask = window.pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
        return loadingTask.promise.then(function (pdf) {
          var pages = [];
          var chain = Promise.resolve();
          var loadPage = function (pageNumber) {
            return pdf.getPage(pageNumber).then(function (page) {
              return page.getTextContent().then(function (content) {
                pages.push(renderPdfPage(content, pageNumber, pdf.numPages));
              });
            });
          };
          for (var index = 1; index <= pdf.numPages; index += 1) {
            chain = chain.then(loadPage.bind(null, index));
          }
          return chain.then(function () {
            return pages.join('\n\n');
          });
        });
      });
  }

  function renderPdfPage(content, pageNumber, totalPages) {
    var lines = [];
    var current = [];
    var lastY = null;
    var lastX = null;
    var lastText = '';
    var lastWidth = 0;

    content.items.forEach(function (item) {
      if (!item.str) return;
      var x = item.transform[4];
      var y = Math.round(item.transform[5]);
      var size = item.height || 10;

      if (lastY !== null && Math.abs(y - lastY) > Math.max(2, size * 0.5)) {
        lines.push(current.join('').trim());
        current = [];
        lastY = null;
        lastText = '';
        lastWidth = 0;
      }

      if (lastY !== null && current.length) {
        var gap = x - (lastX + lastWidth);
        var threshold = Math.max(1.5, size * 0.22);
        if (gap > threshold && !/\s$/.test(lastText) && !/^\s/.test(item.str)) current.push(' ');
      }

      current.push(item.str);
      lastY = y;
      lastX = x;
      lastText = item.str;
      lastWidth = item.width || Math.max(item.str.length * size * 0.5, 1);
    });

    if (current.length) lines.push(current.join('').trim());
    var text = lines.filter(function (line) { return line.trim() !== ''; }).join('\n');
    return '===== Halaman ' + pageNumber + ' dari ' + totalPages + ' =====\n' + text;
  }

  function visualKindFor(file, kind) {
    if (kind === 'pdf') return 'pdf';
    if (kind === 'doc' && /\.docx$/i.test(file.name)) return 'doc';
    if (/\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(file.name)) return 'image';
    return '';
  }

  function extract(file) {
    var kind = window.MKT_DIFF.kindOf(file.name);
    if (/\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(file.name)) return Promise.resolve({ text: '', kind: 'image' });
    var buffer = function () { return file.arrayBuffer(); };
    if (kind === 'pdf') return buffer().then(pdfText).then(function (text) { return { text: text, kind: 'pdf' }; });
    if (kind === 'doc') return buffer().then(docxText).then(function (text) { return { text: text, kind: 'doc' }; });
    if (kind === 'sheet') return buffer().then(sheetText).then(function (text) { return { text: text, kind: 'sheet' }; });
    if (kind === 'table') {
      // CSV/TSV keep their raw lines: no need to rebuild the row syntax.
      return readText(file).then(function (text) { return { text: text, kind: 'table' }; });
    }
    return readText(file).then(function (text) { return { text: text, kind: 'text' }; });
  }

  /* ---------- reading helpers ---------- */

  /* Section markers produced by the extractors: a sheet block or a PDF page. */
  function sectionOf(text) {
    var sheet = /^## Sheet: (.+)$/.exec(text);
    if (sheet) return 'Sheet · ' + sheet[1];
    var page = /^===== Halaman (\d+) dari (\d+) =====$/.exec(text);
    if (page) return 'Halaman ' + page[1] + ' dari ' + page[2];
    return null;
  }

  /* Spreadsheet rows arrive as "R12: a | b"; show 12 in the gutter instead. */
  function splitSheetRow(text) {
    var match = /^R(\d+): ?([\s\S]*)$/.exec(text);
    return match ? { num: match[1], text: match[2] } : null;
  }

  function trimSheetPrefix(tokens) {
    if (!tokens.length) return { num: null, tokens: tokens };
    var match = /^R(\d+):$/.exec(tokens[0].text);
    if (!match) return { num: null, tokens: tokens };
    var rest = tokens.slice(1);
    if (rest.length && /^\s+$/.test(rest[0].text)) rest = rest.slice(1);
    return { num: match[1], tokens: rest };
  }

  /* ---------- rendering ---------- */

  function renderSection(label) {
    var wrap = el('div', 'diff-section');
    wrap.appendChild(el('span', 'diff-section-label', label));
    return wrap;
  }

  function renderRow(num, text, type) {
    var row = el('div', 'diff-row ' + type);
    row.appendChild(el('span', 'diff-num', num == null ? '' : String(num)));
    row.appendChild(el('span', 'diff-cell', text));
    return row;
  }

  /* One line of the result: old pane on the left, new pane on the right. */
  function renderPane(num, tokens, side) {
    var pane = el('div', 'diff-side ' + side);
    pane.appendChild(el('span', 'diff-num', num == null ? '' : String(num)));
    var cell = el('span', 'diff-cell');
    if (tokens) {
      tokens.forEach(function (token) {
        cell.appendChild(el('span', token.changed ? 'tok ' + (side === 'old' ? 'del' : 'ins') : 'tok', token.text));
      });
    }
    pane.appendChild(cell);
    return pane;
  }

  function paneForRow(row, line, side) {
    if (!row) {
      var empty = el('div', 'diff-side ' + side + ' is-empty');
      empty.appendChild(el('span', 'diff-num', ''));
      empty.appendChild(el('span', 'diff-cell', '—'));
      return empty;
    }
    var num = side === 'old' ? row.oldNumber : row.newNumber;
    var sheetRow = splitSheetRow(row.text);
    var tokens = side === 'old' ? line.leftWords : line.rightWords;
    if (tokens) {
      var trimmed = trimSheetPrefix(tokens);
      return renderPane(trimmed.num != null ? trimmed.num : num, trimmed.tokens, side);
    }
    return renderPane(sheetRow ? sheetRow.num : num, null, side);
  }

  function renderChange(line) {
    var wrap = el('div', 'diff-change');
    wrap.appendChild(paneForRow(line.left, line, 'old'));
    wrap.appendChild(paneForRow(line.right, line, 'new'));
    return wrap;
  }

  function renderColumnHead() {
    var head = el('div', 'diff-cols-head');
    head.appendChild(el('span', 'diff-cols-pane old', 'Lama'));
    head.appendChild(el('span', 'diff-cols-pane new', 'Baru'));
    return head;
  }

  function renderRows(result) {
    var fragment = document.createDocumentFragment();
    result.hunks.forEach(function (hunk, index) {
      var changed = hunk.lines.filter(function (line) { return line.type !== 'equal'; }).length;
      var start = hunk.oldStart || hunk.newStart || 0;
      var head = el('div', 'diff-group-head');
      head.appendChild(el('span', 'diff-group-title', 'Perubahan ' + (index + 1)));
      head.appendChild(el('span', 'diff-group-range', changed + ' baris · mulai baris ' + start));
      fragment.appendChild(head);
      if (index === 0) fragment.appendChild(renderColumnHead());

      hunk.lines.forEach(function (line) {
        if (line.type === 'equal') {
          var text = line.left.text;
          var section = sectionOf(text);
          if (section) {
            fragment.appendChild(renderSection(section));
            return;
          }
          var sheetRow = splitSheetRow(text);
          fragment.appendChild(renderRow(
            sheetRow ? sheetRow.num : line.left.oldNumber,
            sheetRow ? sheetRow.text : text,
            'equal'
          ));
          return;
        }
        fragment.appendChild(renderChange(line));
      });
    });
    return fragment;
  }

  function renderSummary(result, meta) {
    if (!els.summary) return el('div', 'diff-summary');
    els.summary.innerHTML = '';
    els.summary.hidden = false;
    var wrap = el('div', 'diff-summary');
    [
      { cls: 'summary-chip added', text: result.added + ' baris baru' },
      { cls: 'summary-chip removed', text: result.removed + ' baris dihapus' },
      { cls: 'summary-chip neutral', text: result.unchanged + ' baris sama' }
    ].forEach(function (item) {
      wrap.appendChild(el('span', item.cls, item.text));
    });
    if (meta) wrap.appendChild(el('span', 'summary-chip meta', meta.label + ' · ' + meta.detail));
    els.summary.appendChild(wrap);
    return els.summary;
  }

  function clearOutput() {
    if (!els.textPane || !els.visualPane) return;
    els.textPane.innerHTML = '';
    els.visualPane.innerHTML = '';
    if (els.summary) els.summary.hidden = true;
  }

  function renderTextPane(result, oldText, newText) {
    els.textPane.innerHTML = '';
    if (!result || (!oldText.trim() && !newText.trim())) {
      els.textPane.appendChild(el('p', 'diff-empty',
        state.visualKind ? 'File ini tidak memuat teks yang bisa dibandingkan. Gunakan Visual Compare.' :
          'File ini tidak berisi teks yang bisa dibandingkan.'));
      return;
    }
    if (!result.added && !result.removed) {
      els.textPane.appendChild(el('p', 'diff-empty', 'Tidak ada perbedaan — kedua file isinya sama.'));
      return;
    }
    els.textPane.appendChild(renderRows(result));
  }

  function renderVisual() {
    if (!state.visualKind || !window.MKT_DIFF_VISUAL) {
      setMode('text', { silent: true });
      return;
    }
    if (state.visualRendered) return;
    state.visualRendered = true;
    els.visualPane.innerHTML = '<div class="diff-visual-loading">Menyiapkan tampilan visual…</div>';
    setStatus('Menyiapkan tampilan visual…');
    window.MKT_DIFF_VISUAL.render({
      oldFile: state.oldFile,
      newFile: state.newFile,
      kind: state.visualKind,
      mount: els.visualPane
    }).then(function (meta) {
      state.visualMeta = meta || null;
      renderSummary(state.result, state.visualMeta);
      if (state.mode === 'visual') setStatus('Selesai: tampilan visual.');
    }).catch(function (error) {
      state.visualRendered = false;
      els.visualPane.innerHTML = '';
      els.visualPane.appendChild(el('p', 'diff-empty',
        'Tampilan visual tidak dapat dibuat: ' + (error && error.message ? error.message : error)));
      setMode('text');
      setStatus('Visual fallback ke Text Diff: ' + (error && error.message ? error.message : error), true);
    });
  }

  function setMode(mode, options) {
    options = options || {};
    if (mode === 'visual' && !state.visualKind) mode = 'text';
    state.mode = mode;
    if (!els.textTab || !els.visualTab) return;
    els.textTab.classList.toggle('is-active', mode === 'text');
    els.visualTab.classList.toggle('is-active', mode === 'visual');
    els.textTab.setAttribute('aria-selected', mode === 'text' ? 'true' : 'false');
    els.visualTab.setAttribute('aria-selected', mode === 'visual' ? 'true' : 'false');
    els.textTab.disabled = !state.result;
    els.visualTab.disabled = !state.visualKind;
    els.textPane.hidden = mode !== 'text';
    els.visualPane.hidden = mode !== 'visual';
    if (mode === 'visual') renderVisual();
    else if (mode === 'text' && !state.visualRendered) els.visualPane.innerHTML = '';
  }

  function renderEmpty(message) {
    clearOutput();
    els.textPane.appendChild(el('p', 'diff-empty', message));
    setMode('text', { silent: true });
  }

  /* ---------- flow ---------- */

  function setFile(side, file) {
    if (!file) return;
    var label = $('diff-drop-' + side);
    label.querySelector('.diff-file-name').textContent = file.name;
    label.querySelector('.diff-file-meta').textContent = humanSize(file.size) + ' · ' + window.MKT_DIFF.extensionOf(file.name).toUpperCase();
    label.classList.add('has-file');
    if (side === 'old') { state.oldFile = file; state.oldName = file.name; }
    else { state.newFile = file; state.newName = file.name; }
    if (state.oldFile && state.newFile) runCompare(false);
  }

  function runCompare(shouldCollapse) {
    if (!state.oldFile || !state.newFile) return;
    setStatus('Membandingkan file…');
    els.compare.disabled = true;

    Promise.all([extract(state.oldFile), extract(state.newFile)]).then(function (results) {
      if (!window.MKT_DIFF) throw new Error('Engine diff tidak dimuat.');
      var oldText = results[0].text;
      var newText = results[1].text;
      var oldKind = results[0].kind;
      var newKind = results[1].kind;
      var oldVisual = visualKindFor(state.oldFile, oldKind);
      var newVisual = visualKindFor(state.newFile, newKind);
      var bothVisual = !!(oldVisual && newVisual && oldVisual === newVisual);

      if (!bothVisual && (!oldText.trim() || !newText.trim())) {
        throw new Error('File tidak berisi teks yang bisa dibandingkan.');
      }

      var result = window.MKT_DIFF.compareText(oldText, newText, {
        ignoreCase: els.ignoreCase.checked,
        ignoreSpace: els.ignoreSpace.checked,
        trimBlank: els.trimBlank.checked,
        context: 3
      });

      state.oldKind = oldKind;
      state.newKind = newKind;
      state.oldVisual = oldVisual;
      state.newVisual = newVisual;
      state.visualKind = bothVisual ? oldVisual : '';
      state.result = result;
      state.visualMeta = null;
      state.visualRendered = false;
      clearOutput();
      renderSummary(result);
      renderTextPane(result, oldText, newText);

      if (bothVisual) {
        setMode('visual');
        renderVisual();
      } else {
        setMode('text', { silent: true });
      }

      var hasText = !!(oldText.trim() || newText.trim());
      els.compare.disabled = false;
      els.download.disabled = !hasText;
      els.copy.disabled = !hasText;
      els.fullscreen.disabled = false;
      if (shouldCollapse === true) collapseControls();

      if (bothVisual) {
        setStatus('Selesai: bandingkan visual, atau pilih Text Diff untuk teks.');
      } else if (!result.added && !result.removed) {
        setStatus('Selesai: tidak ada perbedaan.');
      } else {
        setStatus('Selesai: ' + result.added + ' baris baru, ' + result.removed + ' baris dihapus.');
      }
    }).catch(function (error) {
      state.result = null;
      state.visualKind = '';
      state.visualRendered = false;
      state.visualMeta = null;
      els.compare.disabled = false;
      els.download.disabled = true;
      els.copy.disabled = true;
      if (els.fullscreen) els.fullscreen.disabled = true;
      expandControls();
      clearOutput();
      renderEmpty(error && error.message ? error.message : 'Gagal membandingkan file.');
      setStatus('Perbandingan gagal: ' + (error && error.message ? error.message : error), true);
    });
  }

  function reset() {
    if (els.results && els.results.classList.contains('is-fullscreen')) exitFullscreen();
    if (els.fullscreen) els.fullscreen.disabled = true;
    state.oldFile = null;
    state.newFile = null;
    state.result = null;
    state.oldKind = '';
    state.newKind = '';
    state.oldVisual = '';
    state.newVisual = '';
    state.visualKind = '';
    state.visualMeta = null;
    state.visualRendered = false;
    state.mode = 'text';
    ['old', 'new'].forEach(function (side) {
      var label = $('diff-drop-' + side);
      label.classList.remove('has-file');
      label.querySelector('.diff-file-name').textContent = side === 'old' ? 'Pilih file lama' : 'Pilih file baru';
      label.querySelector('.diff-file-meta').textContent = 'Teks, Word, Excel, PDF';
      var input = $('diff-' + side);
      if (input) input.value = '';
    });
    clearOutput();
    renderEmpty('Perbedaannya akan muncul di sini setelah dibandingkan.');
    els.compare.disabled = true;
    els.download.disabled = true;
    els.copy.disabled = true;
    expandControls();
    setStatus('Tambahkan kedua file untuk mulai.');
  }

  function reportText() {
    if (!state.result) return '';
    var out = 'File Diff — ' + state.oldName + ' vs ' + state.newName + '\n';
    out += 'Baru: ' + state.result.added + ' | Dihapus: ' + state.result.removed + '\n\n';
    state.result.hunks.forEach(function (hunk) {
      hunk.lines.forEach(function (line) {
        if (line.type === 'equal') out += '  ' + line.left.text + '\n';
        else if (line.type === 'change') out += '- ' + line.left.text + '\n+ ' + line.right.text + '\n';
        else if (line.type === 'delete') out += '- ' + line.left.text + '\n';
        else out += '+ ' + line.right.text + '\n';
      });
      out += '\n';
    });
    return out;
  }

  function downloadReport() {
    if (!state.result) return;
    var blob = new Blob([reportText()], { type: 'text/plain;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = url;
    link.download = 'file-diff-' + Date.now() + '.txt';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(function () { URL.revokeObjectURL(url); }, 0);
  }

  function copyReport() {
    if (!state.result) return;
    var text = reportText();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        setStatus('Hasil perbandingan disalin ke clipboard.');
      }, function () { setStatus('Tidak bisa menyalin. Pakai Download saja.', true); });
    } else {
      setStatus('Clipboard tidak tersedia. Pakai Download saja.', true);
    }
  }

  function bindDropzone(side, input) {
    var zone = $('diff-drop-' + side);
    zone.addEventListener('dragover', function (event) { event.preventDefault(); zone.classList.add('dragging'); });
    zone.addEventListener('dragleave', function () { zone.classList.remove('dragging'); });
    zone.addEventListener('drop', function (event) {
      event.preventDefault();
      zone.classList.remove('dragging');
      var file = event.dataTransfer.files && event.dataTransfer.files[0];
      if (file) setFile(side, file);
    });
    input.addEventListener('change', function () { if (input.files[0]) setFile(side, input.files[0]); });
  }

  function wire() {
    els = {
      output: $('diff-output'),
      summary: $('diff-summary'),
      textPane: $('diff-text-pane'),
      visualPane: $('diff-visual-pane'),
      textTab: $('diff-text-tab'),
      visualTab: $('diff-visual-tab'),
      controls: $('diff-file-controls'),
      compact: $('diff-compact'),
      compactOld: $('diff-compact-old'),
      compactNew: $('diff-compact-new'),
      expand: $('diff-expand'),
      rerun: $('diff-rerun'),
      clearCompact: $('diff-clear-compact'),
      results: $('diff-results'),
      fullscreen: $('diff-fullscreen'),
      widthToggle: $('diff-width-toggle'),
      status: $('diff-status'),
      compare: $('diff-compare'),
      download: $('diff-download'),
      copy: $('diff-copy'),
      ignoreCase: $('diff-ignore-case'),
      ignoreSpace: $('diff-ignore-space'),
      trimBlank: $('diff-trim-blank')
    };

    bindDropzone('old', $('diff-old'));
    bindDropzone('new', $('diff-new'));

    els.compare.addEventListener('click', function () { runCompare(true); });
    $('diff-reset').addEventListener('click', reset);
    els.download.addEventListener('click', downloadReport);
    els.copy.addEventListener('click', copyReport);

    els.textTab.addEventListener('click', function () { setMode('text'); });
    els.visualTab.addEventListener('click', function () { setMode('visual'); });

    els.expand.addEventListener('click', toggleControls);
    els.rerun.addEventListener('click', function () { if (state.oldFile && state.newFile) runCompare(true); else expandControls(); });
    els.clearCompact.addEventListener('click', reset);
    els.fullscreen.addEventListener('click', toggleFullscreen);
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && els.results && els.results.classList.contains('is-fullscreen')) {
        event.preventDefault();
        exitFullscreen();
      }
    });

    if (els.widthToggle) {
      els.widthToggle.addEventListener('click', function () {
        var compact = els.widthToggle.getAttribute('aria-pressed') !== 'true';
        els.widthToggle.setAttribute('aria-pressed', compact ? 'true' : 'false');
        els.widthToggle.textContent = compact ? 'Full Width' : 'Compact';
        els.widthToggle.title = compact ? 'Tampilkan layout penuh' : 'Tampilkan layout compact';
        var page = document.querySelector('.diff-page');
        if (page) {
          page.classList.toggle('is-compact', compact);
          var card = page.querySelector('.main-card');
          if (card) card.classList.toggle('is-compact', compact);
        }
      });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire);
  else wire();
}());
