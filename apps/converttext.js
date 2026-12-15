(function () {
  'use strict';

  var input = document.getElementById('text-input');
  var output = document.getElementById('text-output');
  if (!input || !output) return;

  var inputStats = document.getElementById('input-stats');
  var outputStats = document.getElementById('output-stats');
  var copyBtn = document.getElementById('copy-btn');
  var downloadBtn = document.getElementById('download-btn');
  var clearBtn = document.getElementById('clear-btn');
  var caseButtons = document.querySelectorAll('.case-btn');
  var copyLabel = copyBtn ? copyBtn.querySelector('.action-text') : null;
  var COPY_LABEL = copyLabel ? copyLabel.textContent : 'Copy';
  var copyTimer = null;

  function plural(count, word) {
    return count + ' ' + word + (count === 1 ? '' : 's');
  }

  function countWords(text) {
    var trimmed = text.trim();
    return trimmed === '' ? 0 : trimmed.split(/\s+/).length;
  }

  function updateStats() {
    var text = input.value;
    var chars = text.length;
    var lines = text === '' ? 0 : text.split(/\r\n|\r|\n/).length;
    if (inputStats) {
      inputStats.textContent = plural(chars, 'character') + ' \u00b7 ' + plural(countWords(text), 'word') + ' \u00b7 ' + plural(lines, 'line');
    }
    updateOutputStats();
  }

  function updateOutputStats() {
    var text = output.value;
    if (outputStats) {
      outputStats.textContent = plural(text.length, 'character') + ' \u00b7 ' + plural(countWords(text), 'word');
    }
    var empty = text === '';
    if (clearBtn) clearBtn.hidden = input.value === '';
    if (copyBtn) copyBtn.disabled = empty;
    if (downloadBtn) downloadBtn.disabled = empty;
    caseButtons.forEach(function (button) {
      button.disabled = empty;
    });
  }

  function sentenceCase(text) {
    return text.toLowerCase().replace(/(^\s*\w|[.!?]\s+\w)/g, function (match) { return match.toUpperCase(); });
  }

  function lowerCase(text) {
    return text.toLowerCase();
  }

  function upperCase(text) {
    return text.toUpperCase();
  }

  function capitalizedCase(text) {
    return text.toLowerCase().replace(/\b\w/g, function (char) { return char.toUpperCase(); });
  }

  function alternatingCase(text) {
    var upper = false;
    return text.split('').map(function (char) {
      if (/[a-zA-Z]/.test(char)) {
        upper = !upper;
        return upper ? char.toUpperCase() : char.toLowerCase();
      }
      return char;
    }).join('');
  }

  function titleCase(text) {
    var smallWords = new Set(['a', 'an', 'the', 'and', 'but', 'or', 'for', 'nor', 'on', 'at', 'to', 'from', 'by', 'in', 'of', 'with', 'as']);
    return text.toLowerCase().replace(/\b\w+[\w']*\b/g, function (word, offset, str) {
      if (offset === 0 || str[offset - 2] === '.' || str[offset - 2] === '!' || str[offset - 2] === '?') {
        return word.charAt(0).toUpperCase() + word.slice(1);
      }
      if (smallWords.has(word)) return word;
      return word.charAt(0).toUpperCase() + word.slice(1);
    });
  }

  function inverseCase(text) {
    return text.split('').map(function (char) {
      if (char === char.toUpperCase() && char !== char.toLowerCase()) return char.toLowerCase();
      if (char === char.toLowerCase() && char !== char.toUpperCase()) return char.toUpperCase();
      return char;
    }).join('');
  }

  function trimSpaces(text) {
    return text.replace(/  +/g, ' ').trim();
  }

  var converters = {
    sentence: sentenceCase,
    lower: lowerCase,
    upper: upperCase,
    capitalized: capitalizedCase,
    alternating: alternatingCase,
    title: titleCase,
    inverse: inverseCase,
    trimspaces: trimSpaces
  };

  function setActive(button) {
    caseButtons.forEach(function (other) {
      other.classList.toggle('active', other === button);
    });
  }

  caseButtons.forEach(function (button) {
    button.addEventListener('click', function () {
      var converter = converters[button.dataset.case];
      if (!converter || !input.value) return;
      output.value = converter(input.value);
      setActive(button);
      updateOutputStats();
    });
  });

  input.addEventListener('input', function () {
    output.value = input.value;
    setActive(null);
    updateStats();
  });

  function resetCopyButton() {
    if (!copyBtn) return;
    copyBtn.classList.remove('copied');
    if (copyLabel) copyLabel.textContent = COPY_LABEL;
  }

  if (copyBtn) {
    copyBtn.addEventListener('click', function () {
      if (!output.value) return;
      var done = function () {
        copyBtn.classList.add('copied');
        if (copyLabel) copyLabel.textContent = 'Copied!';
        if (copyTimer) clearTimeout(copyTimer);
        copyTimer = setTimeout(resetCopyButton, 1500);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(output.value).then(done, function () {
          output.select();
          document.execCommand('copy');
          done();
        });
      } else {
        output.select();
        document.execCommand('copy');
        done();
      }
    });
  }

  if (downloadBtn) {
    downloadBtn.addEventListener('click', function () {
      if (!output.value) return;
      var blob = new Blob([output.value], { type: 'text/plain' });
      var link = document.createElement('a');
      link.download = 'converted-text.txt';
      link.href = URL.createObjectURL(blob);
      link.click();
      setTimeout(function () { URL.revokeObjectURL(link.href); }, 1000);
    });
  }

  if (clearBtn) {
    clearBtn.addEventListener('click', function () {
      input.value = '';
      output.value = '';
      setActive(null);
      resetCopyButton();
      updateStats();
      input.focus();
    });
  }

  updateStats();
}());
