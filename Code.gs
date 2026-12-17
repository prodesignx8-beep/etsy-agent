/**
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
}
