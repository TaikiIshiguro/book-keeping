/* 画面遷移（ハッシュルーティング）とトップ・開始・履歴画面 */
(function () {
  'use strict';

  const esc = BK.esc;
  const app = document.getElementById('app');
  let currentView = null;
  let selectedGrade = 3;

  function pageShell(inner) {
    return `
      <div class="page">
        <header class="page-header">
          <a href="#/" class="brand">日商簿記 模擬試験</a>
          <nav><a href="#/">試験一覧</a><a href="#/history">成績履歴</a></nav>
        </header>
        <main class="page-body">${inner}</main>
      </div>`;
  }

  function showError(msg) {
    app.innerHTML = pageShell(`<h1>エラー</h1><p>${esc(msg)}</p><p><a href="#/">試験一覧へ戻る</a></p>`);
  }

  /* ---------- トップ（試験一覧） ---------- */

  function home() {
    const g = BK.GRADES[selectedGrade];
    const list = BK.catalog.filter((e) => e.grade === selectedGrade);
    const rows = list.length
      ? list
          .map((e) => {
            const best = BK.store.bestScore(e.id);
            const count = BK.store.attemptCount(e.id);
            const resume = BK.store.progress(e.id) ? '<span class="badge">中断中</span>' : '';
            const practice = e.questions
              .map((title, qi) => `<a class="btn btn-sm" href="#/practice/${e.id}/${qi}">${esc(title)}</a>`)
              .join('');
            return `
              <tr>
                <th class="exam-name">第${e.number}回 ${resume}</th>
                <td class="num">${best == null ? '—' : `${best}点`}${best != null && best >= g.passScore ? ' <span class="badge pass">合格</span>' : ''}</td>
                <td class="num">${count}回</td>
                <td><a class="btn btn-primary btn-sm" href="#/start/${e.id}">本試験モード</a></td>
                <td class="practice-links">${practice}</td>
              </tr>`;
          })
          .join('')
      : `<tr><td colspan="5" class="empty">この級の問題は準備中です。</td></tr>`;

    app.innerHTML = pageShell(`
      <h1>日商簿記 模擬試験（CBT形式）</h1>
      <p class="lead">日商簿記検定ネット試験（CBT）の形式を再現した模擬試験です。問題はすべてオリジナルで、2022年度適用の出題区分表に準拠しています。</p>
      <div class="grade-tabs" role="tablist">
        ${Object.entries(BK.GRADES)
          .sort((a, b) => b[0] - a[0])
          .map(
            ([k, v]) =>
              `<button role="tab" class="grade-tab${+k === selectedGrade ? ' active' : ''}" data-grade="${k}" aria-selected="${+k === selectedGrade}">${v.label}</button>`
          )
          .join('')}
      </div>
      <p class="grade-info">試験時間 ${g.timeLimit}分 ／ 100点満点 ／ 合格基準 ${g.passScore}点以上</p>
      <table class="table exam-table">
        <thead><tr><th>回</th><th>最高点</th><th>受験回数</th><th>本試験</th><th>練習（大問ごと・時間制限なし）</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    `);
    app.querySelectorAll('[data-grade]').forEach((b) =>
      b.addEventListener('click', () => {
        selectedGrade = +b.dataset.grade;
        home();
      })
    );
  }

  /* ---------- 試験開始前の確認画面 ---------- */

  function start(exam) {
    const g = BK.GRADES[exam.grade];
    const progress = BK.store.progress(exam.id);
    const qRows = exam.questions
      .map((q) => `<tr><th>${esc(q.title)}</th><td>${esc(q.summary || '')}</td><td class="num">${q.points}点</td></tr>`)
      .join('');
    app.innerHTML = pageShell(`
      <h1>日商簿記${esc(g.label)}　${esc(exam.title)}</h1>
      <div class="start-box">
        <table class="table">
          <thead><tr><th>大問</th><th>内容</th><th>配点</th></tr></thead>
          <tbody>${qRows}</tbody>
        </table>
        <ul class="rules">
          <li>試験時間は <strong>${g.timeLimit}分</strong> です。開始と同時に残り時間のカウントが始まり、0になると自動的に採点されます。</li>
          <li>画面下部の「第1問」「第2問」…のボタンで大問を切り替えます。好きな順番で解答できます。試験を終えるときは画面右下の「試験終了」ボタンを押してください。</li>
          <li>大問の中の小問は、画面上部の番号ボタンで切り替えます。解答した小問は色が変わり、「見直し」にチェックを付けると印が付きます。</li>
          <li>金額は数字のみで入力してください。文字・円マーク・カンマは入力しません（カンマは表示時に自動で付きます）。</li>
          <li>仕訳問題で、同じ勘定科目を借方（または貸方）で2回使うと不正解になります。1行で収まる場合は2行目以降を空欄にしてください。</li>
          <li>途中で画面を閉じても、解答と残り時間はこのブラウザに保存され、続きから再開できます。</li>
          <li>計算用紙・電卓はお手元のものをご利用ください。</li>
        </ul>
        <div class="actions">
          ${
            progress
              ? `<button class="btn btn-primary" id="btn-resume">続きから再開（残り ${BK.fmtTime(progress.remaining)}）</button>
                 <button class="btn" id="btn-new">最初から受験する</button>`
              : `<button class="btn btn-primary" id="btn-new">試験を開始する</button>`
          }
          <a class="btn" href="#/">戻る</a>
        </div>
      </div>
    `);
    const begin = (resume) => {
      if (!resume) BK.store.clearProgress(exam.id);
      location.hash = `#/exam/${exam.id}`;
    };
    const r = document.getElementById('btn-resume');
    if (r) r.onclick = () => begin(true);
    document.getElementById('btn-new').onclick = () => {
      if (progress) {
        BK.modal({
          title: '最初から受験',
          body: '<p>中断中の解答は破棄されます。よろしいですか？</p>',
          buttons: [{ label: 'キャンセル' }, { label: '最初から受験する', primary: true, onClick: () => begin(false) }],
        });
      } else {
        begin(false);
      }
    };
  }

  /* ---------- 成績履歴 ---------- */

  function history() {
    const list = BK.store.history();
    const rows = list.length
      ? list
          .map((r) => {
            const e = BK.catalogEntry(r.examId);
            const g = BK.GRADES[r.grade];
            const name = e ? `${g.label} 第${e.number}回` : r.examId;
            const target =
              r.mode === 'exam' ? '本試験' : `練習（${e ? esc(e.questions[r.qIndices[0]]) : ''}）`;
            const judge =
              r.mode === 'exam'
                ? r.score >= g.passScore
                  ? '<span class="badge pass">合格</span>'
                  : '<span class="badge fail">不合格</span>'
                : '';
            return `
              <tr>
                <td>${BK.fmtDate(r.date)}</td>
                <td>${esc(name)}</td>
                <td>${target}</td>
                <td class="num">${r.score} / ${r.max}</td>
                <td>${judge}</td>
                <td>${r.usedSec != null ? BK.fmtTime(r.usedSec) : '—'}</td>
                <td><a class="btn btn-sm" href="#/result/${r.id}">解答・解説</a>
                    <button class="btn btn-sm btn-ghost" data-del="${r.id}">削除</button></td>
              </tr>`;
          })
          .join('')
      : `<tr><td colspan="7" class="empty">まだ受験記録はありません。</td></tr>`;

    app.innerHTML = pageShell(`
      <h1>成績履歴</h1>
      <p class="note">履歴はこのブラウザ（localStorage）にのみ保存されます。</p>
      <table class="table history-table">
        <thead><tr><th>日時</th><th>試験</th><th>種別</th><th>得点</th><th>判定</th><th>所要時間</th><th></th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
      ${list.length ? '<div class="actions"><button class="btn" id="btn-clear">履歴をすべて削除</button></div>' : ''}
    `);
    app.querySelectorAll('[data-del]').forEach((b) =>
      b.addEventListener('click', () =>
        BK.modal({
          title: '履歴の削除',
          body: '<p>この記録を削除します。元に戻せません。</p>',
          buttons: [
            { label: 'キャンセル' },
            { label: '削除する', primary: true, onClick: () => (BK.store.deleteHistory(b.dataset.del), history()) },
          ],
        })
      )
    );
    const c = document.getElementById('btn-clear');
    if (c)
      c.onclick = () =>
        BK.modal({
          title: '履歴をすべて削除',
          body: '<p>すべての受験記録を削除します。元に戻せません。</p>',
          buttons: [
            { label: 'キャンセル' },
            { label: 'すべて削除する', primary: true, onClick: () => (BK.store.clearHistory(), history()) },
          ],
        });
  }

  /* ---------- ルーター ---------- */

  function withExam(id, fn) {
    app.innerHTML = pageShell('<p class="loading">読み込み中…</p>');
    BK.loadExam(id)
      .then(fn)
      .catch((e) => showError(e.message));
  }

  function route() {
    if (currentView && currentView.destroy) currentView.destroy();
    currentView = null;
    BK.closeModal();
    document.body.classList.remove('in-exam');

    const parts = location.hash.replace(/^#\/?/, '').split('/');
    const [page, id, arg] = parts;

    switch (page) {
      case '':
        return home();
      case 'history':
        return history();
      case 'start':
        return withExam(id, start);
      case 'exam':
        return withExam(id, (exam) => {
          document.body.classList.add('in-exam');
          // 保存済みの途中経過があれば常に再開する（再読み込みで解答が消えないように）。
          // 「最初から受験する」は開始画面で途中経過を削除してから遷移する。
          currentView = BK.runExam(exam, { mode: 'exam', resume: true });
        });
      case 'practice':
        return withExam(id, (exam) => {
          const q = +arg || 0;
          if (!exam.questions[q]) return showError('指定された大問がありません。');
          document.body.classList.add('in-exam');
          currentView = BK.runExam(exam, { mode: 'practice', qIndex: q });
        });
      case 'result': {
        const rec = BK.store.getHistory(id);
        if (!rec) return showError('記録が見つかりません。');
        return withExam(rec.examId, (exam) => BK.showResult(exam, rec));
      }
      default:
        return showError('ページが見つかりません。');
    }
  }

  window.addEventListener('hashchange', route);
  route();
})();
