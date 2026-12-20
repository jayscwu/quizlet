// 單字一覽（英文）：一次瀏覽單元內全部單字。
// 預設每行只顯示 英文、音標、詞性、中文釋義；點單字展開例句、衍生/相關單字、相關片語。
// 上方可在本單元內搜尋（英文或中文，也會比對衍生字、片語），並可全部展開／收合。
// 資料來源見 js/englishdata.js 的 fetchVocabOverview。

document.addEventListener('DOMContentLoaded', () => {
  requireAuth(initWordListPage);
});

async function initWordListPage() {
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

  titleEl.textContent = `${subjectName} > ${courseName} > ${unitName}（單字一覽）`;
  document.title = `${unitName}｜單字一覽`;
  app.innerHTML = '<p class="loading">單字載入中，請稍候...</p>';

  let overview;
  try {
    overview = await fetchVocabOverview(courseName, unitName);
  } catch (err) {
    app.innerHTML = `<p class="error">載入單字失敗：${escapeHtml(err.message)}</p>`;
    return;
  }

  if (overview.words.length === 0) {
    app.innerHTML = '<p class="empty-state">本單元尚無單字。</p>';
    return;
  }

  renderWordList(app, overview);
}

function wlSpeakButton(text, label = '念出英文') {
  if (!speechSupported || !text) return '';
  return `<button type="button" class="fc-speak wl-speak" data-speak="${escapeHtml(text)}" aria-label="${escapeHtml(label)}">🔊</button>`;
}

function wlMetaHtml(phonetic, pos) {
  const parts = [];
  if (phonetic) parts.push(`<span class="wl-phonetic" lang="en">${escapeHtml(phonetic)}</span>`);
  if (pos) parts.push(`<span class="wl-pos" lang="en">${escapeHtml(pos)}</span>`);
  return parts.length ? `<span class="wl-meta">${parts.join('')}</span>` : '';
}

function wlExamplesHtml(examples) {
  if (!examples.length) return '';
  return `
    <ul class="wl-examples">
      ${examples
        .map(
          (ex) => `
        <li>
          ${wlSpeakButton(ex.text, '念出例句')}
          <span lang="en">${ex.blank ? renderFilledSentence(ex.blank, ex.answer) : escapeHtml(ex.text)}</span>
        </li>`
        )
        .join('')}
    </ul>
  `;
}

function wlPhrasesHtml(phrases) {
  return `
    <ul class="wl-phrases">
      ${phrases
        .map(
          (p) => `
        <li>
          ${wlSpeakButton(p.phrase, '念出片語')}
          <span class="wl-phrase-en" lang="en">${escapeHtml(p.phrase)}</span>
          <span class="wl-phrase-zh">${escapeHtml(p.meaning)}</span>
        </li>`
        )
        .join('')}
    </ul>
  `;
}

function wlDetailsHtml(entry) {
  const sections = [];

  // 單字翻譯（例句 Sheet）通常比精簡釋義詳細，不一樣時才另外顯示。
  if (entry.translation && entry.translation !== entry.meaning) {
    sections.push(`
      <div class="wl-section">
        <div class="wl-section-label">詳細釋義</div>
        <p class="wl-translation">${escapeHtml(entry.translation)}</p>
      </div>`);
  }

  if (entry.examples.length) {
    sections.push(`
      <div class="wl-section">
        <div class="wl-section-label">例句</div>
        ${wlExamplesHtml(entry.examples)}
      </div>`);
  }

  if (entry.derived.length) {
    sections.push(`
      <div class="wl-section">
        <div class="wl-section-label">衍生／相關單字</div>
        ${entry.derived
          .map(
            (d) => `
          <div class="wl-derived">
            <div class="wl-derived-head">
              ${wlSpeakButton(d.word)}
              <span class="wl-derived-word" lang="en">${escapeHtml(d.word)}</span>
              ${wlMetaHtml(d.phonetic, d.pos)}
              <span class="wl-derived-zh">${escapeHtml(d.translation)}</span>
            </div>
            ${wlExamplesHtml(d.examples)}
          </div>`
          )
          .join('')}
      </div>`);
  }

  if (entry.phrases.length) {
    sections.push(`
      <div class="wl-section">
        <div class="wl-section-label">相關片語</div>
        ${wlPhrasesHtml(entry.phrases)}
      </div>`);
  }

  return sections.length ? sections.join('') : '<p class="wl-none">這個單字沒有其他補充資料。</p>';
}

function renderWordList(container, overview) {
  const { words, otherPhrases } = overview;

  container.innerHTML = `
    <div class="wl-toolbar">
      <input type="search" class="search-input wl-search" id="wl-search" placeholder="🔍 搜尋本單元單字（英文或中文）" autocomplete="off" />
      <div class="wl-toolbar-row">
        <span class="progress" id="wl-count"></span>
        <button type="button" class="control-btn" id="wl-toggle-all">全部展開</button>
      </div>
    </div>

    <ol class="wl-list" id="wl-list">
      ${words
        .map(
          (entry, i) => `
        <li class="wl-item" data-index="${i}">
          <div class="wl-row">
            ${wlSpeakButton(entry.word)}
            <button type="button" class="wl-summary" aria-expanded="false" aria-controls="wl-details-${i}">
              <span class="wl-order">${escapeHtml(entry.order)}</span>
              <span class="wl-head">
                <span class="wl-word" lang="en">${escapeHtml(entry.word)}</span>
                ${wlMetaHtml(entry.phonetic, entry.pos)}
              </span>
              <span class="wl-meaning">${escapeHtml(entry.meaning)}</span>
              <span class="wl-chevron" aria-hidden="true">▾</span>
            </button>
          </div>
          <div class="wl-details" id="wl-details-${i}" hidden>${wlDetailsHtml(entry)}</div>
        </li>`
        )
        .join('')}
    </ol>

    <p class="empty-state" id="wl-empty" hidden>找不到符合的單字</p>

    ${
      otherPhrases.length
        ? `<section class="wl-other" id="wl-other">
            <h2>本單元其他片語</h2>
            ${wlPhrasesHtml(otherPhrases)}
          </section>`
        : ''
    }
  `;

  const listEl = container.querySelector('#wl-list');
  const items = Array.from(listEl.querySelectorAll('.wl-item'));
  const searchInput = container.querySelector('#wl-search');
  const countEl = container.querySelector('#wl-count');
  const toggleAllBtn = container.querySelector('#wl-toggle-all');
  const emptyEl = container.querySelector('#wl-empty');
  const otherEl = container.querySelector('#wl-other');

  // 每個單字的搜尋文字：摘要（英文、中文）與詳細（衍生字、片語、例句）分開，
  // 只在詳細內容裡找到時，自動展開讓學生看到符合的地方。
  const searchData = words.map((entry) => ({
    summary: `${entry.word} ${entry.meaning}`.toLowerCase(),
    details: [
      entry.translation,
      ...entry.derived.map((d) => `${d.word} ${d.translation}`),
      ...entry.phrases.map((p) => `${p.phrase} ${p.meaning}`),
      ...entry.examples.map((ex) => ex.text),
      ...entry.derived.flatMap((d) => d.examples.map((ex) => ex.text)),
    ]
      .join(' ')
      .toLowerCase(),
  }));
  const otherPhraseText = otherPhrases.map((p) => `${p.phrase} ${p.meaning}`.toLowerCase());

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

    if (otherEl) {
      const lis = Array.from(otherEl.querySelectorAll('li'));
      let otherShown = 0;
      lis.forEach((li, i) => {
        const match = tokens.every((t) => otherPhraseText[i].includes(t));
        li.hidden = !match;
        if (match) otherShown += 1;
      });
      otherEl.hidden = otherShown === 0;
    }

    countEl.textContent = tokens.length ? `找到 ${shown} / ${words.length} 個單字` : `共 ${words.length} 個單字`;
    emptyEl.hidden = shown !== 0 || Boolean(otherEl && !otherEl.hidden);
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

  if (otherEl) {
    otherEl.addEventListener('click', (e) => {
      const speakBtn = e.target.closest('.wl-speak');
      if (speakBtn) speakEnglish(speakBtn.dataset.speak);
    });
  }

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
