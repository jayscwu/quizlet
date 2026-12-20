// 快閃卡（英文單字／片語）：學生自己翻卡學習，可設定先英文或先中文、依項次或隨機。
// 翻面後標記「我會了／還不熟」，一輪結束可只重練還不熟的卡片。
// 標記只在這次練習有效，不會寫入錯題本或測驗紀錄；設定會記在這台裝置的 localStorage。
const FLASHCARD_SETTINGS_KEY = 'quizlet_flashcard_settings_v1';
const DEFAULT_FLASHCARD_SETTINGS = { front: 'en', order: 'seq', autoSpeak: true };

document.addEventListener('DOMContentLoaded', () => {
  requireAuth(initFlashcardPage);
});

function loadFlashcardSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(FLASHCARD_SETTINGS_KEY) || '{}');
    return {
      front: saved.front === 'zh' ? 'zh' : 'en',
      order: saved.order === 'random' ? 'random' : 'seq',
      autoSpeak: typeof saved.autoSpeak === 'boolean' ? saved.autoSpeak : DEFAULT_FLASHCARD_SETTINGS.autoSpeak,
    };
  } catch (err) {
    return { ...DEFAULT_FLASHCARD_SETTINGS };
  }
}

function saveFlashcardSettings(settings) {
  localStorage.setItem(FLASHCARD_SETTINGS_KEY, JSON.stringify(settings));
}

// ---- 發音（瀏覽器內建語音） ----
const speechSupported = 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
let englishVoice = null;

function pickEnglishVoice() {
  if (!speechSupported) return;
  const voices = window.speechSynthesis.getVoices();
  englishVoice =
    voices.find((v) => v.lang === 'en-US' && /Google|Microsoft|Samantha/i.test(v.name)) ||
    voices.find((v) => v.lang === 'en-US') ||
    voices.find((v) => v.lang && v.lang.startsWith('en')) ||
    null;
}

if (speechSupported) {
  pickEnglishVoice();
  window.speechSynthesis.addEventListener('voiceschanged', pickEnglishVoice);
}

function speakEnglish(text) {
  if (!speechSupported || !text) return;
  // 片語裡的「be/feel at home」「become of...」念起來不自然，先整理一下再念。
  const spoken = text.replace(/\//g, ', ').replace(/\.{2,}|…/g, ' ').replace(/_{3,}/g, ' ');
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(spoken);
  utterance.lang = 'en-US';
  utterance.rate = 0.9;
  if (englishVoice) utterance.voice = englishVoice;
  window.speechSynthesis.speak(utterance);
}

// 把例句挖空處填回正確答案，答案以粗體標示。
function renderFilledSentence(sentence, answer) {
  const safe = escapeHtml(sentence);
  if (!/_{3,}/.test(sentence)) return safe;
  return safe.replace(/_{3,}/, `<strong class="fc-answer">${escapeHtml(answer)}</strong>`);
}

function filledSentenceText(sentence, answer) {
  return sentence.replace(/_{3,}/, answer);
}

async function initFlashcardPage() {
  const params = new URLSearchParams(location.search);
  const subjectName = params.get('subject');
  const courseName = params.get('course');
  const unitName = params.get('unit');
  const isPhrase = params.get('type') === 'phrase';
  const typeLabel = isPhrase ? '片語快閃卡' : '單字快閃卡';

  const titleEl = document.getElementById('deck-title');
  const app = document.getElementById('app');

  if (!subjectName || !courseName || !unitName) {
    titleEl.textContent = '找不到單元';
    app.innerHTML = '<p class="error">找不到指定的單元，請回首頁重新選擇。</p>';
    return;
  }

  titleEl.textContent = `${subjectName} > ${courseName} > ${unitName}（${typeLabel}）`;
  document.title = `${unitName}｜${typeLabel}`;
  app.innerHTML = '<p class="loading">卡片載入中，請稍候...</p>';

  let cards;
  try {
    cards = isPhrase
      ? await fetchPhraseFlashcards(courseName, unitName)
      : await fetchVocabFlashcards(courseName, unitName);
  } catch (err) {
    app.innerHTML = `<p class="error">載入卡片失敗：${escapeHtml(err.message)}</p>`;
    return;
  }

  if (cards.length === 0) {
    app.innerHTML = `<p class="empty-state">本單元尚無${isPhrase ? '片語' : '單字'}卡片。</p>`;
    return;
  }

  // 每張卡記住原本的項次位置，「依項次」重練時照這個排序。
  cards = cards.map((card, i) => ({ ...card, seq: i }));

  renderFlashcardSetup(app, cards, { isPhrase, typeLabel });
}

function renderFlashcardSetup(container, cards, context) {
  const settings = loadFlashcardSettings();

  container.innerHTML = `
    <div class="setup-card">
      <h2>${escapeHtml(context.typeLabel)}設定</h2>
      <p class="setup-note">本單元共 ${cards.length} 張卡片</p>

      <div class="setup-group">
        <div class="setup-label">呈現方式</div>
        <label class="radio-option">
          <input type="radio" name="fc-front" value="en" ${settings.front === 'en' ? 'checked' : ''} />
          先英文，再中文
        </label>
        <label class="radio-option">
          <input type="radio" name="fc-front" value="zh" ${settings.front === 'zh' ? 'checked' : ''} />
          先中文，再英文
        </label>
      </div>

      <div class="setup-group">
        <div class="setup-label">順序</div>
        <label class="radio-option">
          <input type="radio" name="fc-order" value="seq" ${settings.order === 'seq' ? 'checked' : ''} />
          依原本項次
        </label>
        <label class="radio-option">
          <input type="radio" name="fc-order" value="random" ${settings.order === 'random' ? 'checked' : ''} />
          隨機
        </label>
      </div>

      <div class="setup-group">
        <div class="setup-label">發音</div>
        <label class="radio-option">
          <input type="checkbox" id="fc-autospeak" ${settings.autoSpeak ? 'checked' : ''} ${speechSupported ? '' : 'disabled'} />
          英文面出現時自動念出${speechSupported ? '' : '（此瀏覽器不支援語音）'}
        </label>
      </div>

      <button class="btn btn-primary" id="start-btn">開始練習 →</button>
    </div>
  `;

  container.querySelector('#start-btn').addEventListener('click', () => {
    const chosen = {
      front: container.querySelector('input[name="fc-front"]:checked').value,
      order: container.querySelector('input[name="fc-order"]:checked').value,
      autoSpeak: container.querySelector('#fc-autospeak').checked,
    };
    saveFlashcardSettings(chosen);
    startRound(container, cards, cards, { ...context, settings: chosen, allCards: cards });
  });
}

function orderCards(cards, order) {
  return order === 'random' ? shuffle(cards) : cards.slice().sort((a, b) => a.seq - b.seq);
}

// 一輪練習：roundCards 是這一輪要練的卡片（第一輪是全部，之後是還不熟的）。
function startRound(container, allCards, roundCards, context) {
  const { settings, isPhrase } = context;
  const deck = orderCards(roundCards, settings.order);
  const marks = new Array(deck.length).fill(null); // 'known' | 'unsure' | null
  let index = 0;
  let flipped = false;

  container.innerHTML = `
    <div class="fc-wrap">
      <div class="fc-topbar">
        <span class="progress" id="fc-progress"></span>
        <span class="fc-tally" id="fc-tally"></span>
      </div>
      <div class="fc-progress-bar"><div class="fc-progress-fill" id="fc-progress-fill"></div></div>

      <div class="flashcard" id="fc-card" role="button" tabindex="0" aria-label="點一下翻面">
        <div class="flashcard-inner">
          <div class="flashcard-face flashcard-front" id="fc-front"></div>
          <div class="flashcard-face flashcard-back" id="fc-back"></div>
        </div>
      </div>
      <p class="fc-hint" id="fc-hint">點卡片翻面（鍵盤：空白鍵）</p>

      <div class="fc-mark-row" id="fc-mark-row">
        <button class="btn fc-mark fc-mark-unsure" id="fc-unsure">🔁 還不熟 <kbd>2</kbd></button>
        <button class="btn fc-mark fc-mark-known" id="fc-known">✅ 我會了 <kbd>1</kbd></button>
      </div>

      <div class="fc-nav-row">
        <button class="control-btn" id="fc-prev">← 上一張</button>
        <button class="control-btn" id="fc-next">下一張 →</button>
      </div>
    </div>
  `;

  const cardEl = container.querySelector('#fc-card');
  const frontEl = container.querySelector('#fc-front');
  const backEl = container.querySelector('#fc-back');
  const hintEl = container.querySelector('#fc-hint');
  const markRow = container.querySelector('#fc-mark-row');
  const knownBtn = container.querySelector('#fc-known');
  const unsureBtn = container.querySelector('#fc-unsure');
  const prevBtn = container.querySelector('#fc-prev');
  const nextBtn = container.querySelector('#fc-next');
  const progressEl = container.querySelector('#fc-progress');
  const tallyEl = container.querySelector('#fc-tally');
  const fillEl = container.querySelector('#fc-progress-fill');

  function speakButton(text) {
    if (!speechSupported) return '';
    return `<button type="button" class="fc-speak" data-speak="${escapeHtml(text)}" aria-label="念出英文">🔊</button>`;
  }

  function englishFaceHtml(card) {
    return `
      <div class="fc-main fc-main-en" lang="en">${escapeHtml(card.english)}</div>
      ${speakButton(card.english)}
    `;
  }

  function chineseFaceHtml(card) {
    return `<div class="fc-main fc-main-zh">${escapeHtml(card.chinese)}</div>`;
  }

  function phraseExtrasHtml(card) {
    if (!isPhrase || !card.sentence) return '';
    const fullSentence = filledSentenceText(card.sentence, card.sentenceAnswer);
    return `
      <div class="fc-example">
        <div class="fc-example-label">例句 ${speakButton(fullSentence)}</div>
        <p class="fc-example-en" lang="en">${renderFilledSentence(card.sentence, card.sentenceAnswer)}</p>
        ${card.translation ? `<p class="fc-example-zh">${escapeHtml(card.translation)}</p>` : ''}
      </div>
    `;
  }

  function renderCard() {
    const card = deck[index];
    const enFirst = settings.front === 'en';
    frontEl.innerHTML = enFirst ? englishFaceHtml(card) : chineseFaceHtml(card);
    backEl.innerHTML = (enFirst ? chineseFaceHtml(card) : englishFaceHtml(card)) + phraseExtrasHtml(card);

    // 換卡時先瞬間轉回正面（不播放翻面動畫），避免看到下一張的背面。
    cardEl.classList.add('no-anim');
    cardEl.classList.remove('flipped');
    void cardEl.offsetWidth;
    cardEl.classList.remove('no-anim');
    flipped = false;

    updateChrome();
    if (settings.autoSpeak && enFirst) speakEnglish(card.english);
  }

  function updateChrome() {
    const mark = marks[index];
    const markedCount = marks.filter(Boolean).length;
    progressEl.textContent = `${index + 1} / ${deck.length}`;
    tallyEl.textContent = `✅ ${marks.filter((m) => m === 'known').length}　🔁 ${marks.filter((m) => m === 'unsure').length}`;
    fillEl.style.width = `${(markedCount / deck.length) * 100}%`;

    const showMarks = flipped || mark !== null;
    markRow.classList.toggle('visible', showMarks);
    hintEl.classList.toggle('hidden', showMarks);
    knownBtn.classList.toggle('selected', mark === 'known');
    unsureBtn.classList.toggle('selected', mark === 'unsure');
    prevBtn.disabled = index === 0;
    nextBtn.textContent = index === deck.length - 1 ? '看結果 →' : '下一張 →';
  }

  function flip() {
    flipped = !flipped;
    cardEl.classList.toggle('flipped', flipped);
    updateChrome();
    // 先中文時，翻到英文面才自動念。
    if (flipped && settings.autoSpeak && settings.front === 'zh') speakEnglish(deck[index].english);
  }

  function goTo(newIndex) {
    if (advancing || newIndex < 0) return;
    if (newIndex >= deck.length) {
      finishRound();
      return;
    }
    index = newIndex;
    renderCard();
  }

  let advancing = false; // 標記後短暫停留再換卡，這段時間忽略重複的標記
  function mark(value) {
    if (advancing) return;
    if (!flipped && marks[index] === null) return; // 要先翻面看過答案才能標記
    marks[index] = value;
    updateChrome();
    advancing = true;
    setTimeout(() => {
      advancing = false;
      goTo(index + 1);
    }, 180);
  }

  function finishRound() {
    document.removeEventListener('keydown', onKey);
    if (speechSupported) window.speechSynthesis.cancel();
    // 沒有標記就跳過的卡片，算作還不熟。
    const unsureCards = deck.filter((_, i) => marks[i] !== 'known');
    renderRoundResult(container, allCards, deck.length, unsureCards, context);
  }

  function onKey(e) {
    if (e.target instanceof Element && e.target.closest('input, textarea, select')) return;
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault(); // 卡片頁的按鈕按完都會 blur，所以空白鍵/Enter 一律當作翻面
      flip();
    } else if (e.key === 'ArrowLeft') {
      goTo(index - 1);
    } else if (e.key === 'ArrowRight') {
      goTo(index + 1);
    } else if (e.key === '1') {
      mark('known');
    } else if (e.key === '2') {
      mark('unsure');
    }
  }

  cardEl.addEventListener('click', (e) => {
    const speakBtn = e.target.closest('.fc-speak');
    if (speakBtn) {
      e.stopPropagation();
      speakEnglish(speakBtn.dataset.speak);
      return;
    }
    flip();
  });
  // 按鈕點完就 blur，避免焦點停在按鈕上時，空白鍵又觸發同一顆按鈕。
  const onButton = (btn, handler) =>
    btn.addEventListener('click', () => {
      btn.blur();
      handler();
    });
  onButton(knownBtn, () => mark('known'));
  onButton(unsureBtn, () => mark('unsure'));
  onButton(prevBtn, () => goTo(index - 1));
  onButton(nextBtn, () => goTo(index + 1));
  document.addEventListener('keydown', onKey);

  renderCard();
}

function renderRoundResult(container, allCards, roundSize, unsureCards, context) {
  const knownCount = roundSize - unsureCards.length;
  const allDone = unsureCards.length === 0;

  container.innerHTML = `
    <div class="result-card">
      <h2>${allDone ? '🎉 全部都會了！' : '這一輪結束'}</h2>
      <div class="fc-result-stats">
        <div class="fc-stat fc-stat-known"><span>${knownCount}</span>✅ 我會了</div>
        <div class="fc-stat fc-stat-unsure"><span>${unsureCards.length}</span>🔁 還不熟</div>
      </div>
      ${
        allDone
          ? `<p class="setup-note">這一輪 ${roundSize} 張卡片全部標記為「我會了」。</p>`
          : `<div class="wrong-list">
              <h3>還不熟的卡片</h3>
              ${unsureCards
                .map(
                  (card) => `
                <div class="wrong-item">
                  <span class="a-correct" lang="en">${escapeHtml(card.english)}</span>　${escapeHtml(card.chinese)}
                </div>`
                )
                .join('')}
            </div>`
      }
      <div class="controls-row fc-result-actions">
        ${allDone ? '' : `<button class="btn btn-primary" id="fc-retry-unsure">🔁 只練還不熟的 ${unsureCards.length} 張</button>`}
        <button class="control-btn" id="fc-restart">全部重新開始</button>
        <button class="control-btn" id="fc-settings">變更設定</button>
        <a class="control-btn" href="index.html">回首頁</a>
      </div>
    </div>
  `;

  const retryBtn = container.querySelector('#fc-retry-unsure');
  if (retryBtn) {
    retryBtn.addEventListener('click', () => startRound(container, allCards, unsureCards, context));
  }
  container.querySelector('#fc-restart').addEventListener('click', () => startRound(container, allCards, allCards, context));
  container.querySelector('#fc-settings').addEventListener('click', () => renderFlashcardSetup(container, allCards, context));
  window.scrollTo(0, 0);
}
