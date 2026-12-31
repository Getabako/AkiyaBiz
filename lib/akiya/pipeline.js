// 調査パイプライン: 依頼 → codex --search（Web 検索で今日の事実を確認して JSON）→ レポート HTML / Markdown
// 生成 AI は codex CLI（サブスク）のみ。有料 API は一切使わない。
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const store = require('./store.js');
const render = require('./render.js');
const prompts = require('./prompts.js');
const { which, runCodex, cleanCodexOutput, extractJSON } = require('./codex.js');
const { latestCodexModel } = require("../codex-model.cjs");

// --- ジョブ管理（メモリ内。画面は /api/jobs でポーリング） ---
const jobs = [];
let seq = 0;
const MAX_JOBS = 50;
function newJob(kind, label, projectId, extra) {
  const j = Object.assign({ id: ++seq, kind, label, title: '', refine: false, projectId, stage: 'queued', stageLabel: '順番待ち', progress: 0, detail: '', error: '', createdAt: Date.now(), startedAt: 0, updatedAt: Date.now() }, extra || {});
  jobs.unshift(j);
  while (jobs.length > MAX_JOBS) jobs.pop();
  return j;
}
function setStage(j, stage, label, progress, detail) {
  j.stage = stage; j.stageLabel = label;
  if (progress !== undefined && progress !== null) j.progress = progress;
  if (detail !== undefined) j.detail = detail;
  j.updatedAt = Date.now();
}
function listJobs() { return jobs; }

// 直列実行（codex を同時に走らせない）
let chain = Promise.resolve();
function enqueue(fn) {
  const p = chain.then(fn, fn);
  chain = p.catch(() => {});
  return p;
}
function waitIdle() { return chain; }

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日（${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}）`;
}

function setProjectStatus(cfg, project, status, label, error) {
  project.status = status; project.statusLabel = label; project.error = error || '';
  store.saveProject(cfg.dataDir, project);
}

// 画面に出す案内は日本語だけ。生の記録は案件フォルダの work/codex-error.log に残す
const HELP_NO_CODEX = '調べる AI（Codex）が見つかりません。玉手箱の Codex でこのフォルダを開き、「Codex を入れて、ログインまで進めて」と送ってください。';
const HELP_NO_RESULT = '調べた結果を受け取れませんでした。インターネットにつながっているか、Codex にログインできているかを確かめて、もう一度お試しください。';
const os = require('node:os');
/** 途中経過の 1 行から、ホームの場所（ユーザー名入り）と色の記号を取りのぞく */
function tidyLine(l) {
  return String(l || '').replace(/\x1b\[[0-9;]*m/g, '').split(os.homedir()).join('~').trim().slice(0, 140);
}

/** 画面に出すエラーの文。日本語の案内でないもの（プログラムの生の文）は、決まった案内に言いかえる */
function friendly(e) {
  const m = String((e && e.message) || '');
  return /[ぁ-んァ-ヶ一-龠]/.test(m) && !/\bat \S+:\d+|ENOENT|EACCES|Error:/.test(m) ? m : 'うまく調べられませんでした。もう一度お試しください。';
}

async function ensureCodex() {
  if (!(await which('codex'))) throw new Error(HELP_NO_CODEX);
}

/** codex（--search）に JSON を書かせて読み戻す */
async function codexJSON(cfg, prompt, outPath, cwd, job, images) {
  await ensureCodex();
  try { fs.rmSync(outPath, { force: true }); } catch {}
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  // 通信切断（stream disconnected 等）で途中終了することがあるので、JSON が取れなければ 1 回だけやり直す
  let cx, gen;
  // モデルは、設定 → 環境変数 AKIYABIZ_CODEX_MODEL → 自動（codex の一覧のいちばん新しいもの）の順
  let model = cfg.codexModel || String(process.env.AKIYABIZ_CODEX_MODEL || '').trim() || latestCodexModel();
  for (let attempt = 1; attempt <= 2; attempt++) {
    cx = await runCodex(prompt, {
      cwd, search: true, model, images: images || [],
      onLine: (l) => { const t = tidyLine(l); if (job && t) job.detail = t; },
    });
    gen = store.readJSON(outPath, null);
    if (!gen) gen = extractJSON(cleanCodexOutput(cx.out)) || extractJSON(cleanCodexOutput(cx.err));
    if (gen && typeof gen === 'object') return gen;
    // モデルの名前が使えなくなっていたら、名前を指定せず Codex の標準に任せてやり直す
    if (/model/i.test(cx.err + cx.out) && /not supported|does not exist|not found|invalid/i.test(cx.err + cx.out)) model = '';
    if (attempt === 1 && job) setStage(job, job.stage, job.stageLabel, job.progress, 'うまく受け取れなかったので、もう一度やり直しています');
  }
  try { fs.writeFileSync(path.join(path.dirname(outPath), 'codex-error.log'), `code=${cx.code}\n${cleanCodexOutput(cx.err).slice(-4000)}\n${cleanCodexOutput(cx.out).slice(-4000)}`); } catch {}
  throw new Error(HELP_NO_RESULT);
}

function normalize(kind, r) {
  r = r && typeof r === 'object' ? r : {};
  for (const k of ['properties', 'subsidies', 'sources', 'unverified', 'cautions', 'ideas', 'cases', 'requirements', 'nextActions']) {
    if (r[k] != null && !Array.isArray(r[k])) r[k] = [r[k]];
  }
  return r;
}

function writeReport(cfg, lic, project) {
  const dir = project.dir;
  fs.writeFileSync(path.join(dir, 'result.json'), JSON.stringify(project.result, null, 2));
  fs.writeFileSync(path.join(dir, 'report.html'), render.renderHtml(project, {}));
  fs.writeFileSync(path.join(dir, 'report.md'), render.renderMarkdown(project));
  project.title = (project.result && project.result.title) || project.title;
  project.outputs = { html: 'report.html', md: 'report.md', json: 'result.json' };
  store.saveProject(cfg.dataDir, project);
}

function imagesOf(brief) {
  return (Array.isArray(brief.images) ? brief.images : String(brief.images || '').split('\n'))
    .map((p) => String(p).trim()).filter((p) => p && fs.existsSync(p));
}

const STAGE_LABEL = {
  survey: '空き家バンクを調べています',
  match: '事業に合う空き家を探しています',
  propose: '空き家と地域を調べて、案を立てています',
};

async function runProject(cfg, lic, project, job) {
  const dir = project.dir;
  const outPath = path.join(dir, 'work', 'result.json');
  const today = todayStr();
  let prompt;
  if (project.kind === 'survey') prompt = prompts.surveyPrompt(project.brief, outPath, today);
  else if (project.kind === 'match') prompt = prompts.matchPrompt(project.brief, outPath, today);
  else if (project.kind === 'propose') prompt = prompts.proposePrompt(project.brief, outPath, today);
  else throw new Error('この種類の調査には対応していません。');
  job.startedAt = Date.now();
  setStage(job, 'research', STAGE_LABEL[project.kind], 15, '');
  const r = await codexJSON(cfg, prompt, outPath, dir, job, project.kind === 'propose' ? imagesOf(project.brief) : []);
  project.result = normalize(project.kind, r);
  setStage(job, 'render', 'まとめています', 90, '');
  writeReport(cfg, lic, project);
}

// ---- 公開 API ----
function submit(cfg, lic, kind, brief) {
  if (!store.KIND_LABELS[kind]) throw new Error('何をするかを選んでください。');
  fs.mkdirSync(cfg.dataDir, { recursive: true });
  const project = store.createProject(cfg.dataDir, kind, brief);
  project.dir = path.join(cfg.dataDir, project.id);
  const job = newJob(kind, `${project.kindLabel}: ${project.title}`, project.id, { title: project.title });
  enqueue(async () => {
    try {
      setProjectStatus(cfg, project, 'running', '調べています');
      await runProject(cfg, lic, project, job);
      setProjectStatus(cfg, project, 'done', 'できあがり');
      setStage(job, 'done', 'できあがり', 100, '');
    } catch (e) {
      setProjectStatus(cfg, project, 'error', 'うまくいかず', friendly(e));
      job.error = friendly(e);
      setStage(job, 'error', 'うまくいかず', job.progress, '');
    }
  });
  return { project, job };
}

function refine(cfg, lic, project, instruction) {
  if (!project.result) throw new Error('まだ調べた結果がありません。');
  const job = newJob(project.kind, `調べ直し: ${project.title}`, project.id, { title: project.title, refine: true });
  enqueue(async () => {
    try {
      setProjectStatus(cfg, project, 'running', '調べ直しています');
      job.startedAt = Date.now();
      setStage(job, 'research', '言われた所を調べ直しています', 15, '');
      const outPath = path.join(project.dir, 'work', 'result.json');
      const r = await codexJSON(cfg, prompts.refinePrompt(project, instruction, outPath, todayStr()), outPath, project.dir, job, []);
      project.result = normalize(project.kind, r);
      project.history = (project.history || []).concat([{ at: Date.now(), instruction }]);
      setStage(job, 'render', 'まとめています', 90, '');
      writeReport(cfg, lic, project);
      setProjectStatus(cfg, project, 'done', 'できあがり');
      setStage(job, 'done', 'できあがり', 100, '');
    } catch (e) {
      setProjectStatus(cfg, project, 'error', 'うまくいかず', friendly(e));
      job.error = friendly(e);
      setStage(job, 'error', 'うまくいかず', job.progress, '');
    }
  });
  return job;
}

async function environment() {
  return { codex: await which('codex') };
}

module.exports = { submit, refine, listJobs, waitIdle, environment, writeReport };
