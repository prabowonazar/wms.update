import * as XLSX from 'xlsx';
import {
  InventoryItem,
  ScanLog,
  StockCardEntry,
  OpnameSession,
  OpnameItemCount,
  SyncQueueItem,
  SpreadsheetSyncConfig,
} from '../types/warehouse';

export interface SheetColumnDef {
  header: string;
  key: string;
  description: string;
  example: string | number;
  width?: number;
}

export interface SheetSchemaDef {
  sheetName: string;
  title: string;
  description: string;
  color: string;
  columns: SheetColumnDef[];
}

export const SPREADSHEET_SCHEMAS: SheetSchemaDef[] = [
  {
    sheetName: 'Master_Barang',
    title: '1. Master Database Barang & Barcode',
    description: 'Database utama barang, kode barcode scanner, lokasi rak gudang, dan stok acuan.',
    color: 'emerald',
    columns: [
      { header: 'Barcode', key: 'barcode', description: 'Nomor Barcode / QR (Teks)', example: '899276100101', width: 18 },
      { header: 'SKU', key: 'sku', description: 'Kode Item Barang Unik', example: 'EL-001', width: 14 },
      { header: 'Nama_Barang', key: 'name', description: 'Nama Lengkap Item / Produk', example: 'Industrial Barcode Scanner 2D USB', width: 35 },
      { header: 'Kategori', key: 'category', description: 'Kategori Produk', example: 'Elektronik & Perangkat', width: 22 },
      { header: 'Satuan', key: 'unit', description: 'Satuan Ukur (Unit, Pcs, Box, Roll)', example: 'Unit', width: 10 },
      { header: 'Lokasi_Rak', key: 'defaultBin', description: 'Lokasi Bin / Rak Penyimpanan', example: 'A-01-01', width: 14 },
      { header: 'Stok_Gudang_Pusat', key: 'stockPusat', description: 'Jumlah Stok di Gudang Pusat', example: 45, width: 18 },
      { header: 'Stok_Gudang_Meruya', key: 'stockMeruya', description: 'Jumlah Stok di Gudang Meruya', example: 18, width: 18 },
      { header: 'Stok_Gudang_Denpasar', key: 'stockDenpasar', description: 'Jumlah Stok di Gudang Denpasar', example: 10, width: 18 },
      { header: 'Stok_Gudang_Surabaya', key: 'stockSurabaya', description: 'Jumlah Stok di Gudang Surabaya', example: 25, width: 18 },
      { header: 'Min_Stok_Pusat', key: 'minStockPusat', description: 'Batas Stok Minimum Gudang Pusat', example: 15, width: 16 },
      { header: 'Min_Stok_Meruya', key: 'minStockMeruya', description: 'Batas Stok Minimum Gudang Meruya', example: 5, width: 16 },
      { header: 'Min_Stok_Denpasar', key: 'minStockDenpasar', description: 'Batas Stok Minimum Gudang Denpasar', example: 5, width: 16 },
      { header: 'Min_Stok_Surabaya', key: 'minStockSurabaya', description: 'Batas Stok Minimum Gudang Surabaya', example: 10, width: 16 },
    ],
  },
  {
    sheetName: 'Log_Transaksi',
    title: '2. Log Hasil Scan & Transaksi Gudang',
    description: 'Catatan setiap aktivitas scan: Barang Masuk (GR), Keluar (DO), Opname (Rekonsel), Mutasi Masuk/Keluar.',
    color: 'amber',
    columns: [
      { header: 'Timestamp', key: 'timestamp', description: 'Waktu Transaksi (YYYY-MM-DD HH:mm:ss)', example: '2026-10-13 08:35:12', width: 20 },
      { header: 'ID_Transaksi', key: 'id', description: 'ID Unik Record Scan', example: 'scan-1728801931', width: 18 },
      { header: 'Barcode', key: 'barcode', description: 'Barcode yang di-scan', example: '899276100101', width: 18 },
      { header: 'SKU', key: 'sku', description: 'Kode Item Barang', example: 'EL-001', width: 14 },
      { header: 'Nama_Barang', key: 'name', description: 'Nama Barang', example: 'Industrial Barcode Scanner 2D USB', width: 35 },
      { header: 'Tipe_Scan', key: 'type', description: 'GR / DO / OPNAME / MUTASI_MASUK / MUTASI_KELUAR', example: 'GR', width: 16 },
      { header: 'Gudang', key: 'warehouse', description: 'Lokasi Gudang Operasional', example: 'Gudang Pusat', width: 18 },
      { header: 'Lokasi_Rak', key: 'binLocation', description: 'Nomor Rak / Bin Penyimpanan', example: 'A-01-01', width: 14 },
      { header: 'Qty', key: 'quantity', description: 'Jumlah Barang', example: 10, width: 10 },
      { header: 'Operator', key: 'operatorName', description: 'Nama Petugas / Operator Scanner', example: 'Nazar Prabowo', width: 18 },
      { header: 'No_Referensi', key: 'referenceNo', description: 'No PO / Surat Jalan / No DO / Dokumen', example: 'GR-2026-001', width: 18 },
      { header: 'Catatan', key: 'notes', description: 'Catatan Tambahan', example: 'Penerimaan kontainer 1', width: 28 },
    ],
  },
  {
    sheetName: 'Kartu_Stok',
    title: '3. Kartu Stok & Mutasi Real-time',
    description: 'Rekap riwayat mutasi debit/kredit stok per SKU lengkap dengan saldo akhir setelah transaksi.',
    color: 'blue',
    columns: [
      { header: 'Tanggal', key: 'date', description: 'Tanggal Transaksi Mutasi', example: '2026-10-13', width: 14 },
      { header: 'ID_Kartu', key: 'id', description: 'ID Baris Kartu Stok', example: 'sc-1728801931', width: 18 },
      { header: 'SKU', key: 'sku', description: 'Kode SKU Barang', example: 'EL-001', width: 14 },
      { header: 'Nama_Barang', key: 'name', description: 'Nama Barang', example: 'Industrial Barcode Scanner 2D USB', width: 35 },
      { header: 'Gudang', key: 'warehouse', description: 'Gudang', example: 'Gudang Pusat', width: 18 },
      { header: 'Tipe_Transaksi', key: 'transactionType', description: 'GR / DO / OPNAME_RECONSEL / MUTASI_MASUK / MUTASI_KELUAR', example: 'GR', width: 18 },
      { header: 'No_Referensi', key: 'referenceNo', description: 'Nomor Dokumen / Surat Jalan', example: 'GR-2026-001', width: 18 },
      { header: 'Qty_Masuk', key: 'qtyIn', description: 'Jumlah Barang Masuk (+)', example: 10, width: 12 },
      { header: 'Qty_Keluar', key: 'qtyOut', description: 'Jumlah Barang Keluar (-)', example: 0, width: 12 },
      { header: 'Saldo_Akhir', key: 'balanceAfter', description: 'Sisa Saldo Stok di Gudang', example: 55, width: 14 },
      { header: 'Operator', key: 'operator', description: 'Nama Petugas', example: 'Nazar Prabowo', width: 18 },
      { header: 'Keterangan', key: 'notes', description: 'Keterangan Transaksi', example: 'Barang Masuk Supplier', width: 28 },
    ],
  },
  {
    sheetName: 'Opname_Rekonsel',
    title: '4. Hasil Stock Opname (Rekonsel Fisik vs Sistem)',
    description: 'Catatan hasil audit fisik vs angka komputer, selisih (variance), dan status rekonsiliasi.',
    color: 'purple',
    columns: [
      { header: 'ID_Sesi', key: 'sessionId', description: 'ID Sesi Opname', example: 'OPN-2026-10-01', width: 18 },
      { header: 'Tanggal_Opname', key: 'date', description: 'Tanggal Perhitungan', example: '2026-10-13 14:00', width: 18 },
      { header: 'Gudang', key: 'warehouse', description: 'Gudang yang di-opname', example: 'Gudang Pusat', width: 18 },
      { header: 'SKU', key: 'sku', description: 'Kode Item Barang', example: 'EL-001', width: 14 },
      { header: 'Nama_Barang', key: 'name', description: 'Nama Barang', example: 'Industrial Barcode Scanner 2D USB', width: 35 },
      { header: 'Stok_Sistem', key: 'systemQty', description: 'Jumlah Stok Menurut Sistem/Komputer', example: 45, width: 14 },
      { header: 'Stok_Fisik', key: 'physicalQty', description: 'Jumlah Hasil Hitung Fisik (Scan)', example: 45, width: 14 },
      { header: 'Selisih_Qty', key: 'variance', description: 'Selisih (Fisik dikurangi Sistem)', example: 0, width: 14 },
      { header: 'Status_Rekonsel', key: 'status', description: 'MATCH / LEBIH / KURANG', example: 'MATCH', width: 16 },
      { header: 'Auditor', key: 'auditor', description: 'Petugas Auditor Opname', example: 'Hendra Wijaya', width: 18 },
      { header: 'Catatan', key: 'notes', description: 'Catatan Temuan Fisik', example: 'Kondisi barang baik & segel utuh', width: 30 },
    ],
  },
];

export const GOOGLE_APPS_SCRIPT_CODE = `/**
 * =========================================================================
 * GOOGLE APPS SCRIPT WEBHOOK UNTUK WMS MOBILE APPS
 * =========================================================================
 * Script ini menghubungkan ScanGudang WMS Mobile dengan Google Spreadsheet.
 * Data hasil scan (GR, DO, Opname Rekonsel, Mutasi) otomatis masuk ke sini!
 * 
 * CARA PASANG (HANYA 2 MENIT):
 * 1. Di Google Sheets Anda, klik menu: Ekstensi > Apps Script
 * 2. Hapus semua kode bawaan, lalu Paste (Tempel) SELURUH kode ini.
 * 3. Klik tombol "Jalankan" (Run) pada fungsi: setupDatabase
 *    (Fungsi ini otomatis membuat 4 sheet tabel lengkap dengan header & warna).
 * 4. Klik tombol "Terapkan" (Deploy) di kanan atas > "Deployment Baru" (New deployment).
 * 5. Pilih jenis: "Aplikasi Web" (Web App).
 *    - Deskripsi: WMS Mobile Webhook
 *    - Jalankan sebagai: "Saya" (Me)
 *    - Siapa yang memiliki akses: "Siapa saja" (Anyone) -> PENTING agar mobile bisa kirim!
 * 6. Klik "Terapkan" (Deploy), lalu SALIN URL Aplikasi Web yang dihasilkan
 *    (Contoh URL: https://script.google.com/macros/s/AKfycb.../exec).
 * 7. Buka tab "Spreadsheet" di aplikasi HP ScanGudang, lalu tempel URL tersebut.
 * =========================================================================
 */

// 1. SETUP TABEL DATABASE OTOMATIS
function setupDatabase() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  
  // Sheet 1: Master_Barang
  var shMaster = ss.getSheetByName('Master_Barang') || ss.insertSheet('Master_Barang');
  if (shMaster.getLastRow() === 0) {
    shMaster.appendRow([
      'Barcode', 'SKU', 'Nama_Barang', 'Kategori', 'Satuan', 'Lokasi_Rak',
      'Stok_Gudang_Pusat', 'Stok_Gudang_Meruya', 'Stok_Gudang_Denpasar', 'Stok_Gudang_Surabaya',
      'Min_Stok_Pusat', 'Min_Stok_Meruya', 'Min_Stok_Denpasar', 'Min_Stok_Surabaya'
    ]);
    // Format Header
    shMaster.getRange(1, 1, 1, 14).setBackground('#059669').setFontColor('#ffffff').setFontWeight('bold');
    shMaster.setFrozenRows(1);
    
    // Sample Data
    shMaster.appendRow(['899276100101', 'EL-001', 'Industrial Barcode Scanner 2D USB', 'Elektronik & Perangkat', 'Unit', 'A-01-01', 45, 18, 10, 25, 15, 5, 5, 8]);
    shMaster.appendRow(['899276100102', 'EL-002', 'Thermal Barcode Label Printer 4-inch', 'Elektronik & Perangkat', 'Unit', 'A-01-02', 20, 8, 5, 12, 10, 3, 3, 5]);
    shMaster.appendRow(['899276100103', 'PK-001', 'Stretch Film Wrapping Roll 50cm x 300m', 'Packaging & Logistik', 'Roll', 'B-02-01', 120, 45, 30, 80, 50]);
  }

  // Sheet 2: Log_Transaksi
  var shLog = ss.getSheetByName('Log_Transaksi') || ss.insertSheet('Log_Transaksi');
  if (shLog.getLastRow() === 0) {
    shLog.appendRow([
      'Timestamp', 'ID_Transaksi', 'Barcode', 'SKU', 'Nama_Barang',
      'Tipe_Scan', 'Gudang', 'Lokasi_Rak', 'Qty', 'Operator', 'No_Referensi', 'Catatan'
    ]);
    shLog.getRange(1, 1, 1, 12).setBackground('#d97706').setFontColor('#ffffff').setFontWeight('bold');
    shLog.setFrozenRows(1);
  }

  // Sheet 3: Kartu_Stok
  var shKartu = ss.getSheetByName('Kartu_Stok') || ss.insertSheet('Kartu_Stok');
  if (shKartu.getLastRow() === 0) {
    shKartu.appendRow([
      'Tanggal', 'ID_Kartu', 'SKU', 'Nama_Barang', 'Gudang',
      'Tipe_Transaksi', 'No_Referensi', 'Qty_Masuk', 'Qty_Keluar', 'Saldo_Akhir', 'Operator', 'Keterangan'
    ]);
    shKartu.getRange(1, 1, 1, 12).setBackground('#2563eb').setFontColor('#ffffff').setFontWeight('bold');
    shKartu.setFrozenRows(1);
  }

  // Sheet 4: Opname_Rekonsel
  var shOpname = ss.getSheetByName('Opname_Rekonsel') || ss.insertSheet('Opname_Rekonsel');
  if (shOpname.getLastRow() === 0) {
    shOpname.appendRow([
      'ID_Sesi', 'Tanggal_Opname', 'Gudang', 'SKU', 'Nama_Barang',
      'Stok_Sistem', 'Stok_Fisik', 'Selisih_Qty', 'Status_Rekonsel', 'Auditor', 'Catatan'
    ]);
    shOpname.getRange(1, 1, 1, 11).setBackground('#7c3aed').setFontColor('#ffffff').setFontWeight('bold');
    shOpname.setFrozenRows(1);
  }

  SpreadsheetApp.getUi().alert('Selamat! Database ScanGudang WMS berhasil dibuat dengan 4 tabel.');
}

// 2. TERIMA DATA DARI APLIKASI MOBILE (HTTP POST)
function parseOpnameNoteNumber(notes, label, fallbackVal) {
  var m = String(notes || '').match(new RegExp(label + ':\\s*([+-]?\\d+(?:\\.\\d+)?)', 'i'));
  return m ? Number(m[1]) : fallbackVal;
}

function doPost(e) {
  try {
    var rawData = e.postData.contents;
    var data = JSON.parse(rawData);
    var ss = SpreadsheetApp.getActiveSpreadsheet();

    // Pastikan semua sheet transaksi tersedia beserta header
    var shLog = ss.getSheetByName('Log_Transaksi') || ss.insertSheet('Log_Transaksi');
    if (shLog.getLastRow() === 0) {
      shLog.appendRow([
        'Timestamp', 'ID_Transaksi', 'Barcode', 'SKU', 'Nama_Barang',
        'Tipe_Scan', 'Gudang', 'Lokasi_Rak', 'Qty', 'Operator', 'No_Referensi', 'Catatan'
      ]);
      shLog.getRange(1, 1, 1, 12).setBackground('#d97706').setFontColor('#ffffff').setFontWeight('bold');
      shLog.setFrozenRows(1);
    }

    var shKartu = ss.getSheetByName('Kartu_Stok') || ss.insertSheet('Kartu_Stok');
    if (shKartu.getLastRow() === 0) {
      shKartu.appendRow([
        'Tanggal', 'ID_Kartu', 'SKU', 'Nama_Barang', 'Gudang',
        'Tipe_Transaksi', 'No_Referensi', 'Qty_Masuk', 'Qty_Keluar', 'Saldo_Akhir', 'Operator', 'Keterangan'
      ]);
      shKartu.getRange(1, 1, 1, 12).setBackground('#2563eb').setFontColor('#ffffff').setFontWeight('bold');
      shKartu.setFrozenRows(1);
    }

    var shOpname = ss.getSheetByName('Opname_Rekonsel') || ss.insertSheet('Opname_Rekonsel');
    if (shOpname.getLastRow() === 0) {
      shOpname.appendRow([
        'ID_Sesi', 'Tanggal_Opname', 'Gudang', 'SKU', 'Nama_Barang',
        'Stok_Sistem', 'Stok_Fisik', 'Selisih_Qty', 'Status_Rekonsel', 'Auditor', 'Catatan'
      ]);
      shOpname.getRange(1, 1, 1, 11).setBackground('#7c3aed').setFontColor('#ffffff').setFontWeight('bold');
      shOpname.setFrozenRows(1);
    }

    // Jika data berupa batch array antrean (SyncQueue)
    var items = Array.isArray(data) ? data : [data];
    var processedCount = 0;
    var opnameRowsToAdd = [];
    var kartuRowsToAdd = [];
    var logRowsToAdd = [];

    for (var i = 0; i < items.length; i++) {
      var item = items[i] || {};
      var txType = String(item.type || item.transactionType || 'GR').toUpperCase();
      var ts = item.timestamp || new Date().toISOString();
      var wh = item.warehouse || 'Gudang Pusat';
      var opName = item.operator || item.operatorName || 'Operator Mobile';
      var refNo = item.referenceNo || item.sessionId || '-';
      var notesStr = item.notes || '';
      var skuStr = String(item.sku || '').trim();

      var isOpname = (
        txType === 'OPNAME_RESULT' ||
        txType === 'OPNAME_RECONSEL' ||
        txType === 'OPNAME_ADJUSTMENT' ||
        txType === 'OPNAME'
      );

      if (isOpname) {
        // Tolak baris ringkasan ALL_BATCH: output spreadsheet wajib rincian per item (SKU)
        if (!skuStr || skuStr.toUpperCase() === 'ALL_BATCH') {
          continue;
        }

        var physQty = item.physicalQty !== undefined && item.physicalQty !== null
          ? Number(item.physicalQty)
          : parseOpnameNoteNumber(notesStr, 'Fisik', Number(item.quantity || 0));
        var sysQty = item.systemQty !== undefined && item.systemQty !== null
          ? Number(item.systemQty)
          : parseOpnameNoteNumber(notesStr, 'Sistem', physQty);
        var varQty = item.variance !== undefined && item.variance !== null
          ? Number(item.variance)
          : (physQty - sysQty);
        var reconStatus = item.reconStatus || (varQty === 0 ? 'MATCH' : (varQty > 0 ? 'LEBIH' : 'KURANG'));

        // Catat per item ke Opname_Rekonsel
        opnameRowsToAdd.push([
          refNo,
          ts,
          wh,
          skuStr,
          item.name || '',
          sysQty,
          physQty,
          varQty,
          reconStatus,
          opName,
          notesStr || 'Opname Rekonsel dari Mobile'
        ]);

        // Catat juga ke Kartu_Stok bila ada selisih penyesuaian
        if (varQty !== 0) {
          kartuRowsToAdd.push([
            ts,
            item.id || ('sc-opn-' + new Date().getTime() + '-' + i),
            skuStr,
            item.name || '',
            wh,
            'OPNAME_RECONSEL',
            refNo,
            varQty > 0 ? varQty : 0,
            varQty < 0 ? Math.abs(varQty) : 0,
            item.balanceAfter !== undefined ? Number(item.balanceAfter) : physQty,
            opName,
            notesStr || ('Selisih Opname ' + (varQty > 0 ? '+' + varQty : varQty))
          ]);
        }
      } else if (
        txType === 'GR' ||
        txType === 'DO' ||
        txType === 'BARANG_MASUK' ||
        txType === 'BARANG_KELUAR' ||
        txType === 'INBOUND' ||
        txType === 'OUTBOUND' ||
        txType === 'MUTASI_MASUK' ||
        txType === 'MUTASI_KELUAR'
      ) {
        var qtyNum = Number(item.quantity || item.qty || 0);
        var isIn = (txType === 'GR' || txType === 'BARANG_MASUK' || txType === 'INBOUND' || txType === 'MUTASI_MASUK');
        kartuRowsToAdd.push([
          ts,
          item.id || ('sc-' + new Date().getTime() + '-' + i),
          skuStr,
          item.name || '',
          wh,
          txType,
          refNo,
          isIn ? qtyNum : 0,
          isIn ? 0 : qtyNum,
          item.balanceAfter !== undefined ? Number(item.balanceAfter) : '',
          opName,
          notesStr || 'Sync dari Mobile'
        ]);
      }

      var logQtyVal = item.quantity !== undefined && item.quantity !== null
        ? Number(item.quantity)
        : (item.qty !== undefined && item.qty !== null ? Number(item.qty) : 0);

      // Catat semua transaksi ke Log_Transaksi
      logRowsToAdd.push([
        ts,
        item.id || ('scan-' + new Date().getTime() + '-' + i),
        "'" + (item.barcode || item.referenceNo || ''),
        skuStr,
        item.name || '',
        txType,
        wh,
        item.binLocation || item.bin || '-',
        logQtyVal,
        opName,
        refNo,
        notesStr || 'Sync dari Mobile'
      ]);

      processedCount++;
    }

    if (opnameRowsToAdd.length > 0) {
      shOpname.getRange(shOpname.getLastRow() + 1, 1, opnameRowsToAdd.length, 11).setValues(opnameRowsToAdd);
    }
    if (kartuRowsToAdd.length > 0) {
      shKartu.getRange(shKartu.getLastRow() + 1, 1, kartuRowsToAdd.length, 12).setValues(kartuRowsToAdd);
    }
    if (logRowsToAdd.length > 0) {
      shLog.getRange(shLog.getLastRow() + 1, 1, logRowsToAdd.length, 12).setValues(logRowsToAdd);
    }

    return ContentService.createTextOutput(JSON.stringify({
      status: 'success',
      message: 'Berhasil menyimpan ' + processedCount + ' data transaksi ke Google Spreadsheet',
      timestamp: new Date().toISOString()
    })).setMimeType(ContentService.MimeType.JSON);

  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({
      status: 'error',
      message: err.toString()
    })).setMimeType(ContentService.MimeType.JSON);
  }
}

// 3. BACA DATA MASTER DARI GOOGLE SHEET (HTTP GET)
function doGet(e) {
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var shMaster = ss.getSheetByName('Master_Barang') || ss.getSheets()[0];
    if (!shMaster) {
      return ContentService.createTextOutput(JSON.stringify({
        status: 'error',
        message: 'Tidak ada tab sheet yang ditemukan di Google Spreadsheet.'
      })).setMimeType(ContentService.MimeType.JSON);
    }

    var values = shMaster.getDataRange().getValues();
    var headers = values[0];
    var items = [];

    for (var r = 1; r < values.length; r++) {
      var row = values[r];
      var obj = {};
      for (var c = 0; c < headers.length; c++) {
        obj[headers[c]] = row[c];
      }
      items.push(obj);
    }

    return ContentService.createTextOutput(JSON.stringify({
      status: 'success',
      total: items.length,
      data: items
    })).setMimeType(ContentService.MimeType.JSON);

  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({
      status: 'error',
      message: err.toString()
    })).setMimeType(ContentService.MimeType.JSON);
  }
}
`;

/**
 * Downloads a complete, formatted .xlsx file containing all 4 database tables
 */
export function downloadDatabaseWorkbook(
  inventory: InventoryItem[] = [],
  scanLogs: ScanLog[] = [],
  stockCards: StockCardEntry[] = [],
  opnameSessions: OpnameSession[] = []
) {
  const wb = XLSX.utils.book_new();

  // 1. Sheet Master_Barang
  const masterHeaders = [
    'Barcode',
    'SKU',
    'Nama_Barang',
    'Kategori',
    'Satuan',
    'Lokasi_Rak',
    'Stok_Gudang_Pusat',
    'Stok_Gudang_Meruya',
    'Stok_Gudang_Denpasar',
    'Stok_Gudang_Surabaya',
    'Min_Stok_Pusat',
    'Min_Stok_Meruya',
    'Min_Stok_Denpasar',
    'Min_Stok_Surabaya',
  ];

  const masterRows = inventory.length > 0
    ? inventory.map((inv) => [
        inv.barcode,
        inv.sku,
        inv.name,
        inv.category,
        inv.unit,
        inv.defaultBin,
        inv.stock['Gudang Pusat'] || 0,
        inv.stock['Gudang Meruya'] || 0,
        inv.stock['Gudang Denpasar'] || 0,
        inv.stock['Gudang Surabaya'] || 0,
        inv.minStockPerWarehouse?.['Gudang Pusat'] ?? inv.minStock ?? 5,
        inv.minStockPerWarehouse?.['Gudang Meruya'] ?? inv.minStock ?? 5,
        inv.minStockPerWarehouse?.['Gudang Denpasar'] ?? inv.minStock ?? 5,
        inv.minStockPerWarehouse?.['Gudang Surabaya'] ?? inv.minStock ?? 5,
      ])
    : [
        ['23f83027-23af-43ac-9f09-5b92ddd6420e', 'PL-23F8', 'Pallet Container Box Heavy Duty (ID: 23f83027)', 'Packaging & Logistik', 'Pallet', 'C-01-01', 50, 20, 15, 30, 15, 5, 5, 10],
        ['899276100101', 'EL-001', 'Industrial Barcode Scanner 2D USB', 'Elektronik & Perangkat', 'Unit', 'A-01-01', 45, 18, 10, 25, 15, 5, 5, 8],
        ['899276100102', 'EL-002', 'Thermal Barcode Label Printer 4-inch', 'Elektronik & Perangkat', 'Unit', 'A-01-02', 20, 8, 5, 12, 10, 3, 3, 5],
        ['899276100103', 'PK-001', 'Stretch Film Wrapping Roll 50cm x 300m', 'Packaging & Logistik', 'Roll', 'B-02-01', 120, 45, 30, 80, 40, 15, 10, 25],
        ['899276100104', 'PK-002', 'Heavy Duty Corrugated Carton Box 40x30x25', 'Packaging & Logistik', 'Pcs', 'B-02-02', 350, 150, 100, 200, 100, 40, 30, 60],
      ];

  const wsMaster = XLSX.utils.aoa_to_sheet([masterHeaders, ...masterRows]);
  wsMaster['!cols'] = [
    { wch: 18 }, { wch: 12 }, { wch: 38 }, { wch: 22 }, { wch: 10 }, { wch: 14 },
    { wch: 18 }, { wch: 18 }, { wch: 18 }, { wch: 18 },
    { wch: 16 }, { wch: 16 }, { wch: 16 }, { wch: 16 },
  ];
  XLSX.utils.book_append_sheet(wb, wsMaster, 'Master_Barang');

  // 2. Sheet Log_Transaksi
  const logHeaders = [
    'Timestamp',
    'ID_Transaksi',
    'Barcode',
    'SKU',
    'Nama_Barang',
    'Tipe_Scan',
    'Gudang',
    'Lokasi_Rak',
    'Qty',
    'Operator',
    'No_Referensi',
    'Catatan',
  ];

  const logRows = scanLogs.length > 0
    ? scanLogs.map((log) => [
        log.timestamp,
        log.id,
        log.barcode,
        log.sku,
        log.name,
        log.type.toUpperCase(),
        log.warehouse,
        log.binLocation,
        log.quantity,
        log.operatorName,
        log.referenceNo || '-',
        log.notes || '-',
      ])
    : [
        ['2026-10-13 08:35:12', 'scan-101', '899276100101', 'EL-001', 'Industrial Barcode Scanner 2D USB', 'GR', 'Gudang Pusat', 'A-01-01', 10, 'Nazar Prabowo', 'PO-2026-001', 'Barang Masuk Baru'],
        ['2026-10-13 09:12:45', 'scan-102', '899276100102', 'EL-002', 'Thermal Barcode Label Printer 4-inch', 'DO', 'Gudang Pusat', 'A-01-02', 2, 'Nazar Prabowo', 'DO-2026-088', 'Delivery Order Cabang Denpasar'],
        ['2026-10-13 10:05:00', 'scan-103', '899276100103', 'PK-001', 'Stretch Film Wrapping Roll 50cm x 300m', 'OPNAME', 'Gudang Meruya', 'B-02-01', 45, 'Siti Rahma', 'OPN-2026-10-01', 'Opname Rekonsel Fisik Cocok'],
      ];

  const wsLog = XLSX.utils.aoa_to_sheet([logHeaders, ...logRows]);
  wsLog['!cols'] = [
    { wch: 20 }, { wch: 16 }, { wch: 18 }, { wch: 12 }, { wch: 38 },
    { wch: 14 }, { wch: 18 }, { wch: 14 }, { wch: 10 }, { wch: 18 }, { wch: 16 }, { wch: 25 },
  ];
  XLSX.utils.book_append_sheet(wb, wsLog, 'Log_Transaksi');

  // 3. Sheet Kartu_Stok
  const kartuHeaders = [
    'Tanggal',
    'ID_Kartu',
    'SKU',
    'Nama_Barang',
    'Gudang',
    'Tipe_Transaksi',
    'No_Referensi',
    'Qty_Masuk',
    'Qty_Keluar',
    'Saldo_Akhir',
    'Operator',
    'Keterangan',
  ];

  const kartuRows = stockCards.length > 0
    ? stockCards.map((sc) => [
        sc.date,
        sc.id,
        sc.sku,
        sc.name,
        sc.warehouse,
        sc.transactionType,
        sc.referenceNo,
        sc.qtyIn,
        sc.qtyOut,
        sc.balanceAfter,
        sc.operator,
        sc.notes || '-',
      ])
    : [
        ['2026-10-13 08:35', 'sc-101', 'EL-001', 'Industrial Barcode Scanner 2D USB', 'Gudang Pusat', 'GR', 'PO-2026-001', 10, 0, 45, 'Nazar Prabowo', 'Good Receipt dari Supplier'],
        ['2026-10-13 09:12', 'sc-102', 'EL-002', 'Thermal Barcode Label Printer 4-inch', 'Gudang Pusat', 'DO', 'DO-2026-088', 0, 2, 18, 'Nazar Prabowo', 'Pengiriman Customer'],
      ];

  const wsKartu = XLSX.utils.aoa_to_sheet([kartuHeaders, ...kartuRows]);
  wsKartu['!cols'] = [
    { wch: 16 }, { wch: 16 }, { wch: 12 }, { wch: 38 }, { wch: 18 },
    { wch: 18 }, { wch: 16 }, { wch: 12 }, { wch: 12 }, { wch: 14 }, { wch: 18 }, { wch: 25 },
  ];
  XLSX.utils.book_append_sheet(wb, wsKartu, 'Kartu_Stok');

  // 4. Sheet Opname_Rekonsel
  const opnameHeaders = [
    'ID_Sesi',
    'Tanggal_Opname',
    'Gudang',
    'SKU',
    'Nama_Barang',
    'Stok_Sistem',
    'Stok_Fisik',
    'Selisih_Qty',
    'Status_Rekonsel',
    'Auditor',
    'Catatan',
  ];

  const realOpnameRows: Array<Array<string | number>> = [];
  for (const sess of opnameSessions) {
    const counted = sess.items.filter(
      (it) => Boolean(it.lastScannedAt) || it.physicalCount > 0
    );
    const listToExport = counted;
    for (const it of listToExport) {
      const variance = it.physicalCount - it.systemStock;
      const statusLabel = variance === 0 ? 'MATCH' : variance > 0 ? 'LEBIH' : 'KURANG';
      realOpnameRows.push([
        sess.code,
        it.lastScannedAt || sess.completedAt || sess.createdAt,
        sess.warehouse,
        it.sku,
        it.name,
        it.systemStock,
        it.physicalCount,
        variance,
        statusLabel,
        sess.approvedBy || sess.operatorName || 'Operator',
        it.notes || sess.title || '-',
      ]);
    }
  }

  const opnameRows =
    realOpnameRows.length > 0
      ? realOpnameRows
      : [
          ['OPN-2026-10-01', '2026-10-13 10:00', 'Gudang Pusat', 'EL-001', 'Industrial Barcode Scanner 2D USB', 45, 45, 0, 'MATCH', 'Hendra Wijaya', 'Sesuai fisik rak A-01-01'],
          ['OPN-2026-10-01', '2026-10-13 10:15', 'Gudang Pusat', 'EL-002', 'Thermal Barcode Label Printer 4-inch', 20, 20, 0, 'MATCH', 'Hendra Wijaya', 'Sesuai fisik rak A-01-02'],
          ['OPN-2026-10-01', '2026-10-13 10:30', 'Gudang Pusat', 'PK-001', 'Stretch Film Wrapping Roll 50cm x 300m', 120, 118, -2, 'KURANG', 'Hendra Wijaya', 'Selisih 2 roll rusak di packing area'],
        ];

  const wsOpname = XLSX.utils.aoa_to_sheet([opnameHeaders, ...opnameRows]);
  wsOpname['!cols'] = [
    { wch: 18 }, { wch: 18 }, { wch: 18 }, { wch: 12 }, { wch: 38 },
    { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 16 }, { wch: 18 }, { wch: 30 },
  ];
  XLSX.utils.book_append_sheet(wb, wsOpname, 'Opname_Rekonsel');

  // Write file
  const fileName = `Database_ScanGudang_WMS_Master_${new Date().toISOString().slice(0, 10)}.xlsx`;
  XLSX.writeFile(wb, fileName);
}

export interface OpnameWebhookPayload {
  id: string;
  type: 'OPNAME_RESULT';
  barcode?: string;
  binLocation?: string;
  referenceNo: string;
  sessionId: string;
  sku: string;
  name: string;
  quantity: number;
  systemQty: number;
  physicalQty: number;
  variance: number;
  reconStatus: 'MATCH' | 'LEBIH' | 'KURANG';
  balanceAfter: number;
  warehouse: string;
  operator: string;
  timestamp: string;
  notes: string;
}

export function buildOpnameSyncPayloads(
  session: OpnameSession,
  items: OpnameItemCount[],
  timestamp: string,
  operatorName: string,
  markSynced: boolean
): { queueItems: SyncQueueItem[]; webhookPayloads: OpnameWebhookPayload[] } {
  const targetItems = items.filter(
    (it) => Boolean(it.lastScannedAt) || it.physicalCount > 0
  );
  const tsMs = Date.now();

  if (targetItems.length === 0) {
    return { queueItems: [], webhookPayloads: [] };
  }

  const queueItems: SyncQueueItem[] = [];
  const webhookPayloads: OpnameWebhookPayload[] = [];

  targetItems.forEach((item, idx) => {
    const variance = item.physicalCount - item.systemStock;
    const reconStatus: 'MATCH' | 'LEBIH' | 'KURANG' =
      variance === 0 ? 'MATCH' : variance > 0 ? 'LEBIH' : 'KURANG';
    const safeSkuPart = String(item.sku || 'SKU')
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 48);
    const id = `q-opn-${tsMs}-${idx}-${safeSkuPart}`;
    const noteText = `Sistem: ${item.systemStock} | Fisik: ${item.physicalCount} | Selisih: ${
      variance > 0 ? `+${variance}` : variance
    } | Status: ${reconStatus}${item.notes ? ` | ${item.notes}` : ''}`;

    queueItems.push({
      id,
      type: 'OPNAME_RESULT',
      barcode: item.barcode || item.sku,
      binLocation: item.binLocation || 'A-01',
      referenceNo: session.code,
      sku: item.sku,
      name: item.name,
      quantity: item.physicalCount,
      warehouse: session.warehouse,
      operator: operatorName,
      timestamp: item.lastScannedAt || timestamp,
      notes: noteText.slice(0, 480),
      status: markSynced ? 'synced' : 'pending',
    });

    webhookPayloads.push({
      id,
      type: 'OPNAME_RESULT',
      barcode: item.barcode || item.sku,
      binLocation: item.binLocation || 'A-01',
      referenceNo: session.code,
      sessionId: session.code,
      sku: item.sku,
      name: item.name,
      quantity: item.physicalCount,
      systemQty: item.systemStock,
      physicalQty: item.physicalCount,
      variance,
      reconStatus,
      balanceAfter: item.physicalCount,
      warehouse: session.warehouse,
      operator: operatorName,
      timestamp: item.lastScannedAt || timestamp,
      notes: noteText.slice(0, 480),
    });
  });

  return { queueItems, webhookPayloads };
}

export function enrichQueueItemForWebhook(item: SyncQueueItem): Record<string, unknown> {
  const txType = String(item.type || '').toUpperCase();
  if (
    txType === 'OPNAME_RESULT' ||
    txType === 'OPNAME_RECONSEL' ||
    txType === 'OPNAME_ADJUSTMENT' ||
    txType === 'OPNAME'
  ) {
    const notes = item.notes || '';
    const mSys = notes.match(/Sistem:\s*(-?\d+(?:\.\d+)?)/i);
    const mPhys = notes.match(/Fisik:\s*(-?\d+(?:\.\d+)?)/i);
    const mVar = notes.match(/Selisih:\s*([+-]?\d+(?:\.\d+)?)/i);
    const mStat = notes.match(/Status:\s*(MATCH|LEBIH|KURANG)/i);
    const physicalQty = mPhys ? Number(mPhys[1]) : Number(item.quantity || 0);
    const systemQty = mSys ? Number(mSys[1]) : physicalQty;
    const variance = mVar ? Number(mVar[1]) : physicalQty - systemQty;
    const reconStatus =
      (mStat?.[1]?.toUpperCase() as 'MATCH' | 'LEBIH' | 'KURANG' | undefined) ||
      (variance === 0 ? 'MATCH' : variance > 0 ? 'LEBIH' : 'KURANG');
    return {
      ...item,
      sessionId: item.referenceNo,
      systemQty,
      physicalQty,
      variance,
      reconStatus,
      balanceAfter: physicalQty,
    };
  }
  return { ...item };
}

export function expandPendingQueueForWebhook(
  pendingItems: SyncQueueItem[],
  opnameSessions: OpnameSession[] = []
): Record<string, unknown>[] {
  const expanded: Record<string, unknown>[] = [];
  const emittedOpnameKeys = new Set<string>();

  for (const item of pendingItems) {
    const skuUpper = String(item.sku || '').trim().toUpperCase();
    const txType = String(item.type || '').toUpperCase();
    const isOpnameItem =
      txType === 'OPNAME_RESULT' ||
      txType === 'OPNAME_RECONSEL' ||
      txType === 'OPNAME_ADJUSTMENT' ||
      txType === 'OPNAME';

    if (isOpnameItem && skuUpper === 'ALL_BATCH') {
      const matchedSession = opnameSessions.find(
        (s) => s.code === item.referenceNo || s.id === item.referenceNo
      );
      if (matchedSession) {
        const { webhookPayloads } = buildOpnameSyncPayloads(
          matchedSession,
          matchedSession.items,
          matchedSession.completedAt || matchedSession.createdAt || item.timestamp,
          matchedSession.approvedBy || matchedSession.operatorName || item.operator,
          true
        );
        for (const p of webhookPayloads) {
          const dedupKey = `${p.sessionId}::${p.sku}`;
          if (!emittedOpnameKeys.has(dedupKey)) {
            emittedOpnameKeys.add(dedupKey);
            expanded.push(p as unknown as Record<string, unknown>);
          }
        }
      }
      // Jangan pernah kirim baris ALL_BATCH mentah ke spreadsheet
      continue;
    }

    if (isOpnameItem) {
      const dedupKey = `${item.referenceNo}::${item.sku}`;
      if (emittedOpnameKeys.has(dedupKey)) continue;
      emittedOpnameKeys.add(dedupKey);
    }

    expanded.push(enrichQueueItemForWebhook(item));
  }

  return expanded;
}

export async function pushPayloadsToWebhook(
  webhookUrl: string | undefined,
  items: unknown[]
): Promise<boolean> {
  const cleanUrl = (webhookUrl || '').trim();
  if (!cleanUrl || !cleanUrl.startsWith('http') || items.length === 0) {
    return false;
  }
  try {
    const CHUNK = 50;
    for (let i = 0; i < items.length; i += CHUNK) {
      const slice = items.slice(i, i + CHUNK);
      await fetch(cleanUrl, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(slice),
      });
    }
    return true;
  } catch (err) {
    console.warn('Webhook POST failed:', err);
    return false;
  }
}

/**
 * Downloads a CSV template for a specific sheet name
 */
export function downloadSheetCSV(sheetName: string) {
  const schema = SPREADSHEET_SCHEMAS.find((s) => s.sheetName === sheetName);
  if (!schema) return;

  const headers = schema.columns.map((c) => c.header);
  const sampleRow = schema.columns.map((c) => {
    const val = String(c.example);
    return val.includes(',') ? `"${val}"` : val;
  });

  const csvContent =
    'data:text/csv;charset=utf-8,' +
    [headers.join(','), sampleRow.join(',')].join('\n');
  const encodedUri = encodeURI(csvContent);
  const link = document.createElement('a');
  link.setAttribute('href', encodedUri);
  link.setAttribute('download', `Template_${sheetName}_${new Date().toISOString().slice(0, 10)}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

/**
 * Extracts Google Sheet Document ID from full URL (excluding /d/e/ published URLs)
 */
export function extractGoogleSheetId(url: string): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  const pathMatch = trimmed.match(/\/d\/(?!e\/)([a-zA-Z0-9-_]{12,})/);
  if (pathMatch) return pathMatch[1];
  const queryMatch = trimmed.match(/[?&]id=([a-zA-Z0-9-_]{12,})/);
  if (queryMatch) return queryMatch[1];
  if (/^[a-zA-Z0-9-_]{25,}$/.test(trimmed)) return trimmed;
  return null;
}

/**
 * Extracts Google Sheet Publish-to-Web ID (/d/e/2PACX-...)
 */
export function extractGooglePublishedId(url: string): string | null {
  if (!url) return null;
  const match = url.match(/\/d\/e\/([a-zA-Z0-9-_]{12,})/);
  return match ? match[1] : null;
}

/**
 * Extracts Google Sheet tab gid from URL (?gid= or #gid=)
 */
export function extractGoogleSheetGid(url: string): string | null {
  if (!url) return null;
  const match = url.match(/[?#&]gid=(\d+)/);
  return match ? match[1] : null;
}

/**
 * Parses CSV or TSV string into 2D string array
 */
export function parseCSVToRows(text: string): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    const nextChar = text[i + 1];

    if (inQuotes) {
      if (char === '"' && nextChar === '"') {
        currentField += '"';
        i++;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        currentField += char;
      }
    } else {
      if (char === '"') {
        inQuotes = true;
      } else if (char === ',' || char === '\t') {
        currentRow.push(currentField);
        currentField = '';
      } else if (char === '\r') {
        // ignore CR
      } else if (char === '\n') {
        currentRow.push(currentField);
        rows.push(currentRow);
        currentRow = [];
        currentField = '';
      } else {
        currentField += char;
      }
    }
  }
  if (currentField || currentRow.length > 0) {
    currentRow.push(currentField);
    rows.push(currentRow);
  }
  return rows;
}

function cleanNumericValue(val: any): number {
  if (val === undefined || val === null || val === '') return 0;
  let str = String(val).trim();
  if (str.includes('#')) return 0;
  if (/^-?\d+,\d{1,3}$/.test(str)) {
    str = str.replace(',', '.');
  } else {
    str = str.replace(/,/g, '');
  }
  const n = parseFloat(str);
  return isNaN(n) ? 0 : n;
}

/**
 * Converts parsed spreadsheet rows into typed InventoryItems
 */
export function convertRowsToInventoryItems(rows: string[][]): InventoryItem[] {
  if (rows.length < 2) return [];

  // Auto-detect header row within the first 10 rows (in case sheet has title/banner rows above header)
  let headerRowIdx = 0;
  const maxScan = Math.min(rows.length - 1, 10);
  for (let r = 0; r < maxScan; r++) {
    const candidate = rows[r].map((h) => String(h || '').toLowerCase().trim());
    const score = candidate.filter(
      (h) =>
        h.includes('barcode') ||
        h.includes('sku') ||
        h.includes('kode') ||
        h.includes('part') ||
        h.includes('nama') ||
        h.includes('barang') ||
        h.includes('produk') ||
        h.includes('item') ||
        h.includes('deskripsi') ||
        h.includes('stok') ||
        h.includes('stock') ||
        h.includes('qty') ||
        h.includes('saldo') ||
        h.includes('jumlah') ||
        h.includes('satuan') ||
        h.includes('unit') ||
        h.includes('kategori') ||
        h.includes('rak') ||
        h.includes('bin') ||
        h.includes('pusat') ||
        h.includes('jakarta') ||
        h.includes('meruya') ||
        h.includes('surabaya') ||
        h.includes('denpasar') ||
        h.includes('bali')
    ).length;
    if (score >= 2) {
      headerRowIdx = r;
      break;
    }
  }

  const headerRow = rows[headerRowIdx].map((h) => String(h || '').toLowerCase().trim());

  const idxBarcode = headerRow.findIndex((h) => h.includes('barcode') || h.includes('kode_barcode') || h === 'ean' || h === 'upc');
  const idxSku = headerRow.findIndex(
    (h) =>
      h.includes('sku') ||
      h.includes('kode_barang') ||
      h.includes('kode barang') ||
      h.includes('kode_item') ||
      h.includes('part') ||
      (h.includes('kode') && !h.includes('barcode'))
  );
  const idxName = headerRow.findIndex(
    (h) =>
      h.includes('nama') ||
      h.includes('produk') ||
      (h.includes('barang') && !h.includes('kode') && !h.includes('id')) ||
      h.includes('item') ||
      h.includes('deskripsi') ||
      h.includes('uraian')
  );
  const idxCategory = headerRow.findIndex((h) => h.includes('kategori') || h.includes('category') || h.includes('grup') || h.includes('group'));
  const idxUnit = headerRow.findIndex((h) => h.includes('satuan') || h.includes('unit') || h.includes('uom'));
  const idxBin = headerRow.findIndex((h) => h.includes('rak') || h.includes('bin') || h.includes('lokasi'));

  const idxStokPusat = headerRow.findIndex(
    (h) => !h.includes('min') && (h.includes('pusat') || h.includes('pst') || h.includes('jakarta') || h.includes('jkt'))
  );
  const idxStokMeruya = headerRow.findIndex((h) => !h.includes('min') && (h.includes('meruya') || h.includes('mry')));
  const idxStokDenpasar = headerRow.findIndex(
    (h) => !h.includes('min') && (h.includes('denpasar') || h.includes('dps') || h.includes('bali'))
  );
  const idxStokSurabaya = headerRow.findIndex((h) => !h.includes('min') && (h.includes('surabaya') || h.includes('sby')));
  const idxStokGeneric = headerRow.findIndex(
    (h) =>
      (h === 'stok' || h === 'stock' || h === 'qty' || h === 'saldo' || h.includes('stok_awal') || h.includes('jumlah')) &&
      !h.includes('min')
  );

  const idxMinPusat = headerRow.findIndex((h) => h.includes('min') && (h.includes('pusat') || h.includes('pst') || h.includes('jakarta')));
  const idxMinMeruya = headerRow.findIndex((h) => h.includes('min') && (h.includes('meruya') || h.includes('mry')));
  const idxMinDenpasar = headerRow.findIndex((h) => h.includes('min') && (h.includes('denpasar') || h.includes('dps') || h.includes('bali')));
  const idxMinSurabaya = headerRow.findIndex((h) => h.includes('min') && (h.includes('surabaya') || h.includes('sby')));
  const idxMinGeneric = headerRow.findIndex(
    (h) =>
      (h.includes('min') || h.includes('minimum')) &&
      !h.includes('pusat') &&
      !h.includes('meruya') &&
      !h.includes('denpasar') &&
      !h.includes('surabaya')
  );

  const items: InventoryItem[] = [];

  for (let i = headerRowIdx + 1; i < rows.length; i++) {
    const row = rows[i];
    if (!row || row.length === 0) continue;

    const barcode = String(idxBarcode !== -1 ? row[idxBarcode] : (idxSku === -1 ? row[0] : '') || '').trim();
    const sku = String(idxSku !== -1 ? row[idxSku] : row[1] || '').trim().toUpperCase();
    const name = String(idxName !== -1 ? row[idxName] : row[2] || '').trim();

    if (!name && !sku) continue;
    // Skip example/placeholder header repeats
    if (sku === 'SKU' || name.toLowerCase() === 'nama_barang') continue;

    const defaultMin = idxMinGeneric !== -1 ? cleanNumericValue(row[idxMinGeneric]) || 5 : 5;
    const minP = idxMinPusat !== -1 ? cleanNumericValue(row[idxMinPusat]) || defaultMin : defaultMin;
    const minM = idxMinMeruya !== -1 ? cleanNumericValue(row[idxMinMeruya]) || defaultMin : defaultMin;
    const minD = idxMinDenpasar !== -1 ? cleanNumericValue(row[idxMinDenpasar]) || defaultMin : defaultMin;
    const minS = idxMinSurabaya !== -1 ? cleanNumericValue(row[idxMinSurabaya]) || defaultMin : defaultMin;

    items.push({
      barcode: barcode || (sku ? sku : 'BC-' + Date.now().toString().slice(-6)),
      sku: sku || 'SKU-' + (i + 100),
      name: name || sku || 'Barang Tanpa Nama',
      category: idxCategory !== -1 && row[idxCategory] ? String(row[idxCategory]).trim() : 'Umum',
      unit: idxUnit !== -1 && row[idxUnit] ? String(row[idxUnit]).trim() : 'PCS',
      defaultBin: idxBin !== -1 && row[idxBin] ? String(row[idxBin]).trim().toUpperCase() : 'A-01',
      stock: {
        'Gudang Pusat': cleanNumericValue(idxStokPusat !== -1 ? row[idxStokPusat] : idxStokGeneric !== -1 ? row[idxStokGeneric] : 0),
        'Gudang Meruya': cleanNumericValue(idxStokMeruya !== -1 ? row[idxStokMeruya] : 0),
        'Gudang Denpasar': cleanNumericValue(idxStokDenpasar !== -1 ? row[idxStokDenpasar] : 0),
        'Gudang Surabaya': cleanNumericValue(idxStokSurabaya !== -1 ? row[idxStokSurabaya] : 0),
      },
      minStock: minP,
      minStockPerWarehouse: {
        'Gudang Pusat': minP,
        'Gudang Meruya': minM,
        'Gudang Denpasar': minD,
        'Gudang Surabaya': minS,
      },
    });
  }

  return items;
}

/**
 * Parses raw text copied directly from Google Sheet (tabs or comma separated)
 */
export function parsePastedSpreadsheetText(text: string): InventoryItem[] {
  const rows = parseCSVToRows(text);
  return convertRowsToInventoryItems(rows);
}

/**
 * Parses uploaded Excel (.xlsx, .xls) or CSV (.csv) ArrayBuffer into InventoryItems
 */
export function parseSpreadsheetFileToInventoryItems(
  fileName: string,
  buffer: ArrayBuffer
): InventoryItem[] {
  const lowerName = fileName.toLowerCase();
  const isCsvOrText = lowerName.endsWith('.csv') || lowerName.endsWith('.txt');

  if (isCsvOrText) {
    const rawText = new TextDecoder('utf-8').decode(buffer).replace(/^\uFEFF/, '');
    const firstLine = rawText.split(/\r?\n/)[0] || '';
    const normalizedText =
      firstLine.includes(';') && !firstLine.includes(',') && !firstLine.includes('\t')
        ? rawText.replace(/;/g, ',')
        : rawText;
    const rows = parseCSVToRows(normalizedText);
    return convertRowsToInventoryItems(rows);
  }

  const data = new Uint8Array(buffer);
  const workbook = XLSX.read(data, { type: 'array' });
  if (!workbook.SheetNames || workbook.SheetNames.length === 0) return [];

  const toNonEmptyRows = (sheetName: string): string[][] => {
    const ws = workbook.Sheets[sheetName];
    if (!ws) return [];
    const rawRows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '' });
    return rawRows
      .map((row) => (Array.isArray(row) ? row.map((cell) => String(cell ?? '')) : []))
      .filter((row) => row.some((cell) => cell.trim() !== ''));
  };

  // Prioritize Master_Barang, then any tab whose first 10 rows contain inventory headers, then try all tabs
  const orderedSheets = [
    ...workbook.SheetNames.filter((name) => name.trim().toLowerCase() === 'master_barang'),
    ...workbook.SheetNames.filter((name) => {
      if (name.trim().toLowerCase() === 'master_barang') return false;
      const ws = workbook.Sheets[name];
      const preview = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '' }).slice(0, 10);
      return preview.some((row) =>
        (Array.isArray(row) ? row : []).some((c) => {
          const h = String(c || '').toLowerCase();
          return h.includes('sku') || h.includes('nama') || h.includes('barcode') || h.includes('kode');
        })
      );
    }),
    ...workbook.SheetNames,
  ];

  const tried = new Set<string>();
  for (const sheetName of orderedSheets) {
    if (tried.has(sheetName)) continue;
    tried.add(sheetName);
    const rows = toNonEmptyRows(sheetName);
    const items = convertRowsToInventoryItems(rows);
    if (items.length > 0) return items;
  }

  return [];
}

/**
 * Pulls inventory from Google Spreadsheet URL or Webhook endpoint
 */
export async function pullInventoryFromGoogleSpreadsheet(
  config: SpreadsheetSyncConfig
): Promise<{ success: boolean; items?: InventoryItem[]; message: string; method?: string }> {
  const sheetUrl = (config.spreadsheetUrl || '').trim();
  const webhookUrl = (config.webhookUrl || '').trim();
  const sheetId = extractGoogleSheetId(sheetUrl);
  const pubId = extractGooglePublishedId(sheetUrl);
  const gid = extractGoogleSheetGid(sheetUrl);

  if (!sheetUrl && !webhookUrl) {
    return {
      success: false,
      message:
        'URL Google Spreadsheet belum diisi. Masukkan link Google Sheets di tab "Koneksi & Webhook" lalu klik Simpan Pengaturan.',
    };
  }

  let sawPrivateResponse = false;
  let sawReadableEmptySheet = false;
  let sawNetworkError = false;
  let sawWebhookEmpty = false;
  let webhookErrorMsg = '';
  const attempts: string[] = [];

  const isHtmlLoginResponse = (text: string): boolean => {
    const sample = text.slice(0, 600).toLowerCase();
    return (
      sample.includes('<!doctype html') ||
      sample.includes('<html') ||
      sample.includes('accounts.google.com') ||
      sample.includes('servicelogin')
    );
  };

  const tryFetchCsv = async (url: string, methodLabel: string) => {
    try {
      const res = await fetch(url, { method: 'GET' });
      if (res.status === 401 || res.status === 403) {
        sawPrivateResponse = true;
        attempts.push(`${methodLabel}:HTTP_${res.status}`);
        return null;
      }
      if (!res.ok) {
        attempts.push(`${methodLabel}:HTTP_${res.status}`);
        return null;
      }
      const csvText = await res.text();
      if (isHtmlLoginResponse(csvText)) {
        sawPrivateResponse = true;
        attempts.push(`${methodLabel}:HTML_LOGIN`);
        return null;
      }
      if (csvText.trim().startsWith('/*O_o*/')) {
        attempts.push(`${methodLabel}:GVIZ_ERR`);
        return null;
      }
      sawReadableEmptySheet = true;
      const firstLine = csvText.split(/\r?\n/)[0] || '';
      const normalizedCsv =
        firstLine.includes(';') && !firstLine.includes(',') && !firstLine.includes('\t')
          ? csvText.replace(/;/g, ',')
          : csvText;
      const rows = parseCSVToRows(normalizedCsv);
      const items = convertRowsToInventoryItems(rows);
      if (items.length > 0) {
        return {
          success: true,
          items,
          method: methodLabel,
          message: `Berhasil menarik ${items.length} data barang langsung dari Google Spreadsheet!`,
        };
      }
      attempts.push(`${methodLabel}:0_ITEMS(rows=${rows.length})`);
      return null;
    } catch {
      sawNetworkError = true;
      attempts.push(`${methodLabel}:CORS/NET_ERR`);
      return null;
    }
  };

  // JSONP loader for gviz/tq: works across origins even if fetch() CORS is blocked
  const tryFetchGvizJsonp = (baseUrl: string, methodLabel: string): Promise<{
    success: boolean;
    items?: InventoryItem[];
    message: string;
    method?: string;
  } | null> => {
    if (typeof document === 'undefined') return Promise.resolve(null);
    return new Promise((resolve) => {
      const cbName = `__sgGvizCb_${Date.now()}_${Math.floor(Math.random() * 100000)}`;
      const script = document.createElement('script');
      let settled = false;

      const cleanup = () => {
        try {
          delete (window as unknown as Record<string, unknown>)[cbName];
        } catch {
          (window as unknown as Record<string, unknown>)[cbName] = undefined;
        }
        if (script.parentNode) script.parentNode.removeChild(script);
      };

      const timer = window.setTimeout(() => {
        if (settled) return;
        settled = true;
        cleanup();
        attempts.push(`${methodLabel}:TIMEOUT`);
        resolve(null);
      }, 9000);

      (window as unknown as Record<string, unknown>)[cbName] = (payload: any) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        cleanup();
        try {
          if (!payload || payload.status === 'error' || !payload.table) {
            attempts.push(`${methodLabel}:GVIZ_ERR`);
            resolve(null);
            return;
          }
          sawReadableEmptySheet = true;
          const cols: Array<{ label?: string }> = Array.isArray(payload.table.cols) ? payload.table.cols : [];
          const rawRows: Array<{ c?: Array<{ v?: unknown; f?: string } | null> }> = Array.isArray(payload.table.rows)
            ? payload.table.rows
            : [];

          const parsedRows: string[][] = [];
          if (cols.some((c) => String(c?.label || '').trim() !== '')) {
            parsedRows.push(cols.map((c) => String(c?.label || '').trim()));
          }
          for (const r of rawRows) {
            const cells = Array.isArray(r?.c) ? r.c : [];
            parsedRows.push(
              cells.map((cell) => {
                if (!cell) return '';
                if (cell.v !== undefined && cell.v !== null) return String(cell.v);
                if (cell.f !== undefined && cell.f !== null) return String(cell.f);
                return '';
              })
            );
          }

          const items = convertRowsToInventoryItems(parsedRows);
          if (items.length > 0) {
            resolve({
              success: true,
              items,
              method: methodLabel,
              message: `Berhasil menarik ${items.length} data barang langsung dari Google Spreadsheet!`,
            });
          } else {
            attempts.push(`${methodLabel}:0_ITEMS(rows=${parsedRows.length})`);
            resolve(null);
          }
        } catch {
          attempts.push(`${methodLabel}:PARSE_ERR`);
          resolve(null);
        }
      };

      script.onerror = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        cleanup();
        sawNetworkError = true;
        attempts.push(`${methodLabel}:SCRIPT_ERR`);
        resolve(null);
      };

      const sep = baseUrl.includes('?') ? '&' : '?';
      script.src = `${baseUrl}${sep}tqx=${encodeURIComponent(`responseHandler:${cbName}`)}`;
      document.head.appendChild(script);
    });
  };

  // 1. Try Google Sheets Published-to-Web URL (/d/e/2PACX-.../pub?output=csv)
  if (pubId) {
    const pubCsvUrl = `https://docs.google.com/spreadsheets/d/e/${pubId}/pub?output=csv${gid ? `&gid=${gid}` : ''}`;
    const pubRes = await tryFetchCsv(pubCsvUrl, 'pub_csv');
    if (pubRes) return pubRes;
  }

  // 2. Try Standard Google Sheets Public Endpoints (simple CORS GET + JSONP + XLSX multi-tab)
  if (sheetId) {
    const csvCandidates: Array<{ url: string; label: string }> = [
      {
        url: `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv&sheet=Master_Barang`,
        label: 'gviz_master',
      },
      {
        url: `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv${gid ? `&gid=${gid}` : ''}`,
        label: 'gviz_gid',
      },
      {
        url: `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv${gid ? `&gid=${gid}` : ''}`,
        label: 'export_csv',
      },
    ];

    for (const candidate of csvCandidates) {
      const result = await tryFetchCsv(candidate.url, candidate.label);
      if (result) return result;
    }

    // Try JSONP fallback (bypasses browser/WebView CORS restrictions)
    const jsonpCandidates: Array<{ url: string; label: string }> = [
      {
        url: `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?sheet=Master_Barang`,
        label: 'jsonp_master',
      },
      {
        url: `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq${gid ? `?gid=${gid}` : ''}`,
        label: 'jsonp_gid',
      },
    ];

    for (const candidate of jsonpCandidates) {
      const result = await tryFetchGvizJsonp(candidate.url, candidate.label);
      if (result) return result;
    }

    // Try XLSX export & unconverted Drive XLSX download (scans ALL tabs in workbook)
    const xlsxCandidates: Array<{ url: string; label: string }> = [
      { url: `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=xlsx`, label: 'export_xlsx' },
      { url: `https://drive.google.com/uc?export=download&id=${sheetId}`, label: 'drive_xlsx' },
    ];

    for (const candidate of xlsxCandidates) {
      try {
        const res = await fetch(candidate.url, { method: 'GET' });
        if (res.status === 401 || res.status === 403) {
          sawPrivateResponse = true;
          attempts.push(`${candidate.label}:HTTP_${res.status}`);
        } else if (!res.ok) {
          attempts.push(`${candidate.label}:HTTP_${res.status}`);
        } else {
          const contentType = (res.headers.get('content-type') || '').toLowerCase();
          const buffer = await res.arrayBuffer();
          if (contentType.includes('text/html')) {
            sawPrivateResponse = true;
            attempts.push(`${candidate.label}:HTML_LOGIN`);
          } else {
            const items = parseSpreadsheetFileToInventoryItems('google_sheet.xlsx', buffer);
            sawReadableEmptySheet = true;
            if (items.length > 0) {
              return {
                success: true,
                items,
                method: candidate.label,
                message: `Berhasil menarik ${items.length} data barang langsung dari Google Spreadsheet!`,
              };
            }
            attempts.push(`${candidate.label}:0_ITEMS`);
          }
        }
      } catch {
        sawNetworkError = true;
        attempts.push(`${candidate.label}:CORS/NET_ERR`);
      }
    }
  }

  // 3. Try Apps Script Webhook GET
  if (webhookUrl && webhookUrl.startsWith('http')) {
    try {
      const res = await fetch(webhookUrl, { method: 'GET' });
      if (res.ok) {
        const json = await res.json();
        if (json.status === 'success' && Array.isArray(json.data) && json.data.length > 0) {
          // Convert array of objects into 2D table and reuse flexible column matcher
          const headers = Object.keys(json.data[0] || {});
          const tableRows: string[][] = [
            headers,
            ...json.data.map((row: Record<string, unknown>) =>
              headers.map((h) => String(row?.[h] ?? ''))
            ),
          ];
          const flexibleItems = convertRowsToInventoryItems(tableRows);
          if (flexibleItems.length > 0) {
            return {
              success: true,
              items: flexibleItems,
              method: 'apps_script_get',
              message: `Berhasil menarik ${flexibleItems.length} barang via Google Apps Script!`,
            };
          }
          sawWebhookEmpty = true;
          attempts.push('webhook:0_MATCHING_ITEMS');
        } else if (json.status === 'error' && json.message) {
          webhookErrorMsg = String(json.message);
          attempts.push(`webhook:ERR(${webhookErrorMsg.slice(0, 60)})`);
        } else {
          sawWebhookEmpty = true;
          attempts.push('webhook:EMPTY');
        }
      } else {
        attempts.push(`webhook:HTTP_${res.status}`);
      }
    } catch {
      sawNetworkError = true;
      attempts.push('webhook:NET_ERR');
    }
  }

  const diag = attempts.length > 0 ? ` [${attempts.slice(0, 4).join(', ')}]` : '';

  if (!sheetId && !pubId && !webhookUrl.startsWith('http')) {
    return {
      success: false,
      message:
        'Link Google Spreadsheet tidak valid. Pastikan Anda menyalin URL lengkap dari browser (https://docs.google.com/spreadsheets/d/...).',
    };
  }

  // If user only filled Webhook URL (or spreadsheet URL is empty/invalid)
  if (!sheetId && !pubId) {
    if (webhookErrorMsg) {
      return {
        success: false,
        message: `Apps Script merespons: "${webhookErrorMsg}". Tips: Tempel juga Link Google Spreadsheet (docs.google.com/spreadsheets/d/...) di kolom Link Spreadsheet di atas agar bisa ditarik langsung.`,
      };
    }
    if (sawWebhookEmpty) {
      return {
        success: false,
        message:
          'Webhook Apps Script aktif, namun tab Master_Barang di spreadsheet masih kosong (0 baris barang) dan Link Google Spreadsheet belum diisi di atas. Tempel URL Google Spreadsheet (https://docs.google.com/spreadsheets/d/...) di atas atau isi data pada tab Master_Barang.',
      };
    }
  }

  if (sawReadableEmptySheet) {
    return {
      success: false,
      message: `Spreadsheet sudah terbuka (Public), tetapi belum ditemukan baris barang yang cocok. Pastikan ada baris header (Barcode / SKU / Nama_Barang) di tab Master_Barang atau tab aktif.${diag}`,
    };
  }

  if (sawNetworkError && !sawPrivateResponse) {
    return {
      success: false,
      message: `Gagal terhubung ke server Google Sheets (koneksi terblokir/offline). Pastikan internet aktif, atau gunakan Google Apps Script Webhook / Unggah file Excel.${diag}`,
    };
  }

  return {
    success: false,
    message: `Google masih menolak akses atau file belum berformat Google Sheets (jika file masih .xlsx di Drive, klik File > Simpan sebagai Google Spreadsheet, atau pastikan akses Viewer terbuka).${diag}`,
  };
}
