/**
 * 词库字形与读音校验
 * ---------------------------------------------------------------
 * 用法：node tools/check_examples.mjs
 *
 * 发音来源：
 *   - 有 ruby 的例句（N1 / N2，共 1861 条）读 ruby 展平后的假名串（见 card.js 的 rubyToKana）
 * 所以日文侧（word / example.jp / example.ruby / kana）绝不能混入简体中文专用字形，
 * 否则浏览器日语 TTS 会读错或读不出（如「職場」写成「职场」、「問題」写成「问题」）。
 * 中文侧（meaning / example.cn）保持简体，不参与日文校验。
 *
 * 检查项：
 *   1. 有 ruby 时，例句中词目的读音是否和卡片 kana 对得上（多音字取错义项会暴露）
 *   2. 有 ruby 时，例句里的汉字是否都被 ruby 覆盖
 *   3. 有 ruby 时，jp 与 ruby 表记是否一致（仅提示：多音词可故意把 jp 写成假名）
 *   4. 日文侧字段（含 tools/n*-raw.json）有没有混入 JIS X 0208 之外的汉字，
 *      即简体中文专用字形或 OCR 错字；「后」单独检出（词单里均为「後」的简体误写）
 *   5. kana 字段有没有混入拉丁字母、数字、汉字或杂符号
 *   6. 拗音大小字错乱（小字前不是 i 行假名，或同一词条内 ゃゅょ 与 やゆよ 混用；
 *      PDF 表格窄列折行时 OCR 常把「ゅ」认成「ゆ」、把「や」认成「ゃ」）
 *
 * 退出码：有问题返回 1，全通过返回 0。
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function loadBank(file) {
  const src = readFileSync(join(root, 'assets/js/data', file), 'utf8');
  const window = {};
  new Function('window', src)(window);
  return window.LexiGo;
}

const n3 = loadBank('n3-words.js').N3_BANK.words;
const n2 = loadBank('n2-words.js').N2_BANK.words;
const n1 = loadBank('n1-words.js').N1_BANK.words;
const all = [
  ...n3.map((w) => ['N3', w]),
  ...n2.map((w) => ['N2', w]),
  ...n1.map((w) => ['N1', w])
];
const withEx = all.filter(([, w]) => w.example && w.example.ruby);
const withJp = all.filter(([, w]) => w.example && w.example.jp);

const isKanji = (c) => /[一-鿿]/.test(c);

/** 日语正字法用字白名单：JIS X 0208 第 1・第 2 水准汉字（6355 字）。
 *  所有日文侧字段里的汉字都应落在其中；简体中文专用字形（如 报/见/间/时/问/职场 的「场」）
 *  与 OCR 错字（如 姉妺/渞費/镸基）都不在表内，能完整检出而不依赖人工枚举。 */
const JIS_KANJI = (() => {
  const dec = new TextDecoder('euc-jp');
  const set = new Set();
  // 白名单排除「后」：虽在 JIS 内（きさき/皇后），但词单里出现的均为「後」的简体误写
  for (let ku = 16; ku <= 94; ku++) {
    for (let ten = 1; ten <= 94; ten++) {
      const c = dec.decode(Uint8Array.of(0xa0 + ku, 0xa0 + ten));
      if (/[一-鿿]/.test(c)) set.add(c);
    }
  }
  set.delete('后');
  return set;
})();

/** 常见简体 → 日语汉字提示，便于按报错定位修复 */
const JP_HINT = Object.fromEntries(Object.entries({
  报: '報', 见: '見', 间: '間', 时: '時', 问: '問', 进: '進', 话: '話', 议: '議',
  资: '資', 计: '計', 业: '業', 场: '場', 结: '結', 规: '規', 车: '車', 细: '細',
  离: '離', 过: '過', 难: '難', 质: '質', 习: '習', 试: '試', 开: '開', 术: '術',
  风: '風', 运: '運', 电: '電', 论: '論', 长: '長', 详: '詳', 闻: '聞', 调: '調',
  紧: '緊', 许: '許', 谈: '談', 针: '針', 讨: '討', 认: '認', 识: '識', 适: '適',
  惊: '驚', 亲: '親', 职: '職', 评: '評', 记: '記', 选: '選', 练: '練', 买: '買',
  护: '護', 馆: '館', 缓: '緩', 课: '課', 训: '訓', 视: '視', 统: '統', 缩: '縮',
  贵: '貴', 键: '鍵', 义: '義', 头: '頭', 证: '証', 鲜: '鮮', 门: '門', 费: '費',
  设: '設', 订: '訂', 请: '請', 责: '責', 购: '購', 远: '遠', 赁: '賃', 东: '東',
  线: '線', 较: '較', 飞: '飛', 鸟: '鳥', 诊: '診', 赏: '賞', 赔: '賠', 贷: '貸',
  镜: '鏡', 财: '財', 赠: '贈', 编: '編', 访: '訪', 缠: '纏', 爱: '愛', 绩: '績',
  贤: '賢', 贫: '貧', 马: '馬', 复: '復', 谢: '謝', 这: '這', 后: '後', 阅: '閲',
  剝: '剥', 妺: '妹', 渞: '消', 揭: '掲', 吞: '呑', 镸: '妥', 牣: '物', 鈇: '鉄', 揬: '通'
}));

/** 把 [漢字|よみ] 串拆成 token，其余字符按单字成 token */
function tokenize(ruby) {
  const toks = [];
  let i = 0;
  while (i < ruby.length) {
    if (ruby[i] === '[') {
      const close = ruby.indexOf(']', i);
      const bar = ruby.indexOf('|', i);
      if (close > 0 && bar > 0 && bar < close) {
        toks.push({ k: ruby.slice(i + 1, bar), r: ruby.slice(bar + 1, close) });
        i = close + 1;
        continue;
      }
    }
    toks.push({ k: ruby[i], r: ruby[i] });
    i++;
  }
  return toks;
}

const errors = [];
const warns = [];

// ---- 1. 词目读音 vs 卡片 kana（仅带 ruby 的词库）----
for (const [bank, w] of withEx) {
  let stem = '';
  for (const c of w.word) {
    if (isKanji(c)) stem += c;
    else break;
  }
  if (!stem) continue;
  const toks = tokenize(w.example.ruby);
  const plain = toks.map((t) => t.k).join('');
  const read = toks.map((t) => t.r).join('');

  // 只允许词干从 token 边界起，否则「言づける」会先命中「伝言」里的「言」
  const starts = new Set();
  let pos = 0;
  for (const t of toks) {
    starts.add(pos);
    pos += t.k.length;
  }
  let idx = -1;
  for (let i = 0; i <= plain.length - stem.length; i++) {
    if (starts.has(i) && plain.substr(i, stem.length) === stem) {
      idx = i;
      break;
    }
  }
  if (idx < 0) continue; // 活用形（狙って）或 jp 已写成假名，跳过

  const map = [];
  let p = 0;
  for (const t of toks) {
    for (let j = 0; j < t.k.length; j++) map.push(p + j);
    p += t.r.length;
  }
  const from = map[idx];
  const to = idx + stem.length < map.length ? map[idx + stem.length] : read.length;
  const got = read.slice(from, to);
  // 复合词连浊：词目单读「ふそく」，在「人手不足」中读「ぶそく」
  const COMPOUND_OK = { 'N2 n2ch404': 'ぶそく' };
  if (!w.kana.startsWith(got) && COMPOUND_OK[`${bank} ${w.id}`] !== got) {
    errors.push(`${bank} ${w.id} ${w.word}(${w.kana}) 例句注成「${got}」\n      ${w.example.ruby}`);
  }
}

// ---- 2. 汉字是否被 ruby 全覆盖 ----
for (const [bank, w] of withEx) {
  const flat = w.example.ruby.replace(/\[([^[\]|]+)\|([^[\]|]+)\]/g, (m, k, r) => r);
  const left = [...flat].filter(isKanji);
  if (left.length) {
    errors.push(`${bank} ${w.id} ${w.word} 例句有 ${left.length} 个汉字没注音：${left.join('')}\n      ${w.example.ruby}`);
  }
}

// ---- 3. jp 与 ruby 表记不一致（提示，不算错）----
for (const [bank, w] of withEx) {
  const surface = w.example.ruby.replace(/\[([^[\]|]+)\|([^[\]|]+)\]/g, (m, k, r) => k);
  const jp = w.example.jp || '';
  // 括号里的假名注音融进 ruby 后，表面文字会少掉括号，属预期转换
  if (surface === jp.replace(/[（(][ぁ-ゖァ-ヶー]+[）)]/g, '')) continue;
  if (surface !== jp) {
    warns.push(`${bank} ${w.id} ${w.word} jp 与 ruby 表记不同（多音词故意写假名属正常）\n      jp   ${w.example.jp}\n      ruby ${surface}`);
  }
}

// ---- 4. 日文侧字段混入简体中文专用字形 / OCR 错字（JS 词库与 raw 原始数据同查）----
function checkJapaneseFields(label, fields) {
  for (const [field, text] of fields) {
    const surface = field === 'example.ruby'
      ? text.replace(/\[([^[\]|]+)\|([^[\]|]+)\]/g, (_, k) => k)
      : text;
    const bad = [...new Set([...surface].filter((c) => isKanji(c) && !JIS_KANJI.has(c)))];
    if (bad.length) {
      const hint = bad.map((c) => JP_HINT[c] ? `${c}→${JP_HINT[c]}` : c).join(' ');
      errors.push(`${label} ${field} 含非日语汉字：${hint}\n      ${text}`);
    }
  }
}
for (const [bank, w] of all) {
  checkJapaneseFields(`${bank} ${w.id}`, [
    ['word', w.word || ''],
    ['example.jp', (w.example && w.example.jp) || ''],
    ['example.ruby', (w.example && w.example.ruby) || '']
  ]);
}
for (const n of ['n1', 'n2', 'n3']) {
  const raw = JSON.parse(readFileSync(join(root, 'tools', `${n}-raw.json`), 'utf8'));
  raw.forEach((e, i) => {
    checkJapaneseFields(`RAW ${n.toUpperCase()} #${e.no ?? i + 1} ${e.word || ''}`, [
      ['word', e.word || ''],
      ['example.jp', (e.example && e.example.jp) || ''],
      ['example.ruby', (e.example && e.example.ruby) || '']
    ]);
  });
}

// ---- 5. kana 字段混入杂字符 ----
for (const [bank, w] of all) {
  if (/[A-Za-z0-9♪♫♬　\s（）()【】\[\]]/.test(w.kana || '') || (w.kana || '').split('').some(isKanji)) {
    errors.push(`${bank} ${w.id} kana 含拉丁字母/汉字/杂符号：${w.word} → ${w.kana}`);
  }
}

// ---- 6. 拗音大小字错乱 ----
const YOUON_BASE = 'きぎしじちぢにひびぴみり';
const SMALL_Y = { 'ゃ': 'や', 'ゅ': 'ゆ', 'ょ': 'よ' };
const toBigYouon = (s) => s.replace(/[ゃゅょ]/g, (c) => SMALL_Y[c]);
function checkYouon(label, fields) {
  for (const [field, s] of fields) {
    for (const m of s.matchAll(/(.?)([ゃゅょ])/g)) {
      if (!YOUON_BASE.includes(m[1])) {
        errors.push(`${label} ${field} 小字「${m[2]}」前不是 i 行假名：${s}`);
      }
    }
  }
  const windows = new Set();
  for (const [, s] of fields) {
    for (const m of s.matchAll(/[ぁ-ゖ]{3,}/g)) {
      const t = m[0];
      for (const L of [3, 4]) {
        for (let i = 0; i <= t.length - L; i++) windows.add(t.slice(i, i + L));
      }
    }
  }
  const reported = new Set();
  for (const form of windows) {
    if (!/[ゃゅょ]/.test(form)) continue;
    const big = toBigYouon(form);
    const key = [form, big].sort().join('|');
    if (!windows.has(big) || reported.has(key)) continue;
    reported.add(key);
    errors.push(`${label} 拗音大小字混用：「${form}」与「${big}」\n      ${fields.map(([, s]) => s).join(' / ')}`);
  }
}
for (const [bank, w] of all) {
  checkYouon(`${bank} ${w.id} ${w.word}`, [
    ['word', w.word || ''],
    ['kana', w.kana || ''],
    ['example.jp', (w.example && w.example.jp) || ''],
    ['example.ruby', (w.example && w.example.ruby) || '']
  ]);
}

console.log(`词库：N3 ${n3.length} / N2 ${n2.length} / N1 ${n1.length} 词，带 ruby 例句 ${withEx.length} 条，带日文例句 ${withJp.length} 条\n`);

if (warns.length) {
  console.log(`提示 ${warns.length} 条（jp 与 ruby 表记不同）`);
  warns.slice(0, 20).forEach((t) => console.log('  · ' + t));
  if (warns.length > 20) console.log(`  …另有 ${warns.length - 20} 条`);
  console.log('');
}

if (errors.length) {
  console.log(`❌ ${errors.length} 处问题：`);
  errors.forEach((t) => console.log('  · ' + t));
  process.exit(1);
}
console.log('✅ 三套词库：例句读音、汉字覆盖、字形、kana 字段全部通过');
