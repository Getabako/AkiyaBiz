/* 空き家ビジネスメーカー — 画面側（依存なし） */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function api(url, opts) { return fetch(url, opts).then(function (r) { return r.json(); }); }
  function postJSON(url, body) { return api(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) }); }
  function fmtDate(t) { var d = new Date(t); return (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }
  function icon(name) { return '<svg class="ic"><use href="#i-' + name + '"/></svg>'; }
  function say(el, text, kind) { el.textContent = text || ''; el.classList.toggle('hidden', !text); el.classList.toggle('ok', kind === 'ok'); }

  var KIND = {
    match: { icon: 'target', name: '事業に合う空き家を探す', short: '探す', btn: '合う空き家を探す', run: '事業に合う空き家を探しています' },
    propose: { icon: 'bulb', name: '空き家から事業を立てる', short: '立てる', btn: '事業の案を立てる', run: '空き家と地域を調べて、案を立てています' },
    survey: { icon: 'house', name: '空き家を一覧にする', short: '一覧', btn: '空き家を調べる', run: '空き家バンクを調べています' },
  };

  // ---------- ライセンス ----------
  var license = { mode: 'free' };
  function isFree() { return license.mode !== 'member' && license.mode !== 'full'; }
  function loadLicense() {
    return api('/api/license').then(function (d) {
      license = d;
      var b = $('license-banner');
      // 会員でないときは、いつも上に「会員専用」の案内を出す（作ったものを見る・保存する・消すはできる）
      b.textContent = isFree() ? '' : (d.message || '');
      b.classList.toggle('member', !isFree());
      b.classList.toggle('hidden', isFree() || !d.message);
      $('activate-panel').classList.toggle('hidden', !isFree());
      if (d.joinUrl) $('activate-join').href = d.joinUrl;
    }).catch(function () {});
  }
  $('activate-btn').addEventListener('click', function () {
    var email = ($('activate-email').value || '').trim();
    if (!email) return;
    var msg = $('activate-msg');
    msg.textContent = '認証中…'; msg.classList.remove('hidden');
    postJSON('/api/activate', { email: email }).then(function (d) {
      msg.textContent = d.message || (d.activated ? '認証しました' : '認証できませんでした');
      if (d.activated) loadLicense();
    });
  });
  loadLicense();

  // ---------- 押して選ぶ札 ----------
  // .chips.single は 1 つだけ選ぶ（もう一度押すと外れる。data-keep があれば外れない）
  function wireChips(box) {
    box.addEventListener('click', function (e) {
      var c = e.target.closest('.chip');
      if (!c || !box.contains(c)) return;
      if (box.classList.contains('single')) {
        var was = c.classList.contains('on');
        box.querySelectorAll('.chip').forEach(function (x) { x.classList.remove('on'); });
        if (!was || box.dataset.keep !== undefined) c.classList.add('on');
      } else c.classList.toggle('on');
      box.dispatchEvent(new Event('change'));
    });
  }
  function chipVal(id) { var c = $(id).querySelector('.chip.on'); return c ? c.dataset.v : ''; }
  ['f-deal', 'f-count', 'f-limit', 'list-kind'].forEach(function (id) { $(id).dataset.keep = ''; });
  document.querySelectorAll('.chips').forEach(wireChips);

  // ---------- タブ ----------
  var views = ['make', 'list', 'detail', 'settings'];
  function showView(name) {
    views.forEach(function (v) { $('view-' + v).classList.toggle('hidden', v !== name); });
    document.querySelectorAll('.tab').forEach(function (t) { t.classList.toggle('active', t.dataset.view === name || (name === 'detail' && t.dataset.view === 'list')); });
    if (name === 'list') loadProjects();
    if (name === 'settings') loadConfig();
    // 上の 1〜4 は、調べる流れの画面だけに出す
    $('steps').classList.toggle('hidden', name === 'list' || name === 'settings');
    if (name === 'make') setStep(!$('pane-run').classList.contains('hidden') ? 3 : kind ? 2 : 1);
    if (name === 'detail') setStep(4);
    window.scrollTo(0, 0);
  }
  document.querySelectorAll('.tab').forEach(function (t) { t.addEventListener('click', function () { showView(t.dataset.view); }); });
  $('btn-back').addEventListener('click', function () { showView('list'); });

  // ---------- 設定・準備 ----------
  var meta = { areas: [], sources: [] };
  var config = {};
  function renderAreas() {
    var box = $('area-grid');
    if (box.children.length) return;
    box.innerHTML = meta.areas.map(function (a) { return '<button type="button" class="chip" data-v="' + esc(a) + '">' + esc(a) + '</button>'; }).join('');
  }
  function loadConfig() {
    return api('/api/config').then(function (d) {
      config = d.config || {};
      meta = { areas: d.areas || [], sources: d.sources || [] };
      renderAreas();
      $('s-datadir').value = config.dataDir || '';
      $('s-profile').value = config.profile || '';
      $('s-model').value = config.codexModel || '';
      if (!$('f-profile').value && config.profile) $('f-profile').value = config.profile;
      $('source-list').innerHTML = meta.sources.map(function (s) { return '<li><a href="' + esc(s.url) + '" target="_blank" rel="noopener">' + icon('open') + '<span>' + esc(s.name) + '</span></a></li>'; }).join('');
      renderEnv(d.env || {});
    });
  }
  function renderEnv(env) {
    $('env-check').innerHTML = '<div class="env-row ' + (env.codex ? 'ok' : 'ng') + '">' + icon(env.codex ? 'check' : 'x') +
      '<span><b>Codex（調べる AI）</b>' + (env.codex ? 'が使えます' : 'が見つかりません') +
      (env.codex ? '' : '<br><span class="note">玉手箱の Codex でこのフォルダを開き、「Codex を入れて、ログインまで進めて」と送ってください</span>') + '</span></div>';
    say($('env-warning'), env.codex ? '' : '調べる AI（Codex）が見つかりません。「設定」の準備を見てください');
  }
  $('btn-save-settings').addEventListener('click', function () {
    postJSON('/api/config', { dataDir: $('s-datadir').value, profile: $('s-profile').value, codexModel: $('s-model').value })
      .then(function (d) {
        say($('settings-msg'), d.ok ? '保存しました' : (d.error || '保存できませんでした。もう一度お試しください'), d.ok ? 'ok' : '');
        if (d.ok) { config = d.config; $('s-datadir').value = config.dataDir || ''; renderEnv(d.env || {}); }
      });
  });
  $('btn-open-data').addEventListener('click', function () { postJSON('/api/open-data-dir'); });
  $('btn-open-data-list').addEventListener('click', function () { postJSON('/api/open-data-dir'); });
  loadConfig();

  // ---------- 進み具合（上の 1〜4） ----------
  function setStep(n) {
    document.querySelectorAll('#steps li').forEach(function (li) {
      var k = Number(li.dataset.step);
      li.classList.toggle('now', k === n);
      li.classList.toggle('done', k < n);
    });
  }

  // ---------- えらぶ・つたえる ----------
  var kind = '';
  function applyKind() {
    document.querySelectorAll('.kind').forEach(function (b) { b.classList.toggle('active', b.dataset.kind === kind); });
    $('card-brief').classList.toggle('hidden', !kind);
    document.querySelectorAll('[data-for]').forEach(function (el) { el.classList.toggle('hidden', el.dataset.for.split(' ').indexOf(kind) < 0); });
    if (kind) $('btn-submit-label').textContent = KIND[kind].btn;
    say($('form-msg'), '');
    setStep(kind ? 2 : 1);
  }
  document.querySelectorAll('.kind').forEach(function (b) {
    b.addEventListener('click', function () {
      kind = b.dataset.kind; applyKind();
      $('card-brief').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });
  applyKind();

  function collectBrief() {
    var v = function (id) { return ($(id).value || '').trim(); };
    var areas = Array.prototype.map.call(document.querySelectorAll('#area-grid .chip.on'), function (c) { return c.dataset.v; });
    var brief = { title: v('f-title'), areas: areas, profile: v('f-profile'), timeline: v('f-timeline'), notes: v('f-notes') };
    if (kind === 'survey') { brief.purpose = v('f-purpose'); brief.deal = chipVal('f-deal'); brief.priceRange = chipVal('f-price'); brief.conditions = v('f-conditions'); brief.limit = parseInt(chipVal('f-limit'), 10) || 6; }
    if (kind === 'match') { brief.business = v('f-business'); brief.deal = chipVal('f-deal'); brief.budget = chipVal('f-budget'); brief.conditions = v('f-conditions'); brief.limit = Math.min(8, parseInt(chipVal('f-limit'), 10) || 6); }
    if (kind === 'propose') {
      brief.propertyUrl = v('f-url'); brief.propertyName = v('f-pname'); brief.propertyInfo = v('f-pinfo'); brief.direction = v('f-direction'); brief.budget = chipVal('f-budget');
      brief.count = parseInt(chipVal('f-count'), 10) || 4;
      brief.images = v('f-images').split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
    }
    return brief;
  }
  function formError(text, focusId) {
    say($('form-msg'), text);
    if (focusId) { $(focusId).focus(); $(focusId).scrollIntoView({ behavior: 'smooth', block: 'center' }); }
  }
  $('btn-submit').addEventListener('click', function () {
    var brief = collectBrief();
    if (kind === 'match' && !brief.business) return formError('やりたい事業を書いてください', 'f-business');
    if (kind === 'propose' && !brief.propertyUrl && !brief.propertyInfo) return formError('空き家のページの URL か、分かることを書いてください', 'f-url');
    var btn = $('btn-submit');
    btn.disabled = true;
    say($('form-msg'), '');
    postJSON('/api/create', { kind: kind, brief: brief }).then(function (d) {
      if (d.error) { formError(d.error); return; }
      watchId = d.job.id;
      showRun();
      pollJobs();
    }).catch(function () { formError('送れませんでした。もう一度押してください'); }).then(function () { btn.disabled = false; });
  });

  // ---------- しらべる（待ち画面） ----------
  var jobTimer = null, tick = null;
  var watchId = null;      // いま待ち画面に出している仕事
  var lastJobs = [];
  function showForm() { $('pane-form').classList.remove('hidden'); $('pane-run').classList.add('hidden'); setStep(kind ? 2 : 1); }
  function showRun() { $('pane-form').classList.add('hidden'); $('pane-run').classList.remove('hidden'); setStep(3); showView('make'); }
  function elapsed(ms) { var s = Math.max(0, Math.floor(ms / 1000)); return Math.floor(s / 60) + '分' + String(s % 60).padStart(2, '0') + '秒'; }
  function renderRun(jobs) {
    var j = jobs.find(function (x) { return x.id === watchId; });
    if (!j) return;
    var k = KIND[j.kind] || KIND.survey;
    var failed = j.stage === 'error';
    $('run-title').textContent = failed ? 'うまく調べられませんでした' : j.stage === 'queued' ? '順番を待っています' : j.stage === 'render' ? 'まとめています' : (j.refine ? '言われた所を調べ直しています' : k.run);
    $('run-art').classList.toggle('stop', failed);
    $('run-bar').classList.toggle('hidden', failed);
    $('run-note').classList.toggle('hidden', failed);
    document.querySelector('.run-time').classList.toggle('hidden', failed);
    document.querySelector('.run-list').classList.toggle('hidden', failed);
    $('run-error').classList.toggle('hidden', !failed);
    $('run-error-text').textContent = failed ? (j.error || 'もう一度お試しください') : '';
    $('run-more').classList.toggle('hidden', failed);
    var waiting = jobs.filter(function (x) { return x.stage !== 'done' && x.stage !== 'error' && x.id !== j.id; }).length;
    say($('run-queue'), waiting && !failed ? 'ほかに ' + waiting + ' 件が順番を待っています' : '');
    $('run-log-box').classList.toggle('hidden', !j.detail);
    $('run-log').textContent = j.detail || '';
    clearInterval(tick);
    if (!failed && j.stage !== 'done') {
      var t0 = j.startedAt || j.createdAt, skew = Date.now() - (j.now || Date.now());
      var up = function () { $('run-elapsed').textContent = elapsed(Date.now() - skew - t0); };
      up(); tick = setInterval(up, 1000);
    }
  }
  $('btn-run-back').addEventListener('click', function () { watchId = null; showForm(); });
  $('btn-run-new').addEventListener('click', function () { watchId = null; showForm(); window.scrollTo(0, 0); });

  function pollJobs() {
    api('/api/jobs').then(function (d) {
      var jobs = (d.jobs || []).map(function (j) { j.now = d.now; return j; });
      var active = jobs.filter(function (j) { return j.stage !== 'done' && j.stage !== 'error'; });
      // 開いたときに動いている調査があれば、待ち画面から始める
      if (watchId === null && !lastJobs.length && active.length && !$('pane-form').classList.contains('hidden') && !kind) { watchId = active[active.length - 1].id; showRun(); }
      jobs.forEach(function (j) {
        var prev = lastJobs.find(function (p) { return p.id === j.id; });
        if (!prev || prev.stage === j.stage || j.stage !== 'done') return;
        // できあがったら、待っていた人にはそのまま結果を見せる
        if (j.id === watchId) { watchId = null; clearInterval(tick); showForm(); openDetail(j.projectId, true); }
        else if (currentDetailId === j.projectId) openDetail(j.projectId);
      });
      renderRun(jobs);
      lastJobs = jobs;
      clearTimeout(jobTimer);
      jobTimer = setTimeout(pollJobs, active.length ? 3000 : 10000);
    }).catch(function () { clearTimeout(jobTimer); jobTimer = setTimeout(pollJobs, 10000); });
  }
  pollJobs();

  // ---------- きろく ----------
  var projects = [];
  function loadProjects() { return api('/api/projects').then(function (d) { projects = d.projects || []; renderProjects(); }); }
  function renderProjects() {
    var q = ($('list-search').value || '').trim();
    var k = chipVal('list-kind');
    var list = projects.filter(function (p) {
      if (k && p.kind !== k) return false;
      if (q && (p.title + ' ' + (p.areas || []).join(' ')).indexOf(q) < 0) return false;
      return true;
    });
    var box = $('project-list');
    if (!list.length) { box.innerHTML = '<div class="empty"><svg class="ic big"><use href="#i-house"/></svg><p>まだ きろくがありません</p></div>'; return; }
    box.innerHTML = list.map(function (p) {
      var kd = KIND[p.kind] || KIND.survey;
      return '<button type="button" class="pcard" data-id="' + esc(p.id) + '">' +
        '<span class="pi"><svg class="ic big"><use href="#i-' + kd.icon + '"/></svg></span>' +
        '<span class="pb"><span class="pt">' + esc(p.title) + '</span>' +
        '<span class="pm">' + esc(fmtDate(p.createdAt)) + (p.count ? '・' + p.count + (p.kind === 'propose' ? '案' : '件') : '') +
        (p.status !== 'done' ? ' <span class="status ' + esc(p.status) + '">' + esc(p.statusLabel) + '</span>' : '') + '</span></span>' +
        '<span class="go">ひらく' + icon('next') + '</span></button>';
    }).join('');
    box.querySelectorAll('.pcard').forEach(function (c) { c.addEventListener('click', function () { openDetail(c.dataset.id); }); });
  }
  $('list-search').addEventListener('input', renderProjects);
  $('list-kind').addEventListener('change', renderProjects);

  // ---------- できあがり ----------
  var currentDetailId = null;
  function fileUrl(p, rel) { return '/files/' + encodeURIComponent(p.id) + '/' + rel + '?t=' + Date.now(); }
  function openDetail(id, fresh) {
    currentDetailId = id;
    api('/api/projects/' + encodeURIComponent(id)).then(function (p) {
      if (p.error === 'not found') { showView('list'); return; }
      renderDetail(p, fresh);
      showView('detail');
    });
  }
  var REFINE_EX = {
    match: ['もっと安い所だけに', '駐車場が広い所だけに', 'となりの市も足して'],
    survey: ['もっと安い所だけに', '店にできる所だけに', 'となりの市も足して'],
    propose: ['いちばん上の案をくわしく', '小さくはじめる案を足して', '泊まれる所の案を足して'],
  };
  function renderDetail(p, fresh) {
    var o = p.outputs || {};
    var kd = KIND[p.kind] || KIND.survey;
    var h = '';
    if (fresh) h += '<p class="done-flag">' + icon('check') + 'できあがりました</p>';
    h += '<div class="detail-head"><span class="tag">' + icon(kd.icon) + esc(kd.short) + '</span><span class="note">' + esc(fmtDate(p.createdAt)) + '</span></div>';
    if (p.status === 'error') h += '<div class="warning-box">' + esc(p.error || 'うまく調べられませんでした。もう一度お試しください') + '</div>';
    if (p.status === 'running' || p.status === 'queued') h += '<div class="warning-box wait">' + icon('clock') + 'いま調べています。できたら、ここに出ます</div>';
    if (o.html) {
      h += '<div class="preview"><iframe id="d-frame" title="できあがり" scrolling="no" src="' + esc(fileUrl(p, o.html)) + '"></iframe></div>';
      h += '<div class="actions">' +
        '<a class="secondary" href="' + esc(fileUrl(p, o.html)) + '" target="_blank">' + icon('open') + '大きく開く</a>' +
        '<button type="button" class="secondary" id="d-print">' + icon('print') + '印刷・PDF</button>' +
        '<button type="button" class="secondary" id="d-open">' + icon('folder') + 'フォルダ</button></div>';
      h += '<section class="card refine"><h2>' + icon('pen') + '言葉で直す</h2>' +
        '<div class="chips ex" id="d-ex">' + (REFINE_EX[p.kind] || []).map(function (x) { return '<button type="button" class="chip">' + esc(x) + '</button>'; }).join('') + '</div>' +
        '<textarea id="d-instruction" rows="3" placeholder="直したいことを書く"></textarea>' +
        '<p class="inline-msg hidden" id="d-msg"></p>' +
        '<button type="button" class="primary small" id="d-refine">' + icon('refresh') + '調べ直す</button>';
      if (p.history && p.history.length) h += '<p class="history">これまでに直したこと: ' + p.history.map(function (x) { return esc(x.instruction); }).join(' / ') + '</p>';
      h += '</section>';
    }
    h += '<div class="actions end"><span id="d-del-box"><button type="button" class="secondary danger" id="d-delete">' + icon('trash') + '消す</button></span></div>';
    $('detail').innerHTML = h;

    var f = $('d-frame');
    if (f) {
      // 中身の高さに合わせて、枠の中でスクロールさせない
      var fit = function () { try { f.style.height = Math.max(400, f.contentDocument.documentElement.scrollHeight + 4) + 'px'; } catch (e) {} };
      f.addEventListener('load', function () { fit(); setTimeout(fit, 400); try { f.contentDocument.querySelectorAll('details').forEach(function (d) { d.addEventListener('toggle', fit); }); } catch (e) {} });
      window.addEventListener('resize', fit);
    }
    if ($('d-open')) $('d-open').addEventListener('click', function () { postJSON('/api/projects/' + encodeURIComponent(p.id) + '/open'); });
    if ($('d-print')) $('d-print').addEventListener('click', function () { try { f.contentWindow.focus(); f.contentWindow.print(); } catch (e) { window.open(fileUrl(p, o.html), '_blank'); } });
    if ($('d-ex')) $('d-ex').addEventListener('click', function (e) { var c = e.target.closest('.chip'); if (c) { $('d-instruction').value = c.textContent; $('d-instruction').focus(); } });
    // 消す: その場で「本当に消す」を出して確かめる
    var delBox = $('d-del-box');
    function askDelete() {
      delBox.innerHTML = '<span class="ask">消すと元に戻せません</span><button type="button" class="secondary danger" id="d-del-yes">' + icon('trash') + '本当に消す</button><button type="button" class="secondary" id="d-del-no">やめる</button>';
      $('d-del-yes').addEventListener('click', function () { api('/api/projects/' + encodeURIComponent(p.id), { method: 'DELETE' }).then(function () { currentDetailId = null; showView('list'); }); });
      $('d-del-no').addEventListener('click', function () { delBox.innerHTML = '<button type="button" class="secondary danger" id="d-delete">' + icon('trash') + '消す</button>'; $('d-delete').addEventListener('click', askDelete); });
    }
    $('d-delete').addEventListener('click', askDelete);
    if ($('d-refine')) $('d-refine').addEventListener('click', function () {
      var ins = ($('d-instruction').value || '').trim();
      if (!ins) { say($('d-msg'), '直したいことを書いてください'); $('d-instruction').focus(); return; }
      postJSON('/api/projects/' + encodeURIComponent(p.id) + '/refine', { instruction: ins }).then(function (d) {
        if (d.error) { say($('d-msg'), d.error); return; }
        watchId = d.job.id; showRun(); pollJobs();
      }).catch(function () { say($('d-msg'), '送れませんでした。もう一度押してください'); });
    });
  }
})();
