/*
 * 問題データの検証スクリプト
 *   node tools/check-data.js
 * - 配点合計・空欄定義・仕訳の貸借一致などの警告（BK.validateExam）を表示
 * - 正解データをそのまま解答したときに満点になるかを確認
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const warnings = [];
const sandbox = {
  console: { ...console, warn: (...a) => warnings.push(a.join(' ')) },
};
sandbox.window = sandbox;
vm.createContext(sandbox);

const load = (rel) => vm.runInContext(fs.readFileSync(path.join(root, rel), 'utf8'), sandbox, { filename: rel });

['js/core.js', 'js/grader.js', 'js/builders.js', 'data/catalog.js'].forEach(load);
const BK = sandbox.BK;

function fullAnswers(exam) {
  const answers = {};
  exam.questions.forEach((q, qi) =>
    q.items.forEach((it, ii) => {
      if (it.type === 'journal') {
        const n = Math.max(it.rows || 4, it.answer.debit.length, it.answer.credit.length);
        const rows = [];
        for (let i = 0; i < n; i++) {
          const d = it.answer.debit[i];
          const c = it.answer.credit[i];
          rows.push({ da: d ? d[0] : '', dm: d ? String(d[1]) : '', ca: c ? c[0] : '', cm: c ? String(c[1]) : '' });
        }
        answers[`${qi}-${ii}`] = { rows };
      } else {
        const values = {};
        Object.entries(it.blanks).forEach(([k, b]) => {
          const a = Array.isArray(b.answer) ? b.answer[0] : b.answer;
          values[k] = b.type === 'check' ? !!a : a === null ? '' : String(a);
        });
        answers[`${qi}-${ii}`] = { values };
      }
    })
  );
  return answers;
}

let failed = false;
for (const entry of BK.catalog) {
  warnings.length = 0;
  try {
    load(entry.file);
  } catch (e) {
    console.log(`NG  ${entry.id}: 読み込みエラー ${e.message}`);
    failed = true;
    continue;
  }
  const exam = BK.exams[entry.id];
  if (!exam) {
    console.log(`NG  ${entry.id}: registerExam されていません`);
    failed = true;
    continue;
  }
  const result = BK.grader.gradeExam(exam, fullAnswers(exam));
  const titles = exam.questions.map((q) => q.title);
  const ok = result.score === 100 && warnings.length === 0 && JSON.stringify(titles) === JSON.stringify(entry.questions);
  if (!ok) failed = true;
  console.log(`${ok ? 'OK' : 'NG'}  ${entry.id}: 満点解答の得点 ${result.score}（${result.questions.map((q) => q.score).join(' / ')}）`);
  if (JSON.stringify(titles) !== JSON.stringify(entry.questions)) console.log('    カタログの大問名がデータと一致しません');
  warnings.forEach((w) => console.log('    ' + w));
}
process.exit(failed ? 1 : 0);
