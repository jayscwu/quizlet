// 「目錄」Google Sheet：維護科目／課程／單元的結構，以及每個單元對應的題庫 Sheet ID。
// 之後新增科目、課程、單元都直接編輯這份 Google Sheet，不需要修改程式碼。
const DIRECTORY_SHEET_ID = '16bhOrSaCZU3OjhAchA00vLdKrLQisl0Ke_nXnzKY5Qg';

// 「測驗紀錄」Google Sheet：記錄學生每次測驗的成績（見 js/quizlog.js 寫入端點設定）。
const QUIZ_LOG_SHEET_ID = '1-YrGjnaokvKE6ojkKtq96-sgOq0Fs98j73S5jisq4x0';

// 英文 Level 1（Unit 01~40）改用這兩份共用 Sheet，單元由網站自動掃描「單元」欄位偵測，
// 不再透過目錄 Sheet 手動列出（見 js/englishdata.js）。
const ENGLISH_VOCAB_SHEET_ID = '1jTd8i6JGebtsh6eZHyIxoKUpj4_Un2p4';
const ENGLISH_SENTENCE_SHEET_ID = '1PoixQ8WrFEtN00yn5OFt5hRHkXxTWZLo';
// Level 1 片語清單（Unit 1~40，單元欄寫「Unit 1」不補零，網站依數字對應到「Unit 01」）。
const ENGLISH_PHRASE_SHEET_ID = '1giJFHLAm1Ybv1DzWe02Pff03SLqrshL7rGarvgUJads';

// 英文 Level 2（Unit 01~40），跟 Level 1 一樣自動偵測單元。
const ENGLISH_LEVEL2_VOCAB_SHEET_ID = '15lIYuNdemmm8s9HhM0I6NUzwXGd_SZCZ';
const ENGLISH_LEVEL2_SENTENCE_SHEET_ID = '177PIfpj37mqK0N6b25wrqIs0nQWc8snd';
// Level 2 片語清單（格式同 Level 1 片語清單，單元欄寫「Unit 1」不補零）。
const ENGLISH_LEVEL2_PHRASE_SHEET_ID = '1YqKE2wV0zSM80N99kjHjVwBtgPWdlXu3audIJf47Iy4';

// 英文 七上（課本單元），跟 Level 1/2 一樣自動偵測單元。
const ENGLISH_G7A_VOCAB_SHEET_ID = '1Ygt1tmCiSu5pK0f8oz-WhNYLAvDjgqlTFv_KKjts0V0';
const ENGLISH_G7A_SENTENCE_SHEET_ID = '1S_0HDf6yS8IFOmmwPTs2tr0OThmXm8uLv8L-dmTPq0M';

// 國文 七上形音義：整個課程共用一份題庫 Sheet，單元（第一課、第二課…）由網站
// 自動掃描「單元」欄位偵測（見 js/sheet.js 的 SHARED_DECK_COURSES）。
const CHINESE_G7A_XYY_SHEET_ID = '1JQwP2kk1v6vt36x_CtLtyDbUGtb9dZ40pAq4__ULD1I';

// 「錯題紀錄」Google Sheet：記錄英文測驗答錯的每一題，供學生之後重新練習
// （見 js/wronglog.js 讀取邏輯、寫入端點設定）。
const WRONG_LOG_SHEET_ID = '1wijMGb6JBzyxTy8k2ZkiDXujTjeb60RXSHHUlsdeb7U';
