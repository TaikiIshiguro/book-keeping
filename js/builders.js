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

  /**
   * 決算整理の計算機。決算整理前残高試算表と決算整理仕訳から、
   * 整理後の残高・修正記入額を自動計算し、解答の数値を作る（手計算ミス防止）。
   *   const c = closing('ラベル', [[借方, '科目', 貸方], ...]);
   *   c.adj(1, [['仕入', 280000]], [['繰越商品', 280000]]);
   *   c.bal('仕入')      // 整理後の借方残高（貸方残高ならマイナス）
   */
  function closing(label, preRows) {
    const order = [];
    const pre = {};
    const adjD = {};
    const adjC = {};
    const entries = [];
    let td = 0;
    let tc = 0;
    preRows.forEach(([d, name, c]) => {
      order.push(name);
      pre[name] = (d || 0) - (c || 0);
      td += d || 0;
      tc += c || 0;
    });
    const all = order.slice();
    if (td !== tc) console.warn(`[${label}] 決算整理前残高試算表の貸借が一致しません: ${td} / ${tc}`);

    const api = {
      preRows,
      order,
      adj(no, dr, cr) {
        const sd = dr.reduce((a, r) => a + r[1], 0);
        const sc = cr.reduce((a, r) => a + r[1], 0);
        if (sd !== sc) console.warn(`[${label}] 決算整理仕訳 ${no} の貸借が一致しません: ${sd} / ${sc}`);
        dr.forEach(([n, v]) => {
          adjD[n] = (adjD[n] || 0) + v;
          if (!all.includes(n)) all.push(n);
        });
        cr.forEach(([n, v]) => {
          adjC[n] = (adjC[n] || 0) + v;
          if (!all.includes(n)) all.push(n);
        });
        entries.push({ no, dr, cr });
        return api;
      },
      pre: (n) => pre[n] || 0,
      adjD: (n) => adjD[n] || 0,
      adjC: (n) => adjC[n] || 0,
      bal: (n) => (pre[n] || 0) + (adjD[n] || 0) - (adjC[n] || 0),
      abs: (n) => Math.abs(api.bal(n)),
      /** 整理後に残高がある全科目 */
      names: () => all.filter((n) => api.bal(n) !== 0),
      /** 収益・費用の科目一覧から当期純利益（貸方超過額）を計算 */
      profit: (plNames) => -plNames.reduce((a, n) => a + api.bal(n), 0),
      tbHTML: (title) => trialBalance(title, preRows),
      /** 解説用の決算整理仕訳の表 */
      entriesHTML() {
        const body = entries
          .map(({ no, dr, cr }) => {
            const n = Math.max(dr.length, cr.length);
            let rows = '';
            for (let i = 0; i < n; i++) {
              const d = dr[i];
              const c = cr[i];
              rows += `<tr>${i === 0 ? `<td rowspan="${n}">${no}</td>` : ''}<td>${d ? d[0] : ''}</td><td class="num">${d ? fmt(d[1]) : ''}</td><td>${c ? c[0] : ''}</td><td class="num">${c ? fmt(c[1]) : ''}</td></tr>`;
            }
            return rows;
          })
          .join('');
        return `<p class="sub-h">決算整理仕訳</p><table><thead><tr><th></th><th>借方</th><th class="num">金額</th><th>貸方</th><th class="num">金額</th></tr></thead><tbody>${body}</tbody></table>`;
      },
    };
    return api;
  }

  /**
   * 精算表の解答欄。rows: [{ name, type: 'bs'|'pl', p: 配点 }]
   * 試算表欄は closing の整理前残高から記入済みで表示。修正記入・損益計算書・貸借対照表の各欄は
   * すべて入力欄で、行ごと（記入不要欄が空欄であることも含む）に採点する。
   * 整理前試算表にない科目（追加科目）は試算表合計の下に並べる。
   */
  function worksheet(c, rows, blanks, groups, opts) {
    opts = opts || {};
    const W = opts.width || '5.2em';
    const cell = (id, answer, g) => {
      blanks[id] = num(answer || null, g, { width: W });
      return `<td>[[${id}]]</td>`;
    };
    let plD = 0;
    let plC = 0;
    let bsD = 0;
    let bsC = 0;
    let tbD = 0;
    let tbC = 0;
    const line = (r, i) => {
      const g = 'r' + i;
      groups[g] = r.p || 0;
      const pre = c.pre(r.name);
      const bal = c.bal(r.name);
      const d = bal > 0 ? bal : 0;
      const cr = bal < 0 ? -bal : 0;
      if (r.type === 'pl') {
        plD += d;
        plC += cr;
      } else {
        bsD += d;
        bsC += cr;
      }
      const inTb = c.order.includes(r.name);
      if (inTb) {
        tbD += pre > 0 ? pre : 0;
        tbC += pre < 0 ? -pre : 0;
      }
      return `<tr><td class="ws-name">${r.name}</td>
        <td class="num">${inTb && pre > 0 ? fmt(pre) : ''}</td><td class="num">${inTb && pre < 0 ? fmt(-pre) : ''}</td>
        ${cell(`w${i}_ad`, c.adjD(r.name), g)}${cell(`w${i}_ac`, c.adjC(r.name), g)}
        ${cell(`w${i}_pd`, r.type === 'pl' ? d : 0, g)}${cell(`w${i}_pc`, r.type === 'pl' ? cr : 0, g)}
        ${cell(`w${i}_bd`, r.type === 'bs' ? d : 0, g)}${cell(`w${i}_bc`, r.type === 'bs' ? cr : 0, g)}</tr>`;
    };
    const tbRows = rows.filter((r) => c.order.includes(r.name));
    const addRows = rows.filter((r) => !c.order.includes(r.name));
    c.order.forEach((n) => {
      if (!rows.some((r) => r.name === n)) console.warn(`精算表に試算表の科目「${n}」がありません`);
    });
    let i = 0;
    const tbHtml = tbRows.map((r) => line(r, i++)).join('');
    const addHtml = addRows.map((r) => line(r, i++)).join('');
    if (tbD !== tbC) console.warn(`精算表の試算表欄の貸借が一致しません: ${tbD} / ${tbC}`);
    // 当期純利益（純損失）
    const ni = plC - plD;
    const gNi = 'rni';
    groups[gNi] = opts.niPoints || 0;
    const niCells = (k, v) => {
      blanks[`ni_${k}`] = num(v || null, gNi, { width: W });
      return `<td>[[ni_${k}]]</td>`;
    };
    if (bsD !== bsC + ni) console.warn(`精算表の貸借対照表欄が一致しません: ${bsD} / ${bsC + ni}`);
    const niRow = `<tr><td class="ws-name">${ni >= 0 ? '当期純利益' : '当期純損失'}</td><td></td><td></td><td></td><td></td>
      ${niCells('pd', ni > 0 ? ni : 0)}${niCells('pc', ni < 0 ? -ni : 0)}${niCells('bd', ni < 0 ? -ni : 0)}${niCells('bc', ni > 0 ? ni : 0)}</tr>`;
    return {
      netIncome: ni,
      html: `
        <table class="worksheet">
          <thead>
            <tr><th rowspan="2">勘定科目</th><th colspan="2">残高試算表</th><th colspan="2">修正記入</th><th colspan="2">損益計算書</th><th colspan="2">貸借対照表</th></tr>
            <tr><th>借方</th><th>貸方</th><th>借方</th><th>貸方</th><th>借方</th><th>貸方</th><th>借方</th><th>貸方</th></tr>
          </thead>
          <tbody>
            ${tbHtml}
            <tr class="ws-total"><td></td><td class="num">${fmt(tbD)}</td><td class="num">${fmt(tbC)}</td><td colspan="6"></td></tr>
            ${addHtml}
            ${niRow}
          </tbody>
        </table>`,
    };
  }

  /**
   * closing の整理後残高から、決算整理後残高試算表の解答欄を作る。
   * rows: [{ name, p }]（p を省略すると記入済みで表示、数値なら配点、文字列ならグループ名）
   */
  function adjustedTrialBalanceForm(c, rows, blanks, opts) {
    c.names().forEach((n) => {
      if (!rows.some((r) => r.name === n)) console.warn(`決算整理後残高試算表に「${n}」がありません`);
    });
    let i = 0;
    const tbRows = rows.map((r) => {
      const v = c.bal(r.name);
      if (v === 0) console.warn(`決算整理後残高試算表：「${r.name}」の残高がゼロです`);
      const val = r.p === undefined ? Math.abs(v) : { id: `t${i++}`, a: Math.abs(v), p: r.p };
      return v > 0 ? [val, r.name, null] : [null, r.name, val];
    });
    return trialBalanceForm(tbRows, blanks, opts);
  }

  /** 3級の試験データを標準の大問構成で登録する */
  function exam3({ number, q1, q2, q2summary, q3, q3summary }) {
    BK.registerExam({
      id: 'g3-' + String(number).padStart(2, '0'),
      grade: 3,
      number,
      title: `第${number}回`,
      questions: [
        {
          title: '第1問',
          points: 45,
          summary: '仕訳（15問）',
          instruction:
            '下記の取引について仕訳しなさい。ただし、勘定科目は、各取引の下の勘定科目から最も適当と思われるものを選び、正しく記入すること。なお、消費税は指示された取引のみ考慮すること。',
          items: q1,
        },
        { title: '第2問', points: 20, summary: q2summary, instruction: '次の各問いに答えなさい。', items: q2 },
        { title: '第3問', points: 35, summary: q3summary, instruction: '', items: [q3] },
      ],
    });
  }

  /** T字勘定（勘定記入問題の解答欄）。left/right: [[日付, 摘要, 金額], ...]（[[id]] を含めてよい） */
  function tAccount(title, left, right) {
    const n = Math.max(left.length, right.length);
    const cell = (v) => (typeof v === 'number' ? `<td class="num">${fmt(v)}</td>` : `<td>${v == null ? '' : v}</td>`);
    let rows = '';
    for (let i = 0; i < n; i++) {
      const l = left[i] || ['', '', ''];
      const r = right[i] || ['', '', ''];
      rows += `<tr>${l.map(cell).join('')}${r.map(cell).join('')}</tr>`;
    }
    return `
      <p><strong>${title}</strong></p>
      <table>
        <thead><tr><th>日付</th><th>摘要</th><th>借方</th><th>日付</th><th>摘要</th><th>貸方</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>`;
  }

  /** 2級の仕訳問題（1問4点） */
  function J2(text, choices, debit, credit, explanation, opts) {
    return J(text, choices, debit, credit, explanation, Object.assign({ points: 4 }, opts || {}));
  }

  const G2_JOURNAL_INSTRUCTION =
    '下記の各取引について仕訳しなさい。ただし、勘定科目は、設問ごとに最も適当と思われるものを選ぶこと。';

  /** 2級の試験データを標準の大問構成で登録する */
  function exam2({ number, q1, q2, q2summary, q3, q3summary, q4, q4summary, q5, q5summary }) {
    BK.registerExam({
      id: 'g2-' + String(number).padStart(2, '0'),
      grade: 2,
      number,
      title: `第${number}回`,
      questions: [
        { title: '第1問', points: 20, summary: '仕訳（5問）', instruction: G2_JOURNAL_INSTRUCTION, items: q1 },
        { title: '第2問', points: 20, summary: q2summary, instruction: '', items: q2 },
        { title: '第3問', points: 20, summary: q3summary, instruction: '', items: q3 },
        {
          title: '第4問',
          points: 28,
          summary: q4summary,
          instruction:
            '(1) は工業簿記の取引について仕訳しなさい。勘定科目は、設問ごとに最も適当と思われるものを選ぶこと。(2) は問題文の指示にしたがって解答しなさい。',
          items: q4,
        },
        { title: '第5問', points: 12, summary: q5summary, instruction: '', items: q5 },
      ],
    });
  }

  /**
   * 財務諸表の「（　）費用」のように科目名の一部を空欄にする。
   * list: [[金額の空欄id, 科目名の空欄id, 正解, 選択肢]]。科目名と金額の両方が正しい場合に、元の配点で得点。
   */
  function labelBlanks(item, list) {
    item.groups = item.groups || {};
    list.forEach(([id, lid, answer, options]) => {
      const b = item.blanks[id];
      const g = 'L_' + id;
      item.groups[g] = b.points || 0;
      delete b.points;
      b.group = g;
      item.blanks[lid] = { type: 'select', options, answer, group: g, width: '5em' };
    });
  }

  BK.B = {
    labelBlanks,
    J,
    J2,
    num,
    fmt,
    trialBalance,
    trialBalanceForm,
    closing,
    worksheet,
    adjustedTrialBalanceForm,
    exam3,
    exam2,
    tAccount,
    G2_JOURNAL_INSTRUCTION,
  };
})();
