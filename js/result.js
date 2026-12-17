/* 採点結果・解説画面 */
(function () {
  'use strict';

  const esc = BK.esc;

  BK.showResult = function (exam, record) {
    const app = document.getElementById('app');
    const grade = BK.GRADES[exam.grade];
    const graded = BK.grader.gradeExam(exam, record.answers || {});
    const isExam = record.mode === 'exam';
    const passed = record.score >= grade.passScore;

    const summaryRows = record.qIndices
      .map((q) => {
        const g = graded.questions[q];
        return `<tr><th>${esc(exam.questions[q].title)}</th><td class="num">${g.score}</td><td class="num">${g.max}</td></tr>`;
      })
      .join('');

    const verdict = isExam
      ? `<div class="verdict ${passed ? 'pass' : 'fail'}">${passed ? '合格' : '不合格'}<small>（合格基準 ${grade.passScore}点以上）</small></div>`
      : `<div class="verdict practice">練習モード</div>`;

    const sections = record.qIndices
      .map((q) => {
        const Q = exam.questions[q];
        const items = Q.items
          .map((item, i) => {
            const r = graded.questions[q].items[i];
            const ans = (record.answers || {})[`${q}-${i}`];
            const label = item.label || (item.type === 'journal' ? `問${i + 1}` : '');
            const mark = r.correct ? '<span class="mark ok">○</span>' : r.score > 0 ? '<span class="mark part">△</span>' : '<span class="mark ng">×</span>';
            return `
              <details class="review-item"${r.correct ? '' : ' open'}>
                <summary>${mark}<span class="ri-label">${esc(Q.title)} ${esc(label)}</span><span class="pts">${r.score} / ${r.max}点</span></summary>
                <div class="review-grid">
                  <div class="review-problem">${BK.render.problemHTML({ items: [item] }, item)}</div>
                  <div class="review-answer">
                    <div class="sub-h">あなたの解答</div>
                    ${BK.render.answerHTML(item, ans, { readonly: true, result: item.type === 'form' ? r : null })}
                    ${BK.render.explanationHTML(item, r)}
                  </div>
                </div>
              </details>`;
          })
          .join('');
        return `<section class="review-section"><h2>${esc(Q.title)}（${graded.questions[q].score} / ${Q.points}点）</h2>${items}</section>`;
      })
      .join('');

    const retry = isExam
      ? `<a class="btn btn-primary" href="#/start/${exam.id}">もう一度受験する</a>`
      : `<a class="btn btn-primary" href="#/practice/${exam.id}/${record.qIndices[0]}">もう一度練習する</a>`;

    app.innerHTML = `
      <div class="page">
        <header class="page-header">
          <a href="#/" class="brand">日商簿記 模擬試験</a>
          <nav><a href="#/">試験一覧</a><a href="#/history">成績履歴</a></nav>
        </header>
        <main class="page-body">
          <h1>採点結果　日商簿記${esc(grade.label)} ${esc(exam.title)}</h1>
          <div class="result-summary">
            <div class="score-box">
              <div class="score"><span>${record.score}</span> / ${record.max}点</div>
              ${verdict}
              <div class="meta">${BK.fmtDate(record.date)}${record.usedSec != null ? `　所要時間 ${BK.fmtTime(record.usedSec)}` : ''}</div>
            </div>
            <table class="table score-table">
              <thead><tr><th>大問</th><th>得点</th><th>配点</th></tr></thead>
              <tbody>${summaryRows}</tbody>
            </table>
          </div>
          <div class="actions">${retry}<a class="btn" href="#/">試験一覧へ</a></div>
          <h2 class="section-h">解答と解説</h2>
          <p class="note">不正解の問題は最初から開いています。見出しをクリックすると開閉できます。</p>
          ${sections}
        </main>
      </div>`;
    window.scrollTo(0, 0);
  };
})();
