// 英文（Level 1、Level 2...）專用的資料存取：每個 Level 各自對應一組
// 單字清單／例句清單 Sheet，從中依「單元」欄位過濾出單一單元的題目。
// 故意依欄位「順序」而不是欄位「名稱」解析，因為不同 Level 的 Sheet
// 標題文字可能會有些微差異（例如「精簡中文釋義」vs「精簡中文釋義（不含標記）」）。
const ENGLISH_SUBJECT_NAME = '英文';

const ENGLISH_LEVELS = [
  { courseName: 'Level 1', vocabSheetId: ENGLISH_VOCAB_SHEET_ID, sentenceSheetId: ENGLISH_SENTENCE_SHEET_ID, phraseSheetId: ENGLISH_PHRASE_SHEET_ID },
  { courseName: 'Level 2', vocabSheetId: ENGLISH_LEVEL2_VOCAB_SHEET_ID, sentenceSheetId: ENGLISH_LEVEL2_SENTENCE_SHEET_ID, phraseSheetId: ENGLISH_LEVEL2_PHRASE_SHEET_ID },
  { courseName: '七上英文', vocabSheetId: ENGLISH_G7A_VOCAB_SHEET_ID, sentenceSheetId: ENGLISH_G7A_SENTENCE_SHEET_ID },
];

// 單字清單欄位順序：單元, 項次, 目標單字, 精簡中文釋義, 混淆單字1, 混淆單字2, 混淆單字3
const VOCAB_COL = { UNIT: 0, ORDER: 1, WORD: 2, MEANING: 3, CONFUSE1: 4, CONFUSE2: 5, CONFUSE3: 6 };
// 例句清單欄位順序：資料項次, 單元, 目標單字項次, 目標單字, 學習單字項次, 學習單字, 音標, 詞性, 單字翻譯,
// 例句編號, 英文例句, 測驗挖空句, 正確解答, 錯誤選項1, 錯誤選項2, 錯誤選項3
const SENTENCE_COL = {
  UNIT: 1, TARGET_ORDER: 2, LEARN_ORDER: 4, LEARN_WORD: 5, PHONETIC: 6, POS: 7, TRANSLATION: 8,
  SENTENCE: 10, BLANK: 11, ANSWER: 12, WRONG1: 13, WRONG2: 14, WRONG3: 15,
};
// 片語清單欄位順序：項次, 單元, 單元內項次, 頁碼, 單字, 片語, 中文意思, 英文題目, 正確答案, 誘答選項1~3, 題目中譯
const PHRASE_COL = { ORDER: 0, UNIT: 1, WORD: 4, PHRASE: 5, MEANING: 6, QUESTION: 7, ANSWER: 8, WRONG1: 9, WRONG2: 10, WRONG3: 11, TRANSLATION: 12 };

const csvRowsCache = new Map();

function fetchCsvRowsRaw(sheetId) {
  const url = `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv`;
  return fetch(url).then((res) => {
    if (!res.ok) {
      throw new Error(`無法連線至 Google Sheet（狀態碼 ${res.status}）`);
    }
    return res.text();
  }).then((csvText) => {
    const parsed = Papa.parse(csvText.trim(), { skipEmptyLines: true });
    return parsed.data.slice(1); // 第一列是標題，跳過
  });
}

function getCsvRowsCached(sheetId) {
  if (!csvRowsCache.has(sheetId)) {
    csvRowsCache.set(sheetId, fetchCsvRowsRaw(sheetId));
  }
  return csvRowsCache.get(sheetId);
}

function getEnglishLevel(courseName) {
  return ENGLISH_LEVELS.find((level) => level.courseName === courseName);
}

function naturalUnitCompare(a, b) {
  const numA = parseInt((a.match(/\d+/) || ['0'])[0], 10);
  const numB = parseInt((b.match(/\d+/) || ['0'])[0], 10);
  if (numA !== numB) return numA - numB;
  return a.localeCompare(b);
}

function uniqueOptions(answer, distractors) {
  return Array.from(new Set([answer, ...distractors.filter(Boolean)]));
}

// 掃出每個 Level 底下實際出現過的「單元」名稱，組成 英文 -> 課程(Level) -> 單元 結構。
async function fetchEnglishCourses() {
  const courses = [];

  for (const level of ENGLISH_LEVELS) {
    const rows = await getCsvRowsCached(level.vocabSheetId);
    const names = new Set();
    rows.forEach((row) => {
      const unit = (row[VOCAB_COL.UNIT] || '').trim();
      if (unit) names.add(unit);
    });
    const unitNames = Array.from(names).sort(naturalUnitCompare);
    if (unitNames.length > 0) {
      courses.push({
        name: level.courseName,
        units: unitNames.map((name) => ({ name, isEnglish: true, hasPhrases: !!level.phraseSheetId })),
      });
    }
  }

  return courses;
}

// 模式 A（中選英）：題目為中文釋義，正確答案為英文單字，
// 選項直接使用資料本身附帶的 3 個「混淆單字」。
async function fetchVocabItems(courseName, unitName) {
  const level = getEnglishLevel(courseName);
  if (!level) throw new Error(`找不到課程「${courseName}」對應的英文資料來源`);

  const rows = await getCsvRowsCached(level.vocabSheetId);
  return rows
    .filter((row) => (row[VOCAB_COL.UNIT] || '').trim() === unitName)
    .map((row) => {
      const answer = (row[VOCAB_COL.WORD] || '').trim();
      const question = (row[VOCAB_COL.MEANING] || '').trim();
      const distractors = [row[VOCAB_COL.CONFUSE1], row[VOCAB_COL.CONFUSE2], row[VOCAB_COL.CONFUSE3]].map(
        (v) => (v || '').trim()
      );
      return { question, answer, options: uniqueOptions(answer, distractors) };
    })
    .filter((item) => item.question && item.answer);
}

// 模式 B（例句選擇題）：挖空的英文例句，選項為正確解答 + 3 個錯誤選項。
async function fetchSentenceItems(courseName, unitName) {
  const level = getEnglishLevel(courseName);
  if (!level) throw new Error(`找不到課程「${courseName}」對應的英文資料來源`);

  const rows = await getCsvRowsCached(level.sentenceSheetId);
  return rows
    .filter((row) => (row[SENTENCE_COL.UNIT] || '').trim() === unitName)
    .map((row) => {
      const answer = (row[SENTENCE_COL.ANSWER] || '').trim();
      const question = (row[SENTENCE_COL.BLANK] || '').trim();
      const distractors = [row[SENTENCE_COL.WRONG1], row[SENTENCE_COL.WRONG2], row[SENTENCE_COL.WRONG3]].map(
        (v) => (v || '').trim()
      );
      return { question, answer, options: uniqueOptions(answer, distractors) };
    })
    .filter((item) => item.question && item.answer);
}

function unitNumber(unitName) {
  const m = (unitName || '').match(/\d+/);
  return m ? parseInt(m[0], 10) : NaN;
}

// 片語測驗：挖空的英文題目，選項為正確答案 + 3 個誘答選項；另外帶出
// 片語的中文意思（填空題的提示）與整句的題目中譯（作答後顯示）。
// 片語清單的單元寫「Unit 1」、單字清單寫「Unit 01」，所以依單元數字比對。
// 該 Level 沒有片語清單時回傳空陣列（頁面會顯示「尚無片語題目」）。
async function fetchPhraseItems(courseName, unitName) {
  const level = getEnglishLevel(courseName);
  if (!level) throw new Error(`找不到課程「${courseName}」對應的英文資料來源`);
  if (!level.phraseSheetId) return [];

  const target = unitNumber(unitName);
  const rows = await getCsvRowsCached(level.phraseSheetId);
  return rows
    .filter((row) => unitNumber(row[PHRASE_COL.UNIT]) === target)
    .map((row) => {
      const get = (col) => (row[col] || '').trim();
      const answer = get(PHRASE_COL.ANSWER);
      return {
        question: get(PHRASE_COL.QUESTION),
        answer,
        options: uniqueOptions(answer, [get(PHRASE_COL.WRONG1), get(PHRASE_COL.WRONG2), get(PHRASE_COL.WRONG3)]),
        hint: get(PHRASE_COL.MEANING), // 只給中文意思，不給片語本身（會直接洩漏答案）
        translation: get(PHRASE_COL.TRANSLATION),
      };
    })
    .filter((item) => item.question && item.answer);
}

// 依「項次」欄排序（數字比對）；項次空白或非數字的列排在後面，並維持原本的相對順序。
function sortByOrderColumn(rows, col) {
  return rows
    .map((row, index) => ({ row, index, order: parseInt((row[col] || '').trim(), 10) }))
    .sort((a, b) => {
      const oa = Number.isNaN(a.order) ? Infinity : a.order;
      const ob = Number.isNaN(b.order) ? Infinity : b.order;
      return oa !== ob ? oa - ob : a.index - b.index;
    })
    .map((entry) => entry.row);
}

// 單字快閃卡：英文單字 ↔ 精簡中文釋義，依項次排序。
async function fetchVocabFlashcards(courseName, unitName) {
  const level = getEnglishLevel(courseName);
  if (!level) throw new Error(`找不到課程「${courseName}」對應的英文資料來源`);

  const rows = await getCsvRowsCached(level.vocabSheetId);
  const unitRows = rows.filter((row) => (row[VOCAB_COL.UNIT] || '').trim() === unitName);
  return sortByOrderColumn(unitRows, VOCAB_COL.ORDER)
    .map((row) => ({
      english: (row[VOCAB_COL.WORD] || '').trim(),
      chinese: (row[VOCAB_COL.MEANING] || '').trim(),
    }))
    .filter((card) => card.english && card.chinese);
}

// 片語快閃卡／片語一覽：片語 ↔ 中文意思，另附例句（把正確答案填回挖空處）、例句中譯與所屬單字。
// 該 Level 沒有片語清單時回傳空陣列。
async function fetchPhraseFlashcards(courseName, unitName) {
  const level = getEnglishLevel(courseName);
  if (!level) throw new Error(`找不到課程「${courseName}」對應的英文資料來源`);
  if (!level.phraseSheetId) return [];

  const target = unitNumber(unitName);
  const rows = await getCsvRowsCached(level.phraseSheetId);
  const unitRows = rows.filter((row) => unitNumber(row[PHRASE_COL.UNIT]) === target);
  return sortByOrderColumn(unitRows, PHRASE_COL.ORDER)
    .map((row) => {
      const get = (col) => (row[col] || '').trim();
      return {
        english: get(PHRASE_COL.PHRASE),
        chinese: get(PHRASE_COL.MEANING),
        sentence: get(PHRASE_COL.QUESTION),
        sentenceAnswer: get(PHRASE_COL.ANSWER),
        translation: get(PHRASE_COL.TRANSLATION),
        word: get(PHRASE_COL.WORD), // 所屬單字（片語一覽顯示用）
      };
    })
    .filter((card) => card.english && card.chinese);
}

// 把例句挖空處填回正確答案，答案以粗體標示（快閃卡、單字一覽共用）。
function renderFilledSentence(sentence, answer) {
  const safe = escapeHtml(sentence);
  if (!/_{3,}/.test(sentence)) return safe;
  return safe.replace(/_{3,}/, `<strong class="fc-answer">${escapeHtml(answer)}</strong>`);
}

function filledSentenceText(sentence, answer) {
  return sentence.replace(/_{3,}/, answer);
}

// 單字一覽：把單字清單、例句清單、片語清單合併成一個單元的完整單字資料。
// - 單字清單提供英文、精簡中文釋義、項次。
// - 例句清單用「目標單字項次」對回單字；同一個目標單字底下依「學習單字項次」分組，
//   跟目標單字同字的那組是主詞條（提供音標、詞性、單字翻譯），其他組是衍生/相關單字（例如 a 底下的 an）。
// - 片語清單用「單字」欄比對目標單字或衍生字；同單元內對不到任何單字的片語放到 otherPhrases。
// 回傳 { words: [...], otherPhrases: [...] }。
async function fetchVocabOverview(courseName, unitName) {
  const level = getEnglishLevel(courseName);
  if (!level) throw new Error(`找不到課程「${courseName}」對應的英文資料來源`);

  const [vocabRows, sentenceRows, phraseRows] = await Promise.all([
    getCsvRowsCached(level.vocabSheetId),
    getCsvRowsCached(level.sentenceSheetId),
    level.phraseSheetId ? getCsvRowsCached(level.phraseSheetId) : Promise.resolve([]),
  ]);
  const get = (row, col) => (row[col] || '').trim();
  const norm = (s) => s.trim().toLowerCase();

  // 目標單字項次 -> 學習單字項次 -> { 學習單字, 音標, 詞性, 翻譯, 例句[] }（保持資料出現順序）
  const groupsByOrder = new Map();
  sentenceRows
    .filter((row) => get(row, SENTENCE_COL.UNIT) === unitName)
    .forEach((row) => {
      const targetOrder = get(row, SENTENCE_COL.TARGET_ORDER);
      const learnWord = get(row, SENTENCE_COL.LEARN_WORD);
      if (!targetOrder || !learnWord) return;
      if (!groupsByOrder.has(targetOrder)) groupsByOrder.set(targetOrder, new Map());
      const groups = groupsByOrder.get(targetOrder);
      const learnKey = get(row, SENTENCE_COL.LEARN_ORDER) || norm(learnWord);
      if (!groups.has(learnKey)) {
        groups.set(learnKey, {
          word: learnWord,
          phonetic: get(row, SENTENCE_COL.PHONETIC),
          pos: get(row, SENTENCE_COL.POS),
          translation: get(row, SENTENCE_COL.TRANSLATION),
          examples: [],
        });
      }
      const blank = get(row, SENTENCE_COL.BLANK);
      const answer = get(row, SENTENCE_COL.ANSWER);
      const full = get(row, SENTENCE_COL.SENTENCE) || (blank ? filledSentenceText(blank, answer) : '');
      if (full) groups.get(learnKey).examples.push({ text: full, blank, answer });
    });

  const unitVocab = sortByOrderColumn(
    vocabRows.filter((row) => get(row, VOCAB_COL.UNIT) === unitName),
    VOCAB_COL.ORDER
  );

  const words = unitVocab
    .map((row) => {
      const order = get(row, VOCAB_COL.ORDER);
      const word = get(row, VOCAB_COL.WORD);
      const groups = Array.from((groupsByOrder.get(order) || new Map()).values());
      // 主詞條：學習單字跟目標單字相同（忽略大小寫）的那組；找不到就用第一組。
      let mainIndex = groups.findIndex((g) => norm(g.word) === norm(word));
      if (mainIndex === -1) mainIndex = 0;
      const main = groups[mainIndex] || { phonetic: '', pos: '', translation: '', examples: [] };
      return {
        order,
        word,
        meaning: get(row, VOCAB_COL.MEANING),
        phonetic: main.phonetic,
        pos: main.pos,
        translation: main.translation,
        examples: main.examples,
        derived: groups.filter((_, i) => i !== mainIndex),
        phrases: [],
      };
    })
    .filter((entry) => entry.word);

  // 片語：同單元（依數字比對，片語清單寫「Unit 1」）裡，「單字」欄對到目標單字或衍生字就掛在該單字底下。
  const target = unitNumber(unitName);
  const wordIndexByText = new Map();
  words.forEach((entry, i) => {
    [entry.word, ...entry.derived.map((d) => d.word)].forEach((w) => {
      if (!wordIndexByText.has(norm(w))) wordIndexByText.set(norm(w), i);
    });
  });
  const otherPhrases = [];
  sortByOrderColumn(
    phraseRows.filter((row) => unitNumber(row[PHRASE_COL.UNIT]) === target),
    PHRASE_COL.ORDER
  ).forEach((row) => {
    const phrase = { phrase: get(row, PHRASE_COL.PHRASE), meaning: get(row, PHRASE_COL.MEANING), word: get(row, PHRASE_COL.WORD) };
    if (!phrase.phrase) return;
    const index = wordIndexByText.get(norm(phrase.word));
    if (index === undefined) otherPhrases.push(phrase);
    else words[index].phrases.push(phrase);
  });

  return { words, otherPhrases };
}
