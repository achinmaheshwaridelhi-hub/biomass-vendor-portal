(function () {
  'use strict';
  var C = window.VENDOR_PORTAL || {}, KEY = 'VP_SESSION', rows = [], vendor = '';
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var dmy = function (d) { return d ? String(d).slice(0, 10).split('-').reverse().join('/') : ''; };
  var num = function (v, dp) { return v == null ? '-' : Number(v).toLocaleString('en-IN', dp == null ? {} : { minimumFractionDigits: dp, maximumFractionDigits: dp }); };
  function sess() { try { return JSON.parse(sessionStorage.getItem(KEY) || 'null'); } catch (e) { return null; } }
  function put(s) { try { sessionStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} }
  async function api(path, opts) { return fetch(C.url + path, opts); }

  $('theme').onclick = function () {
    var r = document.documentElement, l = r.getAttribute('data-theme') === 'light';
    if (l) r.removeAttribute('data-theme'); else r.setAttribute('data-theme', 'light');
    try { localStorage.setItem('VP_THEME', l ? 'dark' : 'light'); } catch (e) {}
  };

  $('login-form').onsubmit = async function (e) {
    e.preventDefault(); var b = $('login-btn'), er = $('login-err'); er.hidden = true; b.disabled = true;
    try {
      var r = await api('/auth/v1/token?grant_type=password', { method: 'POST', headers: { apikey: C.anonKey, 'Content-Type': 'application/json' }, body: JSON.stringify({ email: $('email').value.replace(/[^A-Za-z0-9]/g, '').toLowerCase() + '@vendor.portal', password: $('password').value }) });
      var d = await r.json();
      if (!r.ok || !d.access_token) throw new Error('Wrong PO number or password.');
      put({ token: d.access_token, exp: Date.now() + (d.expires_in || 3600) * 1000 - 60000 });
      $('password').value = ''; await load();
    } catch (x) { er.textContent = x.message || 'Could not sign in.'; er.hidden = false; }
    b.disabled = false;
  };
  $('logout').onclick = function () { try { sessionStorage.removeItem(KEY); } catch (e) {} rows = []; show(false); };

  function show(inApp) { $('login').hidden = inApp; $('app').hidden = !inApp; $('logout').hidden = !inApp; $('chpw').hidden = !inApp; $('who').textContent = inApp ? vendor : ''; }

  $('chpw').onclick = async function () {
    var s = sess(); if (!s) return;
    var np = window.prompt('New password (at least 8 characters):'); if (!np) return;
    if (np.length < 8) { window.alert('Use at least 8 characters.'); return; }
    var r = await api('/auth/v1/user', { method: 'PUT', headers: { apikey: C.anonKey, Authorization: 'Bearer ' + s.token, 'Content-Type': 'application/json' }, body: JSON.stringify({ password: np }) });
    window.alert(r.ok ? 'Password changed.' : 'Could not change the password.');
  };

  function skeleton() {
    $('tiles').innerHTML = [1, 2, 3, 4].map(function () { return '<div class="tile"><span class="sk" style="width:60%;height:30px"></span><br><span class="sk" style="width:80%"></span></div>'; }).join('');
    var r = ''; for (var i = 0; i < 6; i++) { r += '<tr>'; for (var j = 0; j < 12; j++) r += '<td><span class="sk" style="width:' + (40 + (i * 7 + j * 11) % 50) + '%"></span></td>'; r += '</tr>'; }
    $('rows').innerHTML = r;
  }

  async function load() {
    var s = sess(); if (!s || Date.now() > s.exp) { show(false); return; }
    show(true); skeleton();
    try {
      var r = await api('/rest/v1/rpc/vp_my_trucks', { method: 'POST', headers: { apikey: C.anonKey, Authorization: 'Bearer ' + s.token, 'Content-Type': 'application/json' }, body: '{}' });
      var d = await r.json();
      if (r.status === 401) { show(false); return; }
      if (!r.ok || !d.success) throw new Error((d && d.message) || 'Could not load.');
      rows = d.rows || []; vendor = d.vendor || ''; $('who').textContent = vendor;
      $('foot').textContent = d.updated_at ? 'Data updated: ' + new Date(d.updated_at).toLocaleString('en-IN') : '';
      render();
    } catch (x) { $('rows').innerHTML = '<tr><td colspan="12" class="err">' + esc(x.message) + '</td></tr>'; }
  }

  function view() {
    var f = $('f-from').value, t = $('f-to').value, q = $('f-q').value.trim().toLowerCase();
    return rows.filter(function (r) {
      var d = String(r.entry_date || '').slice(0, 10);
      if (f && d < f) return false; if (t && d > t) return false;
      return !q || (String(r.vehicle_no) + ' ' + r.challan_no + ' ' + r.ext_id).toLowerCase().indexOf(q) > -1;
    });
  }
  function resultCell(r) {
    if (!r.released) return '<span class="pill wait">Pending</span>';
    return '<span class="pill ' + (r.result === 'ACCEPTED' ? 'ok' : r.result === 'REJECTED' ? 'bad' : 'wait') + '">' + esc(r.result === 'ACCEPTED' ? 'Accepted' : r.result === 'REJECTED' ? 'Rejected' : (r.result || '-')) + '</span>';
  }
  function render() {
    var v = view(), unl = v.filter(function (r) { return r.stage === 'Unloaded'; }), net = unl.reduce(function (a, r) { return a + (Number(r.net_kg) || 0); }, 0);
    $('tiles').innerHTML = [[v.length, 'Trucks'], [unl.length, 'Unloaded'], [num(net / 1000, 2), 'Net unloaded (MT)'], [v.filter(function (r) { return !r.gcv_released; }).length, 'GCV not yet released']]
      .map(function (a) { return '<div class="tile"><b>' + esc(a[0]) + '</b><span>' + esc(a[1]) + '</span></div>'; }).join('');
    $('rows').innerHTML = v.length ? v.map(function (r) {
      return '<tr><td>' + esc(dmy(r.entry_date)) + ' ' + esc(r.entry_time || '') + '</td><td>' + esc(r.ext_id) + '</td><td><b>' + esc(r.vehicle_no) + '</b></td><td>' + esc(r.challan_no || '-') + '</td>' +
        '<td class="n">' + num(r.gross_kg) + '</td><td class="n">' + num(r.tare_kg) + '</td><td class="n"><b>' + num(r.net_kg) + '</b></td><td>' + esc(r.stage) + '</td>' +
        '<td class="n">' + (r.released ? num(r.moisture_pct, 2) : '-') + '</td><td class="n">' + (r.released ? num(r.fineness_value, 2) : '-') + '</td><td class="n">' + (r.gcv_released ? num(r.gcv, 0) : (r.release_on ? 'From ' + esc(dmy(r.release_on)) : 'Pending')) + '</td><td>' + resultCell(r) + '</td></tr>';
    }).join('') : '<tr><td colspan="12" style="text-align:center;color:var(--muted)">No trucks in this view.</td></tr>';
  }
  ['f-from', 'f-to', 'f-q'].forEach(function (id) { $(id).oninput = render; });
  $('pr').onclick = function () { window.print(); };
  $('dl').onclick = function () {
    var csv = function (v) { var s = String(v == null ? '' : v); if (/^[=+\-@]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
    var head = ['Date', 'Time', 'Truck', 'Vehicle', 'Challan', 'Gross kg', 'Tare kg', 'Net kg', 'Status', 'Moisture %', 'Fineness', 'GCV', 'Result'];
    var lines = [head.map(csv).join(',')].concat(view().map(function (r) {
      return [dmy(r.entry_date), r.entry_time, r.ext_id, r.vehicle_no, r.challan_no, r.gross_kg, r.tare_kg, r.net_kg, r.stage, r.released ? r.moisture_pct : '', r.released ? r.fineness_value : '', r.gcv_released ? r.gcv : '', r.released ? r.result : 'Pending'].map(csv).join(',');
    }));
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv' })); a.download = 'NTPC-Dadri-trucks.csv'; a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  };
  var d0 = new Date(); d0.setDate(d0.getDate() - 30); $('f-from').value = d0.toISOString().slice(0, 10);
  load();
})();
