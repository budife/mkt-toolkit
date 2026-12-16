/* File Diff — dependency-free line diff plus document text extraction.
 *
 * Pure functions only: no DOM, no browser globals at module scope, so the
 * node tests can require this file directly. The browser entry (apps/diff.js)
 * wires the UI and calls these helpers.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.MKT_DIFF = api;
}(typeof window !== 'undefined' ? window : null, function () {
  'use strict';

  /* ---------- normalisation ---------- */

  function normalizeLines(text) {
    return String(text == null ? '' : text)
      .replace(/\r\n?/g, '\n')
      .replace(/\u00a0/g, ' ')
      .split('\n');
  }

  function collapseSpaces(text) {
    return String(text).replace(/[ \t]+/g, ' ').replace(/^ | $/g, '');
  }

  /* ---------- line diff (Myers, O(ND)) ---------- */

  function diffLines(oldLines, newLines) {
    var n = oldLines.length;
    var m = newLines.length;
    var max = n + m;
    var offset = max;
    var trace = [];
    var v = new Array(2 * max + 1).fill(0);
    var distance = -1;

    for (var d = 0; d <= max; d += 1) {
      trace.push(v.slice());
      for (var k = -d; k <= d; k += 2) {
        var x = (k === -d || (k !== d && v[offset + k - 1] < v[offset + k + 1]))
          ? v[offset + k + 1]
          : v[offset + k - 1] + 1;
        var y = x - k;
        while (x < n && y < m && oldLines[x] === newLines[y]) { x += 1; y += 1; }
        v[offset + k] = x;
        if (x >= n && y >= m) { distance = d; break; }
      }
      if (distance >= 0) break;
    }

    // Walk the trace backwards to recover the edit script.
    var ops = [];
    var cx = n;
    var cy = m;
    for (var step = distance; step > 0; step -= 1) {
      var snapshot = trace[step];
      var kk = cx - cy;
      var prevK = (kk === -step || (kk !== step && snapshot[offset + kk - 1] < snapshot[offset + kk + 1]))
        ? kk + 1
        : kk - 1;
      var prevX = snapshot[offset + prevK];
      var prevY = prevX - prevK;
      while (cx > prevX && cy > prevY) {
        ops.push({ type: 'equal', oldIndex: cx - 1, newIndex: cy - 1 });
        cx -= 1; cy -= 1;
      }
      if (step > 0) {
        if (cx === prevX) {
          ops.push({ type: 'insert', oldIndex: -1, newIndex: cy - 1 });
        } else {
          ops.push({ type: 'delete', oldIndex: cx - 1, newIndex: -1 });
        }
      }
      cx = prevX;
      cy = prevY;
    }
    while (cx > 0 && cy > 0) {
      ops.push({ type: 'equal', oldIndex: cx - 1, newIndex: cy - 1 });
      cx -= 1; cy -= 1;
    }
    while (cx > 0) { ops.push({ type: 'delete', oldIndex: cx - 1, newIndex: -1 }); cx -= 1; }
    while (cy > 0) { ops.push({ type: 'insert', oldIndex: -1, newIndex: cy - 1 }); cy -= 1; }
    ops.reverse();
    return ops;
  }

  /* Group raw ops into hunks with context, like unified diff. */
  function buildHunks(ops, context) {
    context = context == null ? 3 : context;
    var rows = [];
    var oldLine = 0;
    var newLine = 0;
    ops.forEach(function (op) {
      if (op.type === 'equal') {
        oldLine += 1; newLine += 1;
        rows.push({ type: 'equal', oldNumber: oldLine, newNumber: newLine, oldIndex: op.oldIndex, newIndex: op.newIndex, text: op.text });
      } else if (op.type === 'delete') {
        oldLine += 1;
        rows.push({ type: 'delete', oldNumber: oldLine, newNumber: null, oldIndex: op.oldIndex, newIndex: null, text: op.text });
      } else {
        newLine += 1;
        rows.push({ type: 'insert', oldNumber: null, newNumber: newLine, oldIndex: null, newIndex: op.newIndex, text: op.text });
      }
    });

    var changed = [];
    rows.forEach(function (row, index) { if (row.type !== 'equal') changed.push(index); });
    if (!changed.length) return { rows: [], hunks: [], added: 0, removed: 0, unchanged: rows.length };

    // Collapse changed rows into ranges, then pad each range with context.
    var ranges = [];
    changed.forEach(function (index) {
      var last = ranges[ranges.length - 1];
      if (last && index - last.end <= context * 2 + 1) last.end = index;
      else ranges.push({ start: index, end: index });
    });

    var hunks = [];
    var emitted = [];
    ranges.forEach(function (range) {
      var start = Math.max(0, range.start - context);
      var end = Math.min(rows.length - 1, range.end + context);
      var body = [];
      for (var i = start; i <= end; i += 1) {
        body.push(rows[i]);
        emitted.push(i);
      }
      hunks.push({
        oldStart: firstNumber(body, 'oldNumber'),
        newStart: firstNumber(body, 'newNumber'),
        rows: body
      });
    });

    var added = rows.filter(function (row) { return row.type === 'insert'; }).length;
    var removed = rows.filter(function (row) { return row.type === 'delete'; }).length;
    return { rows: rows, hunks: hunks, added: added, removed: removed, unchanged: rows.length - changed.length };
  }

  function firstNumber(rows, key) {
    for (var i = 0; i < rows.length; i += 1) {
      if (rows[i][key] != null) return rows[i][key];
    }
    return 0;
  }

  /* Word-level highlight inside a replaced pair of lines. */
  function diffWords(oldText, newText) {
    var a = tokenize(oldText);
    var b = tokenize(newText);
    var ops = diffLines(a, b);
    var left = [];
    var right = [];
    ops.forEach(function (op) {
      if (op.type === 'equal') {
        left.push({ text: a[op.oldIndex], changed: false });
        right.push({ text: b[op.newIndex], changed: false });
      } else if (op.type === 'delete') {
        left.push({ text: a[op.oldIndex], changed: true });
      } else {
        right.push({ text: b[op.newIndex], changed: true });
      }
    });
    return { left: left, right: right };
  }

  function tokenize(text) {
    return String(text).match(/\s+|[^\s]+/g) || [];
  }

  /* Pair a run of deletes with the following run of inserts so the viewer can
   * render them side by side with word highlights. */
  function pairRows(hunks) {
    return hunks.map(function (hunk) {
      var lines = [];
      var i = 0;
      while (i < hunk.rows.length) {
        var row = hunk.rows[i];
        if (row.type === 'equal') {
          lines.push({ type: 'equal', left: row, right: row });
          i += 1;
          continue;
        }
        var deletes = [];
        var inserts = [];
        while (i < hunk.rows.length && hunk.rows[i].type === 'delete') { deletes.push(hunk.rows[i]); i += 1; }
        while (i < hunk.rows.length && hunk.rows[i].type === 'insert') { inserts.push(hunk.rows[i]); i += 1; }
        var count = Math.max(deletes.length, inserts.length);
        for (var j = 0; j < count; j += 1) {
          var del = deletes[j] || null;
          var ins = inserts[j] || null;
          if (del && ins) {
            var words = diffWords(del.text, ins.text);
            lines.push({ type: 'change', left: del, right: ins, leftWords: words.left, rightWords: words.right });
          } else if (del) {
            lines.push({ type: 'delete', left: del, right: null });
          } else {
            lines.push({ type: 'insert', left: null, right: ins });
          }
        }
      }
      return { oldStart: hunk.oldStart, newStart: hunk.newStart, lines: lines };
    });
  }

  /* ---------- comparison modes ---------- */

  function compareText(oldText, newText, options) {
    options = options || {};
    var ignoreCase = !!options.ignoreCase;
    var ignoreSpace = !!options.ignoreSpace;
    var trimBlank = !!options.trimBlank;

    var prep = function (line) {
      var out = line;
      if (ignoreSpace) out = collapseSpaces(out);
      if (ignoreCase) out = out.toLowerCase();
      return out;
    };

    var oldLines = normalizeLines(oldText);
    var newLines = normalizeLines(newText);
    var oldRaw = oldLines.slice();
    var newRaw = newLines.slice();

    if (trimBlank) {
      oldLines = oldLines.filter(function (line) { return line.trim() !== ''; });
      newLines = newLines.filter(function (line) { return line.trim() !== ''; });
      oldRaw = oldLines.slice();
      newRaw = newLines.slice();
    }

    var oldKeys = oldLines.map(prep);
    var newKeys = newLines.map(prep);
    var ops = diffLines(oldKeys, newKeys);

    // Attach display text from the raw arrays (keys may be lowercased/collapsed).
    ops.forEach(function (op) {
      if (op.type === 'insert') op.text = newRaw[op.newIndex];
      else op.text = oldRaw[op.oldIndex];
    });

    var result = buildHunks(ops, options.context);
    result.hunks = pairRows(result.hunks);
    result.mode = 'text';
    return result;
  }

  /* ---------- document extraction ---------- */

  var TEXT_EXTENSIONS = ['txt', 'csv', 'tsv', 'md', 'json', 'xml', 'html', 'htm', 'css', 'js', 'ts', 'yml', 'yaml', 'log', 'ini', 'sql', 'srt', 'vtt'];

  function extensionOf(name) {
    var match = /\.([a-z0-9]+)$/i.exec(String(name || ''));
    return match ? match[1].toLowerCase() : '';
  }

  function kindOf(name) {
    var ext = extensionOf(name);
    if (ext === 'xlsx' || ext === 'xlsm' || ext === 'xls' || ext === 'ods') return 'sheet';
    if (ext === 'docx' || ext === 'odt') return 'doc';
    if (ext === 'pdf') return 'pdf';
    if (ext === 'csv' || ext === 'tsv') return 'table';
    if (TEXT_EXTENSIONS.indexOf(ext) !== -1) return 'text';
    return 'text';
  }

  /* SheetJS workbook -> canonical text: one block per sheet, one row per line,
   * cells joined by " | " so a changed cell shows up as a changed line. */
  function workbookToText(workbook, XLSX) {
    XLSX = XLSX || (typeof window !== 'undefined' ? window.XLSX : null);
    var blocks = [];
    workbook.SheetNames.forEach(function (sheetName) {
      var sheet = workbook.Sheets[sheetName];
      var rows = [];
      var range = XLSX ? XLSX.utils.decode_range(sheet['!ref'] || 'A1') : null;
      if (XLSX && range) {
        for (var r = range.s.r; r <= range.e.r; r += 1) {
          var cells = [];
          var filled = false;
          for (var c = range.s.c; c <= range.e.c; c += 1) {
            var address = XLSX.utils.encode_cell({ r: r, c: c });
            var cell = sheet[address];
            var value = cell ? (cell.w != null ? cell.w : cell.v) : '';
            if (value !== '' && value != null) filled = true;
            cells.push(value == null ? '' : String(value));
          }
          if (filled) rows.push('R' + (r + 1) + ': ' + cells.join(' | ').replace(/\s+\|\s*$/, ''));
        }
      }
      blocks.push('## Sheet: ' + sheetName);
      blocks.push.apply(blocks, rows.length ? rows : ['(empty sheet)']);
      blocks.push('');
    });
    return blocks.join('\n').trim();
  }

  function rowsToText(rows) {
    return rows.map(function (row, index) {
      return 'R' + (index + 1) + ': ' + row.map(function (cell) { return cell == null ? '' : String(cell); }).join(' | ');
    }).join('\n');
  }

  return {
    normalizeLines: normalizeLines,
    diffLines: diffLines,
    diffWords: diffWords,
    buildHunks: buildHunks,
    pairRows: pairRows,
    compareText: compareText,
    extensionOf: extensionOf,
    kindOf: kindOf,
    workbookToText: workbookToText,
    rowsToText: rowsToText
  };
}));
