/* سيستم سوا — تطبيق إداري بسيط، بياناته على الجهاز */
const KEY = 'sawa.admin.v1';
const MONTHS = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
const DAYS = ['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];

let db = { stock: [], purchases: [], sales: [], expenses: [], debts: [] };
let route = { name: 'home' };
let draft = null;

const app = document.getElementById('app');
const toastEl = document.getElementById('toast');
(function () {
  const st = document.createElement('style');
  st.textContent = '.grp{margin:16px 0 2px}.grphead{display:flex;align-items:baseline;justify-content:space-between;padding:0 2px 8px}.grphead b{font-size:14px;font-weight:800}.grphead span{font-size:11.5px;color:#8A8781;font-weight:600}.grp .rows{margin:0}.sizeblock{margin:0 0 6px}.sizehead{display:flex;align-items:baseline;justify-content:space-between;padding:4px 2px 6px}.sizehead b{font-size:12px;font-weight:700;color:#5C5951}.sizehead span{font-size:11px;color:#94918A;font-weight:600}.mini{flex-wrap:wrap}.mini a{flex:1 1 40%}.syncline{margin-top:9px;text-align:center;font-size:11.5px;color:#8A8781;font-weight:600}';
  document.head.appendChild(st);
})();
let toastTimer = null;

/* ---------- helpers ---------- */
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const num = v => { const n = parseFloat(String(v).replace(/[^\d.-]/g, '')); return isFinite(n) ? n : 0; };
const money = n => Math.round(Number(n) || 0).toLocaleString('en-US');
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const isoOf = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const todayISO = () => isoOf(new Date());
const monthKey = () => todayISO().slice(0, 7);
const fmtDate = s => { if (!s) return ''; const p = String(s).split('-'); if (p.length < 3) return s; return (+p[2]) + ' ' + (MONTHS[+p[1] - 1] || ''); };
const fmtDateFull = s => { if (!s) return ''; const d = new Date(s + 'T00:00:00'); if (isNaN(d)) return s; return DAYS[d.getDay()] + ' ' + (+s.slice(8, 10)) + ' ' + MONTHS[+s.slice(5, 7) - 1]; };
const inMonth = s => String(s || '').slice(0, 7) === monthKey();
const uniq = a => [...new Set(a.filter(Boolean))];
function cnt(n, f) {
  n = num(n);
  if (n === 0) return f[0];
  if (n === 1) return f[1];
  if (n === 2) return f[2];
  if (n <= 10) return money(n) + ' ' + f[3];
  return money(n) + ' ' + f[4];
}
const C_PIECES = ['مفيش قطع', 'قطعة واحدة', 'قطعتين', 'قطع', 'قطعة'];
const C_SALES = ['مفيش مبيعات', 'بيعة واحدة', 'بيعتين', 'بيعات', 'بيعة'];
const C_EXP = ['مفيش مصاريف', 'مصروف واحد', 'مصروفين', 'مصاريف', 'مصروف'];
const C_PEOPLE = ['مفيش حد', 'شخص واحد', 'شخصين', 'أشخاص', 'شخص'];
const C_GROUPS = ['مفيش قسم', 'قسم واحد', 'قسمين', 'أقسام', 'قسم'];
const CATEGORY_ORDER = ['سويت بانتس وايدليج', 'هودي أوفر سايز سادة', 'هودي أوفر سايز دبل سوسته', 'هودي دبل سوسة طباعة', 'هودي راوند طباعة'];
const NAME_MAP = {
  'بنطلون': 'سويت بانتس وايدليج',
  'هودي أسود': 'هودي أوفر سايز سادة',
  'هودي': 'هودي أوفر سايز سادة',
  'هودي بسوسته': 'هودي أوفر سايز دبل سوسته',
  'هودي دبل سوسته': 'هودي أوفر سايز دبل سوسته',
  'هودي دبل سوسته طباعة': 'هودي دبل سوسة طباعة',
  'هودي راوند': 'هودي راوند طباعة'
};
const SIZE_ORDER = ['S', 'M', 'L', 'XL', '2XL', '3XL'];
const sizeRank = s => { const i = SIZE_ORDER.indexOf(String(s || '').toUpperCase()); return i < 0 ? 99 : i; };
function categoryOf(r) {
  const name = String((r && r.name) || '').trim();
  if (name === 'هودي بسوسته' && String(r.color || '').trim() === 'أبيض طباعة') return 'هودي دبل سوسة طباعة';
  return NAME_MAP[name] || name || 'بدون قسم';
}
function migrateStockNames() {
  let changed = 0;
  const now = Date.now();
  (db.stock || []).forEach(r => {
    const target = categoryOf(r);
    if (target && target !== String(r.name || '').trim()) { r.name = target; r.u = now; changed++; }
  });
  return changed;
}

function toast(msg) {
  toastEl.textContent = msg;
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toastEl.hidden = true; }, 2600);
}

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const d = JSON.parse(raw) || {};
      ['stock', 'purchases', 'sales', 'expenses', 'debts'].forEach(k => { db[k] = Array.isArray(d[k]) ? d[k] : []; });
      db.trash = Array.isArray(d.trash) ? d.trash : [];
    }
  } catch (e) { console.warn('load failed', e); }
  if (migrateStockNames()) { try { persist(); } catch (e) {} }
}
function persist(opts) {
  ['stock', 'purchases', 'sales', 'expenses', 'debts'].forEach(k => {
    (db[k] || []).forEach(r => { if (!r.u) r.u = num(r.createdAt) || Date.now(); });
  });
  try { localStorage.setItem(KEY, JSON.stringify(db)); }
  catch (e) { toast('مش قادر يحفظ على الجهاز — المساحة مليانة؟'); }
  if (!opts || opts.push !== false) queueSync();
}

/* ---------- المزامنة بين الموبايلين (جوجل شيت) ---------- */
const SYNC_URL_KEY = 'sawa.sync.url';
const SYNC_LAST_KEY = 'sawa.sync.last';
const SYNC_ID_KEY = 'sawa.sync.client';
const KINDS = ['stock', 'purchases', 'sales', 'expenses', 'debts'];
const READ_VIEWS = ['home', 'stock', 'sales', 'purchases', 'expenses', 'debts'];
const sync = { url: '', last: 0, busy: false, err: '', pending: false, timer: null };
try {
  sync.url = localStorage.getItem(SYNC_URL_KEY) || '';
  sync.last = num(localStorage.getItem(SYNC_LAST_KEY));
} catch (e) {}
const clientId = (() => {
  let id = '';
  try { id = localStorage.getItem(SYNC_ID_KEY) || ''; } catch (e) {}
  if (!id) { id = uid(); try { localStorage.setItem(SYNC_ID_KEY, id); } catch (e) {} }
  return id;
})();

const stampOf = r => num(r && (r.u || r.createdAt));
function bury(kind, id) {
  db.trash = db.trash || [];
  db.trash.push({ k: kind, id: id, u: Date.now() });
  if (db.trash.length > 800) db.trash = db.trash.slice(-800);
}
function mergeDocs(a, b) {
  const out = { stock: [], purchases: [], sales: [], expenses: [], debts: [], trash: [] };
  KINDS.forEach(k => {
    const m = new Map();
    const put = r => {
      if (!r || !r.id) return;
      const prev = m.get(r.id);
      if (!prev || stampOf(r) >= stampOf(prev)) m.set(r.id, r);
    };
    ((a && a[k]) || []).forEach(put);
    ((b && b[k]) || []).forEach(put);
    out[k] = [...m.values()];
  });
  const tm = new Map();
  ((a && a.trash) || []).concat((b && b.trash) || []).forEach(t => {
    if (!t || !t.id || !t.k) return;
    const key = t.k + ':' + t.id;
    const prev = tm.get(key);
    if (!prev || num(t.u) >= num(prev.u)) tm.set(key, t);
  });
  out.trash = [...tm.values()].sort((x, y) => num(y.u) - num(x.u)).slice(0, 800);
  out.trash.forEach(t => { out[t.k] = (out[t.k] || []).filter(r => !(r.id === t.id && stampOf(r) <= num(t.u))); });
  return out;
}
function adoptDoc(doc) {
  if (!doc) return false;
  const merged = mergeDocs(db, doc);
  KINDS.forEach(k => { db[k] = merged[k]; });
  db.trash = merged.trash;
  try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) {}
  return true;
}
function setSyncUrl(u) {
  sync.url = String(u || '').trim();
  try { sync.url ? localStorage.setItem(SYNC_URL_KEY, sync.url) : localStorage.removeItem(SYNC_URL_KEY); } catch (e) {}
}
function queueSync() {
  if (!sync.url) return;
  clearTimeout(sync.timer);
  sync.timer = setTimeout(() => syncNow('local'), 700);
}
function syncNow(reason) {
  if (!sync.url) return Promise.resolve();
  if (sync.busy) { sync.pending = true; return Promise.resolve(); }
  sync.busy = true;
  const body = JSON.stringify({ action: 'sync', client: clientId, doc: db });
  const done = ok => {
    sync.busy = false;
    renderSyncState();
    if (sync.pending) { sync.pending = false; return syncNow('pending'); }
    if (ok && READ_VIEWS.indexOf(route.name) > -1) render();
    return Promise.resolve();
  };
  return fetch(sync.url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: body, redirect: 'follow' })
    .then(r => r.text())
    .then(txt => {
      const res = JSON.parse(txt);
      if (!res || !res.ok) throw new Error((res && res.error) || 'رد غير مفهوم');
      adoptDoc(res.doc);
      sync.last = Date.now(); sync.err = '';
      try { localStorage.setItem(SYNC_LAST_KEY, String(sync.last)); } catch (e) {}
      return done(true);
    })
    .catch(e => { sync.err = String((e && e.message) || e); return done(false); });
}
function syncAgo() {
  if (!sync.last) return 'لسه ما اتزامنتش';
  const mins = Math.round((Date.now() - sync.last) / 60000);
  if (mins < 1) return 'آخر مزامنة دلوقتي';
  if (mins < 60) return 'آخر مزامنة قبل ' + mins + ' دقيقة';
  const hrs = Math.round(mins / 60);
  return 'آخر مزامنة قبل ' + hrs + ' ساعة';
}
function renderSyncState() {
  const el = document.getElementById('syncState');
  if (!el) return;
  if (!sync.url) { el.textContent = 'مش متزامن'; return; }
  if (sync.busy) { el.textContent = 'بيزامن…'; return; }
  el.textContent = sync.err ? 'المزامنة واقفة — افتح شاشة المزامنة' : syncAgo();
}

/* ---------- totals ---------- */
const stockQty = () => db.stock.reduce((a, r) => a + num(r.qty), 0);
const stockValue = () => db.stock.reduce((a, r) => a + num(r.qty) * num(r.cost), 0);
const salesMonth = () => db.sales.filter(r => inMonth(r.date)).reduce((a, r) => a + num(r.qty) * num(r.price), 0);
const salesCountMonth = () => db.sales.filter(r => inMonth(r.date)).length;
const purchasesMonth = () => db.purchases.filter(r => inMonth(r.date)).reduce((a, r) => a + num(r.cost), 0);
const expensesMonth = () => db.expenses.filter(r => inMonth(r.date)).reduce((a, r) => a + num(r.amount), 0);
const expensesCountMonth = () => db.expenses.filter(r => inMonth(r.date)).length;
const debtsDue = () => db.debts.filter(d => d.status !== 'paid');
const debtsDueTotal = () => debtsDue().reduce((a, d) => a + num(d.amount), 0);

/* ---------- chrome ---------- */
function tabbar(active) {
  const t = (id, label, icon) => `<div class="tab ${active === id ? 'on' : ''}" data-go="${id}">${icon}${label}</div>`;
  return `<nav class="tabbar">
    ${t('home', 'الرئيسية', '<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 10.5 12 3l9 7.5V21H3z"/></svg>')}
    ${t('stock', 'المخزون', '<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 7h18v13H3zM8 7V4h8v3"/></svg>')}
    <div class="fab" data-go="sale"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg></div>
    ${t('sales', 'المبيعات', '<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 12V6H4v12h16v-3"/><circle cx="17" cy="12" r="2"/></svg>')}
    ${t('debts', 'الفلوس', '<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="2.5" y="6.5" width="19" height="11" rx="2.5"/><circle cx="12" cy="12" r="2.4"/></svg>')}
  </nav>`;
}
function topHead(title, sub, action) {
  return `<div class="head">
    <div><div class="head-title">${esc(title)}</div><div class="head-sub">${sub || ''}</div></div>
    ${action || ''}
  </div>`;
}
function emptyBox(title, text, btn, target) {
  return `<div class="empty"><b>${title}</b><p>${text}</p>${btn ? `<button data-go="${target}">${btn}</button>` : ''}</div>`;
}
const addBtn = (label, target) => `<button class="hbtn" data-go="${target}">+ ${label}</button>`;

/* ---------- screens ---------- */
function viewHome() {
  const d = new Date();
  const recent = [
    ...db.sales.map(r => ({ kind: 'sale', date: r.date, at: r.createdAt || 0, title: 'بيعة · ' + (r.item || ''), sub: (r.payment === 'cod' ? 'كاش عند الاستلام' : 'محصّل') + (r.customer ? ' · ' + r.customer : ''), amount: num(r.qty) * num(r.price) })),
    ...db.expenses.map(r => ({ kind: 'exp', date: r.date, at: r.createdAt || 0, title: 'مصروف · ' + (r.type || ''), sub: r.note || '', amount: num(r.amount) })),
    ...db.purchases.map(r => ({ kind: 'buy', date: r.date, at: r.createdAt || 0, title: 'شراء · ' + (r.item || ''), sub: (r.supplier || '') + (r.paid === 'credit' ? ' · آجل' : ' · مدفوع'), amount: num(r.cost) }))
  ].sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.at - a.at)).slice(0, 5);

  const icoMap = {
    sale: '<div class="ico sale"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M20 6 9 17l-5-5"/></svg></div>',
    exp: '<div class="ico exp"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg></div>',
    buy: '<div class="ico buy"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/></svg></div>'
  };
  const feed = recent.length
    ? `<ul class="feed">${recent.map(r => `<li>${icoMap[r.kind]}<div class="txt"><div class="t1">${esc(r.title)}</div><div class="t2">${esc(fmtDate(r.date))}${r.sub ? ' · ' + esc(r.sub) : ''}</div></div><div class="amt">${money(r.amount)}</div></li>`).join('')}</ul>`
    : `<div class="empty"><b>لسه مفيش حركة</b><p>ابدأ بقطعة في المخزون، وبعدها سجّل أول بيعة من الزرار الأسود اللي تحت.</p><button data-go="stockItem">أضف أول قطعة</button></div>`;

  const tip = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ? '' :
    `<div class="tip" id="installTip"><p>عشان يبقى أب على الشاشة الرئيسية: في كروم دوس على ⋮ (فوق يمين)، وبعدين «إضافة إلى الشاشة الرئيسية».</p><button data-dismiss-tip="1">×</button></div>`;

  return `<div class="screen dense">
    ${`<div class="head"><div class="brand"><b>SAWA</b><span>سيستم سوا</span></div><div class="meta"><b>${fmtDateFull(todayISO())}</b>${d.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })}</div></div>`}
    <main>
      ${tip}
      <div class="sect"><h2>الأرقام المهمة</h2><a>${MONTHS[new Date().getMonth()]}</a></div>
      <div class="grid">
        <div class="stat dark" data-go="stock"><div class="lbl">قيمة المخزون</div><div class="num">${money(stockValue())}<span class="cur">ج.م</span></div><div class="sub">${stockQty() ? cnt(stockQty(), C_PIECES) + ' في المخزن' : 'المخزون فاضي'}</div></div>
        <div class="stat" data-go="sales"><div class="lbl">مبيعات الشهر</div><div class="num">${money(salesMonth())}<span class="cur">ج.م</span></div><div class="sub">${cnt(salesCountMonth(), C_SALES)}</div></div>
        <div class="stat" data-go="expenses"><div class="lbl">مصروفات الشهر</div><div class="num">${money(expensesMonth())}<span class="cur">ج.م</span></div><div class="sub">${cnt(expensesCountMonth(), C_EXP)}</div></div>
        <div class="stat warn" data-go="debts"><div class="lbl">الفلوس اللي برة</div><div class="num">${money(debtsDueTotal())}<span class="cur">ج.م</span></div><div class="sub">${debtsDue().length ? 'عند ' + cnt(debtsDue().length, C_PEOPLE) : 'مفيش حد'}</div></div>
      </div>
      <div class="mini">
        <a data-go="purchases">المشتريات</a>
        <a data-go="expenses">المصروفات</a>
        <a data-go="backup">نسخة احتياطية</a>
        <a data-go="sync">المزامنة</a>
      </div>
      <div class="syncline" data-go="sync"><span id="syncState">${sync.url ? (sync.err ? 'المزامنة واقفة — اضغط هنا' : syncAgo()) : 'مش متزامن — اضغط هنا'}</span></div>
      <div class="sect feedhead"><h2>آخر الحركة</h2><a>الكل</a></div>
      ${feed}
    </main>
    ${tabbar('home')}
  </div>`;
}

function stockTree(needle) {
  const hit = r => !needle || [r.name, r.color, r.size].join(' ').includes(needle);
  const cats = [];
  const byCat = new Map();
  db.stock.filter(hit).forEach(r => {
    const cname = categoryOf(r);
    let c = byCat.get(cname);
    if (!c) { c = { name: cname, qty: 0, value: 0, sizes: [], bySize: new Map() }; byCat.set(cname, c); cats.push(c); }
    c.qty += num(r.qty); c.value += num(r.qty) * num(r.price);
    const sname = String(r.size || '').trim() || 'مقاس حر';
    let sz = c.bySize.get(sname);
    if (!sz) { sz = { name: sname, qty: 0, rows: [] }; c.bySize.set(sname, sz); c.sizes.push(sz); }
    sz.rows.push(r); sz.qty += num(r.qty);
  });
  cats.sort((a, b) => {
    const ia = CATEGORY_ORDER.indexOf(a.name), ib = CATEGORY_ORDER.indexOf(b.name);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || String(a.name).localeCompare(String(b.name), 'ar');
  });
  cats.forEach(c => {
    c.sizes.sort((a, b) => sizeRank(a.name) - sizeRank(b.name) || String(a.name).localeCompare(String(b.name), 'ar'));
    c.sizes.forEach(sz => sz.rows.sort((a, b) => String(a.color || '').localeCompare(String(b.color || ''), 'ar')));
  });
  return cats;
}

function viewStock() {
  const q = (draft && draft.q) || '';
  const needle = String(q || '').trim();
  const cats = stockTree(needle);
  const body = db.stock.length === 0
    ? emptyBox('لسه مفيش قطع في المخزون', 'ابدأ بأول قطعة: القسم (هودي أوفر سايز سادة / سويت بانتس وايدليج)، اللون، المقاس، الكمية، سعر التكلفة وسعر البيع.', 'أضف أول قطعة', 'stockItem')
    : (cats.length === 0
      ? `<div class="empty"><b>مفيش نتيجة للبحث</b><p>جرّب اسم تاني أو لون تاني.</p></div>`
      : cats.map(c => `<section class="grp">
          <div class="grphead"><b>${esc(c.name)}</b><span>${cnt(c.qty, C_PIECES)} · ${money(c.value)} ج.م</span></div>
          ${c.sizes.map(sz => `<div class="sizeblock">
            <div class="sizehead"><b>مقاس ${esc(sz.name)}</b><span>${cnt(sz.qty, C_PIECES)}</span></div>
            <ul class="rows">${sz.rows.map(r => `<li class="row" data-edit-stock="${r.id}" data-s="${esc([r.name, r.color, r.size].join(' '))}">
              <div><div class="name">${esc(r.color || 'بدون لون')}</div><div class="chips"><span class="chip">${money(r.qty)} قطعة</span></div></div>
              <div class="pcol"><b>${money(r.price)}</b><span>ج.م</span></div>
            </li>`).join('')}</ul>
          </div>`).join('')}
        </section>`).join(''));

  return `<div class="screen">
    ${topHead('المخزون', `${cnt(stockQty(), C_PIECES)} · ${cats.length ? cnt(cats.length, C_GROUPS) : 'مفيش أقسام'} · قيمة ${money(stockValue())} ج.م`, addBtn('أضف قطعة', 'stockItem'))}
    <main>
      ${db.stock.length ? `<div class="search"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input id="stockSearch" class="plain" placeholder="دوّر على قطعة أو لون" value="${esc(q)}" style="border:0;outline:0;background:none;font:inherit;color:inherit;width:100%;text-align:right"></div>` : ''}
      ${body}
    </main>
    ${tabbar('stock')}
  </div>`;
}

function ledgerRow(kind, r) {
  if (kind === 'purchases') {
    return `<li class="row"><div><div class="name">${esc(r.item)}</div><div class="chips"><span class="chip">${esc(fmtDate(r.date))}</span><span class="chip">${money(r.qty)} قطعة</span>${r.supplier ? `<span class="chip">${esc(r.supplier)}</span>` : ''}</div></div>
      <div class="qty" style="margin-inline-start:auto"><b>${money(r.cost)}</b><span>${r.paid === 'credit' ? 'آجل' : 'مدفوع'}</span></div>
      <button class="xbtn" data-del="purchases:${r.id}" aria-label="مسح">×</button></li>`;
  }
  if (kind === 'sales') {
    return `<li class="row"><div><div class="name">${esc(r.item)}</div><div class="chips"><span class="chip">${esc(fmtDate(r.date))}</span><span class="chip">${money(r.qty)} × ${money(r.price)}</span>${r.customer ? `<span class="chip">${esc(r.customer)}</span>` : ''}</div></div>
      <div class="qty" style="margin-inline-start:auto"><b>${money(num(r.qty) * num(r.price))}</b><span>${r.payment === 'cod' ? 'عند الاستلام' : 'محصّل'}</span></div>
      <button class="xbtn" data-del="sales:${r.id}" aria-label="مسح">×</button></li>`;
  }
  return `<li class="row"><div><div class="name">${esc(r.type)}</div><div class="chips"><span class="chip">${esc(fmtDate(r.date))}</span>${r.note ? `<span class="chip">${esc(r.note)}</span>` : ''}</div></div>
    <div class="qty" style="margin-inline-start:auto"><b>${money(r.amount)}</b><span>ج.م</span></div>
    <button class="xbtn" data-del="expenses:${r.id}" aria-label="مسح">×</button></li>`;
}

function viewPurchases() {
  const list = [...db.purchases].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  return `<div class="screen">
    ${topHead('المشتريات', `الشهر: ${money(purchasesMonth())} ج.م`, addBtn('أضف', 'purchase'))}
    <main>
      ${list.length ? `<ul class="rows">${list.map(r => ledgerRow('purchases', r)).join('')}</ul>`
        : emptyBox('لسه مفيش مشتريات', 'كل مرة تشتري بضاعة سجّلها هنا: التاريخ، القطعة، الكمية، التكلفة، المورد، ودفعت ولا آجل.', 'أضف أول مشترى', 'purchase')}
    </main>
    ${tabbar('')}
  </div>`;
}

function viewSales() {
  const list = [...db.sales].sort((a, b) => (b.date || '').localeCompare(a.date || '') || ((b.createdAt || 0) - (a.createdAt || 0)));
  return `<div class="screen">
    ${topHead('المبيعات', `الشهر: ${money(salesMonth())} ج.م · ${cnt(salesCountMonth(), C_SALES)}`, addBtn('بيعة', 'sale'))}
    <main>
      ${list.length ? `<ul class="rows">${list.map(r => ledgerRow('sales', r)).join('')}</ul>`
        : emptyBox('لسه مفيش مبيعات', 'أول ما تبيع حاجة اضغط الزرار الأسود اللي تحت وسجّلها في ثواني — وبتنقص من المخزون لوحدها.', 'سجّل أول بيعة', 'sale')}
    </main>
    ${tabbar('sales')}
  </div>`;
}

function viewExpenses() {
  const list = [...db.expenses].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  return `<div class="screen">
    ${topHead('المصروفات', `الشهر: ${money(expensesMonth())} ج.م`, addBtn('أضف', 'expense'))}
    <main>
      ${list.length ? `<ul class="rows">${list.map(r => ledgerRow('expenses', r)).join('')}</ul>`
        : emptyBox('لسه مفيش مصروفات', 'سجّل أي حاجة بتدفع فيها: الشحن، التصوير، الإعلانات، المواصلات، التغليف.', 'أضف أول مصروف', 'expense')}
    </main>
    ${tabbar('')}
  </div>`;
}

function viewDebts() {
  const f = (draft && draft.filter) || 'all';
  const list = [...db.debts].filter(d => f === 'all' ? true : f === 'due' ? d.status !== 'paid' : d.status === 'paid')
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  return `<div class="screen">
    ${topHead('الفلوس اللي عند الناس', 'اللي خدوا حاجة ولسه مدفعوش')}
    <main>
      <div class="total"><div><div class="tl">إجمالي اللي برة</div><div class="tn">${money(debtsDueTotal())} ج.م</div><div class="tl2">آخر متابعة لكل حد مسجلة تحت</div></div><div class="tc">${debtsDue().length ? 'عند ' + cnt(debtsDue().length, C_PEOPLE) : 'مفيش حد'}</div></div>
      <div class="filters" style="margin-top:14px">
        <div class="f ${f === 'all' ? 'on' : ''}" data-filter="all">الكل</div>
        <div class="f ${f === 'due' ? 'on' : ''}" data-filter="due">لسه</div>
        <div class="f ${f === 'paid' ? 'on' : ''}" data-filter="paid">اتحصل</div>
      </div>
      ${db.debts.length ? `<ul class="rows" style="gap:9px">${list.map(d => `<li class="prow" data-toggle-debt="${d.id}">
          <div class="av">${esc((d.name || '؟').trim().charAt(0))}</div>
          <div><div class="pn">${esc(d.name)}</div><div class="pd">آخر متابعة ${esc(fmtDate(d.lastFollow || d.date))}</div></div>
          <div class="pa"><b>${money(d.amount)}</b><span class="badge ${d.status === 'paid' ? 'ok' : 'due'}">${d.status === 'paid' ? 'اتحصل' : 'لسه'}</span></div>
        </li>`).join('')}</ul>
        ${list.length ? '' : `<div class="empty"><b>مفيش حد في القايمة دي</b><p>غيّر الفلتر فوق تشوف الباقي.</p></div>`}`
        : emptyBox('مفيش حد عليه فلوس', 'لما حد ياخد حاجة ويقول هيدفع بعدين، سجّله هنا بالمبلغ وتاريخ آخر متابعة.', 'أضف حد عليه فلوس', 'debt')}
      ${db.debts.length ? `<button class="addbtn" style="margin-top:12px;width:100%;background:transparent;cursor:pointer" data-go="debt">+ أضف حد عليه فلوس</button>` : ''}
    </main>
    ${tabbar('debts')}
  </div>`;
}

/* ---------- forms ---------- */
function formHead(title, sub) {
  return `<div class="head">
    <div><div class="head-title">${esc(title)}</div><div class="head-sub">${sub || ''}</div></div>
    <button class="hbtn" data-back="1">رجوع</button>
  </div>`;
}
function chipField(label, field, values, d, placeholder) {
  const custom = !!(d.custom && d.custom[field]);
  if (!values.length) {
    return `<div class="field"><span class="flabel">${label}</span><input class="inp" placeholder="${esc(placeholder)}" value="${esc(d[field] || '')}" oninput="draft.${field}=this.value"></div>`;
  }
  if (custom) {
    return `<div class="field"><span class="flabel">${label}</span><input class="inp" placeholder="${esc(placeholder)}" value="${esc(d[field] || '')}" oninput="draft.${field}=this.value"><button type="button" class="linkbtn" data-custom="${field}">رجوع للقايمة</button></div>`;
  }
  return `<div class="field"><span class="flabel">${label}</span><div class="opts">${values.map(v => `<div class="opt small ${d[field] === v ? 'on' : ''}" data-pick="${field}" data-value="${esc(v)}">${esc(v)}</div>`).join('')}<div class="opt small plus" data-custom="${field}" title="${esc(placeholder)}">+</div></div></div>`;
}
const chips = (field, values, current) => `<div class="opts">${values.map(v => `<div class="opt small ${current === v ? 'on' : ''}" data-pick="${field}" data-value="${esc(v)}">${esc(v)}</div>`).join('')}</div>`;

function salePriceFor(d) {
  const row = db.stock.find(r => r.name === d.name && (r.color || '') === (d.color || '') && (r.size || '') === (d.size || ''))
    || db.stock.find(r => r.name === d.name);
  return row ? num(row.price) : 0;
}

function viewSale() {
  const d = draft;
  const names = uniq(db.stock.map(r => r.name));
  const colors = uniq(db.stock.filter(r => !d.name || r.name === d.name).map(r => r.color));
  const sizes = uniq(db.stock.filter(r => (!d.name || r.name === d.name) && (!d.color || r.color === d.color)).map(r => r.size));
  const total = num(d.qty) * num(d.price);
  const stockRow = db.stock.find(r => r.name === d.name && (r.color || '') === (d.color || '') && (r.size || '') === (d.size || ''));
  const stockNote = stockRow ? `في المخزون: ${money(stockRow.qty)} قطعة` : (db.stock.length ? 'مفيش قطعة مطابقة في المخزون' : 'المخزون فاضي لسه');
  return `<div class="screen">
    ${formHead('بيعة جديدة', 'البيعة بتنقص من المخزون لوحدها')}
    <main class="tight">
      <div class="form">
        ${chipField('القطعة', 'name', names, d, 'اسم قطعة تانية')}
        ${chipField('اللون', 'color', colors, d, 'لون تاني')}
        ${chipField('المقاس', 'size', sizes, d, 'مقاس تاني')}
        <div class="field"><span class="flabel">الكمية</span>
          <div class="stepper"><button type="button" onclick="bump(-1)">−</button><b>${money(d.qty)}</b><button type="button" onclick="bump(1)">+</button></div>
          <div class="hint" style="text-align:right;margin-top:5px">${esc(stockNote)}</div>
        </div>
        <div class="field"><span class="flabel">السعر (للقطعة)</span>
          <input class="inp money" type="number" inputmode="decimal" placeholder="0" value="${d.price || ''}" oninput="draft.price=this.value;syncTotal()">
        </div>
        <div class="field"><span class="flabel">العميل</span>
          <input class="inp" placeholder="اسم العميل أو رقمه (اختياري)" value="${esc(d.customer)}" oninput="draft.customer=this.value">
        </div>
        <div class="field"><span class="flabel">طريقة الدفع</span>
          <div class="opts">
            <div class="opt ${d.payment === 'cod' ? 'on' : ''}" data-pick="payment" data-value="cod">كاش عند الاستلام</div>
            <div class="opt ${d.payment === 'collected' ? 'on' : ''}" data-pick="payment" data-value="collected">محصّل</div>
          </div>
        </div>
        <button class="cta split" onclick="saveSale()"><span>سجّل البيعة</span><b><span id="saleTotal">${money(total)}</span> ج.م</b></button>
      </div>
    </main>
  </div>`;
}

function viewPurchase() {
  const d = draft;
  const names = uniq(db.stock.map(r => r.name));
  return `<div class="screen">
    ${formHead('مشترى جديد', 'اللي بتشتريه من المورد')}
    <main class="tight">
      <div class="form">
        <div class="field"><span class="flabel">التاريخ</span><input class="inp" type="date" value="${d.date}" oninput="draft.date=this.value"></div>
        ${chipField('القطعة', 'item', names, d, 'اسم القطعة')}
        <div class="field"><span class="flabel">الكمية</span><div class="stepper"><button type="button" onclick="bump(-1)">−</button><b>${money(d.qty)}</b><button type="button" onclick="bump(1)">+</button></div></div>
        <div class="field"><span class="flabel">التكلفة (إجمالي السطر)</span><input class="inp money" type="number" inputmode="decimal" placeholder="0" value="${d.cost || ''}" oninput="draft.cost=this.value"></div>
        <div class="field"><span class="flabel">المورد</span><input class="inp" placeholder="اسم المورد (اختياري)" value="${esc(d.supplier)}" oninput="draft.supplier=this.value"></div>
        <div class="field"><span class="flabel">اتدفع ولا آجل</span>
          <div class="opts"><div class="opt ${d.paid === 'paid' ? 'on' : ''}" data-pick="paid" data-value="paid">اتدفع</div><div class="opt ${d.paid === 'credit' ? 'on' : ''}" data-pick="paid" data-value="credit">آجل</div></div>
        </div>
        <button class="cta" onclick="savePurchase()">سجّل المشترى</button>
        <div class="hint">المشتريات سجل للحساب بس — زوّد الكمية من شاشة المخزون لما البضاعة توصل.</div>
      </div>
    </main>
  </div>`;
}

function viewExpense() {
  const d = draft;
  const types = ['شحن', 'تصوير', 'إعلانات', 'تغليف', 'مواصلات', 'أخرى'];
  return `<div class="screen">
    ${formHead('مصروف جديد', 'أي حاجة بتدفع فيها')}
    <main class="tight">
      <div class="form">
        <div class="field"><span class="flabel">التاريخ</span><input class="inp" type="date" value="${d.date}" oninput="draft.date=this.value"></div>
        ${chipField('النوع', 'type', types, d, 'نوع تاني')}
        <div class="field"><span class="flabel">المبلغ</span><input class="inp money" type="number" inputmode="decimal" placeholder="0" value="${d.amount || ''}" oninput="draft.amount=this.value"></div>
        <div class="field"><span class="flabel">ملاحظات</span><input class="inp" placeholder="ملاحظة (اختياري)" value="${esc(d.note)}" oninput="draft.note=this.value"></div>
        <button class="cta" onclick="saveExpense()">سجّل المصروف</button>
      </div>
    </main>
  </div>`;
}

function viewDebt() {
  const d = draft;
  return `<div class="screen">
    ${formHead('حد عليه فلوس', 'اللي خد حاجة ولسه مدفعش')}
    <main class="tight">
      <div class="form">
        <div class="field"><span class="flabel">الاسم</span><input class="inp" placeholder="اسم الشخص" value="${esc(d.name)}" oninput="draft.name=this.value"></div>
        <div class="field"><span class="flabel">المبلغ</span><input class="inp money" type="number" inputmode="decimal" placeholder="0" value="${d.amount || ''}" oninput="draft.amount=this.value"></div>
        <div class="field"><span class="flabel">تاريخ الاستحقاق</span><input class="inp" type="date" value="${d.date}" oninput="draft.date=this.value"></div>
        <div class="field"><span class="flabel">آخر متابعة</span><input class="inp" type="date" value="${d.lastFollow}" oninput="draft.lastFollow=this.value"></div>
        <div class="field"><span class="flabel">الحالة</span>
          <div class="opts"><div class="opt ${d.status !== 'paid' ? 'on' : ''}" data-pick="status" data-value="due">لسه</div><div class="opt ${d.status === 'paid' ? 'on' : ''}" data-pick="status" data-value="paid">اتحصل</div></div>
        </div>
        <button class="cta" onclick="saveDebt()">احفظ</button>
      </div>
    </main>
  </div>`;
}

function viewStockItem() {
  const d = draft;
  const editing = !!d.id;
  return `<div class="screen">
    ${formHead(editing ? 'تعديل قطعة' : 'قطعة جديدة', 'المخزون')}
    <main class="tight">
      <div class="form">
        <div class="field"><span class="flabel">القطعة</span><input class="inp" placeholder="هودي / بنطلون" value="${esc(d.name)}" oninput="draft.name=this.value"></div>
        ${chipField('اللون', 'color', ['شانيه', 'بني', 'أسود'], d, 'لون تاني')}
        ${chipField('المقاس', 'size', ['S', 'M', 'L', 'XL', 'XXL'], d, 'مقاس تاني')}
        <div class="field"><span class="flabel">الكمية</span><div class="stepper"><button type="button" onclick="bump(-1)">−</button><b>${money(d.qty)}</b><button type="button" onclick="bump(1)">+</button></div></div>
        <div class="field"><span class="flabel">سعر التكلفة (للقطعة)</span><input class="inp money" type="number" inputmode="decimal" placeholder="0" value="${d.cost || ''}" oninput="draft.cost=this.value"></div>
        <div class="field"><span class="flabel">سعر البيع (للقطعة)</span><input class="inp money" type="number" inputmode="decimal" placeholder="0" value="${d.price || ''}" oninput="draft.price=this.value"></div>
        <button class="cta" onclick="saveStockItem()">${editing ? 'احفظ التعديل' : 'ضيف للمخزون'}</button>
        ${editing ? `<button class="delbtn" onclick="delStock('${d.id}')">امسح القطعة</button>` : ''}
      </div>
    </main>
  </div>`;
}

function viewSync() {
  const connected = !!sync.url;
  const rows = db.stock.length + db.purchases.length + db.sales.length + db.expenses.length + db.debts.length;
  return `<div class="screen">
    ${formHead('المزامنة', connected ? 'مربوط بجوجل شيت' : 'مش مربوط')}
    <main>
      <div class="total"><div><div class="tl">حالة المزامنة</div><div class="tn" id="syncState">${connected ? (sync.err ? 'المزامنة واقفة' : syncAgo()) : 'مش متزامن'}</div><div class="tl2">${money(rows)} سجل على التليفون ده</div></div></div>
      <div class="form" style="margin-top:14px">
        ${connected ? `
          <button class="cta" onclick="syncNow('manual')">زامن دلوقتي</button>
          <div class="empty" style="margin-top:6px"><b>إزاي بيشتغل</b><p>البيانات بتتحفظ في جوجل شيت على حساب ورشة، وكل تليفون مربوط بنفس الرابط بيشوف نفس البيانات. أي تعديل من أي تليفون بيوصل للتاني لوحده.</p></div>
          <button class="addbtn" style="background:transparent;cursor:pointer" onclick="unlinkSync()">افصل التزامن من التليفون ده</button>
        ` : `
          <div class="field"><span class="flabel">رابط المزامنة</span><input id="syncUrlInput" class="inp" placeholder="الصق الرابط هنا" value=""></div>
          <button class="cta" onclick="saveSyncFromInput()">اربط التزامن</button>
          <div class="empty" style="margin-top:6px"><b>الرابط ده إيه؟</b><p>لينك بيجيبهالك من المحادثة، وهو اللي بيفتح البيانات المشتركة. الصقه هنا مرة واحدة على كل تليفون، وبعدها كل حاجة بتتزامن لوحدها.</p></div>
        `}
      </div>
    </main>
    ${tabbar('')}
  </div>`;
}

function saveSyncFromInput() {
  const el = document.getElementById('syncUrlInput');
  const v = el ? String(el.value || '').trim() : '';
  if (!/^https:\/\/script\.google\.com\/macros\/s\/[^/]+\/exec/.test(v)) { toast('الرابط مش صح'); return; }
  setSyncUrl(v);
  render();
  toast('بنجرب الرابط…');
  syncNow('connect').then(() => { toast(sync.err ? 'الرابط مش شغال — اتأكد إنه كامل' : 'المزامنة شغالة'); });
}

function unlinkSync() {
  if (!confirm('تفصل التزامن من التليفون ده؟ البيانات اللي على التليفون هتفضل موجودة.')) return;
  setSyncUrl('');
  render();
  toast('اتفصل');
}

function viewBackup() {
  const rows = db.stock.length + db.purchases.length + db.sales.length + db.expenses.length + db.debts.length;
  return `<div class="screen">
    ${formHead('نسخة احتياطية', 'بياناتك على تليفونك')}
    <main>
      <div class="total"><div><div class="tl">إجمالي السجلات</div><div class="tn">${money(rows)}</div><div class="tl2">مخزون ${money(db.stock.length)} · مبيعات ${money(db.sales.length)} · مشتريات ${money(db.purchases.length)} · مصروفات ${money(db.expenses.length)} · فلوس ${money(db.debts.length)}</div></div></div>
      <div class="form" style="margin-top:14px">
        <button class="cta" onclick="exportBackup()">نزّل نسخة على الموبايل</button>
        <label class="addbtn" style="cursor:pointer;text-align:center;display:grid">استورد نسخة من ملف<input type="file" accept="application/json,.json" style="display:none" onchange="importBackup(this)"></label>
        <div class="empty" style="margin-top:6px"><b>البيانات محفوظة فين؟</b><p>${sync.url ? 'البيانات محفوظة على التليفون ده، ومتزامنة كمان مع جوجل شيت على حساب ورشة — فالتليفون التاني بيشوف نفس الحاجات. لو مسحت بيانات كروم، ارجع اربط المزامنة وهتنزل تاني.' : 'البيانات متخزنة في المتصفح على التليفون ده بس. اربط المزامنة من شاشة «المزامنة» عشان تبقى مشتركة بين التليفونات، ونزّل نسخة كل فترة كحماية زيادة.'}</p></div>
      </div>
    </main>
  </div>`;
}

/* ---------- actions ---------- */
function freshDraft(name, params) {
  switch (name) {
    case 'sale': return { name: '', color: '', size: '', qty: 1, price: '', customer: '', payment: 'cod', date: todayISO(), custom: {} };
    case 'purchase': return { date: todayISO(), item: '', qty: 1, cost: '', supplier: '', paid: 'paid', custom: {} };
    case 'expense': return { date: todayISO(), type: '', amount: '', note: '', custom: {} };
    case 'debt': return { name: '', amount: '', date: todayISO(), lastFollow: todayISO(), status: 'due' };
    case 'stockItem': {
      const row = params && params.id ? db.stock.find(r => r.id === params.id) : null;
      return row ? Object.assign({ custom: {} }, row) : { name: '', color: '', size: '', qty: 1, cost: '', price: '', custom: {} };
    }
    case 'stock': return { q: '' };
    case 'sync': return {};
    case 'debts': return { filter: 'all' };
    default: return {};
  }
}

function go(name, params) {
  route = { name: name, params: params || null };
  draft = freshDraft(name, params);
  render();
  const m = document.querySelector('main');
  if (m) m.scrollTop = 0;
}

function render() {
  const views = {
    home: viewHome, stock: viewStock, purchases: viewPurchases, sales: viewSales,
    expenses: viewExpenses, debts: viewDebts, sale: viewSale, purchase: viewPurchase,
    expense: viewExpense, debt: viewDebt, stockItem: viewStockItem, backup: viewBackup, sync: viewSync
  };
  app.innerHTML = (views[route.name] || viewHome)();
  const s = document.getElementById('stockSearch');
  if (s) s.addEventListener('input', e => filterStock(e.target.value));
}

function filterStock(q) {
  draft.q = q;
  const needle = String(q || '').trim();
  document.querySelectorAll('.grp').forEach(grp => {
    let shown = 0;
    grp.querySelectorAll('.sizeblock').forEach(block => {
      let blockShown = 0;
      block.querySelectorAll('.row[data-edit-stock]').forEach(row => {
        const ok = !needle || String(row.dataset.s || '').includes(needle);
        row.style.display = ok ? '' : 'none';
        if (ok) blockShown++;
      });
      block.style.display = blockShown ? '' : 'none';
      shown += blockShown;
    });
    grp.style.display = shown ? '' : 'none';
  });
}

function bump(delta) {
  draft.qty = Math.max(1, num(draft.qty) + delta);
  render();
}

function pick(field, value) {
  draft[field] = value;
  if (route.name === 'sale' && ['name', 'color', 'size'].includes(field)) {
    const p = salePriceFor(draft);
    if (p) draft.price = p;
  }
  render();
}

function syncTotal() {
  const el = document.getElementById('saleTotal');
  if (el) el.textContent = money(num(draft.qty) * num(draft.price));
}

function saveSale() {
  const d = draft;
  if (!String(d.name || '').trim()) { toast('اكتب اسم القطعة الأول'); return; }
  const qty = Math.max(1, num(d.qty));
  const price = num(d.price);
  if (price <= 0) { toast('اكتب سعر البيعة'); return; }
  const item = [d.name, d.color, d.size].filter(Boolean).join(' ');
  db.sales.unshift({
    id: uid(), date: d.date || todayISO(), item: item, name: String(d.name).trim(),
    color: String(d.color || '').trim(), size: String(d.size || '').trim(),
    qty: qty, price: price, customer: String(d.customer || '').trim(),
    payment: d.payment === 'collected' ? 'collected' : 'cod', createdAt: Date.now()
  });
  const row = db.stock.find(r => r.name === String(d.name).trim() && String(r.color || '') === String(d.color || '').trim() && String(r.size || '') === String(d.size || '').trim());
  if (row) { row.qty = Math.max(0, num(row.qty) - qty); row.u = Date.now(); }
  persist();
  toast(row ? 'البيعة اتسجلت ونقصت من المخزون' : 'البيعة اتسجلت (مفيش قطعة مطابقة في المخزون)');
  go('sales');
}

function savePurchase() {
  const d = draft;
  if (!String(d.item || '').trim()) { toast('اكتب اسم القطعة'); return; }
  const cost = num(d.cost);
  if (cost <= 0) { toast('اكتب التكلفة'); return; }
  db.purchases.unshift({ id: uid(), date: d.date || todayISO(), item: String(d.item).trim(), qty: Math.max(1, num(d.qty)), cost: cost, supplier: String(d.supplier || '').trim(), paid: d.paid === 'credit' ? 'credit' : 'paid', createdAt: Date.now() });
  persist(); toast('المشترى اتسجل'); go('purchases');
}

function saveExpense() {
  const d = draft;
  if (!String(d.type || '').trim()) { toast('اكتب نوع المصروف'); return; }
  const amount = num(d.amount);
  if (amount <= 0) { toast('اكتب المبلغ'); return; }
  db.expenses.unshift({ id: uid(), date: d.date || todayISO(), type: String(d.type).trim(), amount: amount, note: String(d.note || '').trim(), createdAt: Date.now() });
  persist(); toast('المصروف اتسجل'); go('expenses');
}

function saveDebt() {
  const d = draft;
  if (!String(d.name || '').trim()) { toast('اكتب الاسم'); return; }
  const amount = num(d.amount);
  if (amount <= 0) { toast('اكتب المبلغ'); return; }
  db.debts.unshift({ id: uid(), name: String(d.name).trim(), amount: amount, date: d.date || todayISO(), lastFollow: d.lastFollow || todayISO(), status: d.status === 'paid' ? 'paid' : 'due', createdAt: Date.now() });
  persist(); toast('اتسجل'); go('debts');
}

function saveStockItem() {
  const d = draft;
  if (!String(d.name || '').trim()) { toast('اكتب اسم القطعة'); return; }
  const row = {
    name: String(d.name).trim(), color: String(d.color || '').trim(), size: String(d.size || '').trim(),
    qty: Math.max(0, num(d.qty)), cost: num(d.cost), price: num(d.price)
  };
  if (d.id) {
    const i = db.stock.findIndex(r => r.id === d.id);
    if (i > -1) db.stock[i] = Object.assign({}, db.stock[i], row, { u: Date.now() });
  } else {
    const same = db.stock.find(r => r.name === row.name && r.color === row.color && r.size === row.size);
    if (same) { same.qty = num(same.qty) + row.qty; same.cost = row.cost || same.cost; same.price = row.price || same.price; same.u = Date.now(); }
    else db.stock.push(Object.assign({ id: uid(), createdAt: Date.now(), u: Date.now() }, row));
  }
  persist(); toast(d.id ? 'التعديل اتحفظ' : 'القطعة اتضافت'); go('stock');
}

function delStock(id) {
  if (!confirm('تمسح القطعة دي من المخزون؟')) return;
  bury('stock', id);
  db.stock = db.stock.filter(r => r.id !== id);
  persist(); toast('اتمسحت'); go('stock');
}

function delRecord(kind, id) {
  if (!confirm('تمسح السجل ده؟')) return;
  bury(kind, id);
  db[kind] = db[kind].filter(r => r.id !== id);
  persist(); toast('اتمسح'); render();
}

function toggleDebt(id) {
  const d = db.debts.find(x => x.id === id);
  if (!d) return;
  d.status = d.status === 'paid' ? 'due' : 'paid';
  d.u = Date.now();
  if (d.status === 'paid') d.lastFollow = todayISO();
  persist();
  toast(d.status === 'paid' ? 'اتعلّم إنه اتحصل' : 'رجعناه لسه');
  render();
}

function exportBackup() {
  const payload = { app: 'sawa-admin', version: 1, exportedAt: new Date().toISOString(), data: db };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'sawa-backup-' + todayISO() + '.json';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  toast('النسخة اتنزلت في التنزيلات');
}

function importBackup(input) {
  const file = input.files && input.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(String(reader.result));
      const data = parsed && parsed.data ? parsed.data : parsed;
      if (!data || typeof data !== 'object' || !['stock', 'sales'].some(k => Array.isArray(data[k]))) throw new Error('bad');
      if (!confirm('هيتم استبدال البيانات الحالية باللي في الملف. تكمل؟')) { input.value = ''; return; }
      ['stock', 'purchases', 'sales', 'expenses', 'debts'].forEach(k => { db[k] = Array.isArray(data[k]) ? data[k] : []; });
      persist(); toast('البيانات اتحمّلت'); go('home');
    } catch (e) {
      toast('الملف مش مفهوم — اتأكد إنه نسخة من الأب');
    }
    input.value = '';
  };
  reader.readAsText(file);
}

/* ---------- wiring ---------- */
document.addEventListener('click', ev => {
  const t = ev.target.closest('[data-go],[data-back],[data-pick],[data-del],[data-filter],[data-edit-stock],[data-toggle-debt],[data-dismiss-tip]');
  if (!t) return;
  if (t.dataset.go) { go(t.dataset.go); return; }
  if (t.dataset.back) { go('home'); return; }
  if (t.dataset.pick) { pick(t.dataset.pick, t.dataset.value); return; }
  if (t.dataset.custom) {
    draft.custom = draft.custom || {};
    draft.custom[t.dataset.custom] = !draft.custom[t.dataset.custom];
    render(); return;
  }
  if (t.dataset.filter) { draft.filter = t.dataset.filter; render(); return; }
  if (t.dataset.editStock) { go('stockItem', { id: t.dataset.editStock }); return; }
  if (t.dataset.toggleDebt) { toggleDebt(t.dataset.toggleDebt); return; }
  if (t.dataset.dismissTip) {
    try { localStorage.setItem('sawa.tip.dismissed', '1'); } catch (e) {}
    t.parentElement.remove(); return;
  }
  if (t.dataset.del) {
    const parts = t.dataset.del.split(':');
    delRecord(parts[0], parts[1]);
  }
});

/* ---------- boot ---------- */
load();
(function () {
  const h = location.hash || '';
  const i = h.indexOf('sync=');
  if (i > -1) {
    const raw = h.slice(i + 5).split('&')[0];
    let u = raw;
    try { u = decodeURIComponent(raw); } catch (e) {}
    if (u) setSyncUrl(u);
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
  }
})();
if (localStorage.getItem('sawa.tip.dismissed') === '1') {
  const oldView = viewHome;
  viewHome = function () { return oldView().replace(/<div class="tip"[\s\S]*?<\/div>\s*<\/div>/, ''); };
}
go('home');
if (sync.url) {
  syncNow('boot');
  setInterval(() => { if (!document.hidden && sync.url) syncNow('tick'); }, 300000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && sync.url) syncNow('visible'); });
  window.addEventListener('online', () => { if (sync.url) syncNow('online'); });
}

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
                                            }
