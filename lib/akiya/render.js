// 調査結果（JSON）→ レポート HTML / Markdown。
// 文字は大きめ・ゆったり。合い具合や費用は、目盛りと帯でひと目で分かるようにする。
'use strict';

function arr(a) { return Array.isArray(a) ? a.filter((x) => x != null && x !== '') : []; }
/** AI の文から、Markdown の記号・電話番号・道具の案内を取りのぞく */
function tidy(s) {
  return String(s == null ? '' : s)
    .replace(/\*\*|__|`/g, '')
    .replace(/^\s{0,3}#{1,6}\s*/gm, '')
    .replace(/[（(]?\s*(?:TEL|Tel|tel|電話|\u260E|\u2121)?[:：]?\s*0\d{1,4}[-‐－ー(（]\d{1,4}[-‐－ー)）]\d{3,4}\s*[）)]?/g, '（電話番号は出典のページで）')
    .replace(/[^。\n]*「起動して」[^。\n]*。?/g, '')
    .trim();
}
function esc(s) {
  return tidy(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function attr(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
/** 所在地は町名・地区名まで（番地・号は出さない） */
function place(s) {
  return tidy(s).replace(/[0-9０-９]+\s*(?:番地?|丁目|号|[-‐－ーの])[0-9０-９\s番地号丁目\-‐－ーの]*$/u, '').replace(/[0-9０-９]+$/u, '').trim();
}
function isUrl(u) { return /^https?:\/\//i.test(String(u || '')); }
function host(u) { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return '出典のページ'; } }
function dateJa(d) { return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`; }

const ICON = {
  house: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>',
  bulb: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z"/>',
  yen: '<path d="M6 4l6 8 6-8M12 12v8M7 12h10M7 16h10"/>',
  check: '<path d="M20 6L9 17l-5-5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  open: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"/>',
  alert: '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.5"/>',
  flag: '<path d="M5 21V4h12l-2 4 2 4H5"/>',
  hand: '<path d="M12 21s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 11c0 5.500-7 10-7 10z"/>',
  list: '<path d="M4 6h16M4 12h16M4 18h10"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.300-4.300"/>',
  down: '<path d="M6 9l6 6 6-6"/>',
  map: '<path d="M12 21s-6-5.500-6-10a6 6 0 0 1 12 0c0 4.500-6 10-6 10z"/><circle cx="12" cy="11" r="2"/>',
};
function ic(name, cls) { return `<svg class="ic ${cls || ''}" viewBox="0 0 24 24" aria-hidden="true">${ICON[name] || ''}</svg>`; }

const CSS = `
:root { --ink:#2b2a33; --paper:#f7f6f1; --card:#fff; --moss:#3f5f46; --moss-deep:#2c4331; --moss-pale:#e7f0e9; --clay:#b0663b; --clay-deep:#8a4c29; --clay-pale:#f8eadf; --line:#dcdfd8; --muted:#666357; --gold:#b8963e; --gold-pale:#f5edd6; }
html { font-size: 17px; }
* { box-sizing: border-box; }
body { margin:0; background:var(--paper); color:var(--ink); font-family:"Hiragino Sans","Hiragino Kaku Gothic ProN","Yu Gothic","BIZ UDPGothic","Noto Sans JP",sans-serif; line-height:1.9; letter-spacing:0.04em; overflow-wrap:anywhere; text-wrap:pretty; line-break:strict; }
.wrap { max-width: 760px; margin: 0 auto; padding: 1.4rem 1rem 3rem; }
.ic { width:1.25em; height:1.25em; fill:none; stroke:currentColor; stroke-width:2; stroke-linecap:round; stroke-linejoin:round; vertical-align:-0.22em; flex:none; }
h1 { font-size: 1.55rem; letter-spacing: 0.06em; color: var(--moss-deep); margin: 0.5rem 0 0.3rem; line-height: 1.5; }
h2 { display:flex; align-items:center; gap:0.5rem; font-size: 1.3rem; letter-spacing: 0.06em; color: var(--moss-deep); margin: 2.6rem 0 0.9rem; line-height:1.5; }
h2 .ic { width:1.5em; height:1.5em; padding:0.2em; border-radius:6px; background:var(--moss); color:#fff; }
h2 small { font-size:0.85rem; font-weight:500; color:var(--muted); letter-spacing:0.04em; }
h3 { display:flex; align-items:center; gap:0.4rem; font-size: 1.05rem; letter-spacing: 0.05em; color: var(--moss-deep); margin: 1.3rem 0 0.4rem; }
p { margin: 0.4rem 0; }
.kindtag { display:inline-flex; align-items:center; gap:0.35rem; font-size:0.88rem; color:var(--moss-deep); background:var(--moss-pale); padding:0.05rem 0.6rem; border-radius:4px; }
.meta { color: var(--muted); font-size: 0.9rem; }
/* 調べた時点の情報であることの注意（押せない・平らな面） */
.asof { display:flex; gap:0.6rem; align-items:flex-start; background:var(--gold-pale); color:#5b4a1a; padding:0.7rem 0.9rem; border-radius:6px; margin:0.9rem 0 1.1rem; font-size:0.95rem; line-height:1.75; }
.asof .ic { margin-top:0.25em; }
.summary { background: var(--card); border-left: 6px solid var(--moss); padding: 0.9rem 1.1rem; border-radius: 4px; }
ul, ol { padding-left: 1.4rem; margin: 0.3rem 0; }
li { margin: 0.3rem 0; }
/* 入れ物（細い線だけ・影なし） */
.card { background: var(--card); border: 1px solid var(--line); border-radius: 12px; padding: 1.1rem 1.1rem 1.2rem; margin: 1rem 0; }
.card .head { display:flex; gap:0.7rem; align-items:flex-start; }
.rank { flex:none; width:2.3rem; height:2.3rem; border-radius:6px; background:var(--moss-deep); color:#fff; font-weight:700; font-size:1.15rem; display:flex; align-items:center; justify-content:center; letter-spacing:0; }
.card .name { font-size: 1.15rem; font-weight: 700; color: var(--moss-deep); line-height:1.55; }
.tag { display:inline-block; font-size:0.82rem; padding:0 0.5em; border-radius:4px; background:var(--clay-pale); color:var(--clay-deep); letter-spacing:0.04em; white-space:nowrap; }
.tag.ok { background:var(--moss-pale); color:var(--moss-deep); }
/* 合い具合の目盛り */
.meter { display:flex; align-items:center; gap:0.5rem; margin:0.5rem 0 0.2rem; font-size:0.92rem; color:var(--muted); }
.meter .segs { display:flex; gap:4px; }
.meter i { width:1.5rem; height:0.75rem; border-radius:3px; background:#e3e5df; }
.meter i.on { background:var(--gold); }
.meter b { color:var(--ink); font-size:1.05rem; letter-spacing:0; }
/* 事実の升目 */
.facts { display:grid; grid-template-columns:1fr 1fr; gap:0.5rem; margin:0.8rem 0; }
.fact { background:var(--paper); border-radius:6px; padding:0.45rem 0.7rem; }
.fact span { display:block; font-size:0.8rem; color:var(--muted); line-height:1.5; }
.fact b { display:block; font-size:1rem; line-height:1.6; font-weight:600; }
.fact.big b { font-size:1.25rem; color:var(--clay-deep); }
.fact.wide { grid-column:1 / -1; }
.box { border-radius:6px; padding:0.7rem 0.9rem; margin:0.7rem 0; }
.box h3 { margin:0 0 0.2rem; font-size:1rem; }
.box.good { background:var(--moss-pale); }
.box.care { background:var(--clay-pale); }
.box.care h3 { color:var(--clay-deep); }
.box.plain { background:var(--paper); }
/* ひと目で分かる一覧（押すと、その空き家の所へ動く） */
.overview { display:grid; gap:0.7rem; }
.orow { display:flex; align-items:center; gap:0.7rem; text-decoration:none; color:var(--ink); background:#fff; border:2px solid var(--moss); border-radius:12px; padding:0.7rem 0.8rem; box-shadow:0 4px 0 var(--moss-deep); }
.orow:active { transform:translateY(3px); box-shadow:0 1px 0 var(--moss-deep); }
.orow .ob { flex:1; min-width:0; }
.orow .on { display:block; font-weight:700; color:var(--moss-deep); line-height:1.5; }
.orow .op { display:block; font-size:0.92rem; color:var(--muted); line-height:1.6; }
.orow .go { flex:none; display:flex; align-items:center; gap:0.1rem; font-size:0.85rem; color:var(--moss-deep); font-weight:700; white-space:nowrap; }
/* 事業の案 */
.plan { background:#fff; border:2px solid var(--gold); border-radius:12px; padding:1rem 1.1rem 1.2rem; }
.plan .for { font-size:0.92rem; color:var(--muted); }
.plan h3 { font-size:1.15rem; margin-top:1.3rem; }
.plan h3 .ic { width:1.6em; height:1.6em; padding:0.25em; border-radius:6px; background:var(--gold); color:#fff; }
.plan .what { font-size:1.08rem; line-height:1.9; }
.cost { margin:0.6rem 0; }
.crow { margin:0.75rem 0; }
.crow .cl { display:flex; justify-content:space-between; gap:0.8rem; align-items:baseline; }
.crow .cl b { font-size:1rem; }
.crow .cl span { font-size:1.05rem; font-weight:700; color:var(--clay-deep); white-space:nowrap; letter-spacing:0; }
.crow .cbar { height:0.85rem; border-radius:3px; background:#eceee8; margin:0.2rem 0; overflow:hidden; }
.crow .cbar i { display:block; height:100%; background:var(--clay); border-radius:3px; }
.crow .cb { font-size:0.86rem; color:var(--muted); line-height:1.65; }
.total { display:flex; justify-content:space-between; align-items:baseline; gap:0.8rem; border-top:2px solid var(--ink); margin-top:0.9rem; padding-top:0.5rem; }
.total b { font-size:1rem; }
.total > span { font-size:1.45rem; font-weight:800; color:var(--clay-deep); letter-spacing:0; white-space:nowrap; }
.total .kari, .kari { display:inline-block; font-size:0.8rem; letter-spacing:0.04em; background:var(--clay-pale); color:var(--clay-deep); padding:0 0.5em; border-radius:4px; font-weight:500; margin-left:0.3rem; }
.checks { list-style:none; padding:0; }
.checks li { display:flex; gap:0.55rem; align-items:flex-start; padding:0.45rem 0; border-bottom:1px solid var(--line); }
.checks li:last-child { border-bottom:none; }
.checks .ic { margin-top:0.3em; color:var(--moss); }
ol.stepsl { counter-reset:s; list-style:none; padding:0; }
ol.stepsl li { counter-increment:s; display:flex; gap:0.6rem; align-items:flex-start; padding:0.35rem 0; }
ol.stepsl li::before { content:counter(s); flex:none; width:1.7rem; height:1.7rem; border-radius:4px; background:var(--moss-pale); color:var(--moss-deep); font-weight:700; display:flex; align-items:center; justify-content:center; letter-spacing:0; margin-top:0.1rem; }
/* 押せるもの: 出典のページを開く */
a.btn { display:inline-flex; align-items:center; gap:0.4rem; margin:0.5rem 0.4rem 0 0; padding:0.5rem 0.95rem; min-height:44px; border-radius:10px; background:var(--moss); color:#fff; text-decoration:none; font-size:0.95rem; font-weight:600; box-shadow:0 4px 0 var(--moss-deep); }
a.btn:active { transform:translateY(3px); box-shadow:0 1px 0 var(--moss-deep); }
a.btn small { font-weight:400; opacity:0.85; font-size:0.8rem; letter-spacing:0; }
a { color: var(--moss-deep); }
details { margin:0.6rem 0; }
summary { cursor:pointer; display:inline-flex; align-items:center; gap:0.3rem; min-height:44px; padding:0 0.9rem; border-radius:10px; background:#fff; border:2px solid var(--moss); color:var(--moss-deep); font-weight:600; font-size:0.95rem; list-style:none; box-shadow:0 3px 0 var(--moss-deep); }
summary::-webkit-details-marker { display:none; }
details[open] summary .ic { transform:rotate(180deg); }
table { width:100%; border-collapse:collapse; font-size:0.95rem; margin: 0.7rem 0 0.2rem; }
th, td { text-align:left; vertical-align:top; padding:0.45rem 0.5rem; border-bottom:1px solid var(--line); }
th { width: 6.5em; color: var(--muted); font-weight: 500; }
.amount { font-size:1.15rem; font-weight:700; color:var(--clay-deep); line-height:1.6; }
.src { font-size: 0.88rem; color: var(--muted); }
ol.sources li { margin:0.6rem 0; }
.foot { margin-top:2.4rem; font-size:0.9rem; color:var(--muted); border-top:1px solid var(--line); padding-top:0.9rem; }
@media (max-width: 420px) { .meter i { width:1.2rem; } }
@media print { body { background: #fff; } .card, .plan { break-inside: avoid; } a.btn, .orow, summary { box-shadow:none; } }
`;

function ul(items) { const a = arr(items); return a.length ? '<ul>' + a.map((x) => `<li>${esc(x)}</li>`).join('') + '</ul>' : ''; }
function rows(pairs) {
  const r = pairs.filter(([, v]) => v != null && v !== '' && !(Array.isArray(v) && !v.length));
  if (!r.length) return '';
  return '<table>' + r.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${Array.isArray(v) ? ul(v) : esc(v)}</td></tr>`).join('') + '</table>';
}
/** 出典は、長い URL をそのまま並べず「出典のページを見る」のボタンにする */
function srcButtons(urls, label) {
  const u = arr(urls).filter(isUrl).slice(0, 2);
  return u.map((x, i) => `<a class="btn" href="${attr(x)}" target="_blank" rel="noopener">${ic('open')}${label || '出典のページを見る'}${u.length > 1 ? ' ' + (i + 1) : ''}<small>${esc(host(x))}</small></a>`).join('');
}
function meter(n, label) {
  n = Math.max(0, Math.min(5, parseInt(n, 10) || 0));
  if (!n) return '';
  return `<div class="meter">${label || '合い具合'}<span class="segs">${[1, 2, 3, 4, 5].map((k) => `<i class="${k <= n ? 'on' : ''}"></i>`).join('')}</span><b>${n}</b>/5</div>`;
}
function fact(label, v, cls) { v = tidy(v); return v && !/^(不明|なし|-|ー)$/.test(v) ? `<div class="fact ${cls || ''}"><span>${label}</span><b>${esc(v)}</b></div>` : ''; }
function where(p) { const m = tidy(p.municipality), a = place(p.address); return !a ? m : a.includes(m) ? a : `${m} ${a}`; }

function propertyCard(p, n) {
  let h = `<div class="card" id="p${n}"><div class="head">${n ? `<span class="rank">${n}</span>` : ''}<div><div class="name">${esc(p.name || place(p.address) || '空き家')}</div>` +
    `<span class="tag ${p.status === '掲載中' ? 'ok' : ''}">${esc(p.status || '要確認')}</span></div></div>`;
  h += meter(p.fitScore);
  h += '<div class="facts">' + fact('ねだん', p.price, 'big') + fact('買う・借りる', p.deal) + fact('建てた年', p.builtYear) + fact('間取り', p.layout) + fact('広さ', p.floorArea, 'wide') + fact('場所', where(p), 'wide') + '</div>';
  if (p.whyFit) h += `<div class="box good"><h3>${ic('check')}合う理由</h3><p>${esc(p.whyFit)}</p></div>`;
  if (arr(p.concerns).length) h += `<div class="box care"><h3>${ic('alert')}気になる点</h3>${ul(p.concerns)}</div>`;
  if (p.costOutline) h += `<div class="box plain"><h3>${ic('yen')}かかりそうなお金<span class="kari">仮の試算</span></h3><p>${esc(p.costOutline)}</p></div>`;
  if (p.renovation) h += `<div class="box plain"><h3>${ic('house')}直すところ</h3><p>${esc(p.renovation)}</p></div>`;
  if (arr(p.permits).length) h += `<div class="box plain"><h3>${ic('flag')}窓口で確かめること</h3>${ul(p.permits)}</div>`;
  const more = rows([['造り', p.structure], ['いまの様子', p.condition], ['行き方', p.access], ['特徴', arr(p.features)], ['載った日', p.listedAt], ['情報のもと', p.bank], ['確かめた日', p.checkedAt]]);
  if (more) h += `<details><summary>${ic('down')}くわしい情報</summary>${more}</details>`;
  h += `<div>${srcButtons(p.sourceUrls)}</div>`;
  return h + '</div>';
}

function costBlock(items, note) {
  const list = arr(items).filter((x) => x && typeof x === 'object' && (x.label || x.range));
  if (!list.length) return '';
  const nums = list.map((x) => Number(x.man)).map((v) => (Number.isFinite(v) && v > 0 ? v : 0));
  const max = Math.max(1, ...nums), sum = nums.reduce((a, b) => a + b, 0);
  let h = '<div class="cost">' + list.map((x, i) => `<div class="crow"><div class="cl"><b>${esc(x.label)}</b><span>${esc(x.range || (nums[i] ? nums[i] + '万円' : ''))}</span></div>` +
    (nums[i] ? `<div class="cbar"><i style="width:${Math.max(4, Math.round(nums[i] / max * 100))}%"></i></div>` : '') +
    (x.basis ? `<div class="cb">${esc(x.basis)}</div>` : '') + '</div>').join('');
  const partial = nums.some((v) => !v);
  if (sum) h += `<div class="total"><b>${partial ? '分かる分だけで' : '合わせて'}<span class="kari">仮の試算</span></b><span>約 ${Math.round(sum).toLocaleString('ja-JP')}万円${partial ? '＋' : ''}</span></div>`;
  if (note) h += `<p class="src">${esc(note)}</p>`;
  return h + '</div>';
}

function planBlock(pl) {
  if (!pl || typeof pl !== 'object' || !(pl.what || arr(pl.costItems).length || arr(pl.checks).length)) return '';
  let h = `<h2>${ic('bulb')}この空き家ではじめるなら</h2><div class="plan">`;
  if (pl.propertyName) h += `<div class="for">${ic('house')} ${esc(pl.propertyName)}</div>`;
  if (pl.what) h += `<h3>${ic('bulb')}何をする</h3><p class="what">${esc(pl.what)}</p>`;
  const cost = costBlock(pl.costItems, pl.costNote);
  if (cost) h += `<h3>${ic('yen')}いくらかかりそう</h3>${cost}`;
  if (pl.monthly) h += `<div class="box plain"><h3>月々の見こみ<span class="kari">仮の試算</span></h3><p>${esc(pl.monthly)}</p></div>`;
  if (arr(pl.checks).length) h += `<h3>${ic('flag')}確かめること</h3><ul class="checks">${arr(pl.checks).map((x) => `<li>${ic('check')}<span>${esc(x)}</span></li>`).join('')}</ul>`;
  if (arr(pl.steps).length) h += `<h3>${ic('list')}最初にやること</h3><ol class="stepsl">${arr(pl.steps).map((x) => `<li><span>${esc(x)}</span></li>`).join('')}</ol>`;
  return h + '</div>';
}

function subsidyCard(s) {
  return `<div class="card"><div class="name">${esc(s.name)}</div>${s.provider ? `<span class="tag ok">${esc(s.provider)}</span>` : ''}` +
    (s.amount ? `<p class="amount">${esc(s.amount)}</p>` : '') +
    rows([['おもな条件', s.conditions], ['受付の時期', s.deadline], ['確かめた日', s.checkedAt]]) + `<div>${srcButtons(s.sourceUrls, '制度のページを見る')}</div></div>`;
}

function ideaCard(i, n) {
  let h = `<div class="card" id="p${n}"><div class="head"><span class="rank">${n}</span><div><div class="name">${esc(i.name)}</div></div></div>`;
  h += meter(i.score, '見こみ');
  if (i.concept) h += `<h3>${ic('bulb')}何をする</h3><p>${esc(i.concept)}</p>`;
  if (i.whyHere) h += `<div class="box good"><h3>${ic('map')}ここだから成り立つ理由</h3><p>${esc(i.whyHere)}</p></div>`;
  const cost = costBlock(i.costItems, '');
  if (cost || i.initialCost) h += `<h3>${ic('yen')}いくらかかりそう</h3>${cost}${i.initialCost ? `<p class="src">${esc(i.initialCost)}</p>` : ''}`;
  if (i.monthlyOutline) h += `<div class="box plain"><h3>月々の見こみ<span class="kari">仮の試算</span></h3><p>${esc(i.monthlyOutline)}</p></div>`;
  if (arr(i.permits).length) h += `<h3>${ic('flag')}確かめること</h3><ul class="checks">${arr(i.permits).map((x) => `<li>${ic('check')}<span>${esc(x)}</span></li>`).join('')}</ul>`;
  if (arr(i.risks).length) h += `<div class="box care"><h3>${ic('alert')}気をつけること</h3>${ul(i.risks)}</div>`;
  if (arr(i.first90Days).length) h += `<h3>${ic('list')}最初の 90 日</h3><ol class="stepsl">${arr(i.first90Days).map((x) => `<li><span>${esc(x)}</span></li>`).join('')}</ol>`;
  const more = rows([['おもなお客さん', i.target], ['お金の入り方', i.revenueModel], ['直すところ', i.renovation], ['使える可能性がある制度', arr(i.subsidies)]]);
  if (more) h += `<details><summary>${ic('down')}くわしい情報</summary>${more}</details>`;
  h += `<div>${srcButtons(i.sourceUrls, 'もとにしたページ')}</div>`;
  return h + '</div>';
}

function overview(list, kind) {
  if (!list.length) return '';
  return '<div class="overview">' + list.map((p, n) => {
    const sub = kind === 'propose' ? tidy(p.target) : [tidy(p.municipality), tidy(p.price)].filter(Boolean).join('・');
    return `<a class="orow" href="#p${n + 1}"><span class="rank">${n + 1}</span><span class="ob"><span class="on">${esc(p.name || place(p.address) || '空き家')}</span><span class="op">${esc(sub)}</span>${meter(kind === 'propose' ? p.score : p.fitScore, kind === 'propose' ? '見こみ' : '合い具合')}</span><span class="go">見る${ic('down')}</span></a>`;
  }).join('') + '</div>';
}

function sourcesList(r) {
  const s = arr(r.sources).filter((x) => x && isUrl(x.url));
  if (!s.length) return '';
  return `<h2>${ic('search')}調べたページ</h2><ol class="sources">` + s.map((x) => `<li><a href="${attr(x.url)}" target="_blank" rel="noopener">${esc(x.title || host(x.url))}</a>${x.note ? `<br><span class="src">${esc(x.note)}</span>` : ''}</li>`).join('') + '</ol>';
}

const KIND_NAME = { survey: '空き家の一覧', match: '事業に合う空き家', propose: '空き家から事業の案' };

function renderHtml(project, opts) {
  opts = opts || {};
  const r = project.result || {};
  const kind = project.kind;
  const d = new Date(project.updatedAt || Date.now());
  const props = arr(r.properties), ideas = arr(r.ideas);
  let body = `<span class="kindtag">${ic(kind === 'propose' ? 'bulb' : 'house')}${KIND_NAME[kind] || esc(project.kindLabel)}</span><h1>${esc(r.title || project.title)}</h1>`;
  body += `<div class="asof">${ic('clock')}<span><b>${dateJa(d)}に調べた時点の情報です。</b>ねだんや載っているかどうか、制度は変わります。くわしくは、出典のページと窓口で確かめてください。</span></div>`;
  if (r.summary) body += `<div class="summary">${esc(r.summary)}</div>`;

  if (kind === 'survey') {
    body += `<h2>${ic('house')}空き家の候補<small>${props.length} 件</small></h2>` + (overview(props, kind) || '<p>条件に合う空き家は見つかりませんでした。条件をゆるめて、もう一度お試しください。</p>');
    body += props.map((p, n) => propertyCard(p, n + 1)).join('');
    if (r.areaOverview) body += `<h2>${ic('map')}この地域のこと</h2><p>${esc(r.areaOverview)}</p>`;
    if (r.howToApply) body += `<h2>${ic('list')}空き家バンクの使い方</h2><p>${esc(r.howToApply)}</p>`;
  }
  if (kind === 'match') {
    body += `<h2>${ic('house')}合いそうな空き家<small>${props.length} 件</small></h2>` + (overview(props, kind) || '<p>条件に合う空き家は見つかりませんでした。条件をゆるめて、もう一度お試しください。</p>');
    body += planBlock(r.plan);
    if (props.length) body += `<h2>${ic('list')}1件ずつ くわしく</h2>` + props.map((p, n) => propertyCard(p, n + 1)).join('');
    if (arr(r.requirements).length) body += `<h2>${ic('check')}この事業に要る条件</h2>${ul(r.requirements)}`;
    if (r.marketNotes) body += `<h2>${ic('map')}この地域のこと</h2><p>${esc(r.marketNotes)}</p>`;
    if (arr(r.nextActions).length) body += `<h2>${ic('list')}次にやること</h2><ol class="stepsl">${arr(r.nextActions).map((x) => `<li><span>${esc(x)}</span></li>`).join('')}</ol>`;
  }
  if (kind === 'propose') {
    body += `<h2>${ic('bulb')}事業の案<small>${ideas.length} 案</small></h2>` + overview(ideas, kind) + ideas.map((i, n) => ideaCard(i, n + 1)).join('');
    if (r.property) body += `<h2>${ic('house')}この空き家</h2>` + propertyCard(r.property, 0);
    const a = r.areaAnalysis || {};
    const area = rows([['人口', a.population], ['仕事・観光', a.industryTourism], ['行き方・まわり', a.access], ['近くの似た店', a.competition], ['地域の困りごと', arr(a.issues)]]);
    if (area) body += `<h2>${ic('map')}この地域のこと</h2>` + area;
    if (arr(r.cases).length) body += `<h2>${ic('flag')}参考になる例</h2>` + arr(r.cases).map((c) => `<div class="card"><div class="name">${esc(c.title)}</div>${rows([['場所', c.where], ['内容', c.what]])}<div>${srcButtons(c.sourceUrls)}</div></div>`).join('');
  }
  if (arr(r.subsidies).length) body += `<h2>${ic('hand')}使える可能性がある支援<small>${arr(r.subsidies).length} 件</small></h2><p class="src">使えるかどうかは、窓口で確かめてください。</p>` + arr(r.subsidies).map(subsidyCard).join('');
  if (arr(r.cautions).length) body += `<h2>${ic('alert')}気をつけること</h2>${ul(r.cautions)}`;
  if (arr(r.unverified).length) body += `<h2>${ic('search')}まだ確かめられていないこと</h2><div class="box care">${ul(r.unverified)}</div>`;
  body += sourcesList(r);
  body += `<p class="foot">この資料は、インターネットで公開されている情報を ${dateJa(d)} に調べたものです。費用や見こみの数字は仮の試算で、見積りや約束ではありません。申し込みの前に、出典のページと自治体の窓口で確かめてください。</p>`;
  if (opts.credit) body += `<div class="foot">${esc(opts.credit)}</div>`;
  return `<!DOCTYPE html><html lang="ja"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(r.title || project.title)}</title><style>${CSS}</style></head><body><div class="wrap">${body}</div></body></html>`;
}

// ---- Markdown ----
function mdRows(pairs) {
  return pairs.filter(([, v]) => v != null && v !== '' && !(Array.isArray(v) && !v.length)).map(([k, v]) => `- ${k}: ${Array.isArray(v) ? v.map(tidy).join(' / ') : tidy(v)}`).join('\n');
}
function mdCost(items) {
  return arr(items).filter((x) => x && typeof x === 'object').map((x) => `- ${tidy(x.label)}: ${tidy(x.range || (x.man ? x.man + '万円' : ''))}${x.basis ? `（${tidy(x.basis)}）` : ''}`).join('\n');
}
function mdProperty(p) {
  let m = `### ${tidy(p.name || place(p.address) || '空き家')}${p.fitScore ? `（合い具合 ${p.fitScore}/5）` : ''}\n` + mdRows([
    ['場所', where(p)], ['種類', p.type], ['買う・借りる', p.deal], ['ねだん', p.price], ['建てた年', p.builtYear], ['広さ', p.floorArea], ['間取り', p.layout],
    ['造り', p.structure], ['いまの様子', p.condition], ['行き方', p.access], ['特徴', arr(p.features)], ['状態', p.status], ['情報のもと', p.bank], ['出典', arr(p.sourceUrls)], ['確かめた日', p.checkedAt],
  ]);
  if (p.whyFit) m += `\n- 合う理由: ${tidy(p.whyFit)}`;
  if (arr(p.concerns).length) m += `\n- 気になる点: ${arr(p.concerns).map(tidy).join(' / ')}`;
  if (p.renovation) m += `\n- 直すところ: ${tidy(p.renovation)}`;
  if (arr(p.permits).length) m += `\n- 窓口で確かめること: ${arr(p.permits).map(tidy).join(' / ')}`;
  if (p.costOutline) m += `\n- かかりそうなお金（仮の試算）: ${tidy(p.costOutline)}`;
  return m + '\n';
}
function renderMarkdown(project) {
  const r = project.result || {};
  const d = new Date(project.updatedAt || Date.now());
  const out = [`# ${tidy(r.title || project.title)}`, '', `${KIND_NAME[project.kind] || project.kindLabel} / 空き家ビジネスメーカー`, '',
    `${dateJa(d)}に調べた時点の情報です。ねだんや載っているかどうか、制度は変わります。くわしくは、出典のページと窓口で確かめてください。`, ''];
  if (r.summary) out.push(tidy(r.summary), '');
  if (arr(r.properties).length) out.push(`## 空き家の候補（${arr(r.properties).length} 件）`, '', ...arr(r.properties).map(mdProperty));
  const pl = r.plan;
  if (pl && typeof pl === 'object') {
    out.push('## この空き家ではじめるなら', '');
    if (pl.propertyName) out.push(`対象: ${tidy(pl.propertyName)}`, '');
    if (pl.what) out.push('### 何をする', '', tidy(pl.what), '');
    if (arr(pl.costItems).length) out.push('### いくらかかりそう（仮の試算）', '', mdCost(pl.costItems), '');
    if (pl.costNote) out.push(tidy(pl.costNote), '');
    if (pl.monthly) out.push('### 月々の見こみ（仮の試算）', '', tidy(pl.monthly), '');
    if (arr(pl.checks).length) out.push('### 確かめること', '', ...arr(pl.checks).map((x) => `- ${tidy(x)}`), '');
    if (arr(pl.steps).length) out.push('### 最初にやること', '', ...arr(pl.steps).map((x, k) => `${k + 1}. ${tidy(x)}`), '');
  }
  arr(r.ideas).forEach((i, n) => {
    out.push(`## 案${n + 1}. ${tidy(i.name)}${i.score ? `（見こみ ${i.score}/5）` : ''}`, '', tidy(i.concept), '', `ここだから成り立つ理由: ${tidy(i.whyHere)}`, '',
      mdRows([['おもなお客さん', i.target], ['お金の入り方', i.revenueModel], ['はじめにかかるお金（仮の試算）', i.initialCost], ['月々の見こみ（仮の試算）', i.monthlyOutline], ['直すところ', i.renovation], ['確かめること', arr(i.permits)], ['使える可能性がある制度', arr(i.subsidies)], ['気をつけること', arr(i.risks)]]), '');
    if (arr(i.costItems).length) out.push('費用の内わけ（仮の試算）:', mdCost(i.costItems), '');
    if (arr(i.first90Days).length) out.push('最初の 90 日:', ...arr(i.first90Days).map((x, k) => `${k + 1}. ${tidy(x)}`), '');
    if (arr(i.sourceUrls).length) out.push(`もとにしたページ: ${arr(i.sourceUrls).join(' , ')}`, '');
  });
  if (r.property) out.push('## この空き家', '', mdProperty(r.property));
  if (arr(r.requirements).length) out.push('## この事業に要る条件', '', ...arr(r.requirements).map((x) => `- ${tidy(x)}`), '');
  if (r.areaOverview) out.push('## この地域のこと', '', tidy(r.areaOverview), '');
  if (r.marketNotes) out.push('## この地域のこと', '', tidy(r.marketNotes), '');
  if (r.areaAnalysis) { const a = r.areaAnalysis; out.push('## この地域のこと', '', mdRows([['人口', a.population], ['仕事・観光', a.industryTourism], ['行き方・まわり', a.access], ['近くの似た店', a.competition], ['地域の困りごと', arr(a.issues)]]), ''); }
  if (arr(r.cases).length) out.push('## 参考になる例', '', ...arr(r.cases).map((c) => `- ${tidy(c.title)}（${tidy(c.where)}）: ${tidy(c.what)} ${arr(c.sourceUrls).join(' ')}`), '');
  if (arr(r.subsidies).length) out.push('## 使える可能性がある支援', '', '使えるかどうかは、窓口で確かめてください。', '', ...arr(r.subsidies).map((s) => `### ${tidy(s.name)}（${tidy(s.provider)}）\n` + mdRows([['金額・割合', s.amount], ['おもな条件', s.conditions], ['受付の時期', s.deadline], ['出典', arr(s.sourceUrls)], ['確かめた日', s.checkedAt]]) + '\n'));
  if (r.howToApply) out.push('## 空き家バンクの使い方', '', tidy(r.howToApply), '');
  if (arr(r.nextActions).length) out.push('## 次にやること', '', ...arr(r.nextActions).map((x) => `- ${tidy(x)}`), '');
  if (arr(r.cautions).length) out.push('## 気をつけること', '', ...arr(r.cautions).map((x) => `- ${tidy(x)}`), '');
  if (arr(r.unverified).length) out.push('## まだ確かめられていないこと', '', ...arr(r.unverified).map((x) => `- ${tidy(x)}`), '');
  if (arr(r.sources).length) out.push('## 調べたページ', '', ...arr(r.sources).map((s, i) => `${i + 1}. [${tidy(s.title || s.url)}](${String(s.url || '')})${s.checkedAt ? `（${s.checkedAt} に確認）` : ''}${s.note ? ` - ${tidy(s.note)}` : ''}`), '');
  out.push('', '費用や見こみの数字は仮の試算で、見積りや約束ではありません。申し込みの前に、出典のページと自治体の窓口で確かめてください。', '');
  return out.join('\n');
}

module.exports = { renderHtml, renderMarkdown };
