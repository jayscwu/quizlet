// 英文發音：使用瀏覽器內建語音（快閃卡、單字一覽共用）。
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
  // 片語裡的「be/feel at home」「become of...」「stand up for sb/sth」念起來不自然，先整理一下再念。
  const spoken = text
    .replace(/\bsb\b/g, 'somebody')
    .replace(/\bsth\b/g, 'something')
    .replace(/\//g, ', ')
    .replace(/\.{2,}|…/g, ' ')
    .replace(/_{3,}/g, ' ');
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(spoken);
  utterance.lang = 'en-US';
  utterance.rate = 0.9;
  if (englishVoice) utterance.voice = englishVoice;
  window.speechSynthesis.speak(utterance);
}
