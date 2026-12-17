/* localStorage への成績履歴・途中経過の保存 */
(function () {
  'use strict';

  const HISTORY_KEY = 'bk:history:v1';
  const PROGRESS_KEY = 'bk:progress:v1';

  function read(key, fallback) {
    try {
      const v = localStorage.getItem(key);
      return v ? JSON.parse(v) : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function write(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (e) {
      console.warn('localStorage に保存できませんでした', e);
      return false;
    }
  }

  BK.store = {
    /* ---- 成績履歴 ---- */
    history() {
      return read(HISTORY_KEY, []);
    },
    addHistory(record) {
      const list = this.history();
      list.unshift(record);
      write(HISTORY_KEY, list);
    },
    getHistory(id) {
      return this.history().find((r) => r.id === id) || null;
    },
    deleteHistory(id) {
      write(
        HISTORY_KEY,
        this.history().filter((r) => r.id !== id)
      );
    },
    clearHistory() {
      write(HISTORY_KEY, []);
    },
    bestScore(examId) {
      const scores = this.history()
        .filter((r) => r.examId === examId && r.mode === 'exam')
        .map((r) => r.score);
      return scores.length ? Math.max(...scores) : null;
    },
    attemptCount(examId) {
      return this.history().filter((r) => r.examId === examId && r.mode === 'exam').length;
    },

    /* ---- 本試験モードの途中経過（再開用）。試験ごとに1件 ---- */
    progress(examId) {
      return read(PROGRESS_KEY, {})[examId] || null;
    },
    saveProgress(examId, state) {
      const all = read(PROGRESS_KEY, {});
      all[examId] = state;
      write(PROGRESS_KEY, all);
    },
    clearProgress(examId) {
      const all = read(PROGRESS_KEY, {});
      delete all[examId];
      write(PROGRESS_KEY, all);
    },
  };
})();
