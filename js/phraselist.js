// 片語一覽（英文）：一次瀏覽單元內全部片語。
// 預設每行只顯示 片語、中文意思；點片語展開例句（答案以粗體填回挖空處）、例句中譯、所屬單字。
// 上方可在本單元內搜尋（英文或中文，也會比對例句、中譯、所屬單字），並可全部展開／收合。
// 版面沿用單字一覽的 .wl-* 樣式；資料來源見 js/englishdata.js 的 fetchPhraseFlashcards。

document.addEventListener('DOMContentLoaded', () => {
  requireAuth(initPhraseListPage);
});

async function initPhraseListPage() {
  const params = new URLSearchParams(location.search);
  const subjectName = params.get('subject');
  const courseName = params.get('course');
  const unitName = params.get('unit');

  const titleEl = document.getElementById('deck-title');
  const app = document.getElementById('app');

  if (!subjectName || !courseName || !unitName) {
    titleEl.textContent = '找不到單元';
    app.innerHTML = '<p class="error">找不到指定的單元，請回首頁重新選擇。</p>';
    return;
  }

  titleEl.textContent = `${subjectName} > ${courseName} > ${unitName}（片語一覽）`;
  document.title = `${unitName}｜片語一覽`;
  app.innerHTML = '<p class="loading">片語載入中，請稍候...</p>';

  let phrases;
  try {
    phrases = await fetchPhraseFlashcards(courseName, unitName);
  } catch (err) {
    app.innerHTML = `<p class="error">載入片語失敗：${escapeHtml(err.message)}</p>`;
    return;
  }

  if (phrases.length === 0) {
    app.innerHTML = '<p class="empty-state">本單元尚無片語。</p>';
    return;
  }

  renderPhraseList(app, phrases);
}

function plSpeakButton(text, label = '念出英文') {
  if (!speechSupported || !text) return '';
  return `<button type="button" class="fc-speak wl-speak" data-speak="${escapeHtml(text)}" aria-label="${escapeHtml(label)}">🔊</button>`;
}

function plDetailsHtml(p) {
  const sections = [];
  const sentenceText = p.sentence ? filledSentenceText(p.sentence, p.sentenceAnswer) : '';

  if (p.sentence) {
    sections.push(`
      <div class="wl-section">
        <div class="wl-section-label">例句</div>
        <ul class="wl-examples">
          <li>
            ${plSpeakButton(sentenceText, '念出例句')}
            <span lang="en">${renderFilledSentence(p.sentence, p.sentenceAnswer)}</span>
          </li>
        </ul>
        ${p.translation ? `<p class="pl-translation">${escapeHtml(p.translation)}</p>` : ''}
      </div>`);
  }

  if (p.word) {
    sections.push(`
      <div class="wl-section">
        <div class="wl-section-label">所屬單字</div>
        <div class="wl-derived-head">
          ${plSpeakButton(p.word, '念出單字')}
          <span class="wl-derived-word" lang="en">${escapeHtml(p.word)}</span>
        </div>
      </div>`);
  }

  return sections.length ? sections.join('') : '<p class="wl-none">這個片語沒有其他補充資料。</p>';
}

function renderPhraseList(container, phrases) {
  container.innerHTML = `
    <div class="wl-toolbar">
      <input type="search" class="search-input wl-search" id="wl-search" placeholder="🔍 搜尋本單元片語（英文或中文）" autocomplete="off" />
      <div class="wl-toolbar-row">
        <span class="progress" id="wl-count"></span>
        <button type="button" class="control-btn" id="wl-toggle-all">全部展開</button>
      </div>
    </div>

    <ol class="wl-list" id="wl-list">
      ${phrases
        .map(
          (p, i) => `
        <li class="wl-item" data-index="${i}">
          <div class="wl-row">
            ${plSpeakButton(p.english, '念出片語')}
            <button type="button" class="wl-summary" aria-expanded="false" aria-controls="wl-details-${i}">
              <span class="wl-order">${i + 1}</span>
              <span class="wl-head">
                <span class="wl-word" lang="en">${escapeHtml(p.english)}</span>
              </span>
              <span class="wl-meaning">${escapeHtml(p.chinese)}</span>
              <span class="wl-chevron" aria-hidden="true">▾</span>
            </button>
          </div>
          <div class="wl-details" id="wl-details-${i}" hidden>${plDetailsHtml(p)}</div>
        </li>`
        )
        .join('')}
    </ol>

    <p class="empty-state" id="wl-empty" hidden>找不到符合的片語</p>
  `;

  const listEl = container.querySelector('#wl-list');
  const items = Array.from(listEl.querySelectorAll('.wl-item'));
  const searchInput = container.querySelector('#wl-search');
  const countEl = container.querySelector('#wl-count');
  const toggleAllBtn = container.querySelector('#wl-toggle-all');
  const emptyEl = container.querySelector('#wl-empty');

  // 摘要（片語、中文）與詳細（例句、中譯、所屬單字）分開，
  // 只在詳細內容裡找到時，自動展開讓學生看到符合的地方。
  const searchData = phrases.map((p) => ({
    summary: `${p.english} ${p.chinese}`.toLowerCase(),
    details: [p.sentence ? filledSentenceText(p.sentence, p.sentenceAnswer) : '', p.translation, p.word].join(' ').toLowerCase(),
  }));

  function setOpen(item, open) {
    item.classList.toggle('open', open);
    item.querySelector('.wl-summary').setAttribute('aria-expanded', String(open));
    item.querySelector('.wl-details').hidden = !open;
  }

  function visibleItems() {
    return items.filter((item) => !item.hidden);
  }

  function updateToggleAll() {
    const visible = visibleItems();
    const allOpen = visible.length > 0 && visible.every((item) => item.classList.contains('open'));
    toggleAllBtn.textContent = allOpen ? '全部收合' : '全部展開';
    toggleAllBtn.disabled = visible.length === 0;
  }

  function applySearch() {
    const tokens = searchInput.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    let shown = 0;
    items.forEach((item, i) => {
      const data = searchData[i];
      const all = `${data.summary} ${data.details}`;
      const match = tokens.every((t) => all.includes(t));
      item.hidden = !match;
      if (match) {
        shown += 1;
        if (tokens.length && !tokens.every((t) => data.summary.includes(t))) setOpen(item, true);
      }
    });

    countEl.textContent = tokens.length ? `找到 ${shown} / ${phrases.length} 個片語` : `共 ${phrases.length} 個片語`;
    emptyEl.hidden = shown !== 0;
    updateToggleAll();
  }

  listEl.addEventListener('click', (e) => {
    const speakBtn = e.target.closest('.wl-speak');
    if (speakBtn) {
      speakEnglish(speakBtn.dataset.speak);
      return;
    }
    const summary = e.target.closest('.wl-summary');
    if (summary) {
      const item = summary.closest('.wl-item');
      setOpen(item, !item.classList.contains('open'));
      updateToggleAll();
    }
  });

  toggleAllBtn.addEventListener('click', () => {
    const visible = visibleItems();
    const open = !visible.every((item) => item.classList.contains('open'));
    visible.forEach((item) => setOpen(item, open));
    updateToggleAll();
  });

  searchInput.addEventListener('input', applySearch);
  applySearch();

  // 搜尋列固定在頁首下方；頁首標題在手機上可能換行，所以依實際高度定位。
  const header = document.querySelector('.site-header');
  const toolbar = container.querySelector('.wl-toolbar');
  function syncStickyTop() {
    if (header) toolbar.style.setProperty('--wl-sticky-top', `${header.offsetHeight}px`);
  }
  syncStickyTop();
  window.addEventListener('resize', syncStickyTop);
}
