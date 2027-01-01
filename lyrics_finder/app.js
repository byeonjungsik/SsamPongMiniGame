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

  function formatTime(sec) {
    if (!Number.isFinite(sec) || sec < 0) return '0:00';
    const total = Math.floor(sec);
    const m = Math.floor(total / 60);
    const s = String(total % 60).padStart(2, '0');
    return `${m}:${s}`;
  }

  function detectScriptLang(text) {
    if (!text) return { code: 'unknown', label: '🌍 다국어' };
    const sample = text.slice(0, 1200);
    const hangul = (sample.match(/[\uAC00-\uD7AF]/g) || []).length;
    const kana = (sample.match(/[\u3040-\u30FF]/g) || []).length;
    const cjk = (sample.match(/[\u4E00-\u9FFF]/g) || []).length;
    const cyrillic = (sample.match(/[\u0400-\u04FF]/g) || []).length;
    const thai = (sample.match(/[\u0E00-\u0E7F]/g) || []).length;
    const arabic = (sample.match(/[\u0600-\u06FF]/g) || []).length;
    const vi = (sample.match(/[ăâđêôơưĂÂĐÊÔƠƯ]/g) || []).length;

    if (kana >= 5) return { code: 'ja', label: LANG_LABELS.ja };
    if (hangul >= 8) return { code: 'ko', label: LANG_LABELS.ko };
    if (cjk >= 10 && kana < 5) return { code: 'zh-CN', label: LANG_LABELS['zh-CN'] };
    if (cyrillic >= 8) return { code: 'ru', label: LANG_LABELS.ru };
    if (thai >= 8) return { code: 'th', label: LANG_LABELS.th };
    if (arabic >= 8) return { code: 'ar', label: LANG_LABELS.ar };
    if (vi >= 6) return { code: 'vi', label: LANG_LABELS.vi };
    return { code: 'en', label: '🌍 영어 / 라틴 계열' };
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

    // Sort timed lines chronologically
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

  // Export utilities for Node verification
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return { parseLrc, parsePlainLyrics, detectScriptLang, formatTime, LANG_LABELS };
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
      this.translationCache = {}; // key `${songId}_${lang}` -> { lines: [], romans: [], detected: '' }

      // Sync timer state
      this.syncRunning = false;
      this.syncTime = 0;
      this.syncLastTs = 0;
      this.activeSyncIdx = -1;

      this.bindEvents();
      this.renderRecent();
      this.updateFavBadge();
      requestAnimationFrame(ts => this.syncTick(ts));
    }

    loadStore() {
      try {
        const parsed = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}');
        return {
          recent: Array.isArray(parsed.recent) ? parsed.recent : [],
          favorites: Array.isArray(parsed.favorites) ? parsed.favorites : []
        };
      } catch {
        return { recent: [], favorites: [] };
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
      this.toastTimer = setTimeout(() => el.classList.add('hidden'), 2400);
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
          if (!this.translationCache[cacheKey]) {
            await this.translateActiveSong(true);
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

      // Sync timer controls
      document.getElementById('btn-sync-play').addEventListener('click', () => this.toggleSyncTimer());
      document.getElementById('btn-sync-reset').addEventListener('click', () => {
        this.syncTime = 0;
        this.activeSyncIdx = -1;
        this.updateSyncClock();
        this.highlightSyncLine();
      });
    }

    setViewMode(mode) {
      this.viewMode = mode;
      document.querySelectorAll('.view-tab').forEach(t => {
        t.classList.toggle('active', t.dataset.view === mode);
      });
    }

    addRecent(q) {
      this.store.recent = [q, ...this.store.recent.filter(x => x !== q)].slice(0, 6);
      this.saveStore();
      this.renderRecent();
    }

    renderRecent() {
      const row = document.getElementById('recent-row');
      const list = document.getElementById('recent-list');
      if (!this.store.recent.length) {
        row.classList.add('hidden');
        return;
      }
      row.classList.remove('hidden');
      list.innerHTML = '';
      this.store.recent.forEach(q => {
        const b = document.createElement('button');
        b.className = 'chip';
        b.textContent = q;
        b.addEventListener('click', () => {
          document.getElementById('search-input').value = q;
          document.getElementById('btn-clear-input').classList.remove('hidden');
          this.searchSongs(q);
        });
        list.appendChild(b);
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
      this.addRecent(query);

      try {
        // 1. Parallel search: LRCLIB (multilingual lyrics + synced LRC) & iTunes (covers + canonical names + 30s preview)
        const [lrcData, itunesData] = await Promise.all([
          this.fetchJsonSafe(`https://lrclib.net/api/search?q=${encodeURIComponent(query)}`),
          this.fetchJsonSafe(`https://itunes.apple.com/search?term=${encodeURIComponent(query)}&entity=song&limit=10`)
        ]);

        this.itunesCache = (itunesData && Array.isArray(itunesData.results)) ? itunesData.results : [];
        let lrcItems = Array.isArray(lrcData) ? lrcData : [];

        // Keep songs with actual lyrics
        lrcItems = lrcItems.filter(item => (item.syncedLyrics && item.syncedLyrics.trim()) || (item.plainLyrics && item.plainLyrics.trim()));

        // 2. Smart Cross-Language Retry: if LRCLIB had no direct hits, use iTunes canonical track + artist!
        if (lrcItems.length === 0 && this.itunesCache.length > 0) {
          const top = this.itunesCache[0];
          const canonicalQ = `${top.trackName} ${top.artistName}`;
          const retry = await this.fetchJsonSafe(`https://lrclib.net/api/search?q=${encodeURIComponent(canonicalQ)}`);
          if (Array.isArray(retry)) {
            lrcItems = retry.filter(item => (item.syncedLyrics && item.syncedLyrics.trim()) || (item.plainLyrics && item.plainLyrics.trim()));
          }

          // 3. Fallback to lyrics.ovh using top iTunes artist/track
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

        // Deduplicate by normalized track+artist+hasSync and sort synced lyrics first
        const seen = new Set();
        const deduped = [];
        lrcItems.sort((a, b) => {
          const sa = a.syncedLyrics ? 1 : 0;
          const sb = b.syncedLyrics ? 1 : 0;
          return sb - sa;
        });

        for (const item of lrcItems) {
          const key = `${(item.trackName || '').toLowerCase().trim()}__${(item.artistName || '').toLowerCase().trim()}__${item.syncedLyrics ? 's' : 'p'}`;
          if (seen.has(key)) continue;
          seen.add(key);

          // Try matching iTunes artwork & 30s preview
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
      document.getElementById('btn-sync-play').textContent = '▶ 싱크 타이머 시작';
      this.updateSyncClock();

      this.setViewMode('orig');
      this.showRoman = false;
      document.getElementById('btn-roman').classList.remove('active');
      document.getElementById('trans-status').classList.add('hidden');

      document.getElementById('lyrics-empty').classList.add('hidden');
      document.getElementById('lyrics-content').classList.remove('hidden');

      // Highlight active item in sidebar
      this.renderResultsList();

      // Cover & Meta
      const img = document.getElementById('track-cover');
      const fb = document.getElementById('track-cover-fallback');
      if (song.artwork) {
        img.src = song.artwork;
        img.classList.remove('hidden');
        fb.classList.add('hidden');
      } else {
        img.classList.add('hidden');
        fb.classList.remove('hidden');
        // Async enrich artwork/preview if opened from favorites without artwork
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

      // 30s audio preview
      const audioEl = document.getElementById('audio-preview');
      const previewBox = document.getElementById('preview-box');
      if (song.previewUrl) {
        audioEl.src = song.previewUrl;
        previewBox.classList.remove('hidden');
      } else {
        audioEl.pause();
        audioEl.removeAttribute('src');
        previewBox.classList.add('hidden');
      }

      // Parse lines
      this.parsedLines = hasSync ? parseLrc(song.syncedLyrics) : parsePlainLyrics(song.plainLyrics);
      const rawText = this.parsedLines.map(l => l.text).join('\n');
      const detected = detectScriptLang(rawText);
      document.getElementById('badge-lang').textContent = detected.label;

      // Smart default translation target: if Korean song, suggest English; if foreign song, suggest Korean!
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
      }
    }

    // Chunked 1-to-1 line translator with Romanization + MyMemory fallback
    async translateActiveSong(keepViewMode = false) {
      if (!this.activeSong || !this.parsedLines.length) return;
      const targetLang = document.getElementById('target-lang').value;
      const cacheKey = `${this.activeSong.id}_${targetLang}`;

      if (this.translationCache[cacheKey]) {
        if (!keepViewMode && this.viewMode === 'orig') this.setViewMode('dual');
        this.renderLyricsLines();
        return;
      }

      const btn = document.getElementById('btn-translate');
      const status = document.getElementById('trans-status');
      btn.disabled = true;
      btn.textContent = '번역 중...';
      status.classList.remove('hidden');
      status.textContent = `🌍 ${LANG_LABELS[targetLang] || targetLang}로 가사를 한 줄씩 번역하는 중...`;

      try {
        // Collect non-empty indices
        const nonEmptyIdx = [];
        this.parsedLines.forEach((l, i) => {
          if (l.text && l.text.trim()) nonEmptyIdx.push(i);
        });

        // Split into safe URL-length chunks (~10 lines or ~650 chars per request)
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
          status.textContent = `🌍 번역 진행 중... (${c + 1} / ${chunks.length})`;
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
            // Fallback to MyMemory per chunk
            const fb = await this.translateChunkMyMemory(joined, targetLang);
            const splitFb = (fb || '').split('\n');
            idxs.forEach((lineIdx, k) => {
              translatedLines[lineIdx] = (splitFb[k] || this.parsedLines[lineIdx].text).trim();
            });
          }
        }

        this.translationCache[cacheKey] = {
          lines: translatedLines,
          romans: romanLines,
          detected: detectedCode
        };

        if (detectedCode && LANG_LABELS[detectedCode]) {
          document.getElementById('badge-lang').textContent = LANG_LABELS[detectedCode];
        }

        if (!keepViewMode && this.viewMode === 'orig') {
          this.setViewMode('dual');
        }
        status.classList.add('hidden');
        this.renderLyricsLines();
        this.showToast(`✨ ${LANG_LABELS[targetLang] || targetLang} 번역 완료!`);
      } catch {
        status.textContent = '⚠️ 번역 요청에 일시적인 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.';
      } finally {
        btn.disabled = false;
        btn.textContent = '✨ 번역하기';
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

      const targetLang = document.getElementById('target-lang').value;
      const cache = this.translationCache[`${this.activeSong.id}_${targetLang}`];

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
          div.addEventListener('click', () => {
            this.syncTime = line.timeSec;
            this.updateSyncClock();
            this.highlightSyncLine();
          });
        }

        const transTxt = cache ? (cache.lines[idx] || '') : '';
        const romanTxt = cache ? (cache.romans[idx] || '') : '';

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

      this.highlightSyncLine();
    }

    toggleSyncTimer() {
      this.syncRunning = !this.syncRunning;
      this.syncLastTs = performance.now();
      document.getElementById('btn-sync-play').textContent = this.syncRunning ? '⏸ 일시정지' : '▶ 싱크 타이머 시작';
    }

    syncTick(ts) {
      if (this.syncRunning && this.activeSong) {
        const dt = (ts - (this.syncLastTs || ts)) / 1000;
        this.syncTime += Math.min(0.1, dt);
        this.updateSyncClock();
        this.highlightSyncLine();
      }
      this.syncLastTs = ts;
      requestAnimationFrame(t => this.syncTick(t));
    }

    updateSyncClock() {
      const m = String(Math.floor(this.syncTime / 60)).padStart(2, '0');
      const s = String(Math.floor(this.syncTime % 60)).padStart(2, '0');
      document.getElementById('sync-clock').textContent = `${m}:${s}`;
    }

    highlightSyncLine() {
      if (!this.parsedLines.length) return;
      let idx = -1;
      for (let i = 0; i < this.parsedLines.length; i++) {
        const t = this.parsedLines[i].timeSec;
        if (t !== null && t <= this.syncTime + 0.05) idx = i;
      }
      if (idx === this.activeSyncIdx) return;

      if (this.activeSyncIdx !== -1) {
        const prev = document.getElementById(`lyric-row-${this.activeSyncIdx}`);
        if (prev) prev.classList.remove('active-sync');
      }
      this.activeSyncIdx = idx;
      if (idx !== -1) {
        const cur = document.getElementById(`lyric-row-${idx}`);
        if (cur) {
          cur.classList.add('active-sync');
          cur.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }
    }

    buildExportText() {
      if (!this.activeSong) return '';
      const targetLang = document.getElementById('target-lang').value;
      const cache = this.translationCache[`${this.activeSong.id}_${targetLang}`];
      const header = `${this.activeSong.trackName} - ${this.activeSong.artistName}\n${'='.repeat(36)}\n\n`;
      const body = this.parsedLines.map((l, i) => {
        if (!l.text) return '';
        const tr = cache ? (cache.lines[i] || '') : '';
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

  return { parseLrc, parsePlainLyrics, detectScriptLang, formatTime, LANG_LABELS };
});
