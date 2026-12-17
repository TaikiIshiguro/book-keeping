/* 採点ロジック */
(function () {
  'use strict';

  /** 入力された金額文字列を数値に変換。空欄は null、不正な値は NaN */
  function parseNum(s) {
    if (s == null) return null;
    let t = String(s)
      .replace(/[０-９．]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
      .replace(/[,，\s¥￥円]/g, '')
      .replace(/^[△▲−ー－]/, '-');
    if (t === '') return null;
    if (!/^-?\d+(\.\d+)?$/.test(t)) return NaN;
    return Number(t);
  }

  function normText(s) {
    return String(s == null ? '' : s)
      .replace(/[\s　]/g, '')
      .replace(/[０-９Ａ-Ｚａ-ｚ]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0));
  }

  /** 勘定科目ごとに合算したマップを作る。不正な行があれば null */
  function sideMap(rows, accKey, amtKey) {
    const map = {};
    for (const r of rows) {
      const acc = r[accKey] || '';
      const amt = parseNum(r[amtKey]);
      if (!acc && amt == null) continue; // 空行
      if (!acc || amt == null || isNaN(amt) || amt <= 0) return null; // 片方だけ・不正な金額
      // 日商ネット試験の注意事項：同じ勘定科目を借方（貸方）で2回使うと不正解
      if (map[acc] != null) return null;
      map[acc] = amt;
    }
    return map;
  }

  function expectedMap(list) {
    const map = {};
    list.forEach(([acc, amt]) => (map[acc] = (map[acc] || 0) + amt));
    return map;
  }

  function sameMap(a, b) {
    const ka = Object.keys(a);
    const kb = Object.keys(b);
    if (ka.length !== kb.length) return false;
    return ka.every((k) => b[k] === a[k]);
  }

  /** 仕訳問題：行の順序は不問。同じ科目を同じ側で2回使うと不正解。全体一致で得点 */
  function gradeJournal(item, ans) {
    const rows = (ans && ans.rows) || [];
    const d = sideMap(rows, 'da', 'dm');
    const c = sideMap(rows, 'ca', 'cm');
    const ok =
      d !== null &&
      c !== null &&
      sameMap(d, expectedMap(item.answer.debit)) &&
      sameMap(c, expectedMap(item.answer.credit));
    return { score: ok ? item.points : 0, max: item.points, correct: ok };
  }

  function blankCorrect(spec, value) {
    if (spec.type === 'check') return !!value === !!spec.answer;
    if (value == null) value = '';
    // answer: null は「空欄のままが正解」（精算表の記入不要欄など）
    if (spec.type === 'num' && spec.answer === null) return parseNum(value) === null;
    const answers = Array.isArray(spec.answer) ? spec.answer : [spec.answer];
    if (spec.type === 'num') {
      const v = parseNum(value);
      if (v == null || isNaN(v)) return false;
      return answers.some((a) => Number(a) === v);
    }
    if (spec.type === 'select') return answers.some((a) => a === value);
    return answers.some((a) => normText(a) === normText(value));
  }

  /** 帳票問題：空欄ごと、または group 単位（全空欄正解で得点）で採点 */
  function gradeForm(item, ans) {
    const values = (ans && ans.values) || {};
    const blanks = {};
    let score = 0;
    Object.entries(item.blanks).forEach(([id, spec]) => {
      blanks[id] = blankCorrect(spec, values[id]);
      if (!spec.group && blanks[id]) score += spec.points || 0;
    });
    const groups = {};
    Object.entries(item.groups || {}).forEach(([g, pts]) => {
      const ids = Object.keys(item.blanks).filter((id) => item.blanks[id].group === g);
      groups[g] = ids.every((id) => blanks[id]);
      if (groups[g]) score += pts;
    });
    const max = BK.itemPoints(item);
    return { score, max, correct: score === max, blanks, groups };
  }

  function gradeItem(item, ans) {
    return item.type === 'journal' ? gradeJournal(item, ans) : gradeForm(item, ans);
  }

  /** 試験全体の採点。answers は { "大問index-小問index": 解答 } */
  function gradeExam(exam, answers) {
    let total = 0;
    const questions = exam.questions.map((q, qi) => {
      let qScore = 0;
      const items = q.items.map((item, ii) => {
        const r = gradeItem(item, answers[`${qi}-${ii}`]);
        qScore += r.score;
        return r;
      });
      total += qScore;
      return { score: qScore, max: q.points, items };
    });
    return { score: total, questions };
  }

  BK.grader = { parseNum, gradeItem, gradeExam };
})();
