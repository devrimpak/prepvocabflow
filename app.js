/**
 * ============================================================================
 * PREPVOCABFLOW — ÜNİVERSİTE HAZIRLIK KELİME KARTI UYGULAMASI
 * Modüler Yapı: index.html + style.css + app.js + words.json
 * ============================================================================
 */

const PROFILES_KEY = 'prep_vocab_profiles_v1';
const ACTIVE_PROFILE_KEY = 'prep_vocab_active_profile_v1';
const DECK_PREFIX = 'prep_vocab_deck_';

// Yerel (file://) açılışlarda veya ağ kesintisinde yedek başlangıç kelimeleri
const FALLBACK_WORDS = [
  {
    word: "nutrition",
    pos: "noun",
    phonetic: "/njuːˈtrɪʃ.ən/",
    meaning: "beslenme, gıda alımı",
    unit: "RHO1: Work & Stress",
    example: "Nutrition information is now provided on the back of most food products.",
    exampleTr: "Beslenme bilgileri artık çoğu gıda ürününün arka yüzünde yer almaktadır.",
    synonyms: ["nourishment", "diet"]
  },
  {
    word: "inevitable",
    pos: "adj.",
    phonetic: "/ɪnˈev.ɪ.tə.bəl/",
    meaning: "kaçınılmaz, önlenemez",
    unit: "Başlangıç",
    example: "With the rapid development of AI, certain changes in the job market are inevitable.",
    exampleTr: "Yapay zekanın hızlı gelişimiyle birlikte iş piyasasındaki bazı değişimler kaçınılmazdır.",
    synonyms: ["unavoidable", "certain"]
  },
  {
    word: "substantial",
    pos: "adj.",
    phonetic: "/səbˈstæn.ʃəl/",
    meaning: "önemli miktarda, kayda değer",
    unit: "Başlangıç",
    example: "The university invested a substantial amount of money in its new laboratory.",
    exampleTr: "Üniversite yeni laboratuvarına kayda değer miktarda yatırım yaptı.",
    synonyms: ["significant", "considerable", "major"]
  }
];

// Uygulama Durumu
let currentProfile = 'Kişisel';
let profilesList = ['Kişisel'];
let deck = [];
let studyMode = 'smart'; // 'smart' | 'unknown' | 'all'
let selectedUnit = 'ALL';
let studyQueue = [];
let currentCardId = null;
let isFlipped = false;
let listFilter = 'all'; // 'all' | 'unknown' | 'known'
let searchQuery = '';
let undoHistory = [];

// ==========================================================================
// 1. ÇOKLU PROFİL & LOCALSTORAGE YÖNETİMİ
// ==========================================================================

function getStorageKeyForProfile(profileName) {
  if (profileName === 'Kişisel') {
    // Geriye dönük uyumluluk için mevcut anahtarı kullan
    return 'prep_vocab_deck_v1';
  }
  const slug = profileName.toLowerCase().replace(/[^a-z0-9ğüşıöç]+/gi, '_');
  return `${DECK_PREFIX}${slug}`;
}

function loadProfiles() {
  try {
    const savedList = JSON.parse(localStorage.getItem(PROFILES_KEY) || 'null');
    if (Array.isArray(savedList) && savedList.length > 0) {
      profilesList = savedList;
    }
    const savedActive = localStorage.getItem(ACTIVE_PROFILE_KEY);
    if (savedActive && profilesList.includes(savedActive)) {
      currentProfile = savedActive;
    }
  } catch (e) {
    profilesList = ['Kişisel'];
    currentProfile = 'Kişisel';
  }
  const labelEl = document.getElementById('current-profile-label');
  if (labelEl) labelEl.textContent = currentProfile;
}

function saveProfiles() {
  try {
    localStorage.setItem(PROFILES_KEY, JSON.stringify(profilesList));
    localStorage.setItem(ACTIVE_PROFILE_KEY, currentProfile);
  } catch (_) {}
}

function generateId() {
  return 'w_' + Math.random().toString(36).substring(2, 10) + Date.now().toString(36);
}

function normalizeWordItem(raw) {
  let synonyms = [];
  if (Array.isArray(raw.synonyms)) {
    synonyms = raw.synonyms.map(s => String(s).trim()).filter(Boolean);
  } else if (typeof raw.synonyms === 'string') {
    synonyms = raw.synonyms.split(',').map(s => s.trim()).filter(Boolean);
  }

  const unitLabel = raw.unit
    ? String(raw.unit).trim()
    : (raw.level ? `Seviye ${String(raw.level).trim()}` : 'METU 301');

  return {
    id: raw.id || generateId(),
    word: String(raw.word || '').trim(),
    pos: String(raw.pos || 'word').trim(),
    phonetic: String(raw.phonetic || '').trim(),
    meaning: String(raw.meaning || '').trim(),
    unit: unitLabel,
    example: String(raw.example || '').trim(),
    exampleTr: String(raw.exampleTr || raw.example_tr || '').trim(),
    synonyms: synonyms,
    status: ['new', 'unknown', 'known'].includes(raw.status) ? raw.status : 'new',
    wrongCount: Number(raw.wrongCount) || 0,
    streak: Number(raw.streak) || 0,
    lastReviewed: Number(raw.lastReviewed) || 0
  };
}

function loadDeckFromLocal() {
  try {
    const key = getStorageKeyForProfile(currentProfile);
    const saved = localStorage.getItem(key);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) {
        deck = parsed.map(normalizeWordItem);
        return true;
      }
    }
  } catch (e) {
    console.error('Yerel veri okuma hatası:', e);
  }
  deck = [];
  return false;
}

function saveDeck() {
  try {
    const key = getStorageKeyForProfile(currentProfile);
    localStorage.setItem(key, JSON.stringify(deck));
    updateAllCounters();
  } catch (e) {
    showToast('Depolama alanına kaydedilirken hata oluştu.', 'error');
  }
}


async function syncWithSharedWordsJson(silent = true) {
  try {
    const response = await fetch('./words.json', { cache: 'no-cache' });
    if (!response.ok) throw new Error('words.json bulunamadı');
    const sharedList = await response.json();
    if (Array.isArray(sharedList) && sharedList.length > 0) {
      const res = mergeWordsIntoDeck(sharedList, true);
      if (!silent) {
        showToast(`Ortak havuz eşitlendi: ${res.addedCount} yeni kelime eklendi.`, 'success');
      }
      return true;
    }
  } catch (err) {

    if (deck.length === 0) {
      mergeWordsIntoDeck(FALLBACK_WORDS, true);
    }
    if (!silent) {
      showToast('words.json yerel dosya modunda doğrudan okunamadı; JSON Ekle sekmesini kullanabilirsin.', 'info');
    }
  }
  return false;
}

/**
 * Akıllı Birleştirme
 */
function mergeWordsIntoDeck(incomingArray, appendAtEnd = false) {
  if (!Array.isArray(incomingArray)) {
    throw new Error('JSON verisi bir dizi (liste) olmalıdır.');
  }

  let addedCount = 0;
  let updatedCount = 0;
  let skippedCount = 0;

  const existingMap = new Map();
  deck.forEach(item => {
    existingMap.set(item.word.toLowerCase(), item);
  });

  const newItemsBuffer = [];

  incomingArray.forEach(rawItem => {
    if (!rawItem || typeof rawItem !== 'object') {
      skippedCount++;
      return;
    }
    const wordText = String(rawItem.word || '').trim();
    const meaningText = String(rawItem.meaning || '').trim();

    if (!wordText || !meaningText) {
      skippedCount++;
      return;
    }

    const key = wordText.toLowerCase();
    if (existingMap.has(key)) {
      const existing = existingMap.get(key);
      existing.meaning = meaningText;
      if (rawItem.pos) existing.pos = String(rawItem.pos).trim();
      if (rawItem.phonetic) existing.phonetic = String(rawItem.phonetic).trim();
      if (rawItem.unit) existing.unit = String(rawItem.unit).trim();
      if (rawItem.example !== undefined) existing.example = String(rawItem.example).trim();
      if (rawItem.exampleTr !== undefined || rawItem.example_tr !== undefined) {
        existing.exampleTr = String(rawItem.exampleTr || rawItem.example_tr || '').trim();
      }
      if (Array.isArray(rawItem.synonyms)) {
        existing.synonyms = rawItem.synonyms.map(s => String(s).trim()).filter(Boolean);
      }
      updatedCount++;
    } else {
      const newItem = normalizeWordItem(rawItem);
      existingMap.set(key, newItem);
      newItemsBuffer.push(newItem);
      addedCount++;
    }
  });

  if (newItemsBuffer.length > 0) {
    if (appendAtEnd) {
      deck.push(...newItemsBuffer);
    } else {
      deck.unshift(...newItemsBuffer);
    }
  }

  saveDeck();
  populateUnitFilter();
  rebuildStudyQueue(true);
  renderWordList();

  return { addedCount, updatedCount, skippedCount };
}

// ==========================================================================
// 2. AKILLI ARALIKLI TEKRAR & KUYRUK ALGORİTMASI
// ==========================================================================

function getFilteredBaseWords() {
  return deck.filter(w => {
    if (selectedUnit !== 'ALL' && w.unit !== selectedUnit) return false;
    if (studyMode === 'unknown') return w.status === 'unknown';
    return true;
  });
}

function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function rebuildStudyQueue(resetCurrent = false) {
  const candidates = getFilteredBaseWords();

  if (candidates.length === 0) {
    studyQueue = [];
    currentCardId = null;
    renderStudyCard();
    return;
  }

  if (studyMode === 'unknown') {
    const sorted = [...candidates].sort((a, b) => b.wrongCount - a.wrongCount);
    studyQueue = shuffleArray(sorted).map(w => w.id);
  } else if (studyMode === 'all') {
    studyQueue = shuffleArray(candidates).map(w => w.id);
  } else {
    // Karma Tekrar: Bilmediklerim (2x ağırlık), Yeni (1x), Bilinenler (1x - silinmeden arada gelir)
    const unknownPool = shuffleArray(candidates.filter(w => w.status === 'unknown'));
    const newPool = shuffleArray(candidates.filter(w => w.status === 'new'));
    const knownPool = shuffleArray(candidates.filter(w => w.status === 'known'));

    const weightedList = [];
    unknownPool.forEach(w => {
      weightedList.push(w.id);
      weightedList.push(w.id);
    });
    newPool.forEach(w => weightedList.push(w.id));
    knownPool.forEach(w => weightedList.push(w.id));

    const shuffled = shuffleArray(weightedList);
    const deduplicated = [];
    for (const id of shuffled) {
      if (deduplicated[deduplicated.length - 1] !== id) {
        deduplicated.push(id);
      }
    }
    studyQueue = deduplicated;
  }

  if (resetCurrent || !currentCardId || !studyQueue.includes(currentCardId)) {
    currentCardId = studyQueue.shift() || null;
  }

  renderStudyCard();
}

function handleCardDecision(direction) {
  if (!currentCardId) return;
  const wordObj = deck.find(w => w.id === currentCardId);
  if (!wordObj) return;

  undoHistory.push({
    snapshot: { ...wordObj },
    previousCardId: currentCardId,
    previousQueue: [...studyQueue]
  });
  if (undoHistory.length > 20) undoHistory.shift();
  updateUndoButton();

  const isRight = direction === 'right';
  wordObj.lastReviewed = Date.now();

  if (isRight) {
    // BİLDİM (Sağa Kaydırma): Silinmez! Status 'known' olur, streak artar.
    wordObj.status = 'known';
    wordObj.streak = (wordObj.streak || 0) + 1;

    if (studyMode === 'smart' && deck.length > 4) {
      const insertPos = Math.min(studyQueue.length, 10 + Math.floor(Math.random() * 6));
      studyQueue.splice(insertPos, 0, wordObj.id);
    }
  } else {
    // BİLMİYORUM (Sola Kaydırma): Havuza alınır ve 3-4 kart sonra tekrar çıkar
    wordObj.status = 'unknown';
    wordObj.wrongCount = (wordObj.wrongCount || 0) + 1;
    wordObj.streak = 0;

    const reinsertIndex = Math.min(studyQueue.length, 3 + Math.floor(Math.random() * 2));
    studyQueue.splice(reinsertIndex, 0, wordObj.id);
  }

  saveDeck();

  if (studyQueue.length === 0) {
    const remainingCandidates = getFilteredBaseWords();
    if (remainingCandidates.length === 0) {
      currentCardId = null;
    } else {
      rebuildStudyQueue(true);
      return;
    }
  } else {
    currentCardId = studyQueue.shift();
  }

  renderStudyCard();
}

function undoLastAction() {
  if (undoHistory.length === 0) return;
  const last = undoHistory.pop();
  const idx = deck.findIndex(w => w.id === last.snapshot.id);
  if (idx !== -1) {
    deck[idx] = { ...last.snapshot };
  }
  currentCardId = last.previousCardId;
  studyQueue = last.previousQueue;
  saveDeck();
  updateUndoButton();
  renderStudyCard();
  showToast(`"${last.snapshot.word}" geri alındı.`, 'info');
}

function updateUndoButton() {
  const btn = document.getElementById('btn-undo');
  if (btn) btn.disabled = undoHistory.length === 0;
}

// ==========================================================================
// 3. ARAYÜZ GÜNCELLEME & KART RENDER İŞLEMLERİ
// ==========================================================================

function updateAllCounters() {
  const total = deck.length;
  const unknownCount = deck.filter(w => w.status === 'unknown').length;
  const knownCount = deck.filter(w => w.status === 'known').length;

  document.getElementById('header-unknown-count').textContent = unknownCount;
  document.getElementById('header-known-count').textContent = knownCount;
  document.getElementById('pill-unknown-count').textContent = unknownCount;
  document.getElementById('pill-total-count').textContent = total;

  document.getElementById('stat-total').textContent = total;
  document.getElementById('stat-unknown').textContent = unknownCount;
  document.getElementById('stat-known').textContent = knownCount;
}

function populateUnitFilter() {
  const select = document.getElementById('study-unit-filter');
  const units = [...new Set(deck.map(w => w.unit).filter(Boolean))];
  const prev = select.value;

  select.innerHTML = `<option value="ALL">Tüm Listeler (${deck.length})</option>`;
  units.forEach(u => {
    const count = deck.filter(w => w.unit === u).length;
    const opt = document.createElement('option');
    opt.value = u;
    opt.textContent = `${u} (${count})`;
    select.appendChild(opt);
  });

  if (units.includes(prev)) {
    select.value = prev;
  } else {
    select.value = 'ALL';
    selectedUnit = 'ALL';
  }
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function highlightTargetInSentence(sentence, word) {
  const safe = escapeHtml(sentence);
  const clean = String(word || '').trim();
  if (!clean || clean.length < 2) return safe;
  const escapedWord = clean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp('\\b(' + escapedWord + '[a-z]*)\\b', 'gi');
  return safe.replace(re, '<span class="text-accent-500 font-bold underline decoration-accent-500/40 underline-offset-2">$1</span>');
}

function renderStudyCard() {
  const stackWrapper = document.getElementById('card-stack-wrapper');
  const emptyState = document.getElementById('empty-deck-state');
  const actionButtons = document.getElementById('action-buttons');
  const queueInfo = document.getElementById('queue-info');

  queueInfo.textContent = `Sırada: ${studyQueue.length + (currentCardId ? 1 : 0)} kart`;

  const wordObj = deck.find(w => w.id === currentCardId);

  if (!wordObj) {
    stackWrapper.classList.add('hidden');
    actionButtons.classList.add('opacity-40', 'pointer-events-none');
    emptyState.classList.remove('hidden');

    if (studyMode === 'unknown') {
      document.getElementById('empty-title').textContent = 'Havuz Tertemiz!';
      document.getElementById('empty-desc').textContent = 'Bilmediklerim havuzunda hiç kelime kalmadı. Karma tekrara geçerek bildiklerini pekiştirebilirsin.';
    } else {
      document.getElementById('empty-title').textContent = 'Kelime Bulunamadı';
      document.getElementById('empty-desc').textContent = 'Bu filtrede çalışılacak kelime yok. Yeni kelimeler ekleyebilirsin.';
    }
    return;
  }

  emptyState.classList.add('hidden');
  stackWrapper.classList.remove('hidden');
  actionButtons.classList.remove('opacity-40', 'pointer-events-none');

  isFlipped = false;
  const cardInner = document.getElementById('card-inner');
  cardInner.classList.remove('is-flipped');

  const activeCard = document.getElementById('active-card');
  activeCard.style.transition = 'none';
  activeCard.style.transform = 'translate(0px, 0px) rotate(0deg)';
  activeCard.style.opacity = '1';
  document.getElementById('stamp-known').style.opacity = '0';
  document.getElementById('stamp-unknown').style.opacity = '0';

  document.getElementById('card-word').textContent = wordObj.word;
  document.getElementById('card-pos').textContent = wordObj.pos || 'word';
  document.getElementById('card-unit').textContent = wordObj.unit || 'Genel';

  const phoneticEl = document.getElementById('card-phonetic');
  if (wordObj.phonetic) {
    phoneticEl.textContent = wordObj.phonetic;
    phoneticEl.classList.remove('hidden');
  } else {
    phoneticEl.classList.add('hidden');
  }

  const statusPill = document.getElementById('card-status-pill');
  if (wordObj.status === 'unknown') {
    statusPill.textContent = `Havuzda (${wordObj.wrongCount}x)`;
    statusPill.className = 'px-2.5 py-1 rounded-full text-[11px] font-bold bg-accent-50 text-accent-500 border border-accent-100 shrink-0';
  } else if (wordObj.status === 'known') {
    statusPill.textContent = `Biliniyor ✓`;
    statusPill.className = 'px-2.5 py-1 rounded-full text-[11px] font-bold bg-ink-950 text-white shrink-0';
  } else {
    statusPill.textContent = 'Yeni';
    statusPill.className = 'px-2.5 py-1 rounded-full text-[11px] font-bold bg-paper-200 text-ink-600 shrink-0';
  }

  document.getElementById('back-word').textContent = wordObj.word;
  document.getElementById('back-pos').textContent = `(${wordObj.pos || 'word'})`;
  document.getElementById('card-meaning').textContent = wordObj.meaning;

  const exampleBox = document.getElementById('example-box');
  const exampleEl = document.getElementById('card-example');
  const exampleTrEl = document.getElementById('card-example-tr');

  if (wordObj.example) {
    exampleBox.classList.remove('hidden');
    exampleEl.innerHTML = `"${highlightTargetInSentence(wordObj.example, wordObj.word)}"`;
    if (wordObj.exampleTr) {
      exampleTrEl.classList.remove('hidden');
      exampleTrEl.textContent = wordObj.exampleTr;
    } else {
      exampleTrEl.classList.add('hidden');
    }
  } else {
    exampleBox.classList.add('hidden');
  }

  const synBox = document.getElementById('synonyms-box');
  const synContainer = document.getElementById('card-synonyms');
  if (wordObj.synonyms && wordObj.synonyms.length > 0) {
    synBox.classList.remove('hidden');
    synContainer.innerHTML = wordObj.synonyms
      .map(s => `<span class="px-2 py-0.5 rounded-md bg-ink-800 text-white/85 text-[11px] font-medium">${escapeHtml(s)}</span>`)
      .join('');
  } else {
    synBox.classList.add('hidden');
  }
}

// ==========================================================================
// 4. TINDER TARZI SÜRÜKLEME (SWIPE) & DOKUNMA FİZİĞİ
// ==========================================================================

function initSwipeGestures() {
  const card = document.getElementById('active-card');
  const stampKnown = document.getElementById('stamp-known');
  const stampUnknown = document.getElementById('stamp-unknown');

  let startX = 0;
  let startY = 0;
  let currentX = 0;
  let currentY = 0;
  let isDragging = false;
  let hasMoved = false;

  const SWIPE_THRESHOLD = 90;

  function onPointerDown(e) {
    if (e.target.closest('button')) return;
    if (!currentCardId) return;

    isDragging = true;
    hasMoved = false;
    startX = e.type.includes('mouse') ? e.clientX : e.touches[0].clientX;
    startY = e.type.includes('mouse') ? e.clientY : e.touches[0].clientY;
    currentX = 0;
    currentY = 0;

    card.style.transition = 'none';
  }

  function onPointerMove(e) {
    if (!isDragging) return;

    const x = e.type.includes('mouse') ? e.clientX : e.touches[0].clientX;
    const y = e.type.includes('mouse') ? e.clientY : e.touches[0].clientY;

    currentX = x - startX;
    currentY = y - startY;

    if (Math.abs(currentX) > 6 || Math.abs(currentY) > 6) {
      hasMoved = true;
    }

    if (Math.abs(currentX) > Math.abs(currentY)) {
      if (e.cancelable) e.preventDefault();
    }

    const rotateDeg = currentX * 0.055;
    card.style.transform = `translate(${currentX}px, ${currentY * 0.22}px) rotate(${rotateDeg}deg)`;

    if (currentX > 20) {
      const opacity = Math.min(1, (currentX - 20) / (SWIPE_THRESHOLD - 20));
      stampKnown.style.opacity = opacity.toFixed(2);
      stampUnknown.style.opacity = '0';
    } else if (currentX < -20) {
      const opacity = Math.min(1, (Math.abs(currentX) - 20) / (SWIPE_THRESHOLD - 20));
      stampUnknown.style.opacity = opacity.toFixed(2);
      stampKnown.style.opacity = '0';
    } else {
      stampKnown.style.opacity = '0';
      stampUnknown.style.opacity = '0';
    }
  }

  function onPointerUp() {
    if (!isDragging) return;
    isDragging = false;

    if (!hasMoved) {
      flipCurrentCard();
      return;
    }

    if (currentX > SWIPE_THRESHOLD) {
      animateSwipeOut('right');
    } else if (currentX < -SWIPE_THRESHOLD) {
      animateSwipeOut('left');
    } else {
      card.style.transition = 'transform 0.35s cubic-bezier(0.175, 0.885, 0.32, 1.275)';
      card.style.transform = 'translate(0px, 0px) rotate(0deg)';
      stampKnown.style.opacity = '0';
      stampUnknown.style.opacity = '0';
    }
  }

  card.addEventListener('mousedown', onPointerDown);
  window.addEventListener('mousemove', onPointerMove);
  window.addEventListener('mouseup', onPointerUp);

  card.addEventListener('touchstart', onPointerDown, { passive: true });
  card.addEventListener('touchmove', onPointerMove, { passive: false });
  card.addEventListener('touchend', onPointerUp);
}

function animateSwipeOut(direction) {
  if (!currentCardId) return;
  const card = document.getElementById('active-card');
  const stampKnown = document.getElementById('stamp-known');
  const stampUnknown = document.getElementById('stamp-unknown');

  const flyX = direction === 'right' ? window.innerWidth * 1.15 : -window.innerWidth * 1.15;
  const flyRotate = direction === 'right' ? 20 : -20;

  if (direction === 'right') {
    stampKnown.style.opacity = '1';
  } else {
    stampUnknown.style.opacity = '1';
  }

  card.style.transition = 'transform 0.3s ease-out, opacity 0.26s ease-out';
  card.style.transform = `translate(${flyX}px, 36px) rotate(${flyRotate}deg)`;
  card.style.opacity = '0';

  setTimeout(() => {
    handleCardDecision(direction);
  }, 270);
}

function flipCurrentCard() {
  isFlipped = !isFlipped;
  const cardInner = document.getElementById('card-inner');
  if (isFlipped) {
    cardInner.classList.add('is-flipped');
  } else {
    cardInner.classList.remove('is-flipped');
  }
}

// ==========================================================================
// 5. İNGİLİZCE TELAFFUZ (WEB SPEECH API)
// ==========================================================================

function speakCurrentWord(e) {
  if (e) e.stopPropagation();
  const wordObj = deck.find(w => w.id === currentCardId);
  if (!wordObj) return;
  speakText(wordObj.word);
}

function speakText(text) {
  if (!('speechSynthesis' in window)) {
    showToast('Tarayıcın sesli okumayı desteklemiyor.', 'error');
    return;
  }
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'en-US';
  utterance.rate = 0.92;
  window.speechSynthesis.speak(utterance);
}

// ==========================================================================
// 6. KELİME LİSTESİ & FİLTRELEME
// ==========================================================================

function renderWordList() {
  const container = document.getElementById('word-list-container');
  const q = searchQuery.toLowerCase().trim();

  const filtered = deck.filter(item => {
    if (listFilter === 'unknown' && item.status !== 'unknown') return false;
    if (listFilter === 'known' && item.status !== 'known') return false;
    if (q) {
      const inWord = item.word.toLowerCase().includes(q);
      const inMeaning = item.meaning.toLowerCase().includes(q);
      const inUnit = item.unit.toLowerCase().includes(q);
      return inWord || inMeaning || inUnit;
    }
    return true;
  });

  if (filtered.length === 0) {
    container.innerHTML = `
      <div class="text-center py-10 px-4 bg-white rounded-2xl border border-paper-300">
        <i class="fa-solid fa-folder-open text-2xl text-ink-400 mb-2"></i>
        <p class="text-xs font-semibold text-ink-600">Bu kriterlere uygun kelime bulunamadı.</p>
      </div>
    `;
    return;
  }

  container.innerHTML = filtered.map(item => {
    const isUnknown = item.status === 'unknown';
    const isKnown = item.status === 'known';

    const statusBadge = isUnknown
      ? `<span class="px-2 py-0.5 rounded-md text-[10px] font-bold bg-accent-50 text-accent-500 border border-accent-100">Havuzda</span>`
      : isKnown
      ? `<span class="px-2 py-0.5 rounded-md text-[10px] font-bold bg-ink-950 text-white">Biliniyor</span>`
      : `<span class="px-2 py-0.5 rounded-md text-[10px] font-bold bg-paper-200 text-ink-600">Yeni</span>`;

    return `
      <div class="bg-white p-3.5 rounded-2xl border border-paper-300 hover:border-ink-950/30 transition flex items-center justify-between gap-3">
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-1.5 flex-wrap mb-0.5">
            <button onclick="speakText('${item.word.replace(/'/g, "\\'")}')" class="text-ink-400 hover:text-accent-500 text-xs" title="Dinle">
              <i class="fa-solid fa-volume-high"></i>
            </button>
            <span class="font-extrabold text-sm text-ink-950 truncate">${escapeHtml(item.word)}</span>
            <span class="font-mono text-[10px] font-semibold text-accent-500">(${escapeHtml(item.pos)})</span>
            ${statusBadge}
          </div>
          <p class="text-xs text-ink-600 line-clamp-2">${escapeHtml(item.meaning)}</p>
          <span class="text-[10px] font-medium text-ink-400 mt-1 inline-block">${escapeHtml(item.unit)}</span>
        </div>

        <div class="flex items-center gap-1.5 shrink-0">
          <button onclick="toggleWordStatus('${item.id}')" title="Durumu Değiştir (Biliniyor / Havuz)" class="w-8 h-8 rounded-xl ${isKnown ? 'bg-ink-950 text-white' : 'bg-accent-50 text-accent-500 border border-accent-100'} flex items-center justify-center transition active:scale-90">
            <i class="fa-solid ${isKnown ? 'fa-check' : 'fa-rotate-left'} text-xs"></i>
          </button>

          <button onclick="confirmDeleteWord('${item.id}')" title="Kelimeyi Sil" class="w-8 h-8 rounded-xl bg-paper-100 hover:bg-accent-50 text-ink-400 hover:text-accent-500 flex items-center justify-center transition active:scale-90">
            <i class="fa-solid fa-trash-can text-xs"></i>
          </button>
        </div>
      </div>
    `;
  }).join('');
}

window.toggleWordStatus = function(id) {
  const item = deck.find(w => w.id === id);
  if (!item) return;
  item.status = item.status === 'known' ? 'unknown' : 'known';
  saveDeck();
  renderWordList();
  rebuildStudyQueue(false);
  showToast(`"${item.word}" → ${item.status === 'known' ? 'Bilinenlere alındı' : 'Bilmediklerim havuzuna eklendi'}`, 'success');
};

window.confirmDeleteWord = function(id) {
  const item = deck.find(w => w.id === id);
  if (!item) return;

  const modal = document.getElementById('custom-modal');
  document.getElementById('modal-title').textContent = `"${item.word}" silinsin mi?`;
  document.getElementById('modal-body').textContent = 'Bu kelime listenden kalıcı olarak kaldırılacak.';
  modal.classList.remove('hidden');

  const confirmBtn = document.getElementById('modal-confirm');
  const cancelBtn = document.getElementById('modal-cancel');

  const cleanup = () => {
    modal.classList.add('hidden');
    confirmBtn.onclick = null;
    cancelBtn.onclick = null;
  };

  cancelBtn.onclick = cleanup;
  confirmBtn.onclick = () => {
    deck = deck.filter(w => w.id !== id);
    saveDeck();
    populateUnitFilter();
    renderWordList();
    if (currentCardId === id) {
      rebuildStudyQueue(true);
    }
    showToast('Kelime silindi.', 'info');
    cleanup();
  };
};

// ==========================================================================
// 7. ÇOKLU PROFİL MODALI (AYNI CİHAZDA FARKLI KULLANICILAR İÇİN)
// ==========================================================================

function openProfileModal() {
  const modal = document.getElementById('profile-modal');
  renderProfileList();
  modal.classList.remove('hidden');
}

function closeProfileModal() {
  document.getElementById('profile-modal').classList.add('hidden');
}

function renderProfileList() {
  const container = document.getElementById('profile-list');
  container.innerHTML = profilesList.map(name => {
    const isActive = name === currentProfile;
    return `
      <button type="button" onclick="selectProfile('${escapeHtml(name)}')" class="w-full px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center justify-between transition ${isActive ? 'bg-ink-950 text-white' : 'bg-paper-100 hover:bg-paper-200 text-ink-950'}">
        <span class="flex items-center gap-2">
          <i class="fa-solid fa-user text-[10px] ${isActive ? 'text-accent-500' : 'text-ink-400'}"></i>
          <span>${escapeHtml(name)}</span>
        </span>
        ${isActive ? '<span class="text-[10px] font-mono text-accent-500">AKTİF</span>' : ''}
      </button>
    `;
  }).join('');
}

window.selectProfile = async function(name) {
  if (!profilesList.includes(name)) return;
  currentProfile = name;
  undoHistory = [];
  updateUndoButton();
  saveProfiles();
  document.getElementById('current-profile-label').textContent = currentProfile;

  loadDeckFromLocal();
  await syncWithSharedWordsJson(true);
  populateUnitFilter();
  updateAllCounters();
  rebuildStudyQueue(true);
  renderWordList();
  closeProfileModal();
  showToast(`"${name}" profiline geçildi.`, 'info');
};

// ==========================================================================
// 8. JSON İÇE / DIŞA AKTARIM İŞLEMLERİ
// ==========================================================================

function processJsonString(rawText) {
  try {
    const cleaned = rawText.trim();
    if (!cleaned) {
      showToast('Lütfen önce JSON verisi girin.', 'error');
      return;
    }
    const parsed = JSON.parse(cleaned);
    const list = Array.isArray(parsed) ? parsed : (Array.isArray(parsed.words) ? parsed.words : null);
    if (!list) {
      throw new Error('Geçersiz JSON formatı.');
    }

    const result = mergeWordsIntoDeck(list, false);
    showToast(`${result.addedCount} yeni kelime eklendi, ${result.updatedCount} kelime güncellendi!`, 'success');
    document.getElementById('json-textarea').value = '';
  } catch (err) {
    showToast('JSON okunamadı! Formatı kontrol et: ' + err.message, 'error');
  }
}

function exportBackupJson() {
  const dataStr = JSON.stringify(deck, null, 2);
  const blob = new Blob([dataStr], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const dateStr = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `prepvocab-${currentProfile.toLowerCase()}-${dateStr}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast('Tüm kelimeler ve ilerlemen JSON olarak indirildi.', 'success');
}

function copySampleTemplate() {
  const sample = [
    {
      word: "persistent",
      pos: "adj.",
      phonetic: "/pəˈsɪs.tənt/",
      meaning: "ısrarcı, azimli, kalıcı",
      unit: "Week 1",
      example: "She is a persistent student who never gives up easily.",
      exampleTr: "O, kolay kolay pes etmeyen azimli bir öğrencidir.",
      synonyms: ["determined", "tenacious"]
    },
    {
      word: "fluctuate",
      pos: "verb",
      phonetic: "/ˈflʌk.tʃu.eɪt/",
      meaning: "dalgalanmak, inip çıkmak",
      unit: "Week 1",
      example: "Currency exchange rates tend to fluctuate during economic uncertainty.",
      exampleTr: "Ekonomik belirsizlik dönemlerinde döviz kurları dalgalanma eğilimindedir.",
      synonyms: ["vary", "oscillate"]
    }
  ];
  const text = JSON.stringify(sample, null, 2);
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(() => {
      showToast('Örnek JSON şablonu panoya kopyalandı!', 'success');
    }).catch(() => {
      document.getElementById('json-textarea').value = text;
      showToast('Örnek şablon metin kutusuna eklendi.', 'info');
    });
  } else {
    document.getElementById('json-textarea').value = text;
    showToast('Örnek şablon metin kutusuna eklendi.', 'info');
  }
}

// ==========================================================================
// 9. SEKME GEÇİŞLERİ VE BİLDİRİMLER
// ==========================================================================

window.switchTab = function(tabName) {
  ['study', 'list', 'json'].forEach(t => {
    const view = document.getElementById(`view-${t}`);
    if (t === tabName) {
      view.classList.remove('hidden');
    } else {
      view.classList.add('hidden');
    }
  });

  document.querySelectorAll('.nav-btn').forEach(btn => {
    const isTarget = btn.dataset.tab === tabName;
    const icon = btn.querySelector('i');
    if (isTarget) {
      btn.className = 'nav-btn flex flex-col items-center justify-center py-1.5 rounded-xl bg-ink-950 text-white font-bold transition';
      if (icon) icon.classList.add('text-accent-500');
    } else {
      btn.className = 'nav-btn flex flex-col items-center justify-center py-1.5 rounded-xl text-ink-600 hover:text-ink-950 font-semibold transition';
      if (icon) icon.classList.remove('text-accent-500');
    }
  });

  if (tabName === 'list') {
    renderWordList();
  }
};

window.switchStudyMode = function(mode) {
  studyMode = mode;
  document.querySelectorAll('.mode-btn').forEach(btn => {
    if (btn.dataset.mode === mode) {
      btn.className = 'mode-btn py-2 px-2 rounded-xl bg-ink-950 text-white shadow-xs transition-all truncate';
    } else {
      btn.className = 'mode-btn py-2 px-2 rounded-xl text-ink-600 hover:text-ink-950 transition-all truncate';
    }
  });
  rebuildStudyQueue(true);
};

function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');

  toast.className = 'bg-ink-950 text-white border-l-4 border-accent-500 px-4 py-3 rounded-2xl shadow-xl text-xs font-bold flex items-center justify-between gap-2 animate-pop pointer-events-auto';
  toast.innerHTML = `<span>${escapeHtml(message)}</span>`;
  container.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transition = 'opacity 0.25s ease';
    setTimeout(() => toast.remove(), 250);
  }, 3200);
}

// ==========================================================================
// 10. BAŞLANGIÇ OLAY DİNLEYİCİLERİ (INITIALIZATION)
// ==========================================================================

async function initApp() {
  loadProfiles();
  loadDeckFromLocal();
  await syncWithSharedWordsJson(true);

  populateUnitFilter();
  updateAllCounters();
  rebuildStudyQueue(true);
  initSwipeGestures();

  // Profil değiştirici
  document.getElementById('profile-btn').addEventListener('click', openProfileModal);
  document.getElementById('profile-modal-close').addEventListener('click', closeProfileModal);
  document.getElementById('profile-modal').addEventListener('click', (e) => {
    if (e.target.id === 'profile-modal') closeProfileModal();
  });

  document.getElementById('new-profile-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const input = document.getElementById('new-profile-input');
    const name = input.value.trim();
    if (!name) return;
    if (!profilesList.includes(name)) {
      profilesList.push(name);
      saveProfiles();
    }
    input.value = '';
    window.selectProfile(name);
  });

  // Alt navigasyon
  document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  // Çalışma modu butonları
  document.querySelectorAll('.mode-btn').forEach(btn => {
    btn.addEventListener('click', () => switchStudyMode(btn.dataset.mode));
  });

  // Ünite filtresi
  document.getElementById('study-unit-filter').addEventListener('change', (e) => {
    selectedUnit = e.target.value;
    rebuildStudyQueue(true);
  });

  // Alt aksiyon butonları
  document.getElementById('btn-unknown').addEventListener('click', () => animateSwipeOut('left'));
  document.getElementById('btn-known').addEventListener('click', () => animateSwipeOut('right'));
  document.getElementById('btn-flip').addEventListener('click', flipCurrentCard);
  document.getElementById('btn-undo').addEventListener('click', undoLastAction);

  // Telaffuz butonları
  document.getElementById('speak-btn').addEventListener('click', speakCurrentWord);
  document.getElementById('back-speak-btn').addEventListener('click', speakCurrentWord);

  // Klavye kısayolları
  window.addEventListener('keydown', (e) => {
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) return;
    if (document.getElementById('view-study').classList.contains('hidden')) return;

    if (e.key === 'ArrowRight') animateSwipeOut('right');
    else if (e.key === 'ArrowLeft') animateSwipeOut('left');
    else if (e.key === 'z' || e.key === 'Z') undoLastAction();
    else if (e.key === ' ' || e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      flipCurrentCard();
    }
  });

  // Liste filtreleme ve arama
  document.getElementById('search-input').addEventListener('input', (e) => {
    searchQuery = e.target.value;
    renderWordList();
  });

  document.querySelectorAll('.list-filter-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      listFilter = btn.dataset.filter;
      document.querySelectorAll('.list-filter-btn').forEach(b => {
        if (b.dataset.filter === listFilter) {
          b.className = 'list-filter-btn flex-1 py-2 px-2 rounded-xl text-xs font-bold bg-ink-950 text-white transition';
        } else {
          b.className = 'list-filter-btn flex-1 py-2 px-2 rounded-xl text-xs font-bold bg-white text-ink-600 border border-paper-300 transition';
        }
      });
      renderWordList();
    });
  });

  // Manuel tekli kelime ekleme formu
  document.getElementById('manual-add-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const word = document.getElementById('m-word').value.trim();
    const meaning = document.getElementById('m-meaning').value.trim();
    const pos = document.getElementById('m-pos').value;
    const unit = document.getElementById('m-unit').value.trim() || 'Genel';
    const example = document.getElementById('m-example').value.trim();
    const exampleTr = document.getElementById('m-example-tr').value.trim();

    if (!word || !meaning) return;

    const res = mergeWordsIntoDeck([{ word, meaning, pos, unit, example, exampleTr }], false);
    e.target.reset();
    showToast(res.addedCount > 0 ? `"${word}" listeye eklendi!` : `"${word}" güncellendi!`, 'success');
  });

  // JSON dosya yükleme
  document.getElementById('json-file-input').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      processJsonString(event.target.result);
      e.target.value = '';
    };
    reader.readAsText(file);
  });

  // JSON metni ekleme
  document.getElementById('import-json-text-btn').addEventListener('click', () => {
    const text = document.getElementById('json-textarea').value;
    processJsonString(text);
  });

  // Örnek şablon kopyalama, yedek indirme ve ortak liste eşitleme
  document.getElementById('copy-template-btn').addEventListener('click', copySampleTemplate);
  document.getElementById('export-json-btn').addEventListener('click', exportBackupJson);
  document.getElementById('sync-remote-btn').addEventListener('click', () => syncWithSharedWordsJson(false));
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initApp);
} else {
  initApp();
}
