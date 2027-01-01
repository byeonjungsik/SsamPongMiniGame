(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.LyricsFinder = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const LANG_LABELS = {
    ko: '🇰🇷 한국어',
    en: '🇺🇸 영어 (English)',
    ja: '🇯🇵 일본어 (日本語)',
    'zh-CN': '🇨🇳 중국어 (中文)',
    'zh-TW': '🇹🇼 중국어 번체',
    zh: '🇨🇳 중국어 (中文)',
    es: '🇪🇸 스페인어 (Español)',
    fr: '🇫🇷 프랑스어 (Français)',
    de: '🇩🇪 독일어 (Deutsch)',
    vi: '🇻🇳 베트남어',
    th: '🇹🇭 태국어',
    ru: '🇷🇺 러시아어',
    it: '🇮🇹 이탈리아어',
    pt: '🇧🇷 포르투갈어',
    id: '🇮🇩 인도네시아어',
    ar: '🇸🇦 아랍어'
  };

  const LANG_SEARCH_HINTS = {
    en: ['English', 'English ver', 'Twin'],
    ja: ['Japanese', '日本語', 'Japanese ver'],
    ko: ['Korean', '한국어', 'Korean ver'],
    'zh-CN': ['Chinese', '中文', 'Chinese ver'],
    'zh-TW': ['Chinese', '中文'],
    es: ['Spanish', 'Español', 'Spanish ver'],
    fr: ['French', 'Français'],
    de: ['German', 'Deutsch'],
    vi: ['Vietnamese'],
    th: ['Thai'],
    ru: ['Russian'],
    it: ['Italian']
  };

  function formatTime(sec) {
    if (!Number.isFinite(sec) || sec < 0) return '0:00';
    const total = Math.floor(sec);
    const m = Math.floor(total / 60);
    const s = String(total % 60).padStart(2, '0');
    return `${m}:${s}`;
  }

  function detectScriptLang(text) {
    if (!text) return { code: 'unknown', label: '🌍 다국어' };
    const sample = text.slice(0, 1400);
    const hangul = (sample.match(/[\uAC00-\uD7AF]/g) || []).length;
    const kana = (sample.match(/[\u3040-\u30FF]/g) || []).length;
    const cjk = (sample.match(/[\u4E00-\u9FFF]/g) || []).length;
    const cyrillic = (sample.match(/[\u0400-\u04FF]/g) || []).length;
    const thai = (sample.match(/[\u0E00-\u0E7F]/g) || []).length;
    const arabic = (sample.match(/[\u0600-\u06FF]/g) || []).length;
    const vi = (sample.match(/[ăâđêôơưĂÂĐÊÔƠƯ]/g) || []).length;
    const latin = (sample.match(/[A-Za-z]/g) || []).length;

    if (kana >= 6) return { code: 'ja', label: LANG_LABELS.ja };
    if (hangul >= 10) return { code: 'ko', label: LANG_LABELS.ko };
    if (cjk >= 12 && kana < 5 && hangul < 5) return { code: 'zh-CN', label: LANG_LABELS['zh-CN'] };
    if (cyrillic >= 10) return { code: 'ru', label: LANG_LABELS.ru };
    if (thai >= 10) return { code: 'th', label: LANG_LABELS.th };
    if (arabic >= 10) return { code: 'ar', label: LANG_LABELS.ar };
    if (vi >= 6) return { code: 'vi', label: LANG_LABELS.vi };
    if (latin >= 20) return { code: 'en', label: '🌍 영어 / 라틴 계열' };
    return { code: 'unknown', label: '🌍 다국어' };
  }

  // Strict check whether candidate lyrics actually match target language
  function matchesTargetLanguage(lyricsText, targetLang) {
    if (!lyricsText || lyricsText.trim().length < 25) return false;
    const sample = lyricsText.slice(0, 1500);
    const detected = detectScriptLang(sample).code;

    if (targetLang === 'ko') return detected === 'ko';
    if (targetLang === 'ja') return detected === 'ja';
    if (targetLang === 'zh-CN' || targetLang === 'zh-TW') return detected === 'zh-CN';
    if (targetLang === 'ru') return detected === 'ru';
    if (targetLang === 'th') return detected === 'th';
    if (targetLang === 'vi') return detected === 'vi';

    // Latin-script targets (en, es, fr, de, it): must be primarily Latin (not Hangul/Kana/CJK)
    const nonLatin = (sample.match(/[\uAC00-\uD7AF\u3040-\u30FF\u4E00-\u9FFF\u0400-\u04FF\u0E00-\u0E7F]/g) || []).length;
    const latin = (sample.match(/[A-Za-z]/g) || []).length;
    if (latin < 30 || nonLatin > latin * 0.25) return false;

    if (targetLang === 'en') {
      return /\b(the|you|and|to|my|in|it|of|is|me|love|your|that|for|all|we)\b/i.test(sample);
    }
    if (targetLang === 'es') {
      return /[ñáéíóú¿¡]|\b(que|de|la|el|en|por|con|para|como|tu|mi|amor|te|me)\b/i.test(sample);
    }
    if (targetLang === 'fr') {
      return /[çàâéèêëîïôùûüœ]|\b(je|tu|il|nous|vous|les|des|dans|pour|avec|est|pas|mon|ton)\b/i.test(sample);
    }
    if (targetLang === 'de') {
      return /[äöüß]|\b(ich|du|und|die|der|das|nicht|ist|ein|wir|mit|für)\b/i.test(sample);
    }
    if (targetLang === 'it') {
      return /\b(che|non|per|una|sono|con|mio|tuo|amore|sei|nel|della)\b/i.test(sample);
    }
    return true;
  }

  function cleanBaseTitle(title) {
    return String(title || '')
      .replace(/[\(\[\-–—]\s*(korean|english|japanese|chinese|spanish|french|twin|sped up|slowed|remaster|live|acoustic|instrumental|ver\.?|version).*$/i, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function normalizeArtist(artist) {
    return String(artist || '').toLowerCase().replace(/[^a-z0-9가-힣ぁ-んァ-ヶ一-龥]/g, '');
  }

  // Parse LRC synced lyrics ("[mm:ss.xx] text") into structured lines
  function parseLrc(lrcText) {
    if (!lrcText || typeof lrcText !== 'string') return [];
    const lines = [];
    const rawLines = lrcText.split(/\r?\n/);
    const tagRe = /\[(\d{1,3}):(\d{2})(?:\.(\d{1,3}))?\]/g;

    for (const raw of rawLines) {
      const matches = [...raw.matchAll(tagRe)];
      const cleanText = raw.replace(tagRe, '').trim();
      if (matches.length > 0) {
        for (const m of matches) {
          const mins = parseInt(m[1], 10);
          const secs = parseInt(m[2], 10);
          const fracStr = (m[3] || '0').padEnd(3, '0').slice(0, 3);
          const ms = parseInt(fracStr, 10);
          const timeSec = mins * 60 + secs + ms / 1000;
          lines.push({
            timeSec,
            tsLabel: `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`,
            text: cleanText
          });
        }
      } else if (cleanText) {
        lines.push({ timeSec: null, tsLabel: '', text: cleanText });
      }
    }

    const hasTimes = lines.some(l => l.timeSec !== null);
    if (hasTimes) {
      lines.sort((a, b) => (a.timeSec ?? 99999) - (b.timeSec ?? 99999));
    }
    return lines;
  }

  function parsePlainLyrics(plainText) {
    if (!plainText || typeof plainText !== 'string') return [];
    return plainText.split(/\r?\n/).map(line => ({
      timeSec: null,
      tsLabel: '',
      text: line.trim()
    }));
  }

  // Align an official translated song's parsed lines to the original song's lines
  function alignOfficialLyrics(origLines, officialLines) {
    const aligned = new Array(origLines.length).fill('');
    const origTimed = origLines.some(l => l.timeSec !== null && l.text);
    const offTimed = officialLines.some(l => l.timeSec !== null && l.text);

    if (origTimed && offTimed) {
      const timedOff = officialLines.filter(l => l.timeSec !== null && l.text);
      const used = new Set();

      for (let i = 0; i < origLines.length; i++) {
        const cur = origLines[i];
        if (!cur.text || cur.timeSec === null) continue;

        // Determine time window until next non-empty original line
        let nextTime = cur.timeSec + 6;
        for (let j = i + 1; j < origLines.length; j++) {
          if (origLines[j].text && origLines[j].timeSec !== null) {
            nextTime = origLines[j].timeSec;
            break;
          }
        }

        // Collect unused official lines falling in this line's window
        const matched = [];
        for (let k = 0; k < timedOff.length; k++) {
          if (used.has(k)) continue;
          const t = timedOff[k].timeSec;
          if (t >= cur.timeSec - 1.25 && t < nextTime - 0.2) {
            matched.push({ k, text: timedOff[k].text });
            used.add(k);
          }
        }

        if (matched.length > 0) {
          aligned[i] = matched.map(x => x.text).join(' / ');
        } else {
          // Nearest fallback within 2.5s
          let bestK = -1;
          let bestDiff = 2.5;
          for (let k = 0; k < timedOff.length; k++) {
            const diff = Math.abs(timedOff[k].timeSec - cur.timeSec);
            if (diff < bestDiff) {
              bestDiff = diff;
              bestK = k;
            }
          }
          if (bestK !== -1) aligned[i] = timedOff[bestK].text;
        }
      }
      return aligned;
    }

    // Proportional non-empty line alignment when timestamps aren't on both
    const origIdx = [];
    origLines.forEach((l, i) => { if (l.text) origIdx.push(i); });
    const offTexts = officialLines.filter(l => l.text).map(l => l.text);
    if (!origIdx.length || !offTexts.length) return aligned;

    for (let k = 0; k < origIdx.length; k++) {
      const mapped = origIdx.length === 1
        ? 0
        : Math.round((k * (offTexts.length - 1)) / (origIdx.length - 1));
      aligned[origIdx[k]] = offTexts[Math.min(offTexts.length - 1, mapped)];
    }
    return aligned;
  }

  // Export utilities for Node verification
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return {
      parseLrc,
      parsePlainLyrics,
      detectScriptLang,
      matchesTargetLanguage,
      alignOfficialLyrics,
      cleanBaseTitle,
      formatTime,
      LANG_LABELS
    };
  }

  const SAVE_KEY = 'ssampong_lyrics_finder_v1';

  class LyricsApp {
    constructor() {
      this.store = this.loadStore();
      this.results = [];
      this.itunesCache = [];
      this.activeSong = null;
      this.parsedLines = [];
      this.viewMode = 'orig'; // 'orig' | 'dual' | 'trans'
      this.showRoman = false;
      this.fontSizeRem = 1.05;

      // Translation cache per `${songId}_${lang}`:
      // { mode: 'official'|'ai', official: { trackName, artistName, lines, rawLines }|null, ai: { lines, romans, detected }|null }
      this.translationCache = {};

      // Sync & Audio Preview state
      this.syncRunning = false;
      this.syncTime = 0;
      this.syncLastTs = 0;
      this.activeSyncIdx = -1;
      this.previewOffset = 0;
      this.calibratingSync = false;

      this.bindEvents();
      this.updateFavBadge();
      requestAnimationFrame(ts => this.syncTick(ts));
    }

    loadStore() {
      try {
        const parsed = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}');
        if (parsed.recent) {
          delete parsed.recent;
          localStorage.setItem(SAVE_KEY, JSON.stringify({
            favorites: Array.isArray(parsed.favorites) ? parsed.favorites : [],
            offsets: parsed.offsets && typeof parsed.offsets === 'object' ? parsed.offsets : {}
          }));
        }
        return {
          favorites: Array.isArray(parsed.favorites) ? parsed.favorites : [],
          offsets: parsed.offsets && typeof parsed.offsets === 'object' ? parsed.offsets : {}
        };
      } catch {
        return { favorites: [], offsets: {} };
      }
    }

    saveStore() {
      try {
        localStorage.setItem(SAVE_KEY, JSON.stringify(this.store));
      } catch { /* ignore */ }
    }

    showToast(msg) {
      const el = document.getElementById('toast');
      el.textContent = msg;
      el.classList.remove('hidden');
      clearTimeout(this.toastTimer);
      this.toastTimer = setTimeout(() => el.classList.add('hidden'), 2600);
    }

    bindEvents() {
      const form = document.getElementById('search-form');
      const input = document.getElementById('search-input');
      const clearBtn = document.getElementById('btn-clear-input');

      form.addEventListener('submit', e => {
        e.preventDefault();
        const q = input.value.trim();
        if (q) this.searchSongs(q);
      });

      input.addEventListener('input', () => {
        clearBtn.classList.toggle('hidden', !input.value.trim());
      });

      clearBtn.addEventListener('click', () => {
        input.value = '';
        clearBtn.classList.add('hidden');
        input.focus();
      });

      document.querySelectorAll('.chip').forEach(btn => {
        btn.addEventListener('click', () => {
          const q = btn.dataset.q;
          input.value = q;
          clearBtn.classList.remove('hidden');
          this.searchSongs(q);
        });
      });

      // Audio Preview Events -> Real-time Lyrics Sync!
      const audioEl = document.getElementById('audio-preview');
      audioEl.addEventListener('play', () => {
        // Pause manual timer when real audio is playing so audio drives syncTime
        if (this.syncRunning) {
          this.syncRunning = false;
          document.getElementById('btn-sync-play').textContent = '▶ 수동 싱크 타이머';
        }
        this.syncFromAudio(true);
      });
      audioEl.addEventListener('timeupdate', () => this.syncFromAudio(false));
      audioEl.addEventListener('seeked', () => this.syncFromAudio(true));
      audioEl.addEventListener('ended', () => {
        document.getElementById('ns-badge').textContent = '🎵 미리듣기 종료 (다시 재생 가능)';
      });

      // Preview offset nudge buttons
      document.querySelectorAll('.offset-btn[data-delta]').forEach(btn => {
        btn.addEventListener('click', () => {
          const delta = Number(btn.dataset.delta) || 0;
          this.setPreviewOffset(Math.max(0, this.previewOffset + delta));
          this.syncFromAudio(true);
        });
      });

      // One-click "click the line you hear" sync calibration mode
      document.getElementById('btn-calibrate-sync').addEventListener('click', () => {
        this.calibratingSync = !this.calibratingSync;
        this.updateCalibrateUI();
        if (this.calibratingSync) {
          this.showToast('🎯 미리듣기에서 지금 들리는 가사 줄을 클릭하세요!');
        }
      });

      // Translate controls
      document.getElementById('btn-translate').addEventListener('click', () => this.translateActiveSong());
      document.getElementById('target-lang').addEventListener('change', () => {
        if (this.activeSong && this.viewMode !== 'orig') {
          this.translateActiveSong();
        }
      });

      document.querySelectorAll('.view-tab').forEach(tab => {
        tab.addEventListener('click', () => {
          const mode = tab.dataset.view;
          this.setViewMode(mode);
          if (mode !== 'orig' && this.activeSong) {
            const lang = document.getElementById('target-lang').value;
            const cacheKey = `${this.activeSong.id}_${lang}`;
            if (!this.translationCache[cacheKey]) {
              this.translateActiveSong();
            } else {
              this.renderTransStatusBanner();
              this.renderLyricsLines();
            }
          } else {
            this.renderLyricsLines();
          }
        });
      });

      document.getElementById('btn-roman').addEventListener('click', async () => {
        this.showRoman = !this.showRoman;
        document.getElementById('btn-roman').classList.toggle('active', this.showRoman);
        if (this.showRoman && this.activeSong) {
          const lang = document.getElementById('target-lang').value;
          const cacheKey = `${this.activeSong.id}_${lang}`;
          const entry = this.translationCache[cacheKey];
          if (!entry || !entry.ai) {
            await this.ensureAiTranslation(this.activeSong, lang);
          }
        }
        this.renderLyricsLines();
      });

      document.getElementById('btn-font-dec').addEventListener('click', () => {
        this.fontSizeRem = Math.max(0.82, +(this.fontSizeRem - 0.1).toFixed(2));
        document.documentElement.style.setProperty('--lyrics-size', `${this.fontSizeRem}rem`);
      });
      document.getElementById('btn-font-inc').addEventListener('click', () => {
        this.fontSizeRem = Math.min(1.55, +(this.fontSizeRem + 0.1).toFixed(2));
        document.documentElement.style.setProperty('--lyrics-size', `${this.fontSizeRem}rem`);
      });

      // Copy & downloads
      document.getElementById('btn-copy-lyrics').addEventListener('click', () => this.copyLyrics());
      document.getElementById('btn-download-txt').addEventListener('click', () => this.downloadLyrics('txt'));
      document.getElementById('btn-download-lrc').addEventListener('click', () => this.downloadLyrics('lrc'));

      // Favorites
      document.getElementById('btn-toggle-fav').addEventListener('click', () => this.toggleFavorite());
      document.getElementById('btn-favorites').addEventListener('click', () => this.openFavoritesModal());
      document.getElementById('btn-close-fav').addEventListener('click', () => {
        document.getElementById('fav-modal').classList.add('hidden');
      });
      document.getElementById('fav-modal').addEventListener('click', e => {
        if (e.target.id === 'fav-modal') document.getElementById('fav-modal').classList.add('hidden');
      });

      // Manual Sync timer controls
      document.getElementById('btn-sync-play').addEventListener('click', () => this.toggleSyncTimer());
      document.getElementById('btn-sync-reset').addEventListener('click', () => {
        this.syncTime = 0;
        this.activeSyncIdx = -1;
        this.updateSyncClock();
        this.highlightSyncLine(true);
      });
    }

    setPreviewOffset(sec) {
      this.previewOffset = Math.max(0, Math.round(sec * 10) / 10);
      document.getElementById('preview-offset-val').textContent = formatTime(this.previewOffset);
      if (this.activeSong) {
        this.store.offsets[this.activeSong.id] = this.previewOffset;
        this.saveStore();
      }
    }

    updateCalibrateUI() {
      const btn = document.getElementById('btn-calibrate-sync');
      const body = document.getElementById('lyrics-body');
      btn.classList.toggle('calibrating', this.calibratingSync);
      body.classList.toggle('calibrating', this.calibratingSync);
      btn.textContent = this.calibratingSync ? '🎯 들리는 줄을 클릭하세요!' : '🎯 들리는 줄로 맞추기';
    }

    syncFromAudio(forceScroll = false) {
      const audioEl = document.getElementById('audio-preview');
      if (!this.activeSong || !audioEl.src) return;
      this.syncTime = this.previewOffset + (audioEl.currentTime || 0);
      this.updateSyncClock();
      document.getElementById('ns-badge').textContent = audioEl.paused
        ? '🎧 미리듣기 일시정지'
        : '🎧 미리듣기 실시간 싱크 중';
      this.highlightSyncLine(forceScroll);
    }

    setViewMode(mode) {
      this.viewMode = mode;
      document.querySelectorAll('.view-tab').forEach(t => {
        t.classList.toggle('active', t.dataset.view === mode);
      });
    }

    async fetchJsonSafe(url, timeoutMs = 9000) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), timeoutMs);
      try {
        const res = await fetch(url, { signal: ctrl.signal });
        if (!res.ok) return null;
        return await res.json();
      } catch {
        return null;
      } finally {
        clearTimeout(timer);
      }
    }

    async searchSongs(query) {
      const btn = document.getElementById('btn-search');
      const listEl = document.getElementById('results-list');
      btn.disabled = true;
      btn.textContent = '검색 중...';
      listEl.innerHTML = `<div class="empty-state"><div class="empty-icon">🔎</div><p>"${this.escapeHtml(query)}" 가사를<br />전 세계 데이터베이스에서 찾는 중...</p></div>`;

      try {
        const [lrcData, itunesData] = await Promise.all([
          this.fetchJsonSafe(`https://lrclib.net/api/search?q=${encodeURIComponent(query)}`),
          this.fetchJsonSafe(`https://itunes.apple.com/search?term=${encodeURIComponent(query)}&entity=song&limit=10`)
        ]);

        this.itunesCache = (itunesData && Array.isArray(itunesData.results)) ? itunesData.results : [];
        let lrcItems = Array.isArray(lrcData) ? lrcData : [];

        lrcItems = lrcItems.filter(item => (item.syncedLyrics && item.syncedLyrics.trim()) || (item.plainLyrics && item.plainLyrics.trim()));

        if (lrcItems.length === 0 && this.itunesCache.length > 0) {
          const top = this.itunesCache[0];
          const canonicalQ = `${top.trackName} ${top.artistName}`;
          const retry = await this.fetchJsonSafe(`https://lrclib.net/api/search?q=${encodeURIComponent(canonicalQ)}`);
          if (Array.isArray(retry)) {
            lrcItems = retry.filter(item => (item.syncedLyrics && item.syncedLyrics.trim()) || (item.plainLyrics && item.plainLyrics.trim()));
          }

          if (lrcItems.length === 0) {
            const ovh = await this.fetchJsonSafe(
              `https://api.lyrics.ovh/v1/${encodeURIComponent(top.artistName)}/${encodeURIComponent(top.trackName)}`,
              6500
            );
            if (ovh && ovh.lyrics && ovh.lyrics.trim()) {
              lrcItems.push({
                id: 'ovh_' + top.trackId,
                trackName: top.trackName,
                artistName: top.artistName,
                albumName: top.collectionName || '',
                duration: top.trackTimeMillis ? top.trackTimeMillis / 1000 : 0,
                plainLyrics: ovh.lyrics.trim(),
                syncedLyrics: null
              });
            }
          }
        }

        const seen = new Set();
        const deduped = [];
        lrcItems.sort((a, b) => (b.syncedLyrics ? 1 : 0) - (a.syncedLyrics ? 1 : 0));

        for (const item of lrcItems) {
          const key = `${(item.trackName || '').toLowerCase().trim()}__${(item.artistName || '').toLowerCase().trim()}__${item.syncedLyrics ? 's' : 'p'}`;
          if (seen.has(key)) continue;
          seen.add(key);

          const matchedMeta = this.matchItunesMeta(item.trackName, item.artistName);
          deduped.push({
            id: String(item.id || key),
            trackName: item.trackName || '제목 없음',
            artistName: item.artistName || '아티스트 미상',
            albumName: item.albumName || (matchedMeta ? matchedMeta.collectionName : ''),
            duration: item.duration || (matchedMeta && matchedMeta.trackTimeMillis ? matchedMeta.trackTimeMillis / 1000 : 0),
            plainLyrics: item.plainLyrics || '',
            syncedLyrics: item.syncedLyrics || '',
            artwork: matchedMeta && matchedMeta.artworkUrl100 ? matchedMeta.artworkUrl100.replace('100x100', '300x300') : '',
            previewUrl: matchedMeta ? (matchedMeta.previewUrl || '') : ''
          });
          if (deduped.length >= 25) break;
        }

        this.results = deduped;
        this.renderResultsList();

        if (deduped.length > 0) {
          this.selectSong(deduped[0]);
        } else {
          listEl.innerHTML = `<div class="empty-state"><div class="empty-icon">😢</div><p>"${this.escapeHtml(query)}" 가사를 찾지 못했습니다.<br />가수 이름과 제목을 함께 적거나 원어 제목으로 검색해 보세요!</p></div>`;
        }
      } finally {
        btn.disabled = false;
        btn.textContent = '가사 찾기';
      }
    }

    matchItunesMeta(trackName, artistName) {
      if (!this.itunesCache.length) return null;
      const tLow = (trackName || '').toLowerCase();
      const aLow = (artistName || '').toLowerCase();
      const exact = this.itunesCache.find(m =>
        (m.trackName || '').toLowerCase().includes(tLow.slice(0, 6)) &&
        (m.artistName || '').toLowerCase().includes(aLow.slice(0, 4))
      );
      return exact || this.itunesCache[0];
    }

    renderResultsList() {
      const listEl = document.getElementById('results-list');
      document.getElementById('results-count').textContent = `${this.results.length}곡`;
      listEl.innerHTML = '';

      this.results.forEach(song => {
        const btn = document.createElement('button');
        btn.className = 'result-item' + (this.activeSong && this.activeSong.id === song.id ? ' active' : '');
        btn.innerHTML = `
          <div class="ri-top">
            <span class="ri-title">${this.escapeHtml(song.trackName)}</span>
            ${song.syncedLyrics ? '<span class="ri-sync">⏱ 싱크</span>' : ''}
          </div>
          <span class="ri-artist">${this.escapeHtml(song.artistName)}</span>
          <div class="ri-sub">
            <span>${this.escapeHtml(song.albumName || '싱글 / 앨범')}</span>
            <span>${song.duration ? formatTime(song.duration) : ''}</span>
          </div>
        `;
        btn.addEventListener('click', () => this.selectSong(song));
        listEl.appendChild(btn);
      });
    }

    async selectSong(song) {
      this.activeSong = song;
      this.syncRunning = false;
      this.syncTime = 0;
      this.activeSyncIdx = -1;
      this.calibratingSync = false;
      this.updateCalibrateUI();
      document.getElementById('btn-sync-play').textContent = '▶ 수동 싱크 타이머';

      // Restore saved preview offset if calibrated earlier, else default to 0
      const savedOffset = this.store.offsets && Number.isFinite(this.store.offsets[song.id])
        ? this.store.offsets[song.id]
        : 0;
      this.previewOffset = savedOffset;
      document.getElementById('preview-offset-val').textContent = formatTime(this.previewOffset);
      this.updateSyncClock();

      this.setViewMode('orig');
      this.showRoman = false;
      document.getElementById('btn-roman').classList.remove('active');
      document.getElementById('trans-status').classList.add('hidden');
      document.getElementById('trans-status').classList.remove('official');

      document.getElementById('lyrics-empty').classList.add('hidden');
      document.getElementById('lyrics-content').classList.remove('hidden');

      this.renderResultsList();

      const img = document.getElementById('track-cover');
      const fb = document.getElementById('track-cover-fallback');
      if (song.artwork) {
        img.src = song.artwork;
        img.classList.remove('hidden');
        fb.classList.add('hidden');
      } else {
        img.classList.add('hidden');
        fb.classList.remove('hidden');
        this.enrichSongArtwork(song);
      }

      document.getElementById('track-title').textContent = song.trackName;
      document.getElementById('track-artist').textContent = song.albumName
        ? `${song.artistName} · ${song.albumName}`
        : song.artistName;
      document.getElementById('badge-duration').textContent = song.duration ? formatTime(song.duration) : '가사';

      const hasSync = !!(song.syncedLyrics && song.syncedLyrics.trim());
      document.getElementById('badge-sync').classList.toggle('hidden', !hasSync);
      document.getElementById('btn-download-lrc').classList.toggle('hidden', !hasSync);
      document.getElementById('sync-controls').classList.toggle('hidden', !hasSync);
      document.getElementById('now-singing-box').classList.toggle('hidden', !hasSync);

      const audioEl = document.getElementById('audio-preview');
      const previewBox = document.getElementById('preview-box');
      const syncRow = document.getElementById('preview-sync-row');
      audioEl.pause();
      if (song.previewUrl) {
        audioEl.src = song.previewUrl;
        previewBox.classList.remove('hidden');
        syncRow.classList.toggle('hidden', !hasSync);
      } else {
        audioEl.removeAttribute('src');
        previewBox.classList.add('hidden');
      }

      this.parsedLines = hasSync ? parseLrc(song.syncedLyrics) : parsePlainLyrics(song.plainLyrics);
      const rawText = this.parsedLines.map(l => l.text).join('\n');
      const detected = detectScriptLang(rawText);
      document.getElementById('badge-lang').textContent = detected.label;

      // Reset spotlight preview text
      if (hasSync) {
        const firstNonEmpty = this.parsedLines.find(l => l.text);
        document.getElementById('ns-badge').textContent = song.previewUrl
          ? '🎧 미리듣기를 재생하면 가사가 자동으로 따라옵니다'
          : '⏱️ 수동 싱크 타이머를 시작해 보세요';
        document.getElementById('ns-current').textContent = firstNonEmpty ? firstNonEmpty.text : '재생 대기 중...';
        document.getElementById('ns-trans').classList.add('hidden');
        document.getElementById('ns-next').textContent = '';
      }

      const langSel = document.getElementById('target-lang');
      if (detected.code === 'ko' && langSel.value === 'ko') {
        langSel.value = 'en';
      } else if (detected.code !== 'ko' && langSel.value !== 'ko') {
        langSel.value = 'ko';
      }

      this.updateFavButton();
      this.renderLyricsLines();
      document.getElementById('lyrics-body').scrollTop = 0;
    }

    async enrichSongArtwork(song) {
      const data = await this.fetchJsonSafe(
        `https://itunes.apple.com/search?term=${encodeURIComponent(song.trackName + ' ' + song.artistName)}&entity=song&limit=2`,
        5000
      );
      if (!data || !data.results || !data.results.length) return;
      if (!this.activeSong || this.activeSong.id !== song.id) return;
      const m = data.results[0];
      if (m.artworkUrl100) {
        song.artwork = m.artworkUrl100.replace('100x100', '300x300');
        const img = document.getElementById('track-cover');
        img.src = song.artwork;
        img.classList.remove('hidden');
        document.getElementById('track-cover-fallback').classList.add('hidden');
      }
      if (m.previewUrl && !song.previewUrl) {
        song.previewUrl = m.previewUrl;
        const audioEl = document.getElementById('audio-preview');
        audioEl.src = m.previewUrl;
        document.getElementById('preview-box').classList.remove('hidden');
        const hasSync = !!(song.syncedLyrics && song.syncedLyrics.trim());
        document.getElementById('preview-sync-row').classList.toggle('hidden', !hasSync);
      }
    }

    // Search LRCLIB for a REAL official / human-translated version of the song in targetLang!
    async findOfficialTranslation(song, targetLang) {
      const baseTitle = cleanBaseTitle(song.trackName);
      const artistNorm = normalizeArtist(song.artistName);
      const origRawNorm = (song.plainLyrics || song.syncedLyrics || '').slice(0, 120).trim();

      // Translate short song title to targetLang to discover official localized titles (e.g. アイドル -> Idol)
      let localizedTitle = '';
      try {
        const tRes = await this.translateChunkGoogle(baseTitle, targetLang);
        if (tRes && tRes.ok && tRes.translated && tRes.translated.toLowerCase() !== baseTitle.toLowerCase()) {
          localizedTitle = tRes.translated.replace(/["'“”]/g, '').trim();
        }
      } catch { /* ignore */ }

      const hints = LANG_SEARCH_HINTS[targetLang] || [];
      const queries = new Set();
      if (hints[0]) queries.add(`${baseTitle} ${song.artistName} ${hints[0]}`);
      if (hints[1]) queries.add(`${baseTitle} ${song.artistName} ${hints[1]}`);
      if (localizedTitle) queries.add(`${localizedTitle} ${song.artistName}`);
      queries.add(`${baseTitle} ${song.artistName}`);

      const queryList = [...queries].slice(0, 4);
      const batches = await Promise.all(
        queryList.map(q => this.fetchJsonSafe(`https://lrclib.net/api/search?q=${encodeURIComponent(q)}`, 6500))
      );

      const candidates = [];
      const seenIds = new Set();
      for (const batch of batches) {
        if (!Array.isArray(batch)) continue;
        for (const item of batch) {
          const id = String(item.id || '');
          if (seenIds.has(id) || id === song.id) continue;
          seenIds.add(id);

          const text = (item.plainLyrics || item.syncedLyrics || '').trim();
          if (!text || text.slice(0, 120).trim() === origRawNorm) continue;

          // Must match target language strictly
          if (!matchesTargetLanguage(text, targetLang)) continue;

          // Verify same song: artist overlap OR strong title + close duration
          const candArtistNorm = normalizeArtist(item.artistName);
          const artistMatch = artistNorm && candArtistNorm &&
            (candArtistNorm.includes(artistNorm.slice(0, 5)) || artistNorm.includes(candArtistNorm.slice(0, 5)));
          const durDiff = (song.duration && item.duration) ? Math.abs(song.duration - item.duration) : 99;
          const titleLow = (item.trackName || '').toLowerCase();
          const titleMatch =
            (baseTitle.length >= 2 && titleLow.includes(baseTitle.toLowerCase().slice(0, 6))) ||
            (localizedTitle.length >= 2 && titleLow.includes(localizedTitle.toLowerCase().slice(0, 6)));

          if (!artistMatch && !(titleMatch && durDiff <= 12)) continue;
          if (artistMatch && !titleMatch && durDiff > 16) continue;

          // Score candidate quality
          let score = 0;
          if (item.syncedLyrics) score += 30;
          if (artistMatch) score += 25;
          if (titleMatch) score += 20;
          if (durDiff <= 5) score += 25;
          else if (durDiff <= 15) score += 12;
          if (/ver\.?|version|english|japanese|korean|chinese|spanish|twin/i.test(item.trackName || '')) score += 12;

          candidates.push({ item, score });
        }
      }

      if (!candidates.length) return null;
      candidates.sort((a, b) => b.score - a.score);
      const best = candidates[0].item;
      const officialParsed = (best.syncedLyrics && best.syncedLyrics.trim())
        ? parseLrc(best.syncedLyrics)
        : parsePlainLyrics(best.plainLyrics);

      return {
        trackName: best.trackName,
        artistName: best.artistName,
        rawLines: officialParsed,
        lines: alignOfficialLyrics(this.parsedLines, officialParsed)
      };
    }

    async translateActiveSong(keepViewMode = false) {
      if (!this.activeSong || !this.parsedLines.length) return;
      const targetLang = document.getElementById('target-lang').value;
      const cacheKey = `${this.activeSong.id}_${targetLang}`;

      if (this.translationCache[cacheKey]) {
        if (!keepViewMode && this.viewMode === 'orig') this.setViewMode('dual');
        this.renderTransStatusBanner();
        this.renderLyricsLines();
        this.updateNowSingingBox(this.activeSyncIdx);
        return;
      }

      const btn = document.getElementById('btn-translate');
      const status = document.getElementById('trans-status');
      btn.disabled = true;
      btn.textContent = '찾는 중...';
      status.classList.remove('hidden', 'official');
      status.textContent = `🔎 ${LANG_LABELS[targetLang] || targetLang} 실제 공식 번역판 가사가 있는지 먼저 찾는 중...`;

      try {
        // Step 1: Check for a REAL official/localized version first!
        const official = await this.findOfficialTranslation(this.activeSong, targetLang);

        if (official) {
          this.translationCache[cacheKey] = {
            mode: 'official',
            official,
            ai: null
          };
          if (!keepViewMode && this.viewMode === 'orig') this.setViewMode('dual');
          this.renderTransStatusBanner();
          this.renderLyricsLines();
          this.updateNowSingingBox(this.activeSyncIdx);
          this.showToast(`✅ 실제 번역판 "${official.trackName}" 적용 완료!`);
        } else {
          // Step 2: No official version -> smooth AI line-by-line translation fallback
          status.textContent = `🤖 실제 번역판이 없어 ${LANG_LABELS[targetLang] || targetLang} 자동 번역 진행 중...`;
          await this.ensureAiTranslation(this.activeSong, targetLang);
          if (!keepViewMode && this.viewMode === 'orig') this.setViewMode('dual');
          this.renderTransStatusBanner();
          this.renderLyricsLines();
          this.updateNowSingingBox(this.activeSyncIdx);
          this.showToast(`✨ ${LANG_LABELS[targetLang] || targetLang} 자동 번역 완료!`);
        }
      } catch {
        status.textContent = '⚠️ 번역 요청에 일시적인 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.';
      } finally {
        btn.disabled = false;
        btn.textContent = '✨ 번역하기';
      }
    }

    async ensureAiTranslation(song, targetLang) {
      const cacheKey = `${song.id}_${targetLang}`;
      const existing = this.translationCache[cacheKey];
      if (existing && existing.ai) return existing.ai;

      const status = document.getElementById('trans-status');
      status.classList.remove('hidden', 'official');

      const nonEmptyIdx = [];
      this.parsedLines.forEach((l, i) => {
        if (l.text && l.text.trim()) nonEmptyIdx.push(i);
      });

      const chunks = [];
      let cur = [];
      let curLen = 0;
      for (const idx of nonEmptyIdx) {
        const txt = this.parsedLines[idx].text;
        if (cur.length >= 10 || curLen + txt.length > 650) {
          chunks.push(cur);
          cur = [];
          curLen = 0;
        }
        cur.push(idx);
        curLen += txt.length + 1;
      }
      if (cur.length) chunks.push(cur);

      const translatedLines = new Array(this.parsedLines.length).fill('');
      const romanLines = new Array(this.parsedLines.length).fill('');
      let detectedCode = '';

      for (let c = 0; c < chunks.length; c++) {
        status.textContent = `🤖 자동 번역 진행 중... (${c + 1} / ${chunks.length})`;
        const idxs = chunks[c];
        const joined = idxs.map(i => this.parsedLines[i].text).join('\n');

        const res = await this.translateChunkGoogle(joined, targetLang);
        if (res && res.ok) {
          if (!detectedCode && res.detected) detectedCode = res.detected;
          const splitTrans = res.translated.split('\n');
          const splitRoman = res.roman ? res.roman.split('\n') : [];
          idxs.forEach((lineIdx, k) => {
            translatedLines[lineIdx] = (splitTrans[k] || '').trim();
            if (splitRoman[k]) romanLines[lineIdx] = splitRoman[k].trim();
          });
        } else {
          const fb = await this.translateChunkMyMemory(joined, targetLang);
          const splitFb = (fb || '').split('\n');
          idxs.forEach((lineIdx, k) => {
            translatedLines[lineIdx] = (splitFb[k] || this.parsedLines[lineIdx].text).trim();
          });
        }
      }

      const aiObj = { lines: translatedLines, romans: romanLines, detected: detectedCode };
      if (!this.translationCache[cacheKey]) {
        this.translationCache[cacheKey] = { mode: 'ai', official: null, ai: aiObj };
      } else {
        this.translationCache[cacheKey].ai = aiObj;
      }

      if (detectedCode && LANG_LABELS[detectedCode]) {
        document.getElementById('badge-lang').textContent = LANG_LABELS[detectedCode];
      }
      return aiObj;
    }

    getActiveTranslationData() {
      if (!this.activeSong) return null;
      const targetLang = document.getElementById('target-lang').value;
      const entry = this.translationCache[`${this.activeSong.id}_${targetLang}`];
      if (!entry) return null;
      if (entry.mode === 'official' && entry.official) {
        return {
          mode: 'official',
          lines: entry.official.lines,
          rawLines: entry.official.rawLines,
          romans: entry.ai ? entry.ai.romans : [],
          meta: entry.official,
          hasOfficial: true
        };
      }
      if (entry.ai) {
        return {
          mode: 'ai',
          lines: entry.ai.lines,
          rawLines: null,
          romans: entry.ai.romans,
          meta: null,
          hasOfficial: !!entry.official
        };
      }
      return null;
    }

    renderTransStatusBanner() {
      const status = document.getElementById('trans-status');
      if (!this.activeSong || this.viewMode === 'orig') {
        status.classList.add('hidden');
        return;
      }
      const targetLang = document.getElementById('target-lang').value;
      const entry = this.translationCache[`${this.activeSong.id}_${targetLang}`];
      if (!entry) {
        status.classList.add('hidden');
        return;
      }

      status.classList.remove('hidden');
      if (entry.mode === 'official' && entry.official) {
        status.classList.add('official');
        status.innerHTML = `
          <span>✅ <b>실제 공식/번역판 가사 적용!</b> — "${this.escapeHtml(entry.official.trackName)}" (${this.escapeHtml(entry.official.artistName)})</span>
          <button type="button" id="btn-switch-trans-mode" class="trans-switch-btn">🤖 직역(자동 번역) 보기</button>
        `;
        document.getElementById('btn-switch-trans-mode').addEventListener('click', async () => {
          await this.ensureAiTranslation(this.activeSong, targetLang);
          entry.mode = 'ai';
          this.renderTransStatusBanner();
          this.renderLyricsLines();
          this.updateNowSingingBox(this.activeSyncIdx);
        });
      } else {
        status.classList.remove('official');
        status.innerHTML = entry.official
          ? `<span>🤖 <b>자동 직역</b> 표시 중</span><button type="button" id="btn-switch-trans-mode" class="trans-switch-btn">✅ 실제 번역판으로 돌아가기</button>`
          : `<span>🤖 이 곡의 ${LANG_LABELS[targetLang] || targetLang} 공식 번역판이 없어 <b>자동 번역</b>으로 표시합니다.</span>`;
        const sw = document.getElementById('btn-switch-trans-mode');
        if (sw) {
          sw.addEventListener('click', () => {
            entry.mode = 'official';
            this.renderTransStatusBanner();
            this.renderLyricsLines();
            this.updateNowSingingBox(this.activeSyncIdx);
          });
        }
      }
    }

    async translateChunkGoogle(text, targetLang) {
      const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(targetLang)}&dt=t&dt=rm&q=${encodeURIComponent(text)}`;
      const data = await this.fetchJsonSafe(url, 8000);
      if (!data || !Array.isArray(data[0])) return null;

      let translated = '';
      let roman = '';
      for (const seg of data[0]) {
        if (Array.isArray(seg)) {
          if (typeof seg[0] === 'string') translated += seg[0];
          if (seg[0] === null && typeof seg[3] === 'string') roman = seg[3];
        }
      }
      return {
        ok: true,
        translated: translated.trim(),
        roman: roman.trim(),
        detected: typeof data[2] === 'string' ? data[2] : ''
      };
    }

    async translateChunkMyMemory(text, targetLang) {
      const pair = `autodetect|${targetLang}`;
      const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text.slice(0, 480))}&langpair=${encodeURIComponent(pair)}`;
      const data = await this.fetchJsonSafe(url, 7000);
      return data && data.responseData ? data.responseData.translatedText : '';
    }

    renderLyricsLines() {
      const body = document.getElementById('lyrics-body');
      body.innerHTML = '';
      if (!this.activeSong) return;

      const tData = this.getActiveTranslationData();

      // In "번역만" mode with an official non-timed translation, display its full intact lines!
      if (this.viewMode === 'trans' && tData && tData.mode === 'official' && tData.rawLines && !this.parsedLines.some(l => l.timeSec !== null)) {
        tData.rawLines.forEach((line, idx) => {
          const div = document.createElement('div');
          if (!line.text) { div.className = 'lyric-line spacer'; body.appendChild(div); return; }
          div.className = 'lyric-line';
          div.id = `lyric-row-${idx}`;
          div.innerHTML = `<div class="line-row">${line.tsLabel ? `<span class="line-ts">${line.tsLabel}</span>` : ''}<div class="line-orig">${this.escapeHtml(line.text)}</div></div>`;
          body.appendChild(div);
        });
        return;
      }

      this.parsedLines.forEach((line, idx) => {
        const div = document.createElement('div');
        if (!line.text) {
          div.className = 'lyric-line spacer';
          body.appendChild(div);
          return;
        }

        div.className = 'lyric-line' + (line.timeSec !== null ? ' clickable' : '');
        div.id = `lyric-row-${idx}`;

        if (line.timeSec !== null) {
          div.addEventListener('click', () => this.onLyricLineClick(line));
        }

        const transTxt = tData ? (tData.lines[idx] || '') : '';
        const romanTxt = tData ? (tData.romans[idx] || '') : '';

        let inner = '';
        if (this.viewMode === 'orig' || this.viewMode === 'dual') {
          inner += `<div class="line-row">${line.tsLabel ? `<span class="line-ts">${line.tsLabel}</span>` : ''}<div class="line-orig">${this.escapeHtml(line.text)}</div></div>`;
        }
        if (this.showRoman && romanTxt) {
          inner += `<div class="line-roman">${this.escapeHtml(romanTxt)}</div>`;
        }
        if ((this.viewMode === 'dual' || this.viewMode === 'trans') && transTxt) {
          if (this.viewMode === 'trans') {
            inner += `<div class="line-row">${line.tsLabel ? `<span class="line-ts">${line.tsLabel}</span>` : ''}<div class="line-orig">${this.escapeHtml(transTxt)}</div></div>`;
          } else {
            inner += `<div class="line-trans">${this.escapeHtml(transTxt)}</div>`;
          }
        }

        div.innerHTML = inner;
        body.appendChild(div);
      });

      this.highlightSyncLine(false);
    }

    onLyricLineClick(line) {
      const audioEl = document.getElementById('audio-preview');

      // 1. Calibration Mode: lock previewOffset so this exact line matches the audio's current moment!
      if (this.calibratingSync && audioEl.src) {
        const curAudio = audioEl.currentTime || 0;
        this.setPreviewOffset(Math.max(0, line.timeSec - curAudio));
        this.calibratingSync = false;
        this.updateCalibrateUI();
        this.syncFromAudio(true);
        this.showToast(`🎯 싱크 보정 완료! (미리듣기 시작 = ${formatTime(this.previewOffset)})`);
        return;
      }

      // 2. If audio preview is loaded and clicked line is inside the 30s clip window, seek audio directly!
      if (audioEl.src && Number.isFinite(audioEl.duration) && audioEl.duration > 0) {
        const rel = line.timeSec - this.previewOffset;
        if (rel >= 0 && rel <= audioEl.duration) {
          audioEl.currentTime = rel;
          this.syncFromAudio(true);
          return;
        }
      }

      // 3. Otherwise jump manual sync clock to this line
      this.syncTime = line.timeSec;
      this.updateSyncClock();
      this.highlightSyncLine(true);
    }

    toggleSyncTimer() {
      const audioEl = document.getElementById('audio-preview');
      if (!audioEl.paused) audioEl.pause();
      this.syncRunning = !this.syncRunning;
      this.syncLastTs = performance.now();
      document.getElementById('btn-sync-play').textContent = this.syncRunning ? '⏸ 일시정지' : '▶ 수동 싱크 타이머';
      if (this.syncRunning) {
        document.getElementById('ns-badge').textContent = '⏱️ 수동 싱크 타이머 재생 중';
      }
    }

    syncTick(ts) {
      if (this.activeSong) {
        const audioEl = document.getElementById('audio-preview');
        if (audioEl && audioEl.src && !audioEl.paused) {
          // Audio preview drives the lyrics in real time at 60fps!
          this.syncTime = this.previewOffset + audioEl.currentTime;
          this.updateSyncClock();
          this.highlightSyncLine(false);
        } else if (this.syncRunning) {
          const dt = (ts - (this.syncLastTs || ts)) / 1000;
          this.syncTime += Math.min(0.1, dt);
          this.updateSyncClock();
          this.highlightSyncLine(false);
        }
      }
      this.syncLastTs = ts;
      requestAnimationFrame(t => this.syncTick(t));
    }

    updateSyncClock() {
      const m = String(Math.floor(this.syncTime / 60)).padStart(2, '0');
      const s = String(Math.floor(this.syncTime % 60)).padStart(2, '0');
      const text = `${m}:${s}`;
      document.getElementById('sync-clock').textContent = text;
      const nsTime = document.getElementById('ns-time');
      if (nsTime) nsTime.textContent = text;
    }

    updateNowSingingBox(idx) {
      const curEl = document.getElementById('ns-current');
      const trEl = document.getElementById('ns-trans');
      const nextEl = document.getElementById('ns-next');
      if (!curEl || !this.parsedLines.length) return;

      const tData = this.getActiveTranslationData();

      if (idx === -1) {
        const first = this.parsedLines.find(l => l.text);
        curEl.textContent = '♪ 전주 / 대기 중...';
        trEl.classList.add('hidden');
        nextEl.textContent = first ? `다음: ${first.text}` : '';
        return;
      }

      const cur = this.parsedLines[idx];
      const transTxt = tData ? (tData.lines[idx] || '') : '';

      if (this.viewMode === 'trans' && transTxt) {
        curEl.textContent = transTxt;
        trEl.classList.add('hidden');
      } else {
        curEl.textContent = cur.text || '♪';
        if (transTxt) {
          trEl.textContent = transTxt;
          trEl.classList.remove('hidden');
        } else {
          trEl.classList.add('hidden');
        }
      }

      // Find next non-empty line
      let nextText = '';
      for (let j = idx + 1; j < this.parsedLines.length; j++) {
        if (this.parsedLines[j].text) {
          nextText = this.parsedLines[j].text;
          break;
        }
      }
      nextEl.textContent = nextText ? `다음: ${nextText}` : '';
    }

    highlightSyncLine(forceUpdate = false) {
      if (!this.parsedLines.length) return;
      let idx = -1;
      for (let i = 0; i < this.parsedLines.length; i++) {
        const t = this.parsedLines[i].timeSec;
        if (t !== null && t <= this.syncTime + 0.08 && this.parsedLines[i].text) {
          idx = i;
        }
      }
      if (idx === this.activeSyncIdx && !forceUpdate) return;

      if (this.activeSyncIdx !== -1) {
        const prev = document.getElementById(`lyric-row-${this.activeSyncIdx}`);
        if (prev) prev.classList.remove('active-sync');
      }
      this.activeSyncIdx = idx;
      this.updateNowSingingBox(idx);

      if (idx !== -1) {
        const cur = document.getElementById(`lyric-row-${idx}`);
        if (cur) {
          cur.classList.add('active-sync');
          // Smoothly scroll inside the lyrics container without jumping the outer page!
          const container = document.getElementById('lyrics-body');
          const targetTop = cur.offsetTop - container.clientHeight * 0.38;
          container.scrollTo({ top: Math.max(0, targetTop), behavior: 'smooth' });
        }
      }
    }

    buildExportText() {
      if (!this.activeSong) return '';
      const tData = this.getActiveTranslationData();
      const header = `${this.activeSong.trackName} - ${this.activeSong.artistName}\n${'='.repeat(36)}\n\n`;
      const body = this.parsedLines.map((l, i) => {
        if (!l.text) return '';
        const tr = tData ? (tData.lines[i] || '') : '';
        if (this.viewMode === 'trans' && tr) return tr;
        if (this.viewMode === 'dual' && tr) return `${l.text}\n  → ${tr}`;
        return l.text;
      }).join('\n');
      return header + body;
    }

    async copyLyrics() {
      const txt = this.buildExportText();
      if (!txt) return;
      try {
        await navigator.clipboard.writeText(txt);
        this.showToast('📋 현재 가사가 클립보드에 복사되었습니다!');
      } catch {
        this.showToast('⚠️ 브라우저에서 복사 권한이 거부되었습니다.');
      }
    }

    downloadLyrics(ext) {
      if (!this.activeSong) return;
      const content = ext === 'lrc' ? this.activeSong.syncedLyrics : this.buildExportText();
      if (!content) return;
      const safeName = `${this.activeSong.trackName}_${this.activeSong.artistName}`.replace(/[\\/:*?"<>|]/g, '_');
      const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${safeName}.${ext}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1200);
      this.showToast(`⬇️ "${safeName}.${ext}" 파일 저장 완료!`);
    }

    isFavorited(songId) {
      return this.store.favorites.some(f => f.id === songId);
    }

    toggleFavorite() {
      if (!this.activeSong) return;
      if (this.isFavorited(this.activeSong.id)) {
        this.store.favorites = this.store.favorites.filter(f => f.id !== this.activeSong.id);
        this.showToast('⭐ 즐겨찾기에서 제거했습니다.');
      } else {
        this.store.favorites.unshift({
          id: this.activeSong.id,
          trackName: this.activeSong.trackName,
          artistName: this.activeSong.artistName,
          albumName: this.activeSong.albumName,
          duration: this.activeSong.duration,
          plainLyrics: this.activeSong.plainLyrics,
          syncedLyrics: this.activeSong.syncedLyrics,
          artwork: this.activeSong.artwork,
          previewUrl: this.activeSong.previewUrl
        });
        this.store.favorites = this.store.favorites.slice(0, 40);
        this.showToast('⭐ 즐겨찾기에 저장했습니다!');
      }
      this.saveStore();
      this.updateFavBadge();
      this.updateFavButton();
    }

    updateFavBadge() {
      document.getElementById('fav-count').textContent = this.store.favorites.length;
    }

    updateFavButton() {
      const btn = document.getElementById('btn-toggle-fav');
      const active = this.activeSong && this.isFavorited(this.activeSong.id);
      btn.classList.toggle('fav-active', !!active);
      btn.textContent = active ? '★ 저장됨' : '☆ 즐겨찾기';
    }

    openFavoritesModal() {
      const list = document.getElementById('fav-list');
      list.innerHTML = '';
      if (!this.store.favorites.length) {
        list.innerHTML = `<div class="empty-state"><div class="empty-icon">⭐</div><p>아직 저장한 곡이 없습니다.<br />마음에 드는 노래의 [☆ 즐겨찾기]를 눌러보세요!</p></div>`;
      } else {
        this.store.favorites.forEach(song => {
          const row = document.createElement('div');
          row.className = 'fav-row';
          row.innerHTML = `
            <div class="fav-info">
              <h4>${this.escapeHtml(song.trackName)}</h4>
              <p>${this.escapeHtml(song.artistName)}</p>
            </div>
            <button class="fav-del">삭제</button>
          `;
          row.querySelector('.fav-info').addEventListener('click', () => {
            document.getElementById('fav-modal').classList.add('hidden');
            this.selectSong(song);
          });
          row.querySelector('.fav-del').addEventListener('click', () => {
            this.store.favorites = this.store.favorites.filter(f => f.id !== song.id);
            this.saveStore();
            this.updateFavBadge();
            this.updateFavButton();
            this.openFavoritesModal();
          });
          list.appendChild(row);
        });
      }
      document.getElementById('fav-modal').classList.remove('hidden');
    }

    escapeHtml(str) {
      return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    window.lyricsApp = new LyricsApp();
  });

  return {
    parseLrc,
    parsePlainLyrics,
    detectScriptLang,
    matchesTargetLanguage,
    alignOfficialLyrics,
    cleanBaseTitle,
    formatTime,
    LANG_LABELS
  };
});
