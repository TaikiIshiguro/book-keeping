/* 問題文・解答欄の描画（本試験・練習・解説で共用） */
(function () {
  'use strict';

  const esc = BK.esc;

  function emptyAnswer(item) {
    if (item.type === 'journal') {
      const n = item.rows || 4;
      return { rows: Array.from({ length: n }, () => ({ da: '', dm: '', ca: '', cm: '' })) };
    }
    return { values: {} };
  }

  function isAnswered(item, ans) {
    if (!ans) return false;
    if (item.type === 'journal') return ans.rows.some((r) => r.da || r.dm || r.ca || r.cm);
    return Object.values(ans.values).some((v) => v !== '' && v != null && v !== false);
  }

  /* ---------- 問題文（左ペイン） ---------- */

  function problemHTML(q, item) {
    const head = q.instruction ? `<div class="instruction">${q.instruction}</div>` : '';
    const label = q.items.length > 1 ? `<div class="item-label">${esc(item.label)}</div>` : '';
    return `${head}${label}<div class="problem-text">${item.text}</div>`;
  }

  /* ---------- 解答欄（右ペイン） ---------- */

  function amountDisplay(v) {
    const n = BK.grader.parseNum(v);
    return n == null || isNaN(n) ? v || '' : BK.fmtNum(n);
  }

  function accountSelect(item, value, attrs, disabled) {
    const opts = ['<option value=""></option>']
      .concat(item.choices.map((c) => `<option value="${esc(c)}"${c === value ? ' selected' : ''}>${esc(c)}</option>`))
      .join('');
    return `<select class="acc" ${attrs}${disabled ? ' disabled' : ''} aria-label="勘定科目">${opts}</select>`;
  }

  function journalHTML(item, ans, opts) {
    const ro = !!opts.readonly;
    const rows = ans.rows
      .map(
        (r, i) => `
        <tr>
          <td>${accountSelect(item, r.da, `data-r="${i}" data-f="da"`, ro)}</td>
          <td><input class="amount" type="text" inputmode="numeric" autocomplete="off" data-r="${i}" data-f="dm" value="${esc(amountDisplay(r.dm))}"${ro ? ' disabled' : ''} aria-label="借方金額"></td>
          <td>${accountSelect(item, r.ca, `data-r="${i}" data-f="ca"`, ro)}</td>
          <td><input class="amount" type="text" inputmode="numeric" autocomplete="off" data-r="${i}" data-f="cm" value="${esc(amountDisplay(r.cm))}"${ro ? ' disabled' : ''} aria-label="貸方金額"></td>
        </tr>`
      )
      .join('');
    return `
      <table class="journal">
        <thead>
          <tr><th colspan="2">借方</th><th colspan="2">貸方</th></tr>
          <tr><th class="w-acc">科目</th><th>金額</th><th class="w-acc">科目</th><th>金額</th></tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>`;
  }

  function blankHTML(id, spec, value, opts) {
    const ro = !!opts.readonly;
    const res = opts.result;
    let cls = 'blank';
    if (res) cls += res.blanks[id] ? ' ok' : ' ng';
    const w = spec.width ? ` style="width:${spec.width}"` : '';
    let field;
    if (spec.type === 'check') {
      field = `<input class="${cls} chk" type="checkbox" data-b="${id}"${value ? ' checked' : ''}${ro ? ' disabled' : ''} aria-label="${esc(spec.label || id)}">`;
      if (res && !res.blanks[id]) field += `<span class="correct-ans">正解：${spec.answer ? '○' : '空欄'}</span>`;
      return `<span class="blank-wrap">${field}</span>`;
    } else if (spec.type === 'select') {
      const o = ['<option value=""></option>']
        .concat(spec.options.map((c) => `<option value="${esc(c)}"${c === value ? ' selected' : ''}>${esc(c)}</option>`))
        .join('');
      field = `<select class="${cls}" data-b="${id}"${w}${ro ? ' disabled' : ''}>${o}</select>`;
    } else if (spec.type === 'num') {
      field = `<input class="${cls} amount" type="text" inputmode="numeric" autocomplete="off" data-b="${id}" value="${esc(amountDisplay(value))}"${w}${ro ? ' disabled' : ''}>`;
    } else {
      field = `<input class="${cls}" type="text" autocomplete="off" data-b="${id}" value="${esc(value || '')}"${w}${ro ? ' disabled' : ''}>`;
    }
    if (res && !res.blanks[id]) {
      const a = Array.isArray(spec.answer) ? spec.answer[0] : spec.answer;
      const shown = a === null ? '（空欄）' : spec.type === 'num' ? BK.fmtNum(a) : a;
      field += `<span class="correct-ans">正解：${esc(shown)}</span>`;
    }
    return `<span class="blank-wrap">${field}</span>`;
  }

  function formHTML(item, ans, opts) {
    return `<div class="form-answer">${item.form.replace(/\[\[([\w-]+)\]\]/g, (_, id) =>
      blankHTML(id, item.blanks[id], ans.values[id], opts)
    )}</div>`;
  }

  function answerHTML(item, ans, opts) {
    opts = opts || {};
    ans = ans || emptyAnswer(item);
    return item.type === 'journal' ? journalHTML(item, ans, opts) : formHTML(item, ans, opts);
  }

  /** 入力イベントを結び付ける。onChange(newAns) で呼び出し元に通知 */
  function bindAnswer(container, item, ans, onChange) {
    container.addEventListener('input', (e) => {
      const t = e.target;
      if (item.type === 'journal' && t.dataset.r != null) {
        ans.rows[+t.dataset.r][t.dataset.f] = t.value;
        onChange(ans);
      } else if (t.dataset.b) {
        ans.values[t.dataset.b] = t.type === 'checkbox' ? t.checked : t.value;
        onChange(ans);
      }
    });
    // 金額欄：フォーカス中はカンマなし、離れたらカンマ区切りで表示
    container.addEventListener('focusin', (e) => {
      const t = e.target;
      if (t.classList && t.classList.contains('amount')) t.value = t.value.replace(/,/g, '');
    });
    container.addEventListener('focusout', (e) => {
      const t = e.target;
      if (t.classList && t.classList.contains('amount')) t.value = amountDisplay(t.value);
    });
  }

  /* ---------- 正解・解説 ---------- */

  function correctJournalHTML(item) {
    const n = Math.max(item.answer.debit.length, item.answer.credit.length);
    let rows = '';
    for (let i = 0; i < n; i++) {
      const d = item.answer.debit[i];
      const c = item.answer.credit[i];
      rows += `<tr>
        <td>${d ? esc(d[0]) : ''}</td><td class="num">${d ? BK.fmtNum(d[1]) : ''}</td>
        <td>${c ? esc(c[0]) : ''}</td><td class="num">${c ? BK.fmtNum(c[1]) : ''}</td>
      </tr>`;
    }
    return `
      <table class="journal correct">
        <thead>
          <tr><th colspan="2">借方</th><th colspan="2">貸方</th></tr>
          <tr><th class="w-acc">科目</th><th>金額</th><th class="w-acc">科目</th><th>金額</th></tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>`;
  }

  function explanationHTML(item, result) {
    const mark = result.correct
      ? '<span class="mark ok">正解</span>'
      : result.score > 0
        ? '<span class="mark part">部分正解</span>'
        : '<span class="mark ng">不正解</span>';
    const pts = `<span class="pts">${result.score} / ${result.max}点</span>`;
    const correct = item.type === 'journal' ? `<div class="sub-h">正解</div>${correctJournalHTML(item)}` : '';
    const exp = item.explanation ? `<div class="sub-h">解説</div><div class="explanation">${item.explanation}</div>` : '';
    return `<div class="review-box"><div class="review-head">${mark}${pts}</div>${correct}${exp}</div>`;
  }

  BK.render = {
    emptyAnswer,
    isAnswered,
    problemHTML,
    answerHTML,
    bindAnswer,
    correctJournalHTML,
    explanationHTML,
  };
})();
