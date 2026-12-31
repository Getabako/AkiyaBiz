// 設定（~/AkiyaBiz-data/config.json）。Node 標準のみ。
'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

// 保存先は、環境変数 AKIYABIZ_DATA_DIR があればそこ（設定ファイルもその中）。無ければ ホーム/AkiyaBiz-data
const ENV_DATA_DIR = String(process.env.AKIYABIZ_DATA_DIR || '').trim().replace(/^~(?=$|\/)/, os.homedir());
const DEFAULT_DATA_DIR = ENV_DATA_DIR ? path.resolve(ENV_DATA_DIR) : path.join(os.homedir(), 'AkiyaBiz-data');
const CONFIG_PATH = path.join(DEFAULT_DATA_DIR, 'config.json');

/** 画面に出すときは、ホームの場所（ユーザー名入り）を「~」に言いかえる */
function prettyPath(p) {
  const home = os.homedir();
  const s = String(p || '');
  return s === home || s.startsWith(home + path.sep) ? '~' + s.slice(home.length) : s;
}

const DEFAULTS = {
  dataDir: DEFAULT_DATA_DIR,
  codexModel: '',          // 空なら自動（codex の一覧のいちばん新しいモデル。lib/codex-model.cjs）
  defaultAreas: '',        // よく調べる市町村（カンマ区切り）
  profile: '',             // 自分の状況（資金・スキル・移住予定など）の既定値
};

function loadConfig() {
  let saved = {};
  try { saved = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8')) || {}; } catch {}
  const cfg = Object.assign({}, DEFAULTS, saved);
  cfg.dataDir = String(cfg.dataDir || DEFAULT_DATA_DIR).replace(/^~(?=$|\/)/, os.homedir());
  // 環境変数で保存先を指定しているときは、設定ファイルの値より環境変数を優先する
  if (ENV_DATA_DIR) cfg.dataDir = DEFAULT_DATA_DIR;
  return cfg;
}

function saveConfig(patch) {
  const cur = loadConfig();
  const next = Object.assign({}, cur);
  for (const k of Object.keys(DEFAULTS)) {
    if (patch[k] !== undefined && patch[k] !== null) next[k] = String(patch[k]).trim();
  }
  if (!next.dataDir) next.dataDir = DEFAULT_DATA_DIR;
  next.dataDir = next.dataDir.replace(/^~(?=$|\/)/, os.homedir());
  fs.mkdirSync(path.dirname(CONFIG_PATH), { recursive: true });
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(next, null, 2));
  return next;
}

module.exports = { loadConfig, saveConfig, prettyPath, CONFIG_PATH, DEFAULTS };
