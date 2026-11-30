(function () {
  'use strict';

  const state = { report:null };
  const $ = (selector) => document.querySelector(selector);
  const dimensions = { horizontal:'1920 × 1080', vertical:'1080 × 1920' };

  function status(kind, message, detail) {
    $('#status-dot').className = `status-dot ${kind}`;
    $('#status-text').textContent = message;
    $('#status-detail').textContent = detail;
  }

  function updateOrientation() {
    const mode = window.EpsilonRenderer.getMode();
    const horizontal = mode === 'horizontal';
    $('#orientation-dimensions').textContent = dimensions[mode];
    $('#orientation-horizontal').classList.toggle('is-active', horizontal);
    $('#orientation-horizontal').setAttribute('aria-pressed', String(horizontal));
    $('#orientation-vertical').classList.toggle('is-active', !horizontal);
    $('#orientation-vertical').setAttribute('aria-pressed', String(!horizontal));
  }

  function renderPreview(message = 'Preview updated') {
    if (!state.report) return;
    const mode = window.EpsilonRenderer.getMode();
    window.EpsilonRenderer.render($('#slide'), state.report);
    status('success', message, `${state.report.rates.length} currencies · ${mode.charAt(0).toUpperCase() + mode.slice(1)} · ${dimensions[mode]}`);
  }

  function setOrientation(mode) {
    if (mode !== 'horizontal' && mode !== 'vertical') return;
    window.EpsilonRenderer.setMode(mode);
    updateOrientation();
    if (state.report) renderPreview();
  }

  async function read(file) {
    try {
      status('working', 'Reading workbook…', 'Identifying the rate table and report date.');
      state.report = window.EpsilonParser.parse(await file.arrayBuffer());
      $('#file-name').textContent = file.name;
      $('#generate-button').disabled = false;
      $('#download-button').disabled = false;
      $('#download-both-button').disabled = false;
      renderPreview(`${state.report.rates.length} currencies found`);
      $('#status-detail').textContent = `Report date: ${state.report.displayDate}`;
    } catch (error) {
      state.report = null;
      $('#generate-button').disabled = true;
      $('#download-button').disabled = true;
      $('#download-both-button').disabled = true;
      status('error', 'Unable to read workbook', error.message || 'Please select a valid Excel workbook.');
      window.EpsilonRenderer.renderEmpty($('#slide'));
    }
  }

  async function download(mode) {
    if (!state.report) return;
    const previousMode = window.EpsilonRenderer.getMode();
    try {
      window.EpsilonRenderer.setMode(mode);
      window.EpsilonRenderer.render($('#slide'), state.report);
      const date = state.report.date;
      const stamp = `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}`;
      const label = mode.charAt(0).toUpperCase() + mode.slice(1);
      status('working', 'Exporting PNG…', `Rendering ${label} · ${dimensions[mode]}.`);
      await window.EpsilonExporter.download($('#slide'), `EGA Daily Currency Report ${label} ${stamp}`);
    } finally {
      window.EpsilonRenderer.setMode(previousMode);
      window.EpsilonRenderer.render($('#slide'), state.report);
      updateOrientation();
    }
  }

  const input = $('#file-input');
  const zone = $('#drop-zone');
  input.addEventListener('change', () => input.files[0] && read(input.files[0]));
  ['dragenter', 'dragover'].forEach((eventName) => zone.addEventListener(eventName, (event) => {
    event.preventDefault();
    zone.classList.add('dragging');
  }));
  ['dragleave', 'drop'].forEach((eventName) => zone.addEventListener(eventName, (event) => {
    event.preventDefault();
    zone.classList.remove('dragging');
  }));
  zone.addEventListener('drop', (event) => event.dataTransfer.files[0] && read(event.dataTransfer.files[0]));

  $('#orientation-horizontal').addEventListener('click', () => setOrientation('horizontal'));
  $('#orientation-vertical').addEventListener('click', () => setOrientation('vertical'));
  $('#generate-button').addEventListener('click', () => renderPreview('Preview generated'));
  $('#download-button').addEventListener('click', async () => {
    try {
      await download(window.EpsilonRenderer.getMode());
      status('success', 'PNG downloaded', 'Your selected orientation image is ready.');
    } catch (error) {
      status('error', 'PNG export failed', error.message || 'An unexpected error occurred.');
    }
  });
  $('#download-both-button').addEventListener('click', async () => {
    const selectedMode = window.EpsilonRenderer.getMode();
    try {
      await download('horizontal');
      await new Promise((resolve) => setTimeout(resolve, 250));
      await download('vertical');
      setOrientation(selectedMode);
      status('success', 'Both PNGs downloaded', 'Horizontal 1920 × 1080 and Vertical 1080 × 1920.');
    } catch (error) {
      setOrientation(selectedMode);
      status('error', 'PNG export failed', error.message || 'An unexpected error occurred.');
    }
  });
  window.addEventListener('resize', () => {
    if (state.report) window.EpsilonRenderer.render($('#slide'), state.report);
  });

  updateOrientation();
}());
