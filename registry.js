/* MkT Toolkit — app registry: single source of truth for routes, cards, and
 * which stylesheets/scripts each view needs. Used by maker.js (home grid),
 * app.js (router) and offline-ui.js (standalone export).
 */
(function () {
  'use strict';

  window.MKT_APPS = [
    {
      key: 'qr',
      category: 'text-media',
      icon: '⌁',
      title: 'QR Code Generator',
      desc: 'Create downloadable QR codes for URLs, text, WhatsApp, phone, email, and Wi-Fi content.',
      css: ['apps/qr.css'],
      libs: ['libs/qrcode-generator.js'],
      lazyLibs: ['libs/pdf-lib.min.js'],
      scripts: ['apps/qr.js']
    },
    {
      key: 'convert',
      category: 'text-media',
      icon: 'Aa',
      title: 'Convert Text',
      desc: 'Convert text case: uppercase, lowercase, title case, sentence case, and more.',
      css: ['apps/converttext.css'],
      libs: [],
      scripts: ['apps/converttext.js']
    },
    {
      key: 'screenshot',
      category: 'text-media',
      icon: '📷',
      title: 'Website Screenshot',
      desc: 'Capture screenshots of any website and download as PNG, JPG, or PDF. Needs network.',
      css: ['apps/screenshot.css'],
      libs: [],
      lazyLibs: ['libs/pdf-lib.min.js'],
      scripts: ['apps/js/screenshot.js'],
      online: true
    },
    {
      key: 'assembler',
      category: 'marketing',
      icon: '✉',
      title: 'Template Assembler',
      desc: 'Combine header, layout, and footer templates into a complete email HTML.',
      css: ['apps/assembler.css'],
      libs: [],
      scripts: ['apps/js/assembler.js']
    },
    {
      key: 'pdf',
      category: 'documents',
      icon: '▤',
      title: 'PDF Merge',
      desc: 'Merge and optimize PDF files without rasterizing their pages.',
      css: ['apps/pdf-merge.css'],
      libs: ['libs/pdf-lib.min.js'],
      scripts: ['apps/pdf-merge.js', 'apps/pdf-drop.js']
    },
    {
      key: 'diff',
      category: 'documents',
      icon: '±',
      title: 'Bandingkan File',
      desc: 'Bandingkan versi lama dan baru file yang sama — teks, Word, Excel, PDF — dan lihat baris mana yang berubah.',
      css: ['apps/diff.css'],
      libs: ['apps/diff-engine.js'],
      lazyLibs: ['libs/jszip.min.js', 'libs/xlsx.full.min.js', 'libs/pdf.min.js', 'libs/pdf.worker.min.js'],
      scripts: ['apps/diff.js']
    },
    {
      key: 'currency',
      category: 'documents',
      icon: '▦',
      title: 'FX Rate Daily Currency Report',
      desc: 'Transform a counter-rate Excel workbook into a presentation-ready currency report.',
      css: ['apps/style.css'],
      libs: ['libs/xlsx.full.min.js', 'libs/html-to-image.min.js'],
      scripts: [
        'apps/js/utils.js',
        'apps/js/parser.js',
        'apps/js/renderer.js',
        'apps/js/exporter.js',
        'apps/script.js'
      ]
    }
  ];

  window.MKT_MAKER = {
    key: 'maker',
    title: 'The Maker',
    css: ['the-maker.css'],
    libs: ['maker-data.js'],
    scripts: ['apps/maker-page.js']
  };

  window.MKT_REGISTRY = {
    byKey: function (key) {
      var all = window.MKT_APPS.concat([window.MKT_MAKER]);
      for (var index = 0; index < all.length; index += 1) {
        if (all[index].key === key) return all[index];
      }
      return null;
    }
  };
}());
