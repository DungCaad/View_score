const SPREADSHEET_ID = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID') || '1OoACRNG-sYOVBUNUHMaIMGNZKyV2HW7yI8t3AJNlkNo';
const MODULES = ['CE (%)', 'OE (%)', 'W (%)', 'PP (%)', 'EX (%)'];
const HEADERS = ['STT', 'CCCD', 'SBD', 'Họ và đệm', 'Tên', 'Giới tính', 'Ngày sinh', ...MODULES, 'Kết quả', 'Số module trượt'];
const PAGE_ORIGIN = 'https://dungcaad.github.io';
const EXAM_PATTERN = /^KiThiICDL_(\d{1,2})_(\d{1,2})_(\d{4})$/;

function doPost(e) {
  const requestId = String((e.parameter && e.parameter.requestId) || '');
  let origin = String((e.parameter && e.parameter.parentOrigin) || '');
  if (origin !== PAGE_ORIGIN && origin !== 'http://localhost:8000') origin = PAGE_ORIGIN;
  let result;
  try {
    const payload = JSON.parse(String((e.parameter && e.parameter.payload) || '{}'));
    const action = String((e.parameter && e.parameter.action) || '');
    if (action === 'captcha') result = { ok: true, data: createCaptcha_() };
    else if (action === 'lookup') result = { ok: true, data: lookup_(payload) };
    else if (action === 'login') result = { ok: true, data: login_(payload) };
    else if (action === 'createExam') result = { ok: true, data: createExam_(payload) };
    else throw new Error('Yêu cầu không hợp lệ.');
  } catch (error) { result = { ok: false, error: safeMessage_(error) }; }
  return HtmlService.createHtmlOutput(responseHtml_(requestId, result, origin))
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function responseHtml_(requestId, result, origin) {
  const data = JSON.stringify({ channel: 'view-score', requestId: requestId, ...result })
    .replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
  return '<!doctype html><meta charset="utf-8"><script>top.postMessage(' + data + ',' + JSON.stringify(origin) + ');</script>';
}

function safeMessage_(error) {
  const message = String(error && error.message || 'Có lỗi xảy ra.');
  return message.length > 180 ? 'Không thể hoàn tất yêu cầu. Vui lòng thử lại.' : message;
}

function createCaptcha_() {
  const a = Math.floor(Math.random() * 8) + 2;
  const b = Math.floor(Math.random() * 8) + 2;
  const challengeId = Utilities.getUuid();
  CacheService.getScriptCache().put('captcha:' + challengeId, String(a + b), 300);
  return { challengeId: challengeId, question: a + ' + ' + b + ' = ?' };
}

function login_(payload) {
  const cache = CacheService.getScriptCache();
  const key = 'captcha:' + String(payload.challengeId || '');
  const expected = cache.get(key);
  cache.remove(key);
  if (!expected || expected !== String(payload.captcha || '').trim()) throw new Error('Mã CAPTCHA chưa đúng.');
  const password = adminPassword_();
  if (!constantTimeEqual_(String(payload.password || ''), password)) throw new Error('Mật khẩu chưa đúng.');
  const token = Utilities.getUuid() + Utilities.getUuid();
  cache.put('admin:' + token, '1', 1800);
  return { token: token };
}

function adminPassword_() {
  const spreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID);
  const sheet = spreadsheet.getSheetByName('Quantri');
  const sheetPassword = sheet ? String(sheet.getRange('B2').getDisplayValue() || '') : '';
  if (sheetPassword.trim()) return sheetPassword;

  // Keep the existing deployment usable until setupAdminPasswordSheet() is run.
  const legacyPassword = PropertiesService.getScriptProperties().getProperty('ADMIN_PASSWORD');
  if (legacyPassword) return legacyPassword;
  throw new Error('Chưa có mật khẩu quản trị. Hãy chạy setupAdminPasswordSheet() trong Apps Script.');
}

// Run once in the Apps Script editor to move the existing password into Quantri!B2.
// This function never logs or returns the password.
function setupAdminPasswordSheet() {
  const spreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID);
  let sheet = spreadsheet.getSheetByName('Quantri');
  if (!sheet) sheet = spreadsheet.insertSheet('Quantri');

  const properties = PropertiesService.getScriptProperties();
  const legacyPassword = properties.getProperty('ADMIN_PASSWORD');
  const passwordCell = sheet.getRange('B2');
  passwordCell.setNumberFormat('@');
  const sheetPassword = String(passwordCell.getDisplayValue() || '');

  if (legacyPassword && sheetPassword && !constantTimeEqual_(legacyPassword, sheetPassword)) {
    throw new Error('Quantri!B2 đã có giá trị khác. Không ghi đè mật khẩu hiện có.');
  }
  if (!sheetPassword && legacyPassword) {
    passwordCell.setValue(legacyPassword);
  } else if (!sheetPassword) {
    throw new Error('Chưa có mật khẩu cũ. Hãy nhập mật khẩu vào Quantri!B2 trước.');
  }

  if (sheet.getRange('A1').isBlank()) sheet.getRange('A1').setValue('Cấu hình');
  if (sheet.getRange('B1').isBlank()) sheet.getRange('B1').setValue('Giá trị');
  if (sheet.getRange('A2').isBlank()) sheet.getRange('A2').setValue('ADMIN_PASSWORD');
  properties.deleteProperty('ADMIN_PASSWORD');
  return 'Đã cấu hình mật khẩu quản trị trong sheet Quantri.';
}

function constantTimeEqual_(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function requireAdmin_(token) {
  if (!token || CacheService.getScriptCache().get('admin:' + token) !== '1') throw new Error('Phiên quản trị hết hạn. Hãy đăng nhập lại.');
}

function lookup_(payload) {
  const cccd = normalizeId_(payload.cccd);
  const sbd = normalizeId_(payload.sbd);
  if (!cccd || !sbd || cccd.length > 20 || sbd.length > 32) throw new Error('Vui lòng nhập đúng số CCCD và SBD.');
  const exams = [];
  const passedModules = {};
  let student = null;
  examSheets_().forEach(function(exam, index) {
    const values = exam.sheet.getDataRange().getDisplayValues();
    if (!values.length) return;
    const positions = {};
    values[0].forEach(function(header, i) { positions[String(header).trim()] = i; });
    if (positions.CCCD === undefined || positions.SBD === undefined) return;
    for (let rowIndex = 1; rowIndex < values.length; rowIndex++) {
      const row = values[rowIndex];
      if (normalizeId_(row[positions.CCCD]) !== cccd || normalizeId_(row[positions.SBD]) !== sbd) continue;
      const fullName = [row[positions['Họ và đệm']] || '', row[positions['Tên']] || ''].join(' ').trim();
      student = { fullName: fullName, birthDate: positions['Ngày sinh'] === undefined ? '' : row[positions['Ngày sinh']] || '' };
      let redCount = 0;
      const modules = MODULES.map(function(name) {
        const raw = positions[name] === undefined ? '' : row[positions[name]] || '';
        const score = parsePercent_(raw);
        const passed = Boolean(passedModules[name] || (score !== null && score > 75));
        if (passed) passedModules[name] = true;
        else if (raw) redCount++;
        return { name: name.split(' ')[0], score: raw, passed: passed };
      });
      exams.push({ label: exam.label(index + 1), modules: modules, failedModules: redCount,
        result: MODULES.every(function(name) { return passedModules[name]; }) ? 'Pass' : 'Fail' });
      break;
    }
  });
  if (!exams.length) throw new Error('Không tìm thấy kết quả khớp với CCCD và SBD.');
  const latest = exams[exams.length - 1];
  const failed = latest.modules.filter(function(module) { return !module.passed; }).length;
  const feeMessage = latest.result === 'Fail' && exams.length >= 2 && failed
    ? 'Bạn cần nộp ' + (failed * 500000).toLocaleString('vi-VN') + ' đồng để thi lại ' + failed + ' module còn lại.' : null;
  return { exams: exams, feeMessage: feeMessage, student: student };
}

function examSheets_() {
  const all = SpreadsheetApp.openById(SPREADSHEET_ID).getSheets();
  const current = all.filter(function(sheet) { return sheet.getName().toLowerCase() === 'sheet1'; })
    .map(function(sheet) { return { sheet: sheet, label: function(index) { return 'Đợt ' + index; } }; });
  const later = all.map(function(sheet) {
    const match = EXAM_PATTERN.exec(sheet.getName());
    if (!match) return null;
    const day = Number(match[1]), month = Number(match[2]), year = Number(match[3]);
    const d = new Date(year, month - 1, day);
    if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day) return null;
    return { sheet: sheet, date: d, label: function(index) { return 'Đợt ' + index + ': ' + String(day).padStart(2, '0') + '/' + String(month).padStart(2, '0') + '/' + year; } };
  }).filter(Boolean).sort(function(a, b) { return a.date - b.date; });
  return current.slice(0, 1).concat(later);
}

function createExam_(payload) {
  requireAdmin_(String(payload.token || ''));
  const parts = String(payload.startDate || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!parts) throw new Error('Vui lòng chọn ngày bắt đầu hợp lệ.');
  const year = Number(parts[1]), month = Number(parts[2]), day = Number(parts[3]);
  const checked = new Date(year, month - 1, day);
  if (checked.getFullYear() !== year || checked.getMonth() !== month - 1 || checked.getDate() !== day) throw new Error('Vui lòng chọn ngày bắt đầu hợp lệ.');
  const title = 'KiThiICDL_' + String(day).padStart(2, '0') + '_' + String(month).padStart(2, '0') + '_' + year;
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const spreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID);
    if (spreadsheet.getSheetByName(title)) throw new Error('Sheet ' + title + ' đã tồn tại.');
    const sheet = spreadsheet.insertSheet(title);
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
    sheet.setFrozenRows(1);
  } finally { lock.releaseLock(); }
  return { sheet: title };
}

function normalizeId_(value) { return String(value || '').replace(/\s+/g, '').trim(); }
function parsePercent_(value) {
  const raw = String(value || '').trim().replace(',', '.');
  if (!raw) return null;
  const number = Number(raw.replace(/%$/, ''));
  if (!Number.isFinite(number)) return null;
  return raw.endsWith('%') ? number : (number >= 0 && number <= 1 ? number * 100 : number);
}

// Run once in the Apps Script editor to grant this script access to the workbook.
function authorizeSpreadsheetAccess() { SpreadsheetApp.openById(SPREADSHEET_ID).getSheets(); }
