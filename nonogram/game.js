/**
 * 🖼️ 쌈뽕 네모네모 로직 (Nonogram / Picross) Engine
 * - 5×5 초급(6), 10×10 중급(6), 15×15 고급(3) 총 15종 픽셀 아트 + 무한 랜덤 생성기
 * - 좌/우클릭 드래그 칠하기 & X표시, 줄 완성 자동 체크 & 자동 X 채우기, 스마트 힌트, 컬러 픽셀 아트 공개
 */
(function () {
  'use strict';

  const SAVE_KEY = 'ssampong_nonogram_cleared_v1';

  // =========================================================================
  // 15 CURATED HAND-DRAWN PIXEL ART PUZZLES (with color reveal palettes!)
  // =========================================================================
  const PUZZLES = [
    // --- 5×5 (6 puzzles) ---
    {
      id: '5_heart', size: 5, name: '❤️ 하트', color: '#f43f5e',
      grid: [
        '01010',
        '11111',
        '11111',
        '01110',
        '00100'
      ]
    },
    {
      id: '5_smile', size: 5, name: '😊 스마일', color: '#f59e0b',
      grid: [
        '01010',
        '01010',
        '00000',
        '10001',
        '01110'
      ]
    },
    {
      id: '5_house', size: 5, name: '🏠 작은 집', color: '#0ea5e9',
      grid: [
        '00100',
        '01110',
        '11111',
        '10101',
        '11111'
      ]
    },
    {
      id: '5_sword', size: 5, name: '⚔️ 용사의 검', color: '#6366f1',
      grid: [
        '00011',
        '00110',
        '11100',
        '01100',
        '10010'
      ]
    },
    {
      id: '5_star', size: 5, name: '⭐ 반짝 별', color: '#eab308',
      grid: [
        '00100',
        '11111',
        '01110',
        '01010',
        '10001'
      ]
    },
    {
      id: '5_mush', size: 5, name: '🍄 버섯', color: '#ef4444',
      grid: [
        '01110',
        '11011',
        '11111',
        '00100',
        '01110'
      ]
    },

    // --- 10×10 (6 puzzles) ---
    {
      id: '10_cat', size: 10, name: '🐱 고양이', color: '#f97316',
      grid: [
        '0100000010',
        '0110000110',
        '0111111110',
        '1101111011',
        '1111111111',
        '1111001111',
        '0111111110',
        '0011111100',
        '0010000100',
        '0110000110'
      ]
    },
    {
      id: '10_rocket', size: 10, name: '🚀 우주 로켓', color: '#38bdf8',
      grid: [
        '0000110000',
        '0001111000',
        '0011111100',
        '0011001100',
        '0011001100',
        '0111111110',
        '1101111011',
        '1001111001',
        '0000110000',
        '0001001000'
      ]
    },
    {
      id: '10_diamond', size: 10, name: '💎 다이아몬드', color: '#06b6d4',
      grid: [
        '0011111100',
        '0110110110',
        '1111111111',
        '1011001101',
        '0111111110',
        '0011111100',
        '0001111000',
        '0000110000',
        '0000110000',
        '0000000000'
      ]
    },
    {
      id: '10_music', size: 10, name: '🎵 8분 음표', color: '#a855f7',
      grid: [
        '0001111110',
        '0001111110',
        '0001000010',
        '0001000010',
        '0001000010',
        '0001000010',
        '0111001110',
        '1111011110',
        '1111011110',
        '0110001100'
      ]
    },
    {
      id: '10_crown', size: 10, name: '👑 황금 왕관', color: '#eab308',
      grid: [
        '0000110000',
        '1000110001',
        '1101111011',
        '1111111111',
        '1101111011',
        '1111111111',
        '0111111110',
        '0101001010',
        '0111111110',
        '0000000000'
      ]
    },
    {
      id: '10_anchor', size: 10, name: '⚓ 바다의 닻', color: '#2563eb',
      grid: [
        '0000110000',
        '0001001000',
        '0000110000',
        '0011111100',
        '0000110000',
        '1000110001',
        '1100110011',
        '0110110110',
        '0011111100',
        '0000110000'
      ]
    },

    // --- 15×15 (3 puzzles) ---
    {
      id: '15_invader', size: 15, name: '👾 스페이스 인베이더', color: '#22c55e',
      grid: [
        '000010000010000',
        '000001000100000',
        '000011111110000',
        '000110111011000',
        '001111111111100',
        '001011111110100',
        '001010000010100',
        '000001101100000',
        '000000000000000',
        '011001111100110',
        '111101000101111',
        '111101111101111',
        '011000101000110',
        '000001000100000',
        '000010000010000'
      ]
    },
    {
      id: '15_castle', size: 15, name: '🏰 마법 성', color: '#6366f1',
      grid: [
        '101010000010101',
        '111110010011111',
        '011100111001110',
        '010101111101010',
        '011100111001110',
        '011111111111110',
        '011111010111110',
        '011111111111110',
        '011011111110110',
        '011011000110110',
        '011111000111110',
        '011111000111110',
        '111111000111111',
        '111111000111111',
        '111111111111111'
      ]
    },
    {
      id: '15_trophy', size: 15, name: '🏆 전설의 트로피', color: '#f59e0b',
      grid: [
        '000111111111000',
        '011111111111110',
        '110111101111011',
        '100111000111001',
        '100111101111001',
        '110111111111011',
        '011011111110110',
        '000001111100000',
        '000000111000000',
        '000000111000000',
        '000001111100000',
        '000011111110000',
        '000111111111000',
        '001111111111100',
        '001111111111100'
      ]
    }
  ];

  // =========================================================================
  // SOUND FX
  // =========================================================================
  class NonoAudio {
    constructor() { this.ctx = null; this.enabled = true; }
    init() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) this.ctx = new AC();
      }
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    }
    blip(f, dur = 0.05, type = 'triangle', vol = 0.12) {
      if (!this.enabled) return;
      this.init();
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(g); g.connect(this.ctx.destination);
      osc.start(t); osc.stop(t + dur + 0.01);
    }
    fill() { this.blip(540, 0.045, 'triangle', 0.12); }
    mark() { this.blip(300, 0.035, 'sine', 0.08); }
    lineDone() { this.blip(880, 0.1, 'sine', 0.12); }
    win() {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => setTimeout(() => this.blip(f, 0.22, 'sine', 0.16), i * 80));
    }
  }

  function computeClues(line) {
    const out = [];
    let run = 0;
    for (const v of line) {
      if (v === 1) run++;
      else if (run > 0) { out.push(run); run = 0; }
    }
    if (run > 0) out.push(run);
    return out.length ? out : [0];
  }

  // =========================================================================
  // MAIN NONOGRAM CONTROLLER
  // =========================================================================
  class NonogramGame {
    constructor() {
      this.audio = new NonoAudio();
      this.clearedMap = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}');
      this.selectedSize = 5;
      this.currentPuzzle = null;
      this.solution = []; // 2D 0/1
      this.board = [];    // 2D 0=empty, 1=filled, 2=marked X
      this.rowClues = [];
      this.colClues = [];
      this.inputMode = 'fill'; // 'fill' | 'mark'
      this.autoX = true;
      this.hintsLeft = 3;
      this.mistakes = 0;
      this.solved = false;

      // Drag painting
      this.isDragging = false;
      this.dragAction = null; // 0, 1, 2
      this.startTime = Date.now();
      this.timerInt = null;

      this.bindEvents();
      this.renderSidebar();
      this.loadPuzzle(PUZZLES[0]);
    }

    bindEvents() {
      // Size filter tabs
      document.querySelectorAll('.sz-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          this.selectedSize = parseInt(btn.dataset.size, 10);
          document.querySelectorAll('.sz-btn').forEach(b => b.classList.toggle('active', b === btn));
          this.renderSidebar();
          const first = PUZZLES.find(p => p.size === this.selectedSize);
          if (first) this.loadPuzzle(first);
        });
      });

      document.getElementById('btn-random-puzzle').addEventListener('click', () => this.generateRandomPuzzle(this.selectedSize));
      document.getElementById('btn-sound').addEventListener('click', (e) => {
        this.audio.enabled = !this.audio.enabled;
        e.target.innerText = this.audio.enabled ? '🔊' : '🔇';
      });

      document.getElementById('mode-fill').addEventListener('click', () => this.setInputMode('fill'));
      document.getElementById('mode-mark').addEventListener('click', () => this.setInputMode('mark'));

      document.getElementById('btn-hint').addEventListener('click', () => this.useHint());
      document.getElementById('btn-auto-x').addEventListener('click', (e) => {
        this.autoX = !this.autoX;
        e.target.classList.toggle('active', this.autoX);
      });
      document.getElementById('btn-reset').addEventListener('click', () => {
        if (this.currentPuzzle) this.loadPuzzle(this.currentPuzzle);
      });
      document.getElementById('btn-next-puzzle').addEventListener('click', () => this.loadNextPuzzle());

      window.addEventListener('pointerup', () => {
        this.isDragging = false;
        this.dragAction = null;
      });
    }

    setInputMode(m) {
      this.inputMode = m;
      document.getElementById('mode-fill').classList.toggle('active', m === 'fill');
      document.getElementById('mode-mark').classList.toggle('active', m === 'mark');
    }

    renderSidebar() {
      const list = document.getElementById('puzzle-list');
      list.innerHTML = '';
      const filtered = PUZZLES.filter(p => p.size === this.selectedSize);
      filtered.forEach((p, idx) => {
        const isClr = !!this.clearedMap[p.id];
        const btn = document.createElement('button');
        btn.className = 'pz-item' + (isClr ? ' cleared' : '') + (this.currentPuzzle && this.currentPuzzle.id === p.id ? ' active' : '');
        btn.innerHTML = `<span>#${idx + 1} ${isClr ? p.name : '비밀 픽셀 아트 ???'}</span><span class="pz-badge">${isClr ? '✅ 완료' : p.size + '×' + p.size}</span>`;
        btn.addEventListener('click', () => this.loadPuzzle(p));
        list.appendChild(btn);
      });

      const clearedCount = Object.keys(this.clearedMap).filter(id => PUZZLES.some(p => p.id === id)).length;
      document.getElementById('clear-count').innerText = `${clearedCount} / ${PUZZLES.length}`;
    }

    generateRandomPuzzle(size) {
      const grid = [];
      const density = size === 5 ? 0.58 : size === 10 ? 0.54 : 0.52;
      for (let r = 0; r < size; r++) {
        let row = '';
        for (let c = 0; c < size; c++) {
          row += Math.random() < density ? '1' : '0';
        }
        // Ensure no completely empty row
        if (!row.includes('1')) row = '1' + row.slice(1);
        grid.push(row);
      }
      const colors = ['#38bdf8', '#a855f7', '#10b981', '#f59e0b', '#f43f5e'];
      this.loadPuzzle({
        id: 'rand_' + Date.now(),
        size,
        name: `🎲 랜덤 ${size}×${size} 아트`,
        color: colors[Math.floor(Math.random() * colors.length)],
        grid,
        isRandom: true
      });
    }

    loadPuzzle(pz) {
      this.currentPuzzle = pz;
      const N = pz.size;
      this.solution = pz.grid.map(row => row.split('').map(ch => (ch === '1' ? 1 : 0)));
      this.board = Array.from({ length: N }, () => Array(N).fill(0));
      this.rowClues = this.solution.map(r => computeClues(r));
      this.colClues = Array.from({ length: N }, (_, c) => computeClues(this.solution.map(r => r[c])));

      this.hintsLeft = 3;
      this.mistakes = 0;
      this.solved = false;
      this.startTime = Date.now();
      clearInterval(this.timerInt);
      this.timerInt = setInterval(() => this.updateTimer(), 500);
      this.updateTimer();

      document.getElementById('mistake-val').innerText = '0';
      document.getElementById('hint-left').innerText = '3';
      document.getElementById('cur-size-badge').innerText = `${N}×${N}`;
      const isClr = !!this.clearedMap[pz.id];
      document.getElementById('cur-puzzle-title').innerText = isClr || pz.isRandom ? pz.name : `비밀 퍼즐 (${N}×${N}) · ???`;
      document.getElementById('win-banner').classList.add('hidden');

      this.renderBoard();
      this.renderSidebar();
    }

    loadNextPuzzle() {
      const idx = PUZZLES.findIndex(p => this.currentPuzzle && p.id === this.currentPuzzle.id);
      if (idx === -1 || this.currentPuzzle.isRandom) {
        this.generateRandomPuzzle(this.selectedSize);
        return;
      }
      const next = PUZZLES[(idx + 1) % PUZZLES.length];
      this.selectedSize = next.size;
      document.querySelectorAll('.sz-btn').forEach(b => b.classList.toggle('active', parseInt(b.dataset.size, 10) === next.size));
      this.loadPuzzle(next);
    }

    updateTimer() {
      if (this.solved) return;
      const sec = Math.floor((Date.now() - this.startTime) / 1000);
      const mm = String(Math.floor(sec / 60)).padStart(2, '0');
      const ss = String(sec % 60).padStart(2, '0');
      document.getElementById('timer-val').innerText = `${mm}:${ss}`;
    }

    renderBoard() {
      const N = this.currentPuzzle.size;
      const wrap = document.getElementById('nono-board');
      wrap.className = `nono-board size-${N}`;
      wrap.innerHTML = '';

      const table = document.createElement('table');
      table.className = 'nono-table';
      table.addEventListener('contextmenu', (e) => e.preventDefault());

      // Header row: corner + column clues
      const trHead = document.createElement('tr');
      const thCorner = document.createElement('th');
      thCorner.className = 'nono-corner';
      trHead.appendChild(thCorner);

      for (let c = 0; c < N; c++) {
        const th = document.createElement('th');
        th.className = 'clue-col';
        th.id = `clue-c-${c}`;
        if ((c + 1) % 5 === 0 && c < N - 1) th.classList.add('b-right');
        th.innerHTML = this.colClues[c].join('<br>');
        trHead.appendChild(th);
      }
      table.appendChild(trHead);

      // Data rows: row clue + N cells
      for (let r = 0; r < N; r++) {
        const tr = document.createElement('tr');
        const th = document.createElement('th');
        th.className = 'clue-row';
        th.id = `clue-r-${r}`;
        if ((r + 1) % 5 === 0 && r < N - 1) th.classList.add('b-bottom');
        th.innerText = this.rowClues[r].join(' ');
        tr.appendChild(th);

        for (let c = 0; c < N; c++) {
          const td = document.createElement('td');
          td.className = 'nono-cell';
          td.id = `cell-${r}-${c}`;
          td.dataset.r = r;
          td.dataset.c = c;
          if (r === 0) td.classList.add('b-top');
          if (c === 0) td.classList.add('b-left');
          if ((c + 1) % 5 === 0 || c === N - 1) td.classList.add('b-right');
          if ((r + 1) % 5 === 0 || r === N - 1) td.classList.add('b-bottom');

          td.addEventListener('pointerdown', (e) => {
            e.preventDefault();
            if (this.solved) return;
            const isRight = e.button === 2;
            const wantMark = isRight || this.inputMode === 'mark';
            const cur = this.board[r][c];
            if (wantMark) {
              this.dragAction = cur === 2 ? 0 : 2;
            } else {
              this.dragAction = cur === 1 ? 0 : 1;
            }
            this.isDragging = true;
            this.applyCellAction(r, c, this.dragAction);
          });

          td.addEventListener('pointerenter', () => {
            this.highlightCross(r, c);
            if (this.isDragging && this.dragAction !== null && !this.solved) {
              this.applyCellAction(r, c, this.dragAction);
            }
          });

          tr.appendChild(td);
        }
        table.appendChild(tr);
      }

      table.addEventListener('pointerleave', () => this.clearCrossHighlight());
      wrap.appendChild(table);
      this.refreshClueStatuses();
    }

    highlightCross(hr, hc) {
      this.clearCrossHighlight();
      const N = this.currentPuzzle.size;
      document.getElementById(`clue-r-${hr}`)?.classList.add('hl');
      document.getElementById(`clue-c-${hc}`)?.classList.add('hl');
      for (let i = 0; i < N; i++) {
        document.getElementById(`cell-${hr}-${i}`)?.classList.add('hl');
        document.getElementById(`cell-${i}-${hc}`)?.classList.add('hl');
      }
    }

    clearCrossHighlight() {
      document.querySelectorAll('.hl').forEach(el => el.classList.remove('hl'));
    }

    applyCellAction(r, c, val) {
      if (this.board[r][c] === val) return;
      this.board[r][c] = val;
      const td = document.getElementById(`cell-${r}-${c}`);
      td.classList.toggle('filled', val === 1);
      td.classList.toggle('marked', val === 2);

      if (val === 1) this.audio.fill();
      else if (val === 2) this.audio.mark();

      // Track mistake gently if user fills a clearly wrong cell? No—pure logic mode lets you experiment,
      // and we check exact clue matching so alternate valid solutions ALSO win!
      this.checkLineCompletion(r, c);
      this.checkWin();
    }

    isClueMatch(arrA, arrB) {
      return arrA.length === arrB.length && arrA.every((v, i) => v === arrB[i]);
    }

    checkLineCompletion(r, c) {
      const N = this.currentPuzzle.size;
      const rowFilled = this.board[r].map(v => (v === 1 ? 1 : 0));
      const rowDone = this.isClueMatch(computeClues(rowFilled), this.rowClues[r]);
      const colFilled = Array.from({ length: N }, (_, rr) => (this.board[rr][c] === 1 ? 1 : 0));
      const colDone = this.isClueMatch(computeClues(colFilled), this.colClues[c]);

      if (this.autoX && rowDone) {
        for (let cc = 0; cc < N; cc++) {
          if (this.board[r][cc] === 0) {
            this.board[r][cc] = 2;
            document.getElementById(`cell-${r}-${cc}`)?.classList.add('marked');
          }
        }
      }
      if (this.autoX && colDone) {
        for (let rr = 0; rr < N; rr++) {
          if (this.board[rr][c] === 0) {
            this.board[rr][c] = 2;
            document.getElementById(`cell-${rr}-${c}`)?.classList.add('marked');
          }
        }
      }
      this.refreshClueStatuses();
    }

    refreshClueStatuses() {
      const N = this.currentPuzzle.size;
      for (let r = 0; r < N; r++) {
        const rf = this.board[r].map(v => (v === 1 ? 1 : 0));
        const ok = this.isClueMatch(computeClues(rf), this.rowClues[r]);
        document.getElementById(`clue-r-${r}`)?.classList.toggle('done', ok);
      }
      for (let c = 0; c < N; c++) {
        const cf = Array.from({ length: N }, (_, rr) => (this.board[rr][c] === 1 ? 1 : 0));
        const ok = this.isClueMatch(computeClues(cf), this.colClues[c]);
        document.getElementById(`clue-c-${c}`)?.classList.toggle('done', ok);
      }
    }

    useHint() {
      if (this.solved || this.hintsLeft <= 0) return;
      const N = this.currentPuzzle.size;
      const diffs = [];
      for (let r = 0; r < N; r++) {
        for (let c = 0; c < N; c++) {
          const want = this.solution[r][c] === 1 ? 1 : 2;
          if (this.board[r][c] !== want) diffs.push({ r, c, want });
        }
      }
      if (diffs.length === 0) return;
      // Prefer revealing a filled cell
      const filledDiffs = diffs.filter(d => d.want === 1);
      const pick = (filledDiffs.length ? filledDiffs : diffs)[Math.floor(Math.random() * (filledDiffs.length || diffs.length))];
      this.hintsLeft--;
      document.getElementById('hint-left').innerText = this.hintsLeft;
      this.applyCellAction(pick.r, pick.c, pick.want);
      this.audio.lineDone();
    }

    checkWin() {
      if (this.solved) return;
      const N = this.currentPuzzle.size;
      // Valid win if EVERY row clue and EVERY col clue matches (works even for random puzzles with multiple valid solutions!)
      for (let r = 0; r < N; r++) {
        const rf = this.board[r].map(v => (v === 1 ? 1 : 0));
        if (!this.isClueMatch(computeClues(rf), this.rowClues[r])) return;
      }
      for (let c = 0; c < N; c++) {
        const cf = Array.from({ length: N }, (_, rr) => (this.board[rr][c] === 1 ? 1 : 0));
        if (!this.isClueMatch(computeClues(cf), this.colClues[c])) return;
      }

      // PUZZLE SOLVED!!
      this.solved = true;
      clearInterval(this.timerInt);
      this.audio.win();

      // Colorize completed pixel art right on the board!
      const artColor = this.currentPuzzle.color || '#38bdf8';
      for (let r = 0; r < N; r++) {
        for (let c = 0; c < N; c++) {
          const td = document.getElementById(`cell-${r}-${c}`);
          td.classList.remove('marked', 'hl');
          if (this.board[r][c] === 1) {
            td.style.background = artColor;
          }
        }
      }

      if (!this.currentPuzzle.isRandom) {
        this.clearedMap[this.currentPuzzle.id] = true;
        localStorage.setItem(SAVE_KEY, JSON.stringify(this.clearedMap));
      }

      // Draw crisp mini color pixel art in win banner
      const artCanvas = document.getElementById('winArtCanvas');
      const actx = artCanvas.getContext('2d');
      actx.clearRect(0, 0, 120, 120);
      const cellPx = 120 / N;
      for (let r = 0; r < N; r++) {
        for (let c = 0; c < N; c++) {
          if (this.board[r][c] === 1) {
            actx.fillStyle = artColor;
            actx.fillRect(c * cellPx, r * cellPx, cellPx + 0.5, cellPx + 0.5);
          }
        }
      }

      document.getElementById('cur-puzzle-title').innerText = this.currentPuzzle.name;
      document.getElementById('win-name').innerText = `${this.currentPuzzle.name} 완성!`;
      document.getElementById('win-stats').innerText = `클리어 시간 ${document.getElementById('timer-val').innerText} · 사용 힌트 ${3 - this.hintsLeft}회`;
      document.getElementById('win-banner').classList.remove('hidden');

      if (typeof confetti === 'function') {
        confetti({ particleCount: 95, spread: 75, origin: { y: 0.55 } });
      }
      this.renderSidebar();
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    window.nonogramGame = new NonogramGame();
  });
})();
