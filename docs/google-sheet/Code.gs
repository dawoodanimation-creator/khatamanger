/**
 * Khata Manager -> Google Sheet register (Apps Script, container-bound to the Sheet).
 * Setup: see SETUP.md. Script property required: TOKEN (any secret of 8+ characters).
 *
 * The app sends text/plain POSTs: { token, action: 'ping' | 'batch', ops: [...] }
 *   op = { id, op: 'append', rows: [ {entry_id, timestamp, ...} ] }
 *      | { id, op: 'void',   prefix: 'se_123_' }       (marks rows voided, never deletes)
 * Rows are idempotent: an entry_id that is already in the sheet is skipped.
 */
var HEADERS = ['entry_id', 'timestamp', 'kind', 'type', 'barcode', 'product', 'qty', 'unit', 'cost',
  'sale_price', 'line_total', 'supplier', 'reason', 'note', 'shop', 'device', 'status'];
var TAB = 'Register';

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function sheet_() {
  var ss = SpreadsheetApp.getActive();
  var sh = ss.getSheetByName(TAB) || ss.getSheets()[0];
  if (sh.getName() !== TAB) sh.setName(TAB);
  var first = sh.getRange(1, 1, 1, HEADERS.length).getValues()[0];
  if (first.join('|') !== HEADERS.join('|')) {
    sh.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}

function doGet() {
  return json_({ ok: true, service: 'khata-sheet', hint: 'POST only' });
}

function doPost(e) {
  var req;
  try { req = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, error: 'bad request' }); }
  var secret = PropertiesService.getScriptProperties().getProperty('TOKEN');
  if (!secret || String(req.token || '') !== secret) return json_({ ok: false, error: 'unauthorized' });

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return json_({ ok: false, error: 'busy, retry' });
  try {
    var sh = sheet_();
    if (req.action === 'ping') return json_({ ok: true });
    if (req.action !== 'batch' || !Array.isArray(req.ops)) return json_({ ok: false, error: 'unknown action' });

    var last = sh.getLastRow();
    var ids = last > 1 ? sh.getRange(2, 1, last - 1, 1).getValues().map(function (r) { return String(r[0]); }) : [];
    var seen = {};
    ids.forEach(function (id) { seen[id] = true; });

    var results = [];
    req.ops.slice(0, 50).forEach(function (op) {
      try {
        if (op.op === 'append') {
          var out = [];
          (op.rows || []).slice(0, 200).forEach(function (r) {
            var id = String(r.entry_id || '');
            if (!id || seen[id]) return; // duplicate retry: skip
            seen[id] = true;
            out.push(HEADERS.map(function (h) { return h === 'status' ? 'active' : clean_(r[h]); }));
          });
          if (out.length) sh.getRange(sh.getLastRow() + 1, 1, out.length, HEADERS.length).setValues(out);
          results.push({ id: op.id, ok: true });
        } else if (op.op === 'void' && op.prefix) {
          var n = sh.getLastRow();
          if (n > 1) {
            var col = sh.getRange(2, 1, n - 1, 1).getValues();
            var statusCol = HEADERS.indexOf('status') + 1;
            col.forEach(function (r, i) {
              if (String(r[0]).indexOf(op.prefix) === 0) sh.getRange(i + 2, statusCol).setValue('voided');
            });
          }
          results.push({ id: op.id, ok: true });
        } else {
          results.push({ id: op.id, ok: false, error: 'unknown op' });
        }
      } catch (err) {
        results.push({ id: op.id, ok: false, error: String(err).slice(0, 100) });
      }
    });
    return json_({ ok: true, results: results });
  } finally {
    lock.releaseLock();
  }
}

// Stop spreadsheet formula injection (=, +, -, @) from product names / notes typed by users.
function clean_(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'number') return v;
  var s = String(v).slice(0, 500);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}
