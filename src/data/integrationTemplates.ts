export const CODE_GS_SOURCE = `/**
 * Atelier Katalog — Google Apps Script Backend (Code.gs)
 * Menyimpan data desain undangan Etsy & metadata SEO ke sheet "Katalog Etsy AI".
 *
 * Cara Deploy:
 * 1. Buka Google Sheets -> Extensions -> Apps Script.
 * 2. Tempel seluruh kode ini ke Code.gs, lalu simpan.
 * 3. Klik Deploy -> New deployment -> Web app.
 * 4. Execute as: Me | Who has access: Anyone.
 * 5. Salin Web App URL dan tempel ke panel Pengaturan Sheets di aplikasi web.
 */

const SHEET_NAME = 'Katalog Etsy AI';
const HEADERS = [
  'Timestamp',
  'Kategori',
  'Rasio',
  'Gaya Desain',
  'Title',
  'Tags',
  'Alt Text',
];

function createJsonResponse(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload)).setMimeType(
    ContentService.MimeType.JSON
  );
}

function getOrCreateSheet() {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = spreadsheet.getSheetByName(SHEET_NAME);

  if (!sheet) {
    sheet = spreadsheet.insertSheet(SHEET_NAME);
    sheet.appendRow(HEADERS);

    const headerRange = sheet.getRange(1, 1, 1, HEADERS.length);
    headerRange.setFontWeight('bold');
    headerRange.setBackground('#0F172A');
    headerRange.setFontColor('#FFFFFF');
    sheet.setFrozenRows(1);

    sheet.setColumnWidth(1, 175); // Timestamp
    sheet.setColumnWidth(2, 180); // Kategori
    sheet.setColumnWidth(3, 90);  // Rasio
    sheet.setColumnWidth(4, 210); // Gaya Desain
    sheet.setColumnWidth(5, 360); // Title
    sheet.setColumnWidth(6, 420); // Tags
    sheet.setColumnWidth(7, 380); // Alt Text
  } else if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
  }

  return sheet;
}

function doGet(e) {
  try {
    const sheet = getOrCreateSheet();
    return createJsonResponse({
      status: 'success',
      sheetName: sheet.getName(),
      rowCount: Math.max(0, sheet.getLastRow() - 1),
      message: 'Koneksi Google Apps Script aktif dan siap menerima data.',
    });
  } catch (err) {
    return createJsonResponse({
      status: 'error',
      message: err && err.message ? err.message : 'Gagal mengakses spreadsheet.',
    });
  }
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);

  try {
    if (!e || !e.postData || !e.postData.contents) {
      return createJsonResponse({
        status: 'error',
        message: 'Payload JSON tidak ditemukan.',
      });
    }

    const data = JSON.parse(e.postData.contents);

    if (data.action === 'ping') {
      const sheet = getOrCreateSheet();
      return createJsonResponse({
        status: 'success',
        sheetName: sheet.getName(),
        rowCount: Math.max(0, sheet.getLastRow() - 1),
        message: 'Koneksi Google Sheets berhasil diverifikasi.',
      });
    }

    const kategori = String(data.kategori || '').trim();
    const rasio = String(data.rasio || '').trim();
    const gaya = String(data.gaya || '').trim();
    const title = String(data.title || '').trim().slice(0, 130);
    const tags = String(data.tags || '').trim();
    const altText = String(data.altText || '').trim().slice(0, 250);

    if (!kategori || !title || !tags) {
      return createJsonResponse({
        status: 'error',
        message: 'Field kategori, title, dan tags wajib diisi.',
      });
    }

    const sheet = getOrCreateSheet();
    const timestamp = Utilities.formatDate(
      new Date(),
      Session.getScriptTimeZone() || 'Asia/Jakarta',
      'yyyy-MM-dd HH:mm:ss'
    );

    sheet.appendRow([timestamp, kategori, rasio, gaya, title, tags, altText]);

    return createJsonResponse({
      status: 'success',
      message: 'Data berhasil disimpan ke Google Sheets',
      rowNumber: sheet.getLastRow(),
      sheetName: SHEET_NAME,
    });
  } catch (err) {
    return createJsonResponse({
      status: 'error',
      message: err && err.message ? err.message : 'Terjadi kesalahan pada Google Apps Script.',
    });
  } finally {
    lock.releaseLock();
  }
}`;

export const STANDALONE_HTML_SOURCE = `<!doctype html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Atelier Katalog — Etsy Invitation &amp; Google Sheets Studio</title>
  <script src="https://cdn.tailwindcss.com"></script>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&family=Plus+Jakarta+Sans:wght@600;700&display=swap" rel="stylesheet" />
  <style>
    body { font-family: 'DM Sans', sans-serif; }
    h1, h2, h3 { font-family: 'Plus Jakarta Sans', sans-serif; }
    .font-mono { font-family: 'JetBrains Mono', monospace; font-variant-numeric: tabular-nums; }
  </style>
</head>
<body class="bg-slate-50 text-slate-900 min-h-screen">
  <header class="bg-white border-b border-slate-200 px-6 py-4">
    <div class="max-w-6xl mx-auto flex items-center justify-between gap-8">
      <span class="text-lg font-bold tracking-tight whitespace-nowrap shrink-0">Atelier Katalog</span>
      <nav class="flex items-center gap-6 text-sm text-slate-600">
        <a href="#koneksi" class="hover:text-slate-900 whitespace-nowrap shrink-0">Koneksi Sheets</a>
        <a href="#workflow" class="hover:text-slate-900 whitespace-nowrap shrink-0">Alur 4 Agent</a>
      </nav>
      <button id="btn-save-url" class="px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0">
        Simpan Konfigurasi
      </button>
    </div>
  </header>

  <main class="max-w-6xl mx-auto px-6 py-8 space-y-8">
    <!-- Pengaturan Koneksi Google Apps Script (disimpan di localStorage) -->
    <section id="koneksi" class="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
      <div>
        <h2 class="text-base font-semibold text-slate-900">Pengaturan Koneksi Google Sheets</h2>
        <p class="text-sm text-slate-600">Masukkan Web App URL dari deployment Code.gs Anda. Disimpan otomatis di browser (localStorage).</p>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div class="md:col-span-2">
          <label class="block text-xs font-medium text-slate-700 mb-1.5">Google Apps Script Web App URL</label>
          <input id="gas-url" type="url" placeholder="https://script.google.com/macros/s/.../exec" class="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600" />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700 mb-1.5">Backend API Base URL</label>
          <input id="api-base" type="url" placeholder="http://localhost:3000" class="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600" />
        </div>
      </div>
      <div id="conn-status" class="text-xs text-slate-600"></div>
    </section>

    <!-- Alur Kerja 4 Karyawan AI -->
    <section id="workflow" class="space-y-6">
      <!-- Agent 1 -->
      <div class="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span class="text-xs font-medium text-blue-700">Agent 1 · Etsy Trend Researcher</span>
            <h3 class="text-lg font-semibold text-slate-900">Riset Tren Pasar &amp; Filter Hak Cipta</h3>
          </div>
          <div class="flex items-center gap-3">
            <select id="category-select" class="px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white">
              <option value="Birthday Invitation">Birthday Invitation</option>
              <option value="Baby Shower Invitation">Baby Shower Invitation</option>
              <option value="Wedding Invitation">Wedding Invitation</option>
              <option value="Custom">Kategori Kustom...</option>
            </select>
            <input id="custom-category" type="text" placeholder="Tulis kategori kustom..." class="hidden px-3.5 py-2 text-sm border border-slate-300 rounded-lg" />
            <button id="btn-agent1" class="px-4 py-2 text-sm font-medium bg-blue-700 text-white rounded-lg hover:bg-blue-800 whitespace-nowrap shrink-0">
              Jalankan Riset Tren
            </button>
          </div>
        </div>
        <div id="agent1-output" class="text-sm text-slate-600">Pilih kategori lalu jalankan riset pasar Etsy yang bebas merek dagang.</div>
      </div>

      <!-- Agent 2 -->
      <div class="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div>
          <span class="text-xs font-medium text-blue-700">Agent 2 · Art Director &amp; Visual Analyst</span>
          <h3 class="text-lg font-semibold text-slate-900">3 Opsi Konsep Gaya</h3>
        </div>
        <div id="agent2-output" class="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm text-slate-500">
          Menunggu hasil riset Agent 1...
        </div>
      </div>

      <!-- Agent 3 & Agent 4 -->
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div class="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div class="flex items-center justify-between gap-4">
            <div>
              <span class="text-xs font-medium text-blue-700">Agent 3 · Senior Illustrator</span>
              <h3 class="text-lg font-semibold text-slate-900">Pratinjau Desain Undangan</h3>
            </div>
            <div class="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button data-ratio="5:7" class="ratio-btn px-3 py-1.5 text-xs font-medium rounded-md bg-white text-slate-900 shadow-sm">5:7</button>
              <button data-ratio="9:16" class="ratio-btn px-3 py-1.5 text-xs font-medium rounded-md text-slate-600">9:16</button>
            </div>
          </div>
          <div id="agent3-canvas" class="border border-slate-200 rounded-lg bg-slate-50 min-h-[380px] flex items-center justify-center p-4 text-sm text-slate-500">
            Pilih konsep gaya dari Agent 2 untuk membuat ilustrasi.
          </div>
          <div class="flex flex-wrap gap-3">
            <button id="btn-download-png" disabled class="px-4 py-2 text-sm font-medium border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-50 disabled:opacity-40">Download PNG</button>
            <button id="btn-agent4" disabled class="px-4 py-2 text-sm font-medium bg-blue-700 text-white rounded-lg hover:bg-blue-800 disabled:opacity-40">Buat SEO &amp; Kirim ke Sheets</button>
          </div>
        </div>

        <div class="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div>
            <span class="text-xs font-medium text-blue-700">Agent 4 · Etsy SEO Specialist</span>
            <h3 class="text-lg font-semibold text-slate-900">Listing SEO &amp; Sinkronisasi Sheets</h3>
          </div>
          <div class="space-y-3">
            <div>
              <div class="flex justify-between text-xs mb-1">
                <label class="font-medium text-slate-700">Title (Maks 130 karakter)</label>
                <span id="title-count" class="font-mono text-slate-500">0/130</span>
              </div>
              <textarea id="seo-title" rows="2" maxlength="130" class="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"></textarea>
            </div>
            <div>
              <div class="flex justify-between text-xs mb-1">
                <label class="font-medium text-slate-700">Tags (Tepat 13 tag dipisah koma, maks 20 kar/tag)</label>
                <span id="tags-count" class="font-mono text-slate-500">0/13</span>
              </div>
              <textarea id="seo-tags" rows="3" class="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"></textarea>
            </div>
            <div>
              <div class="flex justify-between text-xs mb-1">
                <label class="font-medium text-slate-700">Alt Text (Maks 250 karakter)</label>
                <span id="alt-count" class="font-mono text-slate-500">0/250</span>
              </div>
              <textarea id="seo-alt" rows="3" maxlength="250" class="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"></textarea>
            </div>
          </div>
          <div class="flex flex-wrap gap-3 pt-2">
            <button id="btn-push-sheets" class="px-4 py-2 text-sm font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800">Kirim Langsung ke Google Sheets</button>
            <button id="btn-copy-tsv" class="px-4 py-2 text-sm font-medium border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50">Copy Format TSV</button>
          </div>
          <div id="sheets-feedback" class="text-xs text-slate-600"></div>
        </div>
      </div>
    </section>
  </main>

  <script>
    const GAS_KEY = 'etsy_studio_gas_url';
    const API_KEY = 'etsy_studio_api_base';
    const gasInput = document.getElementById('gas-url');
    const apiInput = document.getElementById('api-base');
    const connStatus = document.getElementById('conn-status');

    gasInput.value = localStorage.getItem(GAS_KEY) || '';
    apiInput.value = localStorage.getItem(API_KEY) || window.location.origin;

    let currentRatio = '5:7';
    let currentCategory = 'Birthday Invitation';
    let currentStyle = null;
    let currentSvg = '';

    document.getElementById('btn-save-url').addEventListener('click', () => {
      localStorage.setItem(GAS_KEY, gasInput.value.trim());
      localStorage.setItem(API_KEY, apiInput.value.trim());
      connStatus.textContent = 'Konfigurasi tersimpan di localStorage.';
    });

    const catSelect = document.getElementById('category-select');
    const customCat = document.getElementById('custom-category');
    catSelect.addEventListener('change', () => {
      customCat.classList.toggle('hidden', catSelect.value !== 'Custom');
    });

    document.querySelectorAll('.ratio-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        currentRatio = btn.dataset.ratio;
        document.querySelectorAll('.ratio-btn').forEach((b) => {
          const active = b.dataset.ratio === currentRatio;
          b.className = active
            ? 'ratio-btn px-3 py-1.5 text-xs font-medium rounded-md bg-white text-slate-900 shadow-sm'
            : 'ratio-btn px-3 py-1.5 text-xs font-medium rounded-md text-slate-600';
        });
      });
    });

    const apiBase = () => (apiInput.value.trim() || window.location.origin).replace(/\\/$/, '');

    document.getElementById('btn-agent1').addEventListener('click', async () => {
      currentCategory = catSelect.value === 'Custom' ? customCat.value.trim() : catSelect.value;
      if (!currentCategory) return;
      const out = document.getElementById('agent1-output');
      out.textContent = 'Agent 1 sedang meneliti tren Etsy dengan Google Search Grounding...';
      const r1 = await fetch(apiBase() + '/api/agent/research', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ category: currentCategory })
      });
      const research = await r1.json();
      out.innerHTML = '<p class="font-medium text-slate-900 mb-2">' + research.marketSummary + '</p><p class="text-xs text-emerald-700">' + research.copyrightClearanceNote + '</p>';

      const a2 = document.getElementById('agent2-output');
      a2.textContent = 'Agent 2 merumuskan 3 konsep gaya...';
      const r2 = await fetch(apiBase() + '/api/agent/styles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ research })
      });
      const { styles } = await r2.json();
      a2.innerHTML = '';
      styles.forEach((style) => {
        const card = document.createElement('div');
        card.className = 'border border-slate-200 rounded-lg p-4 space-y-3 flex flex-col justify-between';
        card.innerHTML = '<div><h4 class="font-semibold text-slate-900">' + style.styleName + '</h4><p class="text-xs text-slate-600 mt-1">' + style.sellingPotentialReason + '</p><div class="flex gap-1.5 mt-3">' + style.colorPalette.map(c => '<span title="' + c + '" class="w-5 h-5 rounded border border-slate-200" style="background:' + c + '"></span>').join('') + '</div></div>';
        const btn = document.createElement('button');
        btn.className = 'w-full px-3 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800';
        btn.textContent = 'Buat Gambar Gaya Ini';
        btn.onclick = () => runAgent3(style);
        card.appendChild(btn);
        a2.appendChild(card);
      });
    });

    async function runAgent3(style) {
      currentStyle = style;
      const box = document.getElementById('agent3-canvas');
      box.textContent = 'Agent 3 sedang mengilustrasikan undangan...';
      const r3 = await fetch(apiBase() + '/api/agent/illustrate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ category: currentCategory, aspectRatio: currentRatio, style })
      });
      const art = await r3.json();
      currentSvg = art.svgMarkup;
      box.innerHTML = currentSvg;
      const svgEl = box.querySelector('svg');
      if (svgEl) { svgEl.style.maxHeight = '460px'; svgEl.style.width = 'auto'; }
      document.getElementById('btn-download-png').disabled = false;
      document.getElementById('btn-agent4').disabled = false;
      document.getElementById('btn-agent4').dataset.desc = art.visualDescription;
    }

    document.getElementById('btn-download-png').addEventListener('click', () => {
      if (!currentSvg) return;
      const w = currentRatio === '5:7' ? 1500 : 1080;
      const h = currentRatio === '5:7' ? 2100 : 1920;
      const blob = new Blob([currentSvg], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas');
        c.width = w; c.height = h;
        c.getContext('2d').drawImage(img, 0, 0, w, h);
        const a = document.createElement('a');
        a.href = c.toDataURL('image/png');
        a.download = 'etsy-invitation-' + currentRatio.replace(':', 'x') + '.png';
        a.click();
        URL.revokeObjectURL(url);
      };
      img.src = url;
    });

    function updateCounters() {
      const t = document.getElementById('seo-title').value;
      const tags = document.getElementById('seo-tags').value.split(',').map(s => s.trim()).filter(Boolean);
      const alt = document.getElementById('seo-alt').value;
      document.getElementById('title-count').textContent = t.length + '/130';
      document.getElementById('tags-count').textContent = tags.length + '/13';
      document.getElementById('alt-count').textContent = alt.length + '/250';
    }

    ['seo-title', 'seo-tags', 'seo-alt'].forEach(id => {
      document.getElementById(id).addEventListener('input', updateCounters);
    });

    document.getElementById('btn-agent4').addEventListener('click', async (e) => {
      const r4 = await fetch(apiBase() + '/api/agent/seo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category: currentCategory,
          aspectRatio: currentRatio,
          style: currentStyle,
          visualDescription: e.target.dataset.desc || ''
        })
      });
      const seo = await r4.json();
      document.getElementById('seo-title').value = seo.title.slice(0, 130);
      document.getElementById('seo-tags').value = seo.tags.slice(0, 13).map(t => t.slice(0, 20)).join(', ');
      document.getElementById('seo-alt').value = seo.altText.slice(0, 250);
      updateCounters();
    });

    document.getElementById('btn-push-sheets').addEventListener('click', async () => {
      const gasUrl = gasInput.value.trim();
      const fb = document.getElementById('sheets-feedback');
      if (!gasUrl) { fb.textContent = 'Isi Google Apps Script Web App URL terlebih dahulu.'; return; }
      fb.textContent = 'Mengirim ke Google Sheets...';
      const res = await fetch(gasUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          kategori: currentCategory,
          rasio: currentRatio,
          gaya: currentStyle ? currentStyle.styleName : '',
          title: document.getElementById('seo-title').value.slice(0, 130),
          tags: document.getElementById('seo-tags').value,
          altText: document.getElementById('seo-alt').value.slice(0, 250)
        })
      });
      const data = await res.json();
      fb.textContent = data.message || 'Data berhasil disimpan ke Google Sheets.';
    });

    document.getElementById('btn-copy-tsv').addEventListener('click', async () => {
      const tsv = [
        document.getElementById('seo-title').value.trim(),
        document.getElementById('seo-tags').value.trim(),
        document.getElementById('seo-alt').value.trim()
      ].join('\\t');
      await navigator.clipboard.writeText(tsv);
      document.getElementById('sheets-feedback').textContent = 'Format TSV disalin ke clipboard.';
    });
  </script>
</body>
</html>`;
