/* 試験の一覧。問題ファイルを追加したらここに登録する */
(function () {
  const g3 = ['第1問', '第2問', '第3問'];
  BK.registerCatalog([
    { id: 'g3-01', grade: 3, number: 1, file: 'data/g3/01.js', questions: g3 },
    { id: 'g3-02', grade: 3, number: 2, file: 'data/g3/02.js', questions: g3 },
    { id: 'g3-03', grade: 3, number: 3, file: 'data/g3/03.js', questions: g3 },
    { id: 'g3-04', grade: 3, number: 4, file: 'data/g3/04.js', questions: g3 },
    { id: 'g3-05', grade: 3, number: 5, file: 'data/g3/05.js', questions: g3 },
  ]);
})();
