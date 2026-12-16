/* File Diff — compare two file versions and highlight what changed.
 *
 * Supports text/code, .docx/.odt (JSZip), .xlsx/.xls (SheetJS) and .pdf
 * (pdf.js) by turning each into plain text first, then running the line diff
 * in diff-engine.js. Everything runs locally; files never leave the browser.
 */
(function () {
  'use strict';

  var engine = window.MKT_DIFF;
  var state = {
    oldFile: null,
    newFile: null,
    oldName: '',
    newName: '',
    result: null,
    mode: 'split'
  };

  var els = {};

  function $(id) { return document.getElementById(id); }

  function humanSize(bytes) {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1048576) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / 1048576).toFixed(2) + ' MB';
  }

  function setStatus(message, isError) {
    els.status.textContent = message;
    els.status.classList.toggle('is-error', !!isError);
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
    content.items.forEach(function (item) {
      if (!item.str) return;
      var y = Math.round(item.transform[5]);
      if (lastY !== null && Math.abs(y - lastY) > 3) {
        lines.push(current.join(' ').trim());
        current = [];
      }
      lastY = y;
      current.push(item.str);
    });
    if (current.length) lines.push(current.join(' ').trim());
    var text = lines.filter(function (line) { return line.trim() !== ''; }).join('\n');
    return '===== Halaman ' + pageNumber + ' dari ' + totalPages + ' =====\n' + text;
  }

  function extract(file) {
    var kind = window.MKT_DIFF.kindOf(file.name);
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

  /* ---------- rendering ---------- */


  function renderRows(result) {
    var fragment = document.createDocumentFragment();
    result.hunks.forEach(function (hunk) {
      var label = document.createElement('div');
      label.className = 'diff-hunk-label';
      label.textContent = '@@ -' + hunk.oldStart + ' / +' + hunk.newStart + ' @@';
      fragment.appendChild(label);

      hunk.lines.forEach(function (line) {
        if (line.type === 'equal') {
          fragment.appendChild(renderLine('equal', line.left.number != null ? line.left.number : line.left.oldNumber, line.right.number != null ? line.right.number : line.right.oldNumber, line.left.text));
          return;
        }
        if (line.type === 'change') {
          fragment.appendChild(renderChange(line));
          return;
        }
        fragment.appendChild(renderLine(line.type, line.left && line.left.oldNumber, line.right && line.right.newNumber, line.left ? line.left.text : line.right.text));
      });
    });
    return fragment;
  }

  function renderLine(type, oldNumber, newNumber, text) {
    var row = document.createElement('div');
    row.className = 'diff-line ' + type;
    row.appendChild(renderNumbers(oldNumber, newNumber));
    var code = document.createElement('div');
    code.className = 'diff-code';
    code.textContent = text;
    row.appendChild(code);
    return row;
  }

  function renderNumbers(oldNumber, newNumber) {
    var wrap = document.createElement('div');
    wrap.className = 'diff-numbers';
    wrap.appendChild(numberCell(oldNumber));
    wrap.appendChild(numberCell(newNumber));
    return wrap;
  }

  function numberCell(number) {
    var cell = document.createElement('span');
    cell.className = 'diff-number';
    cell.textContent = number == null ? '' : String(number);
    return cell;
  }

  function renderChange(line) {
    var row = document.createElement('div');
    row.className = 'diff-line change';
    row.appendChild(renderNumbers(line.left.oldNumber, line.right.newNumber));

    var pair = document.createElement('div');
    pair.className = 'diff-change-pair';

    var left = document.createElement('div');
    left.className = 'diff-side diff-old';
    line.leftWords.forEach(function (token) {
      var span = document.createElement('span');
      span.className = token.changed ? 'tok del' : 'tok';
      span.textContent = token.text;
      left.appendChild(span);
    });

    var right = document.createElement('div');
    right.className = 'diff-side diff-new';
    line.rightWords.forEach(function (token) {
      var span = document.createElement('span');
      span.className = token.changed ? 'tok ins' : 'tok';
      span.textContent = token.text;
      right.appendChild(span);
    });

    pair.appendChild(left);
    pair.appendChild(right);
    row.appendChild(pair);
    return row;
  }

  function renderSummary(result) {
    var wrap = document.createElement('div');
    wrap.className = 'diff-summary';
    [
      { cls: 'summary-chip added', text: '+' + result.added + ' added' },
      { cls: 'summary-chip removed', text: '-' + result.removed + ' removed' },
      { cls: 'summary-chip', text: result.unchanged + ' unchanged' }
    ].forEach(function (item) {
      var chip = document.createElement('span');
      chip.className = item.cls;
      chip.textContent = item.text;
      wrap.appendChild(chip);
    });
    return wrap;
  }

  function renderEmpty(message) {
    els.output.innerHTML = '';
    var p = document.createElement('p');
    p.className = 'diff-empty';
    p.textContent = message;
    els.output.appendChild(p);
  }

  /* ---------- flow ---------- */

  function setFile(side, file) {
    if (!file) return;
    var suffix = side === 'old' ? 'Old' : 'New';
    var label = $('diff-drop-' + suffix.toLowerCase());
    label.querySelector('.diff-file-name').textContent = file.name;
    label.querySelector('.diff-file-meta').textContent = humanSize(file.size) + ' · ' + window.MKT_DIFF.extensionOf(file.name).toUpperCase();
    label.classList.add('has-file');
    if (side === 'old') state.oldFile = file; else state.newFile = file;
    state[side === 'old' ? 'oldName' : 'newName'] = file.name;
    maybeCompare();
  }

  function maybeCompare() {
    if (!state.oldFile || !state.newFile) return;
    runCompare();
  }

  function runCompare() {
    if (!state.oldFile || !state.newFile) return;
    setStatus('Membandingkan file…');
    els.compare.disabled = true;

    var oldFile = state.oldFile;
    var newFile = state.newFile;

    Promise.all([extract(oldFile), extract(newFile)]).then(function (results) {
      if (!window.MKT_DIFF) throw new Error('Engine diff tidak dimuat.');
      var oldText = results[0].text;
      var newText = results[1].text;
      if (!oldText.trim() && !newText.trim()) throw new Error('File tidak berisi teks yang bisa dibandingkan.');

      var result = window.MKT_DIFF.compareText(oldText, newText, {
        ignoreCase: els.ignoreCase.checked,
        ignoreSpace: els.ignoreSpace.checked,
        trimBlank: els.trimBlank.checked,
        context: 3
      });

      state.result = result;
      els.output.innerHTML = '';
      els.output.appendChild(renderSummary(result));
      els.output.appendChild(renderRows(result));
      applyMode();
      els.compare.disabled = false;
      setStatus('Selesai: ' + result.added + ' baris baru, ' + result.removed + ' baris dihapus.');
      els.download.disabled = false;
      els.copy.disabled = false;
    }).catch(function (error) {
      els.compare.disabled = false;
      els.download.disabled = true;
      els.copy.disabled = true;
      els.output.innerHTML = '';
      renderEmpty(error && error.message ? error.message : 'Gagal membandingkan file.');
      setStatus('Perbandingan gagal: ' + (error && error.message ? error.message : error), true);
    });
  }

  function reset() {
    state.oldFile = null;
    state.newFile = null;
    state.result = null;
    ['old', 'new'].forEach(function (side) {
      var suffix = side === 'old' ? 'Old' : 'New';
      var label = $('diff-drop-' + suffix.toLowerCase());
      label.classList.remove('has-file');
      label.querySelector('.diff-file-name').textContent = 'Tidak ada file';
      label.querySelector('.diff-file-meta').textContent = 'Drop file di sini';
      var input = $('diff-' + side);
      if (input) input.value = '';
    });
    els.output.innerHTML = '';
    renderEmpty('Differences will appear here after comparing.');
    els.compare.disabled = true;
    els.download.disabled = true;
    els.copy.disabled = true;
    setStatus('Add both files to begin.');
  }

  function reportText() {
    if (!state.result) return '';
    var header = 'File Diff — ' + state.oldName + ' vs ' + state.newName + '\n';
    header += 'Added: ' + state.result.added + ' | Removed: ' + state.result.removed + '\n\n';
    state.result.hunks.forEach(function (hunk) {
      header += '@@ -' + hunk.oldStart + ' / +' + hunk.newStart + ' @@\n';
      hunk.lines.forEach(function (line) {
        if (line.type === 'equal') header += ' ' + line.left.text;
        else if (line.type === 'change') header += '- ' + line.left.text + '\n+ ' + line.right.text;
        else if (line.type === 'delete') header += '- ' + line.left.text;
        else header += '+ ' + line.right.text;
      });
      header += '\n';
    });
    return header;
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
        setStatus('Diff copied to clipboard.');
      }, function () { setStatus('Could not copy. Use download instead.', true); });
    } else {
      setStatus('Clipboard not available. Use download instead.', true);
    }
  }

  function bindDropzone(id, side, input) {
    var zone = $(id);
    zone.addEventListener('click', function () { input.click(); });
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

  function applyMode() {
    if (!els.output) return;
    els.output.classList.toggle('mode-split', state.mode === 'split');
  }

  function wire() {
    els = {
      output: $('diff-output'),
      status: $('diff-status'),
      compare: $('diff-compare'),
      download: $('diff-download'),
      copy: $('diff-copy'),
      ignoreCase: $('diff-ignore-case'),
      ignoreSpace: $('diff-ignore-space'),
      trimBlank: $('diff-trim-blank'),
      mode: $('diff-mode')
    };

    bindDropzone('diff-drop-old', 'old', $('diff-old'));
    bindDropzone('diff-drop-new', 'new', $('diff-new'));

    els.compare.addEventListener('click', runCompare);
    $('diff-reset').addEventListener('click', reset);
    els.download.addEventListener('click', downloadReport);
    els.copy.addEventListener('click', copyReport);
    els.mode.addEventListener('change', function () {
      state.mode = els.mode.value;
      if (state.result) renderRows(state.result);
      applyMode();
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire);
  else wire();
}());
