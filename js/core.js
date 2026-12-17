/* 共通ユーティリティと試験データの登録・読み込み */
(function () {
  'use strict';

  const BK = (window.BK = window.BK || {});

  BK.GRADES = {
    3: { label: '3級', timeLimit: 60, passScore: 70 },
    2: { label: '2級', timeLimit: 90, passScore: 70 },
  };

  BK.exams = {};
  BK.catalog = [];

  /** 問題データファイルから呼ばれる */
  BK.registerExam = function (exam) {
    BK.validateExam(exam);
    BK.exams[exam.id] = exam;
  };

  /** カタログ（data/catalog.js）から呼ばれる */
  BK.registerCatalog = function (list) {
    BK.catalog = list;
  };

  BK.catalogEntry = function (examId) {
    return BK.catalog.find((e) => e.id === examId) || null;
  };

  /** 試験データを必要になった時点で <script> で読み込む（file:// でも動作する） */
  BK.loadExam = function (examId) {
    if (BK.exams[examId]) return Promise.resolve(BK.exams[examId]);
    const entry = BK.catalogEntry(examId);
    if (!entry) return Promise.reject(new Error('試験が見つかりません: ' + examId));
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = entry.file;
      s.onload = () =>
        BK.exams[examId] ? resolve(BK.exams[examId]) : reject(new Error('試験データの登録に失敗しました: ' + examId));
      s.onerror = () => reject(new Error('試験データを読み込めませんでした: ' + entry.file));
      document.head.appendChild(s);
    });
  };

  /** 配点の整合性チェック（データ作成ミスの検出用。コンソールに警告を出す） */
  BK.validateExam = function (exam) {
    let total = 0;
    exam.questions.forEach((q, qi) => {
      let qTotal = 0;
      q.items.forEach((item, ii) => {
        const p = BK.itemPoints(item);
        qTotal += p;
        if (item.type === 'form') {
          const ids = [...item.form.matchAll(/\[\[([\w-]+)\]\]/g)].map((m) => m[1]);
          ids.forEach((id) => {
            if (!item.blanks[id]) console.warn(`[${exam.id}] 第${qi + 1}問 ${ii + 1}: 空欄 ${id} の定義がありません`);
          });
          Object.keys(item.blanks).forEach((id) => {
            if (!ids.includes(id)) console.warn(`[${exam.id}] 第${qi + 1}問 ${ii + 1}: 空欄 ${id} がフォームにありません`);
          });
        }
        if (item.type === 'journal') {
          const sum = (side) => item.answer[side].reduce((a, r) => a + r[1], 0);
          ['debit', 'credit'].forEach((side) => {
            const names = item.answer[side].map((r) => r[0]);
            if (new Set(names).size !== names.length)
              console.warn(`[${exam.id}] 第${qi + 1}問 ${ii + 1}: 同じ勘定科目が同じ側に2回あります`);
          });
          if (sum('debit') !== sum('credit'))
            console.warn(`[${exam.id}] 第${qi + 1}問 ${ii + 1}: 貸借が一致しません`);
          [...item.answer.debit, ...item.answer.credit].forEach(([acc]) => {
            if (!item.choices.includes(acc))
              console.warn(`[${exam.id}] 第${qi + 1}問 ${ii + 1}: 正解科目「${acc}」が選択肢にありません`);
          });
        }
      });
      if (qTotal !== q.points)
        console.warn(`[${exam.id}] 第${qi + 1}問: 配点合計 ${qTotal} が設定値 ${q.points} と一致しません`);
      total += qTotal;
    });
    if (total !== 100) console.warn(`[${exam.id}] 配点合計が100点ではありません: ${total}`);
  };

  BK.itemPoints = function (item) {
    if (item.type === 'journal') return item.points;
    let p = 0;
    Object.values(item.blanks).forEach((b) => {
      if (!b.group) p += b.points || 0;
    });
    Object.values(item.groups || {}).forEach((g) => (p += g));
    return p;
  };

  /* ---------- 小さなヘルパー ---------- */

  BK.esc = function (s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  };

  BK.fmtNum = function (n) {
    if (n == null || n === '' || isNaN(n)) return '';
    return Number(n).toLocaleString('ja-JP');
  };

  BK.fmtTime = function (sec) {
    sec = Math.max(0, Math.floor(sec));
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    const pad = (x) => String(x).padStart(2, '0');
    return `${h}:${pad(m)}:${pad(s)}`;
  };

  BK.fmtDate = function (iso) {
    const d = new Date(iso);
    const pad = (x) => String(x).padStart(2, '0');
    return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  BK.uid = function () {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  };

  /** 汎用モーダル。buttons: [{label, primary, onClick}] */
  BK.modal = function ({ title, body, buttons }) {
    const root = document.getElementById('modal-root');
    root.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
          <div class="modal-title" id="modal-title">${BK.esc(title)}</div>
          <div class="modal-body">${body}</div>
          <div class="modal-buttons"></div>
        </div>
      </div>`;
    const btnBox = root.querySelector('.modal-buttons');
    buttons.forEach((b) => {
      const el = document.createElement('button');
      el.className = 'btn' + (b.primary ? ' btn-primary' : '');
      el.textContent = b.label;
      el.addEventListener('click', () => {
        BK.closeModal();
        if (b.onClick) b.onClick();
      });
      btnBox.appendChild(el);
    });
    const first = btnBox.querySelector('.btn-primary') || btnBox.querySelector('button');
    if (first) first.focus();
  };

  BK.closeModal = function () {
    document.getElementById('modal-root').innerHTML = '';
  };
})();
