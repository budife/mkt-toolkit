(function () {
  'use strict';
  const $ = (selector) => document.querySelector(selector);
  qrcode.stringToBytes = qrcode.stringToBytesFuncs['UTF-8'];
  let activeType = 'URL';
  let lastPng = '';
  let lastSvg = '';
  let lastFileName = 'qr-code';
  const simpleCopy = {
    URL: ['URL', 'Paste a website link, beginning with https:// or http://'],
    Text: ['Text', 'Enter any text to encode in the QR code'],
    WhatsApp: ['WhatsApp', 'Enter a phone number or WhatsApp link'],
    Phone: ['Phone', 'Enter a phone number'],
    SMS: ['SMS', 'Enter a phone number and message'],
  };
  const VCARD_DEFAULTS = {
    first: '',
    last: '',
    mobile: '',
    phone: '',
    fax: '',
    email: '',
    company: 'PT Bank HSBC Indonesia',
    job: '',
    street: '',
    city: '',
    zip: '',
    state: '',
    country: '',
    website: 'https://www.hsbc.co.id/',
  };
  let vcardValues = null;
  function vcardState() {
    if (!vcardValues) {
      vcardValues = {};
      Object.keys(VCARD_DEFAULTS).forEach((key) => {
        vcardValues[key] = VCARD_DEFAULTS[key];
      });
    }
    return vcardValues;
  }
  function vcardAttr(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }
  function vCardField(name, label, wide, type) {
    const value = vcardState()[name] || '';
    const typeAttr = type ? ` type="${type}"` : '';
    return (
      `<div class="vcard-field${wide ? ' wide' : ''}">` +
      `<label for="vcard-${name}">${label}</label>` +
      `<input id="vcard-${name}" data-vcard="${name}"${wide ? ' class="wide"' : ''}${typeAttr} value="${vcardAttr(value)}" placeholder="${vcardAttr(label)}">` +
      `</div>`
    );
  }
  function vCardForm() {
    return (
      '<div class="vcard-paste"><label for="vcard-bundle">Paste vCard bundle</label>' +
      '<textarea id="vcard-bundle" rows="5" placeholder="Paste a complete vCard here..." spellcheck="false"></textarea>' +
      '<div class="vcard-apply-row"><button type="button" id="vcard-apply" class="vcard-apply" disabled>Apply to fields</button><small>or press Ctrl+Enter</small></div>' +
      '<small>Fields below will fill automatically. You can still edit them.</small></div>' +
      '<div class="vcard-grid">' +
      vCardField('first', 'First name') +
      vCardField('last', 'Last name') +
      vCardField('mobile', 'Mobile', true) +
      vCardField('phone', 'Phone') +
      vCardField('fax', 'Fax') +
      vCardField('email', 'Email', true, 'email') +
      vCardField('company', 'Company') +
      vCardField('job', 'Your job') +
      vCardField('street', 'Street', true) +
      vCardField('city', 'City') +
      vCardField('zip', 'ZIP') +
      vCardField('state', 'State', true) +
      vCardField('country', 'Country', true) +
      vCardField('website', 'Website', true) +
      '</div>'
    );
  }
  function syncVCardValues() {
    document.querySelectorAll('[data-vcard]').forEach((field) => {
      vcardState()[field.dataset.vcard] = field.value;
    });
  }
  function unescapeVCard(value) {
    return String(value || '')
      .replace(/\\n/gi, '\n')
      .replace(/\\([\\;,])/g, '$1');
  }
  function decodeVCardQP(value) {
    var text = String(value || ''),
      parts = [],
      i;
    for (i = 0; i < text.length; i++) {
      var ch = text[i];
      if (ch === '=' && /^[0-9A-Fa-f]{2}$/.test(text.substr(i + 1, 2))) {
        parts.push('%' + text.substr(i + 1, 2).toUpperCase());
        i += 2;
      } else {
        parts.push(encodeURIComponent(ch));
      }
    }
    try {
      return decodeURIComponent(parts.join(''));
    } catch (error) {
      return parts.join('').replace(/%([0-9A-F]{2})/gi, function (match, hex) {
        return String.fromCharCode(parseInt(hex, 16));
      });
    }
  }
  function normalizeWebsite(value) {
    var text = String(value || '').trim();
    if (!text) return '';
    var isHttp = /^http:\/\//i.test(text);
    text = text.replace(/^https?:\/\//i, '').replace(/^www\./i, '');
    return (isHttp ? 'http' : 'https') + '://www.' + text;
  }
  function setTabNotice(message) {
    var notice = $('#tab-notice');
    if (!notice) return;
    notice.textContent = message || '';
    notice.classList.toggle('visible', Boolean(message));
  }
  function parseVCardBundle(text) {
    var fields = document.querySelectorAll('[data-vcard]'),
      values = {};
    fields.forEach(function (field) {
      values[field.dataset.vcard] = field.value;
    });
    var normalized = String(text || '').replace(/\r\n?/g, '\n');
    if (/ENCODING=QUOTED-PRINTABLE/i.test(normalized)) normalized = normalized.replace(/=\n/g, '');
    normalized = normalized.replace(/\n[ \t]/g, '');
    var blocks = normalized.split(/BEGIN:VCARD/i).filter(function (part) {
      return part.trim();
    });
    var cards = blocks.length ? blocks.length : normalized.trim() ? 1 : 0;
    var body = blocks.length ? blocks[0] : normalized;
    var matched = 0;
    body.split('\n').forEach(function (line) {
      var separator = line.indexOf(':');
      if (separator < 0) return;
      var key = line
          .slice(0, separator)
          .toUpperCase()
          .replace(/^ITEM\d+\./, ''),
        rawValue = line.slice(separator + 1).trim(),
        value = unescapeVCard(
          key.indexOf('QUOTED-PRINTABLE') >= 0 ? decodeVCardQP(rawValue) : rawValue,
        );
      if (key === 'N' || key.indexOf('N;') === 0) {
        var parts = value.split(';');
        values.last = parts[0] || '';
        values.first = parts[1] || '';
        matched += 1;
      } else if ((key === 'FN' || key.indexOf('FN;') === 0) && !values.first && !values.last) {
        var name = value.trim().split(/\s+/);
        values.first = name.shift() || '';
        values.last = name.join(' ');
        matched += 1;
      } else if (
        key.indexOf('TEL;TYPE=CELL') === 0 ||
        key.indexOf('TEL;TYPE=MOBILE') === 0 ||
        key === 'TEL;CELL' ||
        key === 'TEL;MOBILE'
      ) {
        values.mobile = value;
        matched += 1;
      } else if (key === 'TEL' || key.indexOf('TEL;') === 0) {
        if (!values.phone) {
          values.phone = value;
          matched += 1;
        }
      } else if (key === 'EMAIL' || key.indexOf('EMAIL;') === 0) {
        values.email = value;
        matched += 1;
      } else if (key === 'ORG' || key.indexOf('ORG;') === 0) {
        values.company = value;
        matched += 1;
      } else if (key === 'TITLE' || key.indexOf('TITLE;') === 0) {
        values.job = value;
        matched += 1;
      } else if (key === 'URL' || key.indexOf('URL;') === 0) {
        values.website = normalizeWebsite(value);
        matched += 1;
      } else if (key === 'ADR' || key.indexOf('ADR;') === 0) {
        var address = value.split(';');
        if (address.length >= 7) {
          values.street = address[2] || '';
          values.city = address[3] || '';
          values.state = address[4] || '';
          values.zip = address[5] || '';
          values.country = address[6] || '';
        } else {
          values.street = address[0] || '';
          values.city = address[1] || '';
          values.state = address[2] || '';
          values.zip = address[3] || '';
          values.country = address[4] || '';
        }
        matched += 1;
      }
    });
    fields.forEach(function (field) {
      if (values[field.dataset.vcard] !== undefined) field.value = values[field.dataset.vcard];
    });
    return { cards: cards, matched: matched };
  }
  function parsePlainContact(text) {
    var fields = document.querySelectorAll('[data-vcard]'),
      values = {},
      next = {},
      strong = 0,
      nameAny = '',
      nameMixed = '';
    fields.forEach(function (field) {
      values[field.dataset.vcard] = field.value;
    });
    var lines = String(text || '')
      .split(/\r\n?|\n/)
      .map(function (line) {
        return line.trim();
      })
      .filter(Boolean);
    lines.forEach(function (line) {
      var email = (line.match(/[^\s@]+@[^\s@]+\.[^\s@]+/) || [])[0];
      if (email) {
        if (!next.email && !values.email) {
          next.email = email;
          strong += 1;
        }
        return;
      }
      if (/^(https?:\/\/|www\.)\S+$/i.test(line)) {
        if (!next.website && !values.website) {
          next.website = normalizeWebsite(line);
          strong += 1;
        }
        return;
      }
      if ((line.match(/\d/g) || []).length >= 8) {
        var number = ((line.match(/\+?[\d][\d\s().-]{5,}\d/) || [])[0] || line)
          .replace(/\s+/g, ' ')
          .trim();
        if (/^(fax|faks)(?=[\s:\d]|$)/i.test(line)) {
          if (!next.fax && !values.fax) {
            next.fax = number;
            strong += 1;
          }
          return;
        }
        if (/^(hp|handphone|mobile|whatsapp|wa)(?=[\s:\d]|$)/i.test(line)) {
          next.mobile = number;
          strong += 1;
          return;
        }
        if (!next.mobile && !values.mobile) {
          next.mobile = number;
        } else if (!next.phone && !values.phone) {
          next.phone = number;
        }
        strong += 1;
        return;
      }
      if (/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(line)) {
        if (!next.website && !values.website) {
          next.website = normalizeWebsite(line);
          strong += 1;
        }
        return;
      }
      if (/^(pt|cv|tbk|persero|koperasi|firma|bank)\b/i.test(line)) {
        if (!next.company && !values.company) {
          next.company = line;
          strong += 1;
        }
        return;
      }
      if (/^(jl|jalan|street|gang|komp|komplek|perum)\b/i.test(line)) {
        var streetLine = line,
          zipCode = '',
          cityTail = '',
          zipPos = line.match(/(^|[\s,])(\d{5})(?=[\s,]|$)/) || [];
        if (zipPos[0]) {
          zipCode = zipPos[2];
          cityTail = line
            .slice(zipPos.index + zipPos[0].length)
            .replace(/^[\s,]+/, '')
            .trim();
          streetLine = line
            .slice(0, zipPos.index + zipPos[1].length)
            .replace(/[\s,]+$/, '')
            .trim();
        }
        if (streetLine && !next.street && !values.street) next.street = streetLine;
        if (zipCode && !next.zip && !values.zip) next.zip = zipCode;
        if (cityTail && !next.city && !values.city) next.city = cityTail;
        strong += 1;
        return;
      }
      if (
        /\b(staff|manager|supervisor|accountant|accounting|admin|finance|teller|officer|auditor|auditing|sales|spv|director|engineer|developer|assistant|marketing|operational|head|lead)\b/i.test(
          line,
        )
      ) {
        if (!next.job && !values.job) {
          next.job = line;
          strong += 1;
        }
        return;
      }
      if (line.split(/\s+/).length >= 2 && !/\d/.test(line) && !/[;:@]/.test(line)) {
        if (!nameAny) nameAny = line;
        if (!nameMixed && /[a-z]/.test(line)) nameMixed = line;
      }
    });
    if (strong === 0) return { cards: 0, matched: 0, plain: true };
    if (!values.first && !values.last && (nameMixed || nameAny)) {
      var parts = (nameMixed || nameAny).split(/\s+/);
      next.first = parts.shift();
      next.last = parts.join(' ');
    }
    fields.forEach(function (field) {
      if (next[field.dataset.vcard] !== undefined) field.value = next[field.dataset.vcard];
    });
    return { cards: 0, matched: strong, plain: true };
  }
  function applyVCardBundle(text) {
    var trimmed = String(text || '').trim(),
      info = trimmed ? parseVCardBundle(trimmed) : { cards: 0, matched: 0 },
      message = '';
    if (trimmed && info.matched === 0) info = parsePlainContact(trimmed);
    if (trimmed) {
      if (info.matched === 0) message = "Couldn't detect contact info — check the pasted text.";
      else if (info.plain) message = 'Plain text contact detected.';
      else if (info.cards > 1)
        message = 'Bundle detected · showing first of ' + info.cards + ' contacts.';
    }
    setTabNotice(message);
    return info;
  }
  function resetPreview() {
    lastPng = '';
    lastSvg = '';
    $('#qr-output').innerHTML = '<p class="qr-empty">Your QR code will appear here</p>';
    ['download-png', 'download-svg', 'download-pdf'].forEach((id) => {
      $(`#${id}`).disabled = true;
    });
    $('#qr-status').textContent = 'Enter content to begin.';
  }
  function setType(type) {
    const hadGenerated = Boolean(lastPng);
    const previous = activeType;
    const isDecode = type === 'Decode QR';
    if (hadGenerated && previous !== type) resetPreview();
    activeType = type;
    document
      .querySelectorAll('.type-tab')
      .forEach((button) => button.classList.toggle('active', button.dataset.type === type));
    $('#preview-title').textContent = isDecode ? 'Result' : 'Preview';
    $('#tab-notice').textContent = '';
    $('.options-card').hidden = isDecode;
    $('.input-card').hidden = isDecode;
    $('#generate').hidden = isDecode;
    $('#decode-panel').hidden = !isDecode;
    $('#result-panel').hidden = !isDecode;
    $('.qr-output').hidden = isDecode;
    $('.download-row').hidden = isDecode;
    $('#qr-status').hidden = isDecode;
    if (isDecode) {
      resetDecodeUI();
      return;
    }
    if (previous === 'Decode QR') {
      resetDecodeUI();
      resetPreview();
    }
    if (type === 'vCard') {
      $('#input-area').innerHTML = vCardForm();
      var area = $('#vcard-bundle'),
        applyButton = $('#vcard-apply'),
        syncButton = function () {
          applyButton.disabled = !area.value.trim();
        },
        runApply = function () {
          applyVCardBundle(area.value);
          syncVCardValues();
          syncButton();
          if (activeType === 'vCard') generate();
        };
      area.addEventListener('input', runApply);
      area.addEventListener('paste', function () {
        setTimeout(runApply, 0);
      });
      area.addEventListener('drop', function () {
        setTimeout(runApply, 0);
      });
      area.addEventListener('keydown', function (event) {
        if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
          event.preventDefault();
          runApply();
        }
      });
      applyButton.addEventListener('click', runApply);
      syncButton();
      syncVCardValues();
      generate();
    } else {
      setTabNotice('');
      const copy = simpleCopy[type];
      $('#input-area').innerHTML =
        `<label for="qr-input">${copy[0]}</label><p id="input-help" class="field-help">${copy[1]}</p><textarea id="qr-input" placeholder="${type === 'URL' ? 'https://example.com' : 'Type or paste your content here'}" spellcheck="false"></textarea>`;
    }
  }
  let decodeObjectUrl = '';
  function setResultStatus(message, kind) {
    const element = $('#result-status');
    if (!element) return;
    element.textContent = message || '';
    element.classList.toggle('is-error', kind === 'error');
  }
  function classifyQr(text) {
    const value = String(text || '').trim();
    if (/^BEGIN:VCARD/i.test(value)) return 'vCard';
    if (/^WIFI:/i.test(value)) return 'Wi-Fi';
    if (/^mailto:/i.test(value)) return 'Mail';
    if (/^https?:\/\//i.test(value)) return 'URL';
    return 'Plain Text';
  }
  function unescapeQrValue(value) {
    return String(value || '')
      .replace(/\\([\\;,:])/g, '$1')
      .replace(/\\n/gi, '\n');
  }
  function safeDecode(value) {
    try {
      return decodeURIComponent(String(value).replace(/\+/g, ' '));
    } catch (error) {
      return String(value);
    }
  }
  function parseVCardInfo(text) {
    const info = { name: '', phone: '', email: '', org: '' };
    String(text || '').split(/\r?\n/).forEach((line) => {
      const index = line.indexOf(':');
      if (index < 0) return;
      const key = line.slice(0, index).toUpperCase().split(';')[0];
      if (key === 'N') {
        const parts = line.slice(index + 1).split(/(?<!\\);/).map(unescapeQrValue);
        info.name = [parts[1] || '', parts[0] || ''].filter(Boolean).join(' ');
      } else if (key === 'FN') {
        info.name = unescapeQrValue(line.slice(index + 1));
      } else if (key === 'TEL' && !info.phone) {
        info.phone = unescapeQrValue(line.slice(index + 1));
      } else if (key === 'EMAIL' && !info.email) {
        info.email = unescapeQrValue(line.slice(index + 1));
      } else if (key === 'ORG' && !info.org) {
        info.org = unescapeQrValue(line.slice(index + 1));
      }
    });
    return info;
  }
  function parseWifiInfo(text) {
    const info = { ssid: '', password: '', security: '' };
    String(text || '')
      .replace(/^WIFI:/i, '')
      .split(/(?<!\\);/)
      .forEach((part) => {
        const index = part.indexOf(':');
        if (index < 0) return;
        const key = part.slice(0, index).toUpperCase();
        const value = unescapeQrValue(part.slice(index + 1));
        if (key === 'S') info.ssid = value;
        else if (key === 'P') info.password = value;
        else if (key === 'T') info.security = value || 'WPA';
      });
    if (!info.ssid) info.ssid = String(text || '').trim();
    return info;
  }
  function parseMailto(text) {
    const info = { email: '', subject: '', body: '' };
    const match = String(text || '').match(/^mailto:(.*?)(?:\?(.*))?$/i);
    if (!match) return info;
    info.email = safeDecode(match[1]);
    (match[2] || '').split('&').forEach((pair) => {
      const index = pair.indexOf('=');
      if (index < 0) return;
      const key = pair.slice(0, index).toLowerCase();
      const value = safeDecode(pair.slice(index + 1));
      if (key === 'subject') info.subject = value;
      else if (key === 'body') info.body = value;
    });
    return info;
  }
  function appendResultRow(key, value) {
    const summary = $('#result-summary');
    if (!summary) return;
    const row = document.createElement('div');
    row.className = 'result-row';
    const keyEl = document.createElement('span');
    keyEl.className = 'result-key';
    keyEl.textContent = key;
    const valueEl = document.createElement('span');
    valueEl.className = 'result-value';
    valueEl.textContent = value || '(empty)';
    row.append(keyEl, valueEl);
    summary.appendChild(row);
  }
  function showResult(text, fileName) {
    const value = String(text || '');
    const kind = classifyQr(value);
    $('#result-type').textContent = kind;
    $('#result-sub').textContent = fileName ? 'from ' + fileName : '';
    const summary = $('#result-summary');
    summary.hidden = false;
    summary.textContent = '';
    if (kind === 'vCard') {
      const info = parseVCardInfo(value);
      appendResultRow('Nama', info.name);
      appendResultRow('Telepon', info.phone);
      appendResultRow('Email', info.email);
      appendResultRow('Perusahaan', info.org);
    } else if (kind === 'Wi-Fi') {
      const info = parseWifiInfo(value);
      appendResultRow('SSID', info.ssid);
      appendResultRow('Password', info.password || '(none)');
      appendResultRow('Security', info.security);
    } else if (kind === 'Mail') {
      const info = parseMailto(value);
      appendResultRow('Email', info.email);
      appendResultRow('Subject', info.subject);
      appendResultRow('Body', info.body);
    }
    $('#result-raw').value = value;
    $('#open-link').hidden = kind !== 'URL';
    $('#copy-text').disabled = false;
    $('#edit-generator').hidden = false;
    $('#result-panel').hidden = false;
    setResultStatus('');
  }
  function showDecodeError(message) {
    $('#result-type').textContent = 'Error';
    $('#result-sub').textContent = '';
    const summary = $('#result-summary');
    summary.hidden = true;
    summary.textContent = '';
    $('#result-raw').value = '';
    $('#open-link').hidden = true;
    $('#edit-generator').hidden = true;
    $('#copy-text').disabled = true;
    $('#result-panel').hidden = false;
    setResultStatus(message, 'error');
  }
  function formatBytes(size) {
    if (!size) return '';
    if (size < 1024) return size + ' B';
    if (size < 1024 * 1024) return (size / 1024).toFixed(1) + ' KB';
    return (size / 1048576).toFixed(1) + ' MB';
  }
  function resetDecodeUI() {
    if (decodeObjectUrl) {
      URL.revokeObjectURL(decodeObjectUrl);
      decodeObjectUrl = '';
    }
    const image = $('#decode-preview-img');
    if (image) {
      image.removeAttribute('src');
      image.alt = '';
    }
    $('#decode-preview').hidden = true;
    $('#decode-dropzone').hidden = false;
    const fileInput = $('#decode-file');
    if (fileInput) fileInput.value = '';
    $('#result-panel').hidden = true;
    $('#result-raw').value = '';
    const summary = $('#result-summary');
    summary.hidden = true;
    summary.textContent = '';
    $('#open-link').hidden = true;
    $('#edit-generator').hidden = true;
    $('#copy-text').disabled = true;
    $('#result-type').textContent = '—';
    $('#result-sub').textContent = '';
    setResultStatus('Upload a QR image to decode it.');
  }
  function jsQRCapture(canvas) {
    if (typeof jsQR !== 'function') return '';
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) return '';
    let imageData;
    try {
      imageData = context.getImageData(0, 0, canvas.width, canvas.height);
    } catch (error) {
      return '';
    }
    try {
      const code = jsQR(imageData.data, imageData.width, imageData.height, {
        inversionAttempts: 'attemptBoth',
      });
      return code && code.data ? code.data : '';
    } catch (error) {
      return '';
    }
  }
  function decodeWithJsQR(canvas) {
    const attempts = [1, 0.9, 0.75, 0.5, 0.25];
    for (let index = 0; index < attempts.length; index += 1) {
      const factor = attempts[index];
      if (factor === 1) {
        const text = jsQRCapture(canvas);
        if (text) return text;
        continue;
      }
      const small = document.createElement('canvas');
      small.width = Math.max(1, Math.round(canvas.width * factor));
      small.height = Math.max(1, Math.round(canvas.height * factor));
      const smallContext = small.getContext('2d', { willReadFrequently: true });
      if (!smallContext) continue;
      smallContext.clearRect(0, 0, small.width, small.height);
      smallContext.drawImage(canvas, 0, 0, small.width, small.height);
      const text = jsQRCapture(small);
      if (text) return text;
    }
    return '';
  }
  async function decodeImage(image, file) {
    const canvas = $('#decode-canvas');
    const maxSide = 2000;
    const width = image.naturalWidth || image.width;
    const height = image.naturalHeight || image.height;
    if (!width || !height) {
      showDecodeError('Could not read that image. Try another file.');
      return;
    }
    const scale = Math.min(1, maxSide / Math.max(width, height));
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) {
      showDecodeError('Could not read that image. Try another file.');
      return;
    }
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    let text = decodeWithJsQR(canvas);
    if (!text && 'BarcodeDetector' in window) {
      try {
        const detector = new BarcodeDetector({ formats: ['qr_code'] });
        const found = await detector.detect(canvas);
        if (found && found.length) text = found[0].rawValue;
      } catch (error) {
        /* fall through to the no-code message */
      }
    }
    if (text) showResult(text, file && file.name);
    else showDecodeError('No QR code found in this image. Try a clearer or cropped image.');
  }
  function handleDecodeFile(file) {
    if (!file) return;
    if (activeType !== 'Decode QR') setType('Decode QR');
    if (!/^image\/(png|jpeg|webp)$/.test(file.type || '')) {
      showDecodeError('Unsupported file type. Use PNG, JPG, JPEG, or WebP.');
      return;
    }
    if (decodeObjectUrl) URL.revokeObjectURL(decodeObjectUrl);
    decodeObjectUrl = URL.createObjectURL(file);
    const image = $('#decode-preview-img');
    image.src = decodeObjectUrl;
    image.alt = file.name || 'Uploaded QR image';
    $('#decode-preview-name').textContent = file.name || 'Pasted image';
    $('#decode-preview-sub').textContent = formatBytes(file.size);
    $('#decode-preview').hidden = false;
    $('#decode-dropzone').hidden = true;
    setResultStatus('Decoding image…');
    const probe = new Image();
    probe.onload = () => decodeImage(probe, file);
    probe.onerror = () => showDecodeError('Could not read that image. Try another file.');
    probe.src = decodeObjectUrl;
  }
  async function copyResult() {
    const text = $('#result-raw').value;
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setResultStatus('Copied to clipboard.');
    } catch (error) {
      const area = $('#result-raw');
      area.focus();
      area.select();
      try {
        if (document.execCommand('copy')) setResultStatus('Copied to clipboard.');
        else setResultStatus('Copy failed. Select the text and copy manually.', 'error');
      } catch (error) {
        setResultStatus('Copy failed. Select the text and copy manually.', 'error');
      }
    }
  }
  function openResultLink() {
    const value = $('#result-raw').value.trim();
    if (!/^https?:\/\//i.test(value)) return;
    window.open(value, '_blank', 'noopener');
  }
  function editInGenerator() {
    const text = $('#result-raw').value;
    const kind = classifyQr(text);
    if (kind === 'vCard') {
      setType('vCard');
      applyVCardBundle(text);
      generate();
      return;
    }
    let target = 'URL';
    let payload = text;
    if (kind === 'Wi-Fi') {
      const info = parseWifiInfo(text);
      target = 'Wi-Fi';
      payload = [info.ssid, info.password, info.security].join('\n');
    } else if (kind === 'Mail') {
      const info = parseMailto(text);
      target = 'Mail';
      payload = [info.email, info.subject, info.body].join('\n');
    }
    setType(target);
    const input = $('#qr-input');
    if (input) input.value = payload;
    generate();
  }
  function initDecodeTab() {
    const dropzone = $('#decode-dropzone');
    const fileInput = $('#decode-file');
    if (!dropzone) return;
    const choose = $('#choose-image');
    const clear = $('#decode-clear');
    if (choose) {
      choose.addEventListener('click', (event) => {
        event.stopPropagation();
        fileInput.click();
      });
    }
    dropzone.addEventListener('click', () => fileInput.click());
    dropzone.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        fileInput.click();
      }
    });
    fileInput.addEventListener('change', () => {
      handleDecodeFile(fileInput.files && fileInput.files[0]);
      fileInput.value = '';
    });
    ['dragenter', 'dragover'].forEach((name) =>
      dropzone.addEventListener(name, (event) => {
        event.preventDefault();
        event.stopPropagation();
        dropzone.classList.add('dragover');
      }),
    );
    ['dragleave', 'dragend'].forEach((name) =>
      dropzone.addEventListener(name, (event) => {
        event.preventDefault();
        dropzone.classList.remove('dragover');
      }),
    );
    dropzone.addEventListener('drop', (event) => {
      event.preventDefault();
      event.stopPropagation();
      dropzone.classList.remove('dragover');
      handleDecodeFile(event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0]);
    });
    clear.addEventListener('click', resetDecodeUI);
    document.addEventListener('paste', (event) => {
      if (activeType !== 'Decode QR') return;
      const items = event.clipboardData && event.clipboardData.items;
      if (!items) return;
      for (let index = 0; index < items.length; index += 1) {
        const item = items[index];
        if (item.type && item.type.indexOf('image/') === 0) {
          const file = item.getAsFile();
          if (file) {
            event.preventDefault();
            handleDecodeFile(file);
          }
          return;
        }
      }
    });
    $('#copy-text').addEventListener('click', copyResult);
    $('#open-link').addEventListener('click', openResultLink);
    $('#edit-generator').addEventListener('click', editInGenerator);
  }
  function valueFor(name) {
    const field = document.querySelector(`[data-vcard="${name}"]`);
    return field ? field.value.trim() : '';
  }
  function escapeVCard(value) {
    return String(value || '')
      .replace(/\\/g, '\\\\')
      .replace(/\r?\n/g, '\\n')
      .replace(/([;,])/g, '\\$1');
  }
  function vCardLine(label, value) {
    return value ? `${label}:${escapeVCard(value)}` : '';
  }
  function getContent() {
    if (activeType === 'vCard') {
      const first = valueFor('first'),
        last = valueFor('last'),
        full = [first, last].filter(Boolean).join(' ');
      if (
        !full &&
        !valueFor('mobile') &&
        !valueFor('phone') &&
        !valueFor('email') &&
        !valueFor('company') &&
        !valueFor('website')
      )
        return '';
      const lines = [
        'BEGIN:VCARD',
        'VERSION:3.0',
        `N:${escapeVCard(last)};${escapeVCard(first)};;;`,
        `FN:${escapeVCard(full)}`,
      ];
      const tel = [];
      const mobile = valueFor('mobile');
      if (mobile) tel.push(`TEL;TYPE=CELL,VOICE:${mobile}`);
      const phone = valueFor('phone');
      if (phone) tel.push(`TEL;TYPE=VOICE:${phone}`);
      const fax = valueFor('fax');
      if (fax) tel.push(`TEL;TYPE=FAX:${fax}`);
      lines.push(...tel);
      const email = valueFor('email');
      if (email) lines.push(`EMAIL;TYPE=INTERNET:${escapeVCard(email)}`);
      const org = valueFor('company');
      if (org) lines.push(`ORG:${escapeVCard(org)}`);
      const title = valueFor('job');
      if (title) lines.push(`TITLE:${escapeVCard(title)}`);
      const street = valueFor('street'),
        city = valueFor('city'),
        state = valueFor('state'),
        zip = valueFor('zip'),
        country = valueFor('country');
      if (street || city || state || zip || country)
        lines.push(
          `ADR;TYPE=WORK:;;${escapeVCard(street)};${escapeVCard(city)};${escapeVCard(state)};${escapeVCard(zip)};${escapeVCard(country)}`,
        );
      const rawWebsite = valueFor('website');
      const websiteUrl = normalizeWebsite(rawWebsite);
      const websiteField = document.querySelector('[data-vcard="website"]');
      if (websiteField && websiteUrl) websiteField.value = websiteUrl;
      if (websiteUrl) lines.push(`URL:${escapeVCard(websiteUrl)}`);
      lines.push('END:VCARD');
      return `${lines.join('\r\n')}\r\n`;
    }
    const input = $('#qr-input');
    return input ? getSimpleContent(input.value) : '';
  }
  function getSimpleContent(value) {
    var text = String(value || '').trim();
    if (activeType === 'Phone') return 'tel:' + text.replace(/\s+/g, '');
    if (activeType === 'SMS') {
      var parts = text.split(/\n|\|/),
        number = (parts.shift() || '').trim().replace(/\s+/g, ''),
        message = parts.join(' ').trim();
      return 'smsto:' + number + (message ? '?body=' + encodeURIComponent(message) : '');
    }
    if (activeType === 'WhatsApp') {
      var phone = text.replace(/^https?:\/\/wa\.me\//i, '').replace(/\s+/g, '');
      return /^https?:\/\//i.test(text) ? text : 'https://wa.me/' + phone;
    }
    return text;
  }
  function isFinder(row, col, size) {
    return (row < 7 && col < 7) || (row < 7 && col >= size - 7) || (row >= size - 7 && col < 7);
  }
  function moduleSvg(qr, size, shape, color, scale) {
    const quiet = 4,
      total = size + quiet * 2,
      parts = [
        `<svg xmlns="http://www.w3.org/2000/svg" width="${scale}" height="${scale}" viewBox="0 0 ${total} ${total}"><rect width="100%" height="100%" fill="#fff"/>`,
      ];
    for (let row = 0; row < size; row += 1)
      for (let col = 0; col < size; col += 1)
        if (qr.isDark(row, col)) {
          const x = col + quiet,
            y = row + quiet;
          if (shape === 'dots' && !isFinder(row, col, size))
            parts.push(`<circle cx="${x + 0.5}" cy="${y + 0.5}" r=".46" fill="${color}"/>`);
          else if (shape === 'diamond' && !isFinder(row, col, size))
            parts.push(
              `<path d="M${x + 0.5} ${y + 0.04}L${x + 0.96} ${y + 0.5}L${x + 0.5} ${y + 0.96}L${x + 0.04} ${y + 0.5}Z" fill="${color}"/>`,
            );
          else if (shape === 'rounded' && !isFinder(row, col, size))
            parts.push(
              `<rect x="${x + 0.04}" y="${y + 0.04}" width=".92" height=".92" rx=".22" fill="${color}"/>`,
            );
          else parts.push(`<rect x="${x}" y="${y}" width="1" height="1" fill="${color}"/>`);
        }
    return `${parts.join('')}</svg>`;
  }
  function moduleCanvas(qr, size, shape, color, scale) {
    const canvas = document.createElement('canvas');
    canvas.width = scale;
    canvas.height = scale;
    const ctx = canvas.getContext('2d'),
      quiet = 4,
      total = size + quiet * 2,
      unit = scale / total;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, scale, scale);
    ctx.fillStyle = color;
    for (let row = 0; row < size; row += 1)
      for (let col = 0; col < size; col += 1)
        if (qr.isDark(row, col)) {
          const x = (col + quiet) * unit,
            y = (row + quiet) * unit;
          if (shape === 'dots' && !isFinder(row, col, size)) {
            ctx.beginPath();
            ctx.arc(x + unit / 2, y + unit / 2, unit * 0.46, 0, Math.PI * 2);
            ctx.fill();
          } else if (shape === 'diamond' && !isFinder(row, col, size)) {
            ctx.beginPath();
            ctx.moveTo(x + unit / 2, y + unit * 0.04);
            ctx.lineTo(x + unit * 0.96, y + unit / 2);
            ctx.lineTo(x + unit / 2, y + unit * 0.96);
            ctx.lineTo(x + unit * 0.04, y + unit / 2);
            ctx.closePath();
            ctx.fill();
          } else if (shape === 'rounded' && !isFinder(row, col, size)) {
            ctx.beginPath();
            ctx.roundRect(x + unit * 0.04, y + unit * 0.04, unit * 0.92, unit * 0.92, unit * 0.22);
            ctx.fill();
          } else ctx.fillRect(x, y, unit, unit);
        }
    return canvas;
  }
  function urlFileName(text) {
    const cleaned = String(text || '')
      .trim()
      .replace(/^https?:\/\//i, '')
      .replace(/^www\./i, '')
      .replace(/[^a-z0-9.-]+/gi, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 80);
    return `qr-${cleaned || 'qr'}`.toLowerCase();
  }
  function generate() {
    const text = getContent();
    if (!text) {
      $('#qr-status').textContent = 'Enter content to generate a QR code.';
      return;
    }
    try {
      const level = $('#error-level').value,
        qr = qrcode(0, level);
      qr.addData(text);
      qr.make();
      const size = qr.getModuleCount(),
        shape = $('#module-shape').value,
        color = $('#module-color').value,
        scale = Number($('#export-size').value);
      lastSvg = moduleSvg(qr, size, shape, color, scale);
      const canvas = moduleCanvas(qr, size, shape, color, scale);
      lastPng = canvas.toDataURL('image/png');
      if (activeType === 'vCard') {
        const first = valueFor('first'),
          last = valueFor('last');
        lastFileName = `qr-${[first, last].filter(Boolean).join('-') || 'vcard'}`
          .toLowerCase()
          .replace(/[^a-z0-9-]/g, '-');
      } else if (activeType === 'URL') {
        lastFileName = urlFileName(text);
      } else {
        const d = new Date(),
          ts = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}-${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}`;
        lastFileName = `qr-${ts}`;
      }
      const image = new Image();
      image.alt = 'Generated QR code';
      image.src = lastPng;
      image.onload = () => $('#qr-output').replaceChildren(image);
      ['download-png', 'download-svg', 'download-pdf'].forEach((id) => {
        $(`#${id}`).disabled = false;
      });
      $('#qr-status').textContent = `Ready · ${activeType} QR code generated.`;
      $('#tab-notice').textContent = '';
      $('#tab-notice').classList.remove('visible');
    } catch (error) {
      // Clear the stale preview so a failed generate never leaves an old QR
      // (or enabled downloads) on screen; log the real cause to the console.
      resetPreview();
      console.error('[QR] generation failed:', error);
      $('#qr-status').textContent = 'Could not generate this QR code. Try shorter content.';
    }
  }
  let generateTimer = 0;
  function scheduleGenerate(event) {
    if (activeType !== 'URL' && activeType !== 'vCard') return;
    if (event && event.target && event.target.id === 'vcard-bundle') return;
    clearTimeout(generateTimer);
    generateTimer = setTimeout(() => {
      if (!getContent()) {
        resetPreview();
        return;
      }
      generate();
    }, 250);
  }
  function saveBlob(blob, name) {
    const link = document.createElement('a');
    link.download = name;
    link.href = URL.createObjectURL(blob);
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  function downloadPng() {
    if (lastPng) saveBlob(dataUrlToBlob(lastPng), `${lastFileName}.png`);
  }
  function dataUrlToBlob(dataUrl) {
    const parts = dataUrl.split(','),
      bytes = atob(parts[1]),
      array = new Uint8Array(bytes.length);
    for (let i = 0; i < bytes.length; i += 1) array[i] = bytes.charCodeAt(i);
    return new Blob([array], { type: 'image/png' });
  }
  function downloadSvg() {
    if (lastSvg) saveBlob(new Blob([lastSvg], { type: 'image/svg+xml' }), `${lastFileName}.svg`);
  }
  async function downloadPdf() {
    if (!lastPng) return;
    if (!window.PDFLib && window.MKT_LOAD_LIB) {
      try { await window.MKT_LOAD_LIB('libs/pdf-lib.min.js'); } catch (e) { return; }
    }
    if (!window.PDFLib) return;
    const doc = await PDFLib.PDFDocument.create(),
      page = doc.addPage([Number($('#export-size').value), Number($('#export-size').value)]),
      image = await doc.embedPng(lastPng),
      size = Number($('#export-size').value);
    page.drawImage(image, { x: 0, y: 0, width: size, height: size });
    saveBlob(new Blob([await doc.save()], { type: 'application/pdf' }), `${lastFileName}.pdf`);
  }
  document
    .querySelectorAll('.type-tab')
    .forEach((button) => button.addEventListener('click', () => setType(button.dataset.type)));
  $('#input-area').addEventListener('input', (event) => {
    const field = event.target.closest('[data-vcard]');
    if (field) vcardState()[field.dataset.vcard] = field.value;
    scheduleGenerate(event);
  });
  $('#generate').addEventListener('click', generate);
  $('#download-png').addEventListener('click', downloadPng);
  $('#download-svg').addEventListener('click', downloadSvg);
  $('#download-pdf').addEventListener('click', downloadPdf);
  ['module-shape', 'module-color', 'export-size'].forEach((id) =>
    $(`#${id}`).addEventListener('change', () => {
      if (lastPng) generate();
    }),
  );
  initDecodeTab();
  setType('URL');
})();
