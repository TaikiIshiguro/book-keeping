/* 試験画面（本試験モード・練習モード） */
(function () {
  'use strict';

  const esc = BK.esc;

  /**
   * @param {object} exam    試験データ
   * @param {object} opts    { mode: 'exam'|'practice', qIndex?: number, resume?: boolean }
   * @returns {{destroy: Function}}
   */
  BK.runExam = function (exam, opts) {
    const app = document.getElementById('app');
    const grade = BK.GRADES[exam.grade];
    const practice = opts.mode === 'practice';
    const qIndices = practice ? [opts.qIndex] : exam.questions.map((_, i) => i);

    let state;
    const saved = !practice && opts.resume ? BK.store.progress(exam.id) : null;
    if (saved) {
      state = saved;
    } else {
      state = {
        answers: {},
        flags: {},
        cur: { q: qIndices[0], i: 0 },
        remaining: grade.timeLimit * 60,
        startedAt: new Date().toISOString(),
      };
    }
    const checked = {}; // 練習モードで「解答を確認」済みの小問
    let timer = null;
    let finished = false;
    let userResized = false;

    /* ---------- 全体の枠 ---------- */

    const modeLabel = practice ? `練習モード（${exam.questions[opts.qIndex].title}）` : '本試験モード';
    app.innerHTML = `
      <div class="cbt">
        <header class="cbt-header">
          <div class="cbt-title">日商簿記${esc(grade.label)}　${esc(exam.title)}<span class="cbt-mode">${esc(modeLabel)}</span></div>
        </header>
        <nav class="cbt-items" id="items" aria-label="小問"></nav>
        <main class="cbt-main" id="main">
          <section class="pane pane-problem" id="pane-problem">
            <div class="pane-head">問題</div>
            <div class="pane-body" id="problem"></div>
          </section>
          <div class="splitter" id="splitter" role="separator" aria-orientation="vertical" title="ドラッグで幅を変更"></div>
          <section class="pane pane-answer">
            <div class="pane-head">解答</div>
            <div class="pane-body" id="answer"></div>
          </section>
        </main>
        <div class="cbt-tools">
          <button class="btn" id="btn-prev">◀ 前へ</button>
          <label class="flag-toggle"><input type="checkbox" id="chk-flag"> 見直し</label>
          <span class="progress-text" id="progress-text"></span>
          <button class="btn" id="btn-next">次へ ▶</button>
        </div>
        <footer class="cbt-bottom">
          <nav class="cbt-qtabs" id="qtabs" aria-label="大問"></nav>
          <div class="cbt-timer" ${practice ? 'hidden' : ''}>残り時間：<span id="timer">${BK.fmtTime(state.remaining)}</span></div>
          <button class="btn btn-end" id="btn-end">${practice ? '採点して終了' : '試験終了'}</button>
        </footer>
      </div>`;

    const $ = (id) => document.getElementById(id);

    /* ---------- 描画 ---------- */

    const key = (q, i) => `${q}-${i}`;
    const curItem = () => exam.questions[state.cur.q].items[state.cur.i];

    function itemLabel(q, i) {
      const item = exam.questions[q].items[i];
      return item.label || String(i + 1);
    }

    function renderTabs() {
      $('qtabs').innerHTML = qIndices
        .map((q) => {
          const Q = exam.questions[q];
          return `<button class="qtab${q === state.cur.q ? ' active' : ''}" data-q="${q}">${esc(Q.title)}<small>（${Q.points}点）</small></button>`;
        })
        .join('');
      const Q = exam.questions[state.cur.q];
      $('items').innerHTML =
        Q.items.length > 1
          ? Q.items
              .map((item, i) => {
                const k = key(state.cur.q, i);
                const cls = [
                  'item-btn',
                  i === state.cur.i ? 'current' : '',
                  BK.render.isAnswered(item, state.answers[k]) ? 'answered' : '',
                  state.flags[k] ? 'flagged' : '',
                ].join(' ');
                return `<button class="${cls}" data-i="${i}" aria-label="${esc(Q.title)} ${esc(itemLabel(state.cur.q, i))}">${esc(itemLabel(state.cur.q, i))}</button>`;
              })
              .join('')
          : '';
      $('items').hidden = Q.items.length <= 1;
      updateProgress();
    }

    function updateProgress() {
      let total = 0;
      let done = 0;
      let flagged = 0;
      qIndices.forEach((q) =>
        exam.questions[q].items.forEach((item, i) => {
          total++;
          if (BK.render.isAnswered(item, state.answers[key(q, i)])) done++;
          if (state.flags[key(q, i)]) flagged++;
        })
      );
      $('progress-text').textContent = `解答済み ${done} / ${total}　見直し ${flagged}`;
    }

    function renderItem() {
      const Q = exam.questions[state.cur.q];
      const item = curItem();
      const k = key(state.cur.q, state.cur.i);
      if (!state.answers[k]) state.answers[k] = BK.render.emptyAnswer(item);
      const ans = state.answers[k];

      // 精算表など横幅の広い解答欄は、利用者が境界を動かしていなければ解答側を広げる
      if (!userResized) $('pane-problem').style.flexBasis = item.wideAnswer ? '34%' : '';
      $('problem').innerHTML = BK.render.problemHTML(Q, item);
      $('problem').scrollTop = 0;

      const isChecked = practice && checked[k];
      const result = isChecked ? BK.grader.gradeItem(item, ans) : null;
      let html = BK.render.answerHTML(item, ans, { readonly: isChecked, result });
      if (practice) {
        html += isChecked
          ? `<div class="practice-actions"><button class="btn" id="btn-retry">もう一度解く</button></div>${BK.render.explanationHTML(item, result)}`
          : `<div class="practice-actions"><button class="btn btn-primary" id="btn-check">解答を確認</button></div>`;
      }
      // 毎回新しい要素に差し替えて、イベントリスナーが重複しないようにする
      const box = document.createElement('div');
      box.innerHTML = html;
      $('answer').replaceChildren(box);
      $('answer').scrollTop = 0;

      if (!isChecked) {
        BK.render.bindAnswer(box, item, ans, () => {
          save();
          renderTabsLight();
        });
      }
      if (practice) {
        const c = $('btn-check');
        if (c) c.onclick = () => ((checked[k] = true), renderItem());
        const r = $('btn-retry');
        if (r)
          r.onclick = () => {
            checked[k] = false;
            state.answers[k] = BK.render.emptyAnswer(item);
            renderItem();
            renderTabs();
          };
      }

      $('chk-flag').checked = !!state.flags[k];
      const pos = flatIndex();
      $('btn-prev').disabled = pos === 0;
      $('btn-next').disabled = pos === flatList().length - 1;
    }

    /** 入力のたびに全体を描き直すとフォーカスが外れるので、ボタンのクラスだけ更新する */
    function renderTabsLight() {
      const Q = exam.questions[state.cur.q];
      document.querySelectorAll('#items .item-btn').forEach((b) => {
        const i = +b.dataset.i;
        b.classList.toggle('answered', BK.render.isAnswered(Q.items[i], state.answers[key(state.cur.q, i)]));
      });
      updateProgress();
    }

    function flatList() {
      const list = [];
      qIndices.forEach((q) => exam.questions[q].items.forEach((_, i) => list.push({ q, i })));
      return list;
    }
    function flatIndex() {
      return flatList().findIndex((p) => p.q === state.cur.q && p.i === state.cur.i);
    }

    function go(q, i) {
      state.cur = { q, i };
      save();
      renderTabs();
      renderItem();
    }

    /* ---------- 保存・タイマー ---------- */

    function save() {
      if (!practice && !finished) BK.store.saveProgress(exam.id, state);
    }

    function startTimer() {
      if (practice) return;
      timer = setInterval(() => {
        state.remaining -= 1;
        $('timer').textContent = BK.fmtTime(state.remaining);
        $('timer').parentElement.classList.toggle('warn', state.remaining <= 300);
        save();
        if (state.remaining <= 0) {
          finish(true);
        }
      }, 1000);
    }

    /* ---------- 終了・採点 ---------- */

    function unansweredCount() {
      return flatList().filter(({ q, i }) => !BK.render.isAnswered(exam.questions[q].items[i], state.answers[key(q, i)]))
        .length;
    }

    function confirmFinish() {
      const n = unansweredCount();
      const msg = practice
        ? '採点して練習を終了します。よろしいですか？'
        : '試験を終了して採点します。終了後は解答を変更できません。';
      BK.modal({
        title: practice ? '練習の終了' : '試験の終了',
        body: `<p>${msg}</p>${n ? `<p class="warn-text">未解答の問題が ${n} 問あります。</p>` : ''}`,
        buttons: [
          { label: '問題に戻る' },
          { label: practice ? '採点する' : '試験を終了する', primary: true, onClick: () => finish(false) },
        ],
      });
    }

    function finish(timeUp) {
      if (finished) return;
      finished = true;
      clearInterval(timer);
      const graded = BK.grader.gradeExam(exam, state.answers);
      const usedQ = qIndices;
      const score = usedQ.reduce((a, q) => a + graded.questions[q].score, 0);
      const max = usedQ.reduce((a, q) => a + exam.questions[q].points, 0);
      const record = {
        id: BK.uid(),
        examId: exam.id,
        grade: exam.grade,
        mode: opts.mode,
        qIndices: usedQ,
        date: new Date().toISOString(),
        score,
        max,
        perQuestion: usedQ.map((q) => ({ q, score: graded.questions[q].score, max: exam.questions[q].points })),
        usedSec: practice ? null : grade.timeLimit * 60 - Math.max(0, state.remaining),
        answers: state.answers,
      };
      BK.store.addHistory(record);
      if (!practice) BK.store.clearProgress(exam.id);
      const goResult = () => (location.hash = `#/result/${record.id}`);
      if (timeUp) {
        BK.modal({
          title: '試験時間終了',
          body: '<p>試験時間が終了しました。採点結果を表示します。</p>',
          buttons: [{ label: '結果を見る', primary: true, onClick: goResult }],
        });
      } else {
        goResult();
      }
    }

    /* ---------- イベント ---------- */

    $('qtabs').addEventListener('click', (e) => {
      const b = e.target.closest('[data-q]');
      if (b) go(+b.dataset.q, 0);
    });
    $('items').addEventListener('click', (e) => {
      const b = e.target.closest('[data-i]');
      if (b) go(state.cur.q, +b.dataset.i);
    });
    $('btn-prev').onclick = () => {
      const p = flatList()[flatIndex() - 1];
      if (p) go(p.q, p.i);
    };
    $('btn-next').onclick = () => {
      const p = flatList()[flatIndex() + 1];
      if (p) go(p.q, p.i);
    };
    $('chk-flag').onchange = (e) => {
      state.flags[key(state.cur.q, state.cur.i)] = e.target.checked;
      save();
      renderTabs();
    };
    $('btn-end').onclick = confirmFinish;

    // 問題・解答ペインの境界をドラッグで調整
    const splitter = $('splitter');
    splitter.addEventListener('pointerdown', (e) => {
      splitter.setPointerCapture(e.pointerId);
      userResized = true;
      const main = $('main');
      const move = (ev) => {
        const rect = main.getBoundingClientRect();
        const pct = Math.min(75, Math.max(25, ((ev.clientX - rect.left) / rect.width) * 100));
        $('pane-problem').style.flexBasis = pct + '%';
      };
      const up = () => {
        splitter.removeEventListener('pointermove', move);
        splitter.removeEventListener('pointerup', up);
      };
      splitter.addEventListener('pointermove', move);
      splitter.addEventListener('pointerup', up);
    });

    renderTabs();
    renderItem();
    save();
    startTimer();

    return {
      destroy() {
        clearInterval(timer);
      },
    };
  };
})();
