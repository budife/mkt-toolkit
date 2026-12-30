/* File Diff — visual document compare (PDF / Word / image). */
(function () {
  'use strict';

  var SCRIPT_URL = document.currentScript ? document.currentScript.src : location.href;
  var LIB_ROOT = new URL('../libs/', SCRIPT_URL).href;

  var visual = {
    render: function (options) {
      if (!options || !options.mount) throw new Error('Target tampilan visual tidak ditemukan.');
      if (options.kind === 'pdf') return renderPdf(options, options.mount);
      if (options.kind === 'doc') return renderDocx(options, options.mount);
      if (options.kind === 'image') return renderImage(options, options.mount);
      throw new Error('Jenis file tidak mendukung tampilan visual.');
    }
  };

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function setLoading(mount, message) {
    mount.innerHTML = '';
    mount.appendChild(el('div', 'diff-visual-loading', message));
  }

  function ensureLib(path, globalName) {
    if (window[globalName]) return Promise.resolve(window[globalName]);
    return new Promise(function (resolve, reject) {
      if (!window.MKT_LOAD_LIB) {
        reject(new Error('Loader koleksi lib tidak tersedia.'));
        return;
      }
      window.MKT_LOAD_LIB(path).then(function (value) {
        if (!window[globalName]) reject(new Error(globalName + ' belum terpasang.'));
        else resolve(window[globalName]);
      }).catch(reject);
    });
  }

  function loadImage(url) {
    return new Promise(function (resolve, reject) {
      var image = new Image();
      image.onload = function () { resolve(image); };
      image.onerror = function () { reject(new Error('Gambar tidak dapat dimuat.')); };
      image.src = url;
    });
  }

  /* File.arrayBuffer() returns a Promise; resolve it before handing bytes to a library. */
  function fileBuffer(file, label) {
    return file.arrayBuffer().then(function (buffer) {
      if (!buffer || !buffer.byteLength) throw new Error('File ' + label + ' kosong.');
      return buffer;
    });
  }

  /* ---------- PDF ---------- */

  function renderPdf(options, mount) {
    return Promise.all([
      ensureLib('libs/pdf.worker.min.js', 'pdfjsWorker'),
      ensureLib('libs/pdf.min.js', 'pdfjsLib'),
      fileBuffer(options.oldFile, 'lama'),
      fileBuffer(options.newFile, 'baru')
    ]).then(function (loaded) {
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = new URL('../libs/pdf.worker.min.js', SCRIPT_URL).href;
      setLoading(mount, 'Merender halaman PDF…');
      return Promise.all([
        window.pdfjsLib.getDocument({ data: new Uint8Array(loaded[2]) }).promise,
        window.pdfjsLib.getDocument({ data: new Uint8Array(loaded[3]) }).promise
      ]);
    }).then(function (pdfs) {
      var oldPdf = pdfs[0];
      var newPdf = pdfs[1];
      mount.innerHTML = [
        '<div class="diff-visual-toolbar"><span class="diff-visual-caption">PDF · dokumen asli</span></div>',
        '<div class="diff-visual-scroll"><div class="diff-visual-columns">',
        '<div class="diff-visual-pane"><div class="diff-visual-pane-head">Lama <span class="diff-visual-pane-meta"></span></div>',
        '<div class="diff-visual-pages" data-pdf-side="old"></div></div>',
        '<div class="diff-visual-pane"><div class="diff-visual-pane-head">Baru <span class="diff-visual-pane-meta"></span></div>',
        '<div class="diff-visual-pages" data-pdf-side="new"></div></div>',
        '</div></div>'
      ].join('');

      var oldSide = mount.querySelector('[data-pdf-side="old"]');
      var newSide = mount.querySelector('[data-pdf-side="new"]');
      var oldMeta = mount.querySelector('[data-pdf-side="old"]').parentElement.querySelector('.diff-visual-pane-meta');
      var newMeta = mount.querySelector('[data-pdf-side="new"]').parentElement.querySelector('.diff-visual-pane-meta');
      oldMeta.textContent = oldPdf.numPages + ' halaman';
      newMeta.textContent = newPdf.numPages + ' halaman';

      var common = Math.min(oldPdf.numPages, newPdf.numPages);
      var chain = Promise.resolve();

      for (var pageNumber = 1; pageNumber <= common; pageNumber += 1) {
        chain = chain.then(function (number) {
          return renderPdfPair(oldPdf, newPdf, number, oldPdf.numPages, newPdf.numPages, oldSide, newSide);
        }.bind(null, pageNumber));
      }

      return chain.then(function () {
        if (oldPdf.numPages > common) {
          for (var extraOld = common + 1; extraOld <= oldPdf.numPages; extraOld += 1) {
            oldSide.appendChild(pdfMissingSection(extraOld, oldPdf.numPages, newPdf.numPages));
          }
        }
        if (newPdf.numPages > common) {
          for (var extraNew = common + 1; extraNew <= newPdf.numPages; extraNew += 1) {
            newSide.appendChild(pdfMissingSection(extraNew, newPdf.numPages, oldPdf.numPages));
          }
        }
        bindSyncScroll(mount);
        return { label: 'PDF', detail: oldPdf.numPages + ' halaman' };
      });
    });
  }

  function renderPdfPair(oldPdf, newPdf, pageNumber, oldTotal, newTotal, oldSide, newSide) {
    return Promise.all([oldPdf.getPage(pageNumber), newPdf.getPage(pageNumber)]).then(function (pages) {
      var oldViewport = pages[0].getViewport({ scale: 1 });
      var newViewport = pages[1].getViewport({ scale: 1 });
      var scale = chooseScale(Math.max(oldViewport.width, newViewport.width), Math.max(oldViewport.height, newViewport.height));
      return Promise.all([
        renderPdfPageCanvas(pages[0], scale),
        renderPdfPageCanvas(pages[1], scale)
      ]).then(function (canvases) {
        var oldSection = pdfSection(pageNumber, oldTotal, canvases[0], 'old', pages[0]);
        var newSection = pdfSection(pageNumber, newTotal, canvases[1], 'new', pages[1]);
        var diff = diffBoxes(canvases[0], canvases[1]);
        oldSide.appendChild(oldSection.section);
        newSide.appendChild(newSection.section);
        var layerTasks = [
          renderPdfTextLayer(oldSection.page, oldSection.canvas, oldSection.textLayer),
          renderPdfTextLayer(newSection.page, newSection.canvas, newSection.textLayer)
        ];
        if (!diff.identical && diff.boxes.length) {
          paintBoxes(oldSection.overlay, diff.boxes, 'old');
          paintBoxes(newSection.overlay, diff.boxes, 'new');
        }
        return Promise.all(layerTasks);
      });
    });
  }

  function renderPdfPageCanvas(page, scale) {
    var viewport = page.getViewport({ scale: scale });
    var canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.ceil(viewport.width));
    canvas.height = Math.max(1, Math.ceil(viewport.height));
    canvas.className = 'pdf-canvas';
    return page.render({ canvasContext: canvas.getContext('2d'), viewport: viewport, intent: 'print' }).promise.then(function () {
      return canvas;
    });
  }

  function pdfSection(pageNumber, total, canvas, side, page) {
    var section = el('section', 'pdf-page');
    section.appendChild(el('div', 'pdf-page-head', 'Halaman ' + pageNumber + ' dari ' + total));
    var wrap = el('div', 'pdf-canvas-wrap');
    wrap.appendChild(canvas);
    var overlay = el('div', 'pdf-overlay ' + side);
    wrap.appendChild(overlay);
    var textLayer = el('div', 'pdf-text-layer');
    wrap.appendChild(textLayer);
    section.appendChild(wrap);
    return { section: section, overlay: overlay, textLayer: textLayer, page: page, canvas: canvas };
  }

  function pdfMissingSection(pageNumber, total, otherTotal) {
    var section = el('section', 'pdf-page pdf-page-missing');
    section.appendChild(el('div', 'pdf-page-head', 'Halaman ' + pageNumber + ' dari ' + total));
    section.appendChild(el('div', 'diff-visual-missing', 'Halaman ini tidak ada pada dokumen ' + (otherTotal > total ? 'yang lain' : 'dua dokumen') + '.'));
    return section;
  }

  function syncPdfTextLayerScale(page, canvas, textLayer) {
    var rect = canvas.getBoundingClientRect();
    var width = rect.width;
    if (!width) return false;
    var pageWidth = page.getViewport({ scale: 1 }).width;
    var scale = width / pageWidth;
    textLayer.style.setProperty('--scale-factor', String(scale));
    return true;
  }

  function renderPdfTextLayer(page, canvas, textLayer) {
    if (!page || !canvas || !textLayer) return Promise.resolve();
    if (!syncPdfTextLayerScale(page, canvas, textLayer)) return Promise.resolve();
    if (window.ResizeObserver && !canvas._pdfTextLayerScaleObserver) {
      var observer = new ResizeObserver(function () {
        syncPdfTextLayerScale(page, canvas, textLayer);
      });
      observer.observe(canvas);
      canvas._pdfTextLayerScaleObserver = observer;
    }
    return page.getTextContent().then(function (textContent) {
      return window.pdfjsLib.renderTextLayer({
        textContentSource: textContent,
        container: textLayer,
        viewport: page.getViewport({ scale: parseFloat(textLayer.style.getPropertyValue('--scale-factor')) })
      }).promise.catch(function () { /* text layer optional */ });
    }).catch(function () { /* text layer optional */ });
  }

  function chooseScale(width, height) {
    var limit = 1400;
    var scale = Math.min(1.5, Math.max(0.8, limit / Math.max(width, height)));
    scale = Math.min(scale, Math.sqrt(4000000 / Math.max(width * height, 1)));
    return Math.max(0.5, scale);
  }

  function diffBoxes(oldCanvas, newCanvas) {
    if (!oldCanvas || !newCanvas) return { boxes: [], identical: true };
    if (oldCanvas.width !== newCanvas.width || oldCanvas.height !== newCanvas.height) {
      return { boxes: [], identical: false };
    }
    var width = oldCanvas.width;
    var height = oldCanvas.height;
    var totalPixels = width * height;

    var oldData = oldCanvas.getContext('2d').getImageData(0, 0, width, height).data;
    var newData = newCanvas.getContext('2d').getImageData(0, 0, width, height).data;

    var mask = new Uint8Array(totalPixels);
    var diffPixels = 0;
    var index = 0;
    for (var pixel = 0; pixel < totalPixels; pixel += 1, index += 4) {
      var dr = Math.abs(oldData[index] - newData[index]);
      var dg = Math.abs(oldData[index + 1] - newData[index + 1]);
      var db = Math.abs(oldData[index + 2] - newData[index + 2]);
      if (dr > 20 || dg > 20 || db > 20) {
        if (dr + dg + db > 60) {
          mask[pixel] = 1;
          diffPixels += 1;
        }
      }
    }
    /* Exact same page => zero changed pixels => clean, no tint at all. */
    if (diffPixels === 0) return { boxes: [], identical: true };

    var boxes = [];
    for (var y = 0; y < height; y += 1) {
      var x = 0;
      while (x < width) {
        if (!mask[y * width + x]) { x += 1; continue; }
        var start = x;
        while (x < width && mask[y * width + x]) x += 1;
        if (x - start >= 2) boxes.push({ x: start, y: y, w: x - start, h: 1 });
      }
    }

    var merged = [];
    boxes.forEach(function (box) {
      var found = false;
      for (var i = 0; i < merged.length; i += 1) {
        var target = merged[i];
        if (box.x <= target.x + target.w + 4 && box.x + box.w + 4 >= target.x &&
          box.y <= target.y + target.h + 4 && box.y + box.h + 4 >= target.y) {
          var left = Math.min(target.x, box.x);
          var top = Math.min(target.y, box.y);
          var right = Math.max(target.x + target.w, box.x + box.w);
          var bottom = Math.max(target.y + target.h, box.y + box.h);
          target.x = left;
          target.y = top;
          target.w = right - left;
          target.h = bottom - top;
          found = true;
          break;
        }
      }
      if (!found) merged.push({ x: box.x, y: box.y, w: box.w, h: box.h });
    });

    /* Keep only regions that hold a real cluster of differing pixels, so
       stray anti-aliasing specks never tint the page. */
    var filtered = [];
    merged.forEach(function (box) {
      if (box.w < 8 || box.h < 1) return;
      var count = 0;
      for (var yy = box.y; yy < box.y + box.h && yy < height; yy += 1) {
        var rowStart = yy * width + box.x;
        for (var xx = 0; xx < box.w && box.x + xx < width; xx += 1) {
          if (mask[rowStart + xx]) count += 1;
        }
      }
      if (count >= 16) filtered.push(box);
    });
    if (filtered.length > 200) filtered.length = 200;

    return {
      boxes: filtered.map(function (box) {
        return {
          x: Math.max(0, box.x - 2),
          y: Math.max(0, box.y - 2),
          w: box.w + 4,
          h: box.h + 4
        };
      }),
      identical: false
    };
  }

  function paintBoxes(overlay, boxes, side) {
    var canvas = overlay.parentElement ? overlay.parentElement.querySelector('canvas') : null;
    var rect = canvas ? canvas.getBoundingClientRect() : null;
    var scaleX = rect && canvas.width ? rect.width / canvas.width : 1;
    var scaleY = rect && canvas.height ? rect.height / canvas.height : 1;
    boxes.forEach(function (box) {
      var boxEl = el('div', 'diff-box ' + side);
      boxEl.style.left = (box.x * scaleX) + 'px';
      boxEl.style.top = (box.y * scaleY) + 'px';
      boxEl.style.width = (box.w * scaleX) + 'px';
      boxEl.style.height = Math.max(2, box.h * scaleY) + 'px';
      boxEl.title = side === 'old' ? 'Perbedaan di dokumen lama' : 'Perbedaan di dokumen baru';
      overlay.appendChild(boxEl);
    });
  }

  function bindSyncScroll(mount) {
    var oldPane = mount.querySelector('[data-pdf-side="old"]');
    var newPane = mount.querySelector('[data-pdf-side="new"]');
    if (!oldPane || !newPane) return;
    oldPane.addEventListener('scroll', function () {
      newPane.scrollTop = oldPane.scrollTop;
      newPane.scrollLeft = oldPane.scrollLeft;
    }, { passive: true });
    newPane.addEventListener('scroll', function () {
      oldPane.scrollTop = newPane.scrollTop;
      oldPane.scrollLeft = newPane.scrollLeft;
    }, { passive: true });
  }

  /* ---------- Word ---------- */

  function renderDocx(options, mount) {
    return ensureLib('libs/mammoth.min.js', 'mammoth').then(function () {
      setLoading(mount, 'Membaca struktur Word…');
      return Promise.all([
        fileBuffer(options.oldFile, 'lama'),
        fileBuffer(options.newFile, 'baru')
      ]);
    }).then(function (buffers) {
      return Promise.all([
        window.mammoth.convertToHtml({ arrayBuffer: buffers[0] }),
        window.mammoth.convertToHtml({ arrayBuffer: buffers[1] })
      ]);
    }).then(function (results) {
      if (!results[0] || !results[0].value || !results[1] || !results[1].value) {
        throw new Error('Dokumen Word tidak menghasilkan teks.');
      }
      mount.innerHTML = [
        '<div class="diff-visual-toolbar"><span class="diff-visual-caption">Word · struktur dokumen</span></div>',
        '<div class="diff-visual-scroll"><div class="diff-visual-columns docx-columns">',
        '<div class="diff-visual-pane"><div class="diff-visual-pane-head">Lama <span class="diff-visual-pane-meta"></span></div>',
        '<div class="diff-visual-pages" data-docx-side="old"></div></div>',
        '<div class="diff-visual-pane"><div class="diff-visual-pane-head">Baru <span class="diff-visual-pane-meta"></span></div>',
        '<div class="diff-visual-pages" data-docx-side="new"></div></div>',
        '</div></div>'
      ].join('');

      var oldRoot = parseHtml(results[0].value);
      var newRoot = parseHtml(results[1].value);
      var oldBlocks = docxBlocks(oldRoot);
      var newBlocks = docxBlocks(newRoot);
      if (!oldBlocks.length || !newBlocks.length) throw new Error('Dokumen Word tidak berisi blok yang bisa dibandingkan.');
      var oldSide = mount.querySelector('[data-docx-side="old"]');
      var newSide = mount.querySelector('[data-docx-side="new"]');
      mount.querySelector('[data-docx-side="old"]').parentElement.querySelector('.diff-visual-pane-meta').textContent = oldBlocks.length + ' blok';
      mount.querySelector('[data-docx-side="new"]').parentElement.querySelector('.diff-visual-pane-meta').textContent = newBlocks.length + ' blok';
      renderDocxBlocks(oldBlocks, newBlocks, oldSide, newSide);
      bindSyncScroll(mount);
      return { label: 'Word', detail: oldBlocks.length + ' blok' };
    });
  }

  function parseHtml(html) {
    var doc = new DOMParser().parseFromString('<div id="diff-root">' + html + '</div>', 'text/html');
    return doc.getElementById('diff-root');
  }

  function docxBlocks(root) {
    var all = Array.prototype.slice.call(root.querySelectorAll('p,h1,h2,h3,h4,h5,h6,li,tr,blockquote,pre'));
    return all.filter(function (node) {
      return !Array.prototype.some.call(all, function (other) {
        if (!other || other === node || !other.contains(node)) return false;
        if (/^(H[1-6]|P|TR|BQUOTE|PRE)$/.test(other.tagName)) return true;
        if (other.tagName === 'LI' && node.tagName === 'P') return true;
        return false;
      });
    });
  }

  function renderDocxBlocks(oldBlocks, newBlocks, oldSide, newSide) {
    var ops = window.MKT_DIFF.diffLines(oldBlocks.map(function (block) { return block.textContent; }), newBlocks.map(function (block) { return block.textContent; }));
    var oldIndex = 0;
    var newIndex = 0;
    var pendingOld = [];
    var pendingNew = [];

    function appendBlock(side, node, label) {
      if (!node) return;
      var pane = makeDocxPane(node, label);
      side.appendChild(pane);
    }

    function highlightWhole(node, className) {
      var text = node ? node.textContent : '';
      if (!text) return;
      highlightTokens(node, [{ text: text, changed: true }], className);
    }

    function pair(oldBlock, newBlock) {
      if (oldBlock && newBlock) {
        var words = window.MKT_DIFF.diffWords(oldBlock.textContent, newBlock.textContent);
        var oldClone = oldBlock.cloneNode(true);
        var newClone = newBlock.cloneNode(true);
        highlightTokens(oldClone, words.left, 'del');
        highlightTokens(newClone, words.right, 'ins');
        appendBlock(oldSide, oldClone, 'Lama');
        appendBlock(newSide, newClone, 'Baru');
        return;
      }
      if (oldBlock) {
        var oldClone = oldBlock.cloneNode(true);
        highlightWhole(oldClone, 'del');
        appendBlock(oldSide, oldClone, 'Lama');
        appendBlock(newSide, el('div', 'docx-missing', 'Hanya ada di dokumen lama.'), 'Baru');
        return;
      }
      if (newBlock) {
        var newClone = newBlock.cloneNode(true);
        highlightWhole(newClone, 'ins');
        appendBlock(newSide, newClone, 'Baru');
        appendBlock(oldSide, el('div', 'docx-missing', 'Hanya ada di dokumen baru.'), 'Lama');
      }
    }

    function flush() {
      var count = Math.max(pendingOld.length, pendingNew.length);
      for (var i = 0; i < count; i += 1) pair(pendingOld[i] || null, pendingNew[i] || null);
      pendingOld = [];
      pendingNew = [];
    }

    ops.forEach(function (op) {
      if (op.type === 'equal') {
        flush();
        appendBlock(oldSide, oldBlocks[oldIndex], 'Lama');
        appendBlock(newSide, newBlocks[newIndex], 'Baru');
        oldIndex += 1;
        newIndex += 1;
      } else if (op.type === 'delete') {
        pendingOld.push(oldBlocks[oldIndex]);
        oldIndex += 1;
      } else {
        pendingNew.push(newBlocks[newIndex]);
        newIndex += 1;
      }
    });
    flush();
  }

  function makeDocxPane(node, label) {
    var pane = el('div', 'docx-pane');
    pane.appendChild(el('div', 'docx-pane-label', label));
    if (node) pane.appendChild(node);
    return pane;
  }

  function highlightTokens(root, tokens, className) {
    if (!root || !tokens || !tokens.length) return;
    var ranges = [];
    var position = 0;
    tokens.forEach(function (token) {
      var text = token.text || '';
      if (token.changed && text) ranges.push([position, position + text.length]);
      position += text.length;
    });
    ranges.sort(function (a, b) { return b[0] - a[0]; });
    ranges.forEach(function (range) { applyRange(root, range[0], range[1], className); });
  }

  function applyRange(root, start, end, className) {
    if (end <= start) return;
    var nodes = [];
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    var offset = 0;
    while (walker.nextNode()) {
      var node = walker.currentNode;
      var length = node.data.length;
      if (length) nodes.push({ node: node, start: offset, end: offset + length });
      offset += length;
    }
    nodes.forEach(function (item) {
      var rangeStart = Math.max(start, item.start);
      var rangeEnd = Math.min(end, item.end);
      if (rangeEnd <= rangeStart) return;
      var range = document.createRange();
      range.setStart(item.node, rangeStart - item.start);
      range.setEnd(item.node, rangeEnd - item.start);
      var span = document.createElement('span');
      span.className = 'tok ' + className;
      try {
        range.surroundContents(span);
      } catch (error) {
        /* Surround can fail when a range touches an element boundary; skip this fragment. */
      }
    });
  }

  /* ---------- Image ---------- */

  function renderImage(options, mount) {
    var oldUrl = URL.createObjectURL(options.oldFile);
    var newUrl = URL.createObjectURL(options.newFile);
    return Promise.all([loadImage(oldUrl), loadImage(newUrl)]).then(function (images) {
      mount.innerHTML = [
        '<div class="diff-visual-toolbar">',
        '<div class="diff-image-modes" role="group" aria-label="Mode tampilan gambar">',
        '<button type="button" class="diff-image-mode is-active" data-image-mode="side">Side-by-side</button>',
        '<button type="button" class="diff-image-mode" data-image-mode="overlay">Overlay diff</button>',
        '<button type="button" class="diff-image-mode" data-image-mode="slider">Slider</button>',
        '</div></div>',
        '<div class="diff-image-stage" data-image-mode="side"></div>',
        '<div class="diff-visual-foot">Gambar asli · perbandingan visual</div>'
      ].join('');

      var stage = mount.querySelector('.diff-image-stage');
      var buttons = Array.prototype.slice.call(mount.querySelectorAll('.diff-image-mode'));
      var current = 'side';

      function draw() {
        if (current === 'side') {
          stage.innerHTML = '<div class="diff-image-panes">' +
            '<div class="diff-image-pane"><div class="diff-image-pane-head">Lama</div>' +
            '<img src="' + escapeAttribute(oldUrl) + '" alt="Dokumen lama"></div>' +
            '<div class="diff-image-pane"><div class="diff-image-pane-head">Baru</div>' +
            '<img src="' + escapeAttribute(newUrl) + '" alt="Dokumen baru"></div></div>';
        } else if (current === 'overlay') {
          stage.innerHTML = '<canvas class="diff-image-canvas"></canvas>';
          var canvas = stage.querySelector('canvas');
          var width = Math.max(images[0].naturalWidth, images[1].naturalWidth);
          var height = Math.max(images[0].naturalHeight, images[1].naturalHeight);
          canvas.width = width;
          canvas.height = height;
          var context = canvas.getContext('2d');
          context.fillStyle = '#f4f3ee';
          context.fillRect(0, 0, width, height);
          context.drawImage(images[0], 0, 0, width, height);
          context.globalCompositeOperation = 'difference';
          context.drawImage(images[1], 0, 0, width, height);
          context.globalCompositeOperation = 'source-over';
        } else {
          stage.innerHTML = '<div class="diff-slider">' +
            '<img class="diff-slider-old" src="' + escapeAttribute(oldUrl) + '" alt="Dokumen lama">' +
            '<img class="diff-slider-new" src="' + escapeAttribute(newUrl) + '" alt="Dokumen baru">' +
            '<div class="diff-slider-handle"></div>' +
            '<input class="diff-slider-range" type="range" min="0" max="100" value="50" aria-label="Pindah batas perbandingan">' +
            '</div>';
          var slider = stage.querySelector('.diff-slider');
          var range = stage.querySelector('.diff-slider-range');
          var handle = stage.querySelector('.diff-slider-handle');
          range.addEventListener('input', function () {
            var value = range.value + '%';
            stage.style.setProperty('--split', value);
            handle.style.left = value;
          });
        }
      }

      buttons.forEach(function (button) {
        button.addEventListener('click', function () {
          current = button.getAttribute('data-image-mode');
          buttons.forEach(function (item) { item.classList.toggle('is-active', item === button); });
          stage.setAttribute('data-image-mode', current);
          draw();
        });
      });

      draw();
      var extension = (options.oldFile.name.split('.').pop() || '').toUpperCase();
      return { label: extension || 'Gambar', detail: images[0].naturalWidth + ' × ' + images[0].naturalHeight };
    });
  }

  function escapeAttribute(value) {
    return String(value).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  }

  window.MKT_DIFF_VISUAL = visual;
})();