/* 問題データ作成用のヘルパー（data/*.js から利用） */
(function () {
  'use strict';

  const fmt = (n) => Number(n).toLocaleString('ja-JP');

  /** 仕訳問題 */
  function J(text, choices, debit, credit, explanation, opts) {
    return Object.assign(
      {
        type: 'journal',
        text: `<p>${text}</p>`,
        choices,
        rows: 4,
        points: 3,
        answer: { debit, credit },
        explanation,
      },
      opts || {}
    );
  }

  /** 空欄の定義。points を数値で渡すと個別配点、文字列で渡すとグループ名 */
  function num(answer, pointsOrGroup, extra) {
    const b = { type: 'num', answer };
    if (typeof pointsOrGroup === 'string') b.group = pointsOrGroup;
    else b.points = pointsOrGroup || 0;
    return Object.assign(b, extra || {});
  }

  /**
   * 試算表（問題文用）。rows: [借方金額|null, 勘定科目, 貸方金額|null]
   * 貸借不一致ならコンソールに警告する。
   */
  function trialBalance(title, rows) {
    let d = 0;
    let c = 0;
    const body = rows
      .map(([dr, name, cr]) => {
        d += dr || 0;
        c += cr || 0;
        return `<tr><td class="num">${dr ? fmt(dr) : ''}</td><td>${name}</td><td class="num">${cr ? fmt(cr) : ''}</td></tr>`;
      })
      .join('');
    if (d !== c) console.warn(`試算表「${title}」の貸借が一致しません: ${d} / ${c}`);
    return `
      <p class="data-h">${title}</p>
      <table>
        <thead><tr><th>借方</th><th>勘定科目</th><th>貸方</th></tr></thead>
        <tbody>${body}<tr><th class="num">${fmt(d)}</th><th>合計</th><th class="num">${fmt(c)}</th></tr></tbody>
      </table>`;
  }

  /**
   * 解答欄としての試算表。rows: [借方, 勘定科目, 貸方]
   * 借方・貸方は「数値（記入済み）」「null（空白）」または { id, a: 正解, p: 配点 or グループ名 }。
   * blanks に空欄定義を追加し、HTML を返す。正解ベースで貸借一致を確認する。
   */
  function trialBalanceForm(rows, blanks, opts) {
    opts = opts || {};
    let d = 0;
    let c = 0;
    const cell = (v) => {
      if (v == null) return '<td></td>';
      if (typeof v === 'number') return `<td class="num">${fmt(v)}</td>`;
      blanks[v.id] = num(v.a, v.p);
      return `<td>[[${v.id}]]</td>`;
    };
    const val = (v) => (v == null ? 0 : typeof v === 'number' ? v : v.a);
    const body = rows
      .map(([dr, name, cr]) => {
        d += val(dr);
        c += val(cr);
        return `<tr>${cell(dr)}<td>${name}</td>${cell(cr)}</tr>`;
      })
      .join('');
    if (d !== c) console.warn(`解答欄の試算表の貸借が一致しません: ${d} / ${c}`);
    const total = opts.hideTotal
      ? '<tr><th></th><th>合計</th><th></th></tr>'
      : `<tr><th class="num">${fmt(d)}</th><th>合計</th><th class="num">${fmt(c)}</th></tr>`;
    return `
      <table class="tb">
        <thead><tr><th>借方</th><th>勘定科目</th><th>貸方</th></tr></thead>
        <tbody>${body}${total}</tbody>
      </table>`;
  }

  BK.B = { J, num, fmt, trialBalance, trialBalanceForm };
})();
