(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.LaserLogic = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Directions: 0=Right, 1=Down, 2=Left, 3=Up
  const DR = [0, 1, 0, -1];
  const DC = [1, 0, -1, 0];

  function reflectDir(dir, ori) {
    // '/' : R(0)<->U(3), D(1)<->L(2)
    // '\\': R(0)<->D(1), L(2)<->U(3)
    if (ori === '/') return [3, 2, 1, 0][dir];
    return [1, 0, 3, 2][dir];
  }

  // 12 Handcrafted, Mathematically Verified Optics Logic Stages
  const LEVELS = [
    {
      id: 1,
      title: '첫 번째 반사',
      size: 6,
      desc: '거울 1개를 배치해 레이저를 90° 꺾어 수정 타겟을 밝히세요. 조각을 다시 클릭하면 각도가 회전합니다.',
      inventory: { mirror: 1, splitter: 0 },
      emitters: [{ r: 1, c: 0, dir: 0 }],
      targets: [{ r: 4, c: 4 }],
      walls: [{ r: 2, c: 2 }, { r: 3, c: 2 }, { r: 1, c: 5 }],
      portals: [],
      fixedMirrors: [],
      solution: [{ r: 1, c: 4, type: 'mirror', ori: '\\' }]
    },
    {
      id: 2,
      title: '지그재그 광선',
      size: 6,
      desc: '장애물 벽을 피해 거울 2개로 S자 경로를 만들어 보세요.',
      inventory: { mirror: 2, splitter: 0 },
      emitters: [{ r: 1, c: 0, dir: 0 }],
      targets: [{ r: 4, c: 5 }],
      walls: [{ r: 1, c: 3 }, { r: 3, c: 3 }, { r: 2, c: 4 }, { r: 3, c: 4 }],
      portals: [],
      fixedMirrors: [],
      solution: [
        { r: 1, c: 2, type: 'mirror', ori: '\\' },
        { r: 4, c: 2, type: 'mirror', ori: '\\' }
      ]
    },
    {
      id: 3,
      title: '좁은 통로',
      size: 6,
      desc: '레이저는 수정 타겟을 통과합니다! 한 줄기 빛으로 두 개의 타겟을 모두 관통해 보세요.',
      inventory: { mirror: 3, splitter: 0 },
      emitters: [{ r: 5, c: 0, dir: 0 }],
      targets: [{ r: 2, c: 1 }, { r: 3, c: 4 }],
      walls: [{ r: 5, c: 2 }, { r: 2, c: 2 }, { r: 2, c: 3 }, { r: 1, c: 3 }],
      portals: [],
      fixedMirrors: [],
      solution: [
        { r: 5, c: 1, type: 'mirror', ori: '/' },
        { r: 0, c: 1, type: 'mirror', ori: '/' },
        { r: 0, c: 4, type: 'mirror', ori: '\\' }
      ]
    },
    {
      id: 4,
      title: '빛의 갈림길',
      size: 6,
      desc: '신규 도구 [분광기 ◈] 등장! 빛을 직진시키는 동시에 90°로 분기해 두 방향을 모두 비춥니다.',
      inventory: { mirror: 1, splitter: 1 },
      emitters: [{ r: 2, c: 0, dir: 0 }],
      targets: [{ r: 2, c: 5 }, { r: 5, c: 4 }],
      walls: [{ r: 0, c: 3 }, { r: 1, c: 3 }, { r: 3, c: 2 }, { r: 4, c: 2 }],
      portals: [],
      fixedMirrors: [],
      solution: [
        { r: 2, c: 3, type: 'splitter', ori: '\\' },
        { r: 5, c: 3, type: 'mirror', ori: '\\' }
      ]
    },
    {
      id: 5,
      title: '쌍둥이 수정',
      size: 6,
      desc: '분광기로 위쪽과 오른쪽으로 빛을 가른 뒤 거울로 각 코너의 타겟에 도달시키세요.',
      inventory: { mirror: 2, splitter: 1 },
      emitters: [{ r: 3, c: 0, dir: 0 }],
      targets: [{ r: 0, c: 5 }, { r: 5, c: 3 }],
      walls: [{ r: 3, c: 4 }, { r: 1, c: 2 }, { r: 2, c: 2 }, { r: 4, c: 2 }, { r: 4, c: 4 }],
      portals: [],
      fixedMirrors: [],
      solution: [
        { r: 3, c: 1, type: 'splitter', ori: '/' },
        { r: 0, c: 1, type: 'mirror', ori: '/' },
        { r: 3, c: 3, type: 'mirror', ori: '\\' }
      ]
    },
    {
      id: 6,
      title: '차원의 문',
      size: 7,
      desc: '신규 기믹 [포탈 🌀]! 같은 색 포탈로 들어간 레이저는 진행 방향을 유지한 채 반대편 포탈에서 튀어나옵니다.',
      inventory: { mirror: 2, splitter: 0 },
      emitters: [{ r: 1, c: 0, dir: 0 }],
      targets: [{ r: 3, c: 2 }, { r: 5, c: 6 }],
      walls: [
        { r: 0, c: 3 }, { r: 1, c: 3 }, { r: 2, c: 3 }, { r: 3, c: 3 },
        { r: 4, c: 3 }, { r: 5, c: 3 }, { r: 6, c: 3 },
        { r: 2, c: 5 }, { r: 3, c: 5 }
      ],
      portals: [
        { r: 5, c: 2, pair: 'A' },
        { r: 1, c: 4, pair: 'A' }
      ],
      fixedMirrors: [],
      solution: [
        { r: 1, c: 2, type: 'mirror', ori: '\\' },
        { r: 5, c: 4, type: 'mirror', ori: '\\' }
      ]
    },
    {
      id: 7,
      title: '삼중 굴절',
      size: 7,
      desc: '분광기 2개를 연쇄적으로 배치해 빛을 세 갈래로 나누세요.',
      inventory: { mirror: 2, splitter: 2 },
      emitters: [{ r: 3, c: 0, dir: 0 }],
      targets: [{ r: 0, c: 4 }, { r: 3, c: 6 }, { r: 6, c: 5 }],
      walls: [
        { r: 1, c: 2 }, { r: 2, c: 2 }, { r: 4, c: 2 }, { r: 5, c: 2 },
        { r: 1, c: 5 }, { r: 4, c: 4 }
      ],
      portals: [],
      fixedMirrors: [],
      solution: [
        { r: 3, c: 1, type: 'splitter', ori: '/' },
        { r: 0, c: 1, type: 'mirror', ori: '/' },
        { r: 3, c: 3, type: 'splitter', ori: '\\' },
        { r: 6, c: 3, type: 'mirror', ori: '\\' }
      ]
    },
    {
      id: 8,
      title: '포탈 미로',
      size: 7,
      desc: '완전히 막힌 4개의 방! 보라색(A)과 주황색(B) 포탈을 차례로 통과해 두 방의 타겟을 밝히세요.',
      inventory: { mirror: 3, splitter: 0 },
      emitters: [{ r: 0, c: 0, dir: 0 }],
      targets: [{ r: 6, c: 5 }, { r: 0, c: 6 }],
      walls: [
        { r: 3, c: 0 }, { r: 3, c: 1 }, { r: 3, c: 2 }, { r: 3, c: 3 },
        { r: 3, c: 4 }, { r: 3, c: 5 }, { r: 3, c: 6 },
        { r: 0, c: 3 }, { r: 1, c: 3 }, { r: 2, c: 3 },
        { r: 4, c: 3 }, { r: 5, c: 3 }, { r: 6, c: 3 }
      ],
      portals: [
        { r: 2, c: 2, pair: 'A' }, { r: 4, c: 4, pair: 'A' },
        { r: 6, c: 6, pair: 'B' }, { r: 2, c: 4, pair: 'B' }
      ],
      fixedMirrors: [],
      solution: [
        { r: 0, c: 2, type: 'mirror', ori: '\\' },
        { r: 6, c: 4, type: 'mirror', ori: '\\' },
        { r: 2, c: 6, type: 'mirror', ori: '/' }
      ]
    },
    {
      id: 9,
      title: '사방 광학',
      size: 7,
      desc: '광선 하나를 4방향으로 정밀하게 분배해 4개의 타겟을 동시에 점등하세요.',
      inventory: { mirror: 3, splitter: 2 },
      emitters: [{ r: 3, c: 0, dir: 0 }],
      targets: [{ r: 0, c: 3 }, { r: 1, c: 6 }, { r: 4, c: 3 }, { r: 5, c: 6 }],
      walls: [{ r: 2, c: 2 }, { r: 4, c: 2 }, { r: 2, c: 4 }, { r: 4, c: 4 }, { r: 3, c: 6 }],
      portals: [],
      fixedMirrors: [],
      solution: [
        { r: 3, c: 3, type: 'splitter', ori: '\\' },
        { r: 5, c: 3, type: 'mirror', ori: '\\' },
        { r: 3, c: 5, type: 'mirror', ori: '/' },
        { r: 1, c: 5, type: 'splitter', ori: '/' },
        { r: 0, c: 5, type: 'mirror', ori: '\\' }
      ]
    },
    {
      id: 10,
      title: '쌍발 레이저',
      size: 8,
      desc: '두 개의 발사기와 고정 거울(🔒)이 등장합니다. 두 광선은 빈 칸에서 서로 방해 없이 교차할 수 있습니다.',
      inventory: { mirror: 3, splitter: 1 },
      emitters: [
        { r: 1, c: 0, dir: 0 },
        { r: 7, c: 2, dir: 3 }
      ],
      targets: [
        { r: 6, c: 6 },
        { r: 5, c: 4 },
        { r: 3, c: 7 },
        { r: 0, c: 4 }
      ],
      walls: [
        { r: 4, c: 2 }, { r: 5, c: 5 }, { r: 2, c: 4 },
        { r: 1, c: 7 }, { r: 6, c: 5 }, { r: 2, c: 1 }
      ],
      portals: [],
      fixedMirrors: [{ r: 1, c: 6, ori: '\\' }],
      solution: [
        { r: 1, c: 4, type: 'splitter', ori: '/' },
        { r: 6, c: 2, type: 'mirror', ori: '/' },
        { r: 6, c: 4, type: 'mirror', ori: '/' },
        { r: 3, c: 4, type: 'mirror', ori: '/' }
      ]
    },
    {
      id: 11,
      title: '차원 분광기',
      size: 8,
      desc: '위쪽과 아래쪽 구역을 오가는 포탈과 분광기를 조합해 4개의 타겟을 모두 연결하세요.',
      inventory: { mirror: 3, splitter: 2 },
      emitters: [{ r: 0, c: 0, dir: 1 }],
      targets: [
        { r: 0, c: 2 },
        { r: 6, c: 7 },
        { r: 1, c: 5 },
        { r: 3, c: 7 }
      ],
      walls: [
        { r: 4, c: 0 }, { r: 4, c: 1 }, { r: 4, c: 2 }, { r: 4, c: 3 },
        { r: 4, c: 4 }, { r: 4, c: 5 }, { r: 4, c: 6 }, { r: 4, c: 7 },
        { r: 0, c: 1 }, { r: 1, c: 3 }, { r: 3, c: 2 }, { r: 6, c: 2 }, { r: 7, c: 2 }
      ],
      portals: [
        { r: 2, c: 6, pair: 'A' }, { r: 5, c: 1, pair: 'A' },
        { r: 7, c: 5, pair: 'B' }, { r: 0, c: 5, pair: 'B' }
      ],
      fixedMirrors: [],
      solution: [
        { r: 2, c: 0, type: 'mirror', ori: '\\' },
        { r: 2, c: 2, type: 'splitter', ori: '/' },
        { r: 5, c: 5, type: 'mirror', ori: '\\' },
        { r: 6, c: 5, type: 'splitter', ori: '\\' },
        { r: 3, c: 5, type: 'mirror', ori: '\\' }
      ]
    },
    {
      id: 12,
      title: '마스터 프리즘',
      size: 8,
      desc: '최종 광학 마스터 스테이지! 쌍발 레이저, 고정 거울, 이중 포탈, 분광기를 총동원해 6개의 수정을 모두 밝히세요.',
      inventory: { mirror: 4, splitter: 2 },
      emitters: [
        { r: 0, c: 0, dir: 0 },
        { r: 7, c: 7, dir: 2 }
      ],
      targets: [
        { r: 2, c: 2 },
        { r: 3, c: 4 },
        { r: 1, c: 5 },
        { r: 6, c: 2 },
        { r: 5, c: 6 },
        { r: 1, c: 1 }
      ],
      walls: [
        { r: 1, c: 0 }, { r: 2, c: 0 }, { r: 2, c: 4 },
        { r: 4, c: 3 }, { r: 4, c: 5 }, { r: 6, c: 5 },
        { r: 7, c: 0 }, { r: 4, c: 2 }
      ],
      portals: [
        { r: 4, c: 7, pair: 'A' }, { r: 4, c: 0, pair: 'A' },
        { r: 7, c: 2, pair: 'B' }, { r: 1, c: 4, pair: 'B' }
      ],
      fixedMirrors: [{ r: 0, c: 7, ori: '\\' }],
      solution: [
        { r: 0, c: 2, type: 'splitter', ori: '\\' },
        { r: 3, c: 2, type: 'mirror', ori: '\\' },
        { r: 3, c: 5, type: 'mirror', ori: '/' },
        { r: 6, c: 0, type: 'mirror', ori: '\\' },
        { r: 7, c: 4, type: 'splitter', ori: '\\' },
        { r: 5, c: 4, type: 'mirror', ori: '/' }
      ]
    }
  ];

  // Pure Ray-Tracing Engine (Deterministic, Infinite-Loop Safe)
  function traceLasers(level, playerPiecesMap) {
    const N = level.size;
    const staticGrid = Array.from({ length: N }, () => Array(N).fill(null));
    const portalPairs = {};

    level.walls.forEach(w => { staticGrid[w.r][w.c] = { type: 'wall' }; });
    level.emitters.forEach((e, idx) => { staticGrid[e.r][e.c] = { type: 'emitter', dir: e.dir, idx }; });
    level.targets.forEach((t, idx) => { staticGrid[t.r][t.c] = { type: 'target', idx }; });
    level.fixedMirrors.forEach(m => { staticGrid[m.r][m.c] = { type: 'fixed_mirror', ori: m.ori }; });
    level.portals.forEach(p => {
      staticGrid[p.r][p.c] = { type: 'portal', pair: p.pair };
      if (!portalPairs[p.pair]) portalPairs[p.pair] = [];
      portalPairs[p.pair].push({ r: p.r, c: p.c });
    });

    const segments = [];
    const impacts = [];
    const litTargets = new Set();
    const visited = new Set(); // "r,c,dir"
    const queue = [];

    // Seed each emitter
    level.emitters.forEach(e => {
      queue.push({ r: e.r, c: e.c, dir: e.dir, fromEdge: false });
    });

    let safety = 0;
    while (queue.length > 0 && safety < 2000) {
      safety++;
      const cur = queue.shift();
      let { r, c, dir } = cur;

      const stepKey = `${r},${c},${dir}`;
      if (visited.has(stepKey)) continue;
      visited.add(stepKey);

      const nr = r + DR[dir];
      const nc = c + DC[dir];

      // Out of bounds -> beam ends cleanly at board edge
      if (nr < 0 || nr >= N || nc < 0 || nc >= N) {
        const er = r + DR[dir] * 0.5;
        const ec = c + DC[dir] * 0.5;
        segments.push({ r1: r, c1: c, r2: er, c2: ec, dir });
        impacts.push({ r: er, c: ec });
        continue;
      }

      const staticCell = staticGrid[nr][nc];
      const playerPiece = playerPiecesMap[`${nr},${nc}`];

      // Wall or Emitter face -> absorb at cell face
      if (staticCell && (staticCell.type === 'wall' || staticCell.type === 'emitter')) {
        const er = r + DR[dir] * 0.5;
        const ec = c + DC[dir] * 0.5;
        segments.push({ r1: r, c1: c, r2: er, c2: ec, dir });
        impacts.push({ r: er, c: ec });
        continue;
      }

      // Beam reaches center of (nr, nc)
      segments.push({ r1: r, c1: c, r2: nr, c2: nc, dir });

      if (staticCell && staticCell.type === 'portal') {
        const mates = portalPairs[staticCell.pair] || [];
        const exit = mates.find(m => m.r !== nr || m.c !== nc);
        if (exit) {
          queue.push({ r: exit.r, c: exit.c, dir });
        }
        continue;
      }

      if (staticCell && staticCell.type === 'target') {
        litTargets.add(`${nr},${nc}`);
        queue.push({ r: nr, c: nc, dir });
        continue;
      }

      if (staticCell && staticCell.type === 'fixed_mirror') {
        const nd = reflectDir(dir, staticCell.ori);
        queue.push({ r: nr, c: nc, dir: nd });
        continue;
      }

      if (playerPiece) {
        if (playerPiece.type === 'mirror') {
          const nd = reflectDir(dir, playerPiece.ori);
          queue.push({ r: nr, c: nc, dir: nd });
        } else if (playerPiece.type === 'splitter') {
          const nd = reflectDir(dir, playerPiece.ori);
          queue.push({ r: nr, c: nc, dir });      // transmit straight
          queue.push({ r: nr, c: nc, dir: nd });  // reflect 90 deg
        }
        continue;
      }

      // Empty cell -> continue straight
      queue.push({ r: nr, c: nc, dir });
    }

    const allLit = level.targets.length > 0 && litTargets.size === level.targets.length;
    return { segments, impacts, litTargets, allLit };
  }

  // Only initialize browser UI if running in DOM
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return { LEVELS, traceLasers, reflectDir };
  }

  const SAVE_KEY = 'ssampong_laser_logic_cleared_v1';

  class SoundFX {
    constructor() { this.ctx = null; }
    init() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) this.ctx = new AudioCtx();
      }
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    }
    tone(freq, dur, type = 'sine', vol = 0.08, delay = 0) {
      this.init();
      if (!this.ctx) return;
      const t = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.exponentialRampToValueAtTime(vol, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    }
    place() { this.tone(520, 0.09, 'triangle', 0.09); this.tone(780, 0.08, 'sine', 0.06, 0.03); }
    rotate() { this.tone(660, 0.07, 'sine', 0.08); }
    remove() { this.tone(360, 0.08, 'triangle', 0.07); }
    hint() { this.tone(880, 0.12, 'sine', 0.07); this.tone(1174, 0.14, 'sine', 0.06, 0.06); }
    error() { this.tone(190, 0.14, 'sawtooth', 0.06); }
    win() {
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
        this.tone(f, 0.22, 'triangle', 0.09, i * 0.07);
      });
    }
  }

  class LaserGame {
    constructor() {
      this.canvas = document.getElementById('optics-canvas');
      this.ctx = this.canvas.getContext('2d');
      this.audio = new SoundFX();

      this.clearedMap = this.loadCleared();
      this.stageIdx = 0;
      // Start at first uncleared stage if any
      const firstUncleared = LEVELS.findIndex(l => !this.clearedMap[l.id]);
      if (firstUncleared !== -1) this.stageIdx = firstUncleared;

      this.selectedTool = 'mirror';
      this.playerPieces = {}; // key "r,c" -> { type, ori }
      this.hintGhost = null;  // { r, c, type, ori }
      this.hoverCell = null;
      this.traceResult = null;
      this.stageSolved = false;
      this.animTime = 0;

      this.bindEvents();
      this.resizeCanvas();
      this.loadStage(this.stageIdx);
      this.loop(0);
    }

    loadCleared() {
      try {
        return JSON.parse(localStorage.getItem(SAVE_KEY) || '{}');
      } catch {
        return {};
      }
    }

    saveCleared() {
      try {
        localStorage.setItem(SAVE_KEY, JSON.stringify(this.clearedMap));
      } catch { /* ignore */ }
    }

    resizeCanvas() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = this.canvas.getBoundingClientRect();
      const size = Math.max(300, Math.floor(rect.width));
      this.canvas.width = size * dpr;
      this.canvas.height = size * dpr;
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.boardPx = size;
    }

    bindEvents() {
      window.addEventListener('resize', () => this.resizeCanvas());

      this.canvas.addEventListener('contextmenu', e => e.preventDefault());
      this.canvas.addEventListener('mousemove', e => {
        this.hoverCell = this.getCellFromEvent(e);
      });
      this.canvas.addEventListener('mouseleave', () => {
        this.hoverCell = null;
      });
      this.canvas.addEventListener('mousedown', e => {
        e.preventDefault();
        const cell = this.getCellFromEvent(e);
        if (!cell) return;
        if (e.button === 2) {
          this.handleCellRemove(cell.r, cell.c);
        } else if (e.button === 0) {
          this.handleCellPrimary(cell.r, cell.c);
        }
      });

      // Touch support
      this.canvas.addEventListener('touchstart', e => {
        if (e.touches.length !== 1) return;
        e.preventDefault();
        const cell = this.getCellFromEvent(e.touches[0]);
        if (cell) this.handleCellPrimary(cell.r, cell.c);
      }, { passive: false });

      document.querySelectorAll('.tool-btn').forEach(btn => {
        btn.addEventListener('click', () => this.setTool(btn.dataset.tool));
      });

      document.getElementById('btn-prev').addEventListener('click', () => {
        this.loadStage((this.stageIdx - 1 + LEVELS.length) % LEVELS.length);
      });
      document.getElementById('btn-next').addEventListener('click', () => {
        this.loadStage((this.stageIdx + 1) % LEVELS.length);
      });
      document.getElementById('btn-clear').addEventListener('click', () => {
        this.playerPieces = {};
        this.hintGhost = null;
        this.stageSolved = false;
        document.getElementById('win-overlay').classList.add('hidden');
        this.audio.remove();
        this.recalculate();
      });
      document.getElementById('btn-hint').addEventListener('click', () => this.showHint());

      document.getElementById('btn-win-replay').addEventListener('click', () => {
        document.getElementById('win-overlay').classList.add('hidden');
      });
      document.getElementById('btn-win-next').addEventListener('click', () => {
        document.getElementById('win-overlay').classList.add('hidden');
        this.loadStage((this.stageIdx + 1) % LEVELS.length);
      });

      document.getElementById('btn-stage-modal').addEventListener('click', () => this.openStageModal());
      document.getElementById('btn-close-modal').addEventListener('click', () => this.closeStageModal());
      document.getElementById('stage-modal').addEventListener('click', e => {
        if (e.target.id === 'stage-modal') this.closeStageModal();
      });

      window.addEventListener('keydown', e => {
        if (e.key === '1') this.setTool('mirror');
        else if (e.key === '2') this.setTool('splitter');
        else if (e.key === '3') this.setTool('erase');
        else if (e.key === 'h' || e.key === 'H') this.showHint();
        else if (e.key === 'r' || e.key === 'R') {
          this.playerPieces = {};
          this.hintGhost = null;
          this.stageSolved = false;
          document.getElementById('win-overlay').classList.add('hidden');
          this.recalculate();
        }
      });
    }

    getCellFromEvent(e) {
      const rect = this.canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const lvl = LEVELS[this.stageIdx];
      const cellPx = rect.width / lvl.size;
      const c = Math.floor(x / cellPx);
      const r = Math.floor(y / cellPx);
      if (r < 0 || r >= lvl.size || c < 0 || c >= lvl.size) return null;
      return { r, c };
    }

    isCellStatic(r, c) {
      const lvl = LEVELS[this.stageIdx];
      return (
        lvl.walls.some(x => x.r === r && x.c === c) ||
        lvl.emitters.some(x => x.r === r && x.c === c) ||
        lvl.targets.some(x => x.r === r && x.c === c) ||
        lvl.portals.some(x => x.r === r && x.c === c) ||
        lvl.fixedMirrors.some(x => x.r === r && x.c === c)
      );
    }

    getRemaining(type) {
      const lvl = LEVELS[this.stageIdx];
      const used = Object.values(this.playerPieces).filter(p => p.type === type).length;
      return Math.max(0, (lvl.inventory[type] || 0) - used);
    }

    setTool(tool) {
      this.selectedTool = tool;
      document.querySelectorAll('.tool-btn').forEach(b => {
        b.classList.toggle('active', b.dataset.tool === tool);
      });
    }

    handleCellRemove(r, c) {
      const key = `${r},${c}`;
      if (this.playerPieces[key]) {
        delete this.playerPieces[key];
        this.audio.remove();
        this.recalculate();
      }
    }

    handleCellPrimary(r, c) {
      if (this.isCellStatic(r, c)) {
        this.audio.error();
        return;
      }
      const key = `${r},${c}`;
      const existing = this.playerPieces[key];

      if (this.selectedTool === 'erase') {
        if (existing) {
          delete this.playerPieces[key];
          this.audio.remove();
          this.recalculate();
        }
        return;
      }

      // Click existing piece -> rotate '/' <-> '\'
      if (existing) {
        existing.ori = existing.ori === '/' ? '\\' : '/';
        this.audio.rotate();
        if (this.hintGhost && this.hintGhost.r === r && this.hintGhost.c === c &&
            existing.type === this.hintGhost.type && existing.ori === this.hintGhost.ori) {
          this.hintGhost = null;
        }
        this.recalculate();
        return;
      }

      // Empty cell -> place selected piece
      let toolToPlace = this.selectedTool;
      if (this.getRemaining(toolToPlace) <= 0) {
        // Smart auto-fallback if the other optical piece still has inventory
        const other = toolToPlace === 'mirror' ? 'splitter' : 'mirror';
        if (this.getRemaining(other) > 0) {
          toolToPlace = other;
          this.setTool(other);
        } else {
          this.audio.error();
          return;
        }
      }

      // If placing on hinted cell, snap nicely to '/' (or hint orientation if matching type!)
      let ori = '/';
      if (this.hintGhost && this.hintGhost.r === r && this.hintGhost.c === c && this.hintGhost.type === toolToPlace) {
        ori = this.hintGhost.ori;
        this.hintGhost = null;
      }

      this.playerPieces[key] = { type: toolToPlace, ori };
      this.audio.place();
      this.recalculate();
    }

    showHint() {
      const lvl = LEVELS[this.stageIdx];
      // Find first solution piece not yet placed accurately
      for (const s of lvl.solution) {
        const cur = this.playerPieces[`${s.r},${s.c}`];
        if (!cur || cur.type !== s.type || cur.ori !== s.ori) {
          this.hintGhost = { ...s };
          this.setTool(s.type);
          this.audio.hint();
          return;
        }
      }
    }

    loadStage(idx) {
      this.stageIdx = idx;
      const lvl = LEVELS[idx];
      this.playerPieces = {};
      this.hintGhost = null;
      this.stageSolved = false;
      document.getElementById('win-overlay').classList.add('hidden');

      document.getElementById('stage-num').innerText = `STAGE ${lvl.id}`;
      document.getElementById('stage-title').innerText = lvl.title;
      document.getElementById('stage-desc').innerText = lvl.desc;

      if (lvl.inventory.mirror > 0) this.setTool('mirror');
      else if (lvl.inventory.splitter > 0) this.setTool('splitter');

      this.recalculate();
      this.updateClearedCount();
    }

    recalculate() {
      const lvl = LEVELS[this.stageIdx];
      this.traceResult = traceLasers(lvl, this.playerPieces);

      const remM = this.getRemaining('mirror');
      const remS = this.getRemaining('splitter');
      document.getElementById('count-mirror').innerText = remM;
      document.getElementById('count-splitter').innerText = remS;
      document.getElementById('tool-mirror').classList.toggle('empty', remM === 0);
      document.getElementById('tool-splitter').classList.toggle('empty', remS === 0);

      document.getElementById('target-progress').innerText =
        `${this.traceResult.litTargets.size} / ${lvl.targets.length}`;

      if (this.traceResult.allLit && !this.stageSolved) {
        this.stageSolved = true;
        this.hintGhost = null;
        this.clearedMap[lvl.id] = true;
        this.saveCleared();
        this.updateClearedCount();
        this.audio.win();

        document.getElementById('win-title').innerText =
          lvl.id === LEVELS.length ? '🏆 전체 스테이지 마스터!' : `STAGE ${lvl.id} 클리어!`;
        document.getElementById('win-sub').innerText =
          lvl.id === LEVELS.length
            ? '12개의 광학 논리 퍼즐을 모두 정복하셨습니다!'
            : `"${lvl.title}" — 모든 크리스탈 타겟이 연결되었습니다.`;
        document.getElementById('btn-win-next').innerText =
          lvl.id === LEVELS.length ? 'STAGE 1부터 다시 ▶' : '다음 스테이지 ▶';

        setTimeout(() => {
          if (this.stageSolved) {
            document.getElementById('win-overlay').classList.remove('hidden');
            if (typeof confetti === 'function') {
              confetti({ particleCount: 90, spread: 70, origin: { y: 0.55 } });
            }
          }
        }, 320);
      }
    }

    updateClearedCount() {
      const cnt = LEVELS.filter(l => this.clearedMap[l.id]).length;
      document.getElementById('total-cleared').innerText = `${cnt} / ${LEVELS.length}`;
    }

    openStageModal() {
      const grid = document.getElementById('stage-grid');
      grid.innerHTML = '';
      LEVELS.forEach((lvl, i) => {
        const isClr = !!this.clearedMap[lvl.id];
        const card = document.createElement('button');
        card.className = 'stage-card' + (isClr ? ' cleared' : '') + (i === this.stageIdx ? ' active' : '');
        card.innerHTML = `
          <div class="stage-card-top">
            <span>STAGE ${lvl.id}</span>
            <span>${isClr ? '✅ 클리어' : `${lvl.size}×${lvl.size}`}</span>
          </div>
          <div class="stage-card-name">${lvl.title}</div>
          <div class="stage-card-meta">타겟 ${lvl.targets.length} · 거울 ${lvl.inventory.mirror}${lvl.inventory.splitter ? ` · 분광 ${lvl.inventory.splitter}` : ''}</div>
        `;
        card.addEventListener('click', () => {
          this.closeStageModal();
          this.loadStage(i);
        });
        grid.appendChild(card);
      });
      document.getElementById('stage-modal').classList.remove('hidden');
    }

    closeStageModal() {
      document.getElementById('stage-modal').classList.add('hidden');
    }

    loop(ts) {
      this.animTime = ts * 0.001;
      this.render();
      requestAnimationFrame(t => this.loop(t));
    }

    render() {
      const ctx = this.ctx;
      const lvl = LEVELS[this.stageIdx];
      const N = lvl.size;
      const S = this.boardPx || 540;
      const cell = S / N;
      const t = this.animTime;

      // Deep dark studio background
      ctx.fillStyle = '#090f1d';
      ctx.fillRect(0, 0, S, S);

      // Subtle grid tiles
      for (let r = 0; r < N; r++) {
        for (let c = 0; c < N; c++) {
          const x = c * cell;
          const y = r * cell;
          ctx.fillStyle = (r + c) % 2 === 0 ? 'rgba(15, 23, 42, 0.72)' : 'rgba(12, 19, 36, 0.72)';
          ctx.fillRect(x + 1, y + 1, cell - 2, cell - 2);

          // Tiny center dot
          ctx.fillStyle = 'rgba(148, 163, 184, 0.14)';
          ctx.beginPath();
          ctx.arc(x + cell / 2, y + cell / 2, 1.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Hover highlight
      if (this.hoverCell && !this.isCellStatic(this.hoverCell.r, this.hoverCell.c)) {
        const { r, c } = this.hoverCell;
        ctx.fillStyle = this.selectedTool === 'erase'
          ? 'rgba(251, 113, 133, 0.13)'
          : 'rgba(56, 189, 248, 0.11)';
        ctx.fillRect(c * cell + 2, r * cell + 2, cell - 4, cell - 4);
        ctx.strokeStyle = this.selectedTool === 'erase'
          ? 'rgba(251, 113, 133, 0.5)'
          : 'rgba(56, 189, 248, 0.45)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(c * cell + 2.5, r * cell + 2.5, cell - 5, cell - 5);
      }

      // Hint Ghost
      if (this.hintGhost) {
        const h = this.hintGhost;
        const cx = (h.c + 0.5) * cell;
        const cy = (h.r + 0.5) * cell;
        const pulse = 0.55 + 0.45 * Math.sin(t * 6);
        ctx.save();
        ctx.fillStyle = `rgba(251, 191, 36, ${0.12 * pulse})`;
        ctx.strokeStyle = `rgba(251, 191, 36, ${0.85 * pulse})`;
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 4]);
        ctx.strokeRect(h.c * cell + 5, h.r * cell + 5, cell - 10, cell - 10);
        ctx.setLineDash([]);
        this.drawOpticBlade(ctx, cx, cy, cell * 0.34, h.ori, h.type, true);
        ctx.restore();
      }

      // Walls
      lvl.walls.forEach(w => {
        const x = w.c * cell + 4;
        const y = w.r * cell + 4;
        const sz = cell - 8;
        const grad = ctx.createLinearGradient(x, y, x + sz, y + sz);
        grad.addColorStop(0, '#334155');
        grad.addColorStop(1, '#1e293b');
        ctx.fillStyle = grad;
        this.roundRect(ctx, x, y, sz, sz, 7);
        ctx.fill();
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Subtle diagonal metallic hatch
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.45)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x + 7, y + sz - 7);
        ctx.lineTo(x + sz - 7, y + 7);
        ctx.stroke();
      });

      // Portals
      lvl.portals.forEach(p => {
        const cx = (p.c + 0.5) * cell;
        const cy = (p.r + 0.5) * cell;
        const col = p.pair === 'A' ? '#a855f7' : '#f59e0b';
        const glow = p.pair === 'A' ? 'rgba(168, 85, 247, 0.45)' : 'rgba(245, 158, 11, 0.45)';
        const rad = cell * 0.33;

        ctx.save();
        ctx.translate(cx, cy);
        ctx.shadowColor = col;
        ctx.shadowBlur = 16;
        ctx.strokeStyle = col;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(0, 0, rad, 0, Math.PI * 2);
        ctx.stroke();

        // Rotating inner vortex arc
        ctx.rotate(t * (p.pair === 'A' ? 2.4 : -2.4));
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, rad * 0.62, 0, Math.PI * 1.25);
        ctx.stroke();

        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(0, 0, rad * 0.42, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Pair label
        ctx.fillStyle = '#ffffff';
        ctx.font = `800 ${Math.max(10, Math.floor(cell * 0.2))}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(p.pair, cx, cy);
      });

      // LASER BEAMS (3-layer neon glow + animated photon pulses!)
      if (this.traceResult) {
        const segs = this.traceResult.segments;
        ctx.save();
        ctx.lineCap = 'round';

        // Outer halo
        ctx.strokeStyle = this.stageSolved ? 'rgba(52, 211, 153, 0.32)' : 'rgba(56, 189, 248, 0.3)';
        ctx.lineWidth = Math.max(9, cell * 0.16);
        ctx.beginPath();
        segs.forEach(s => {
          ctx.moveTo((s.c1 + 0.5) * cell, (s.r1 + 0.5) * cell);
          ctx.lineTo((s.c2 + 0.5) * cell, (s.r2 + 0.5) * cell);
        });
        ctx.stroke();

        // Mid beam
        ctx.strokeStyle = this.stageSolved ? '#34d399' : '#22d3ee';
        ctx.lineWidth = Math.max(3.5, cell * 0.065);
        ctx.shadowColor = this.stageSolved ? '#34d399' : '#38bdf8';
        ctx.shadowBlur = 12;
        ctx.beginPath();
        segs.forEach(s => {
          ctx.moveTo((s.c1 + 0.5) * cell, (s.r1 + 0.5) * cell);
          ctx.lineTo((s.c2 + 0.5) * cell, (s.r2 + 0.5) * cell);
        });
        ctx.stroke();

        // White-hot core
        ctx.shadowBlur = 0;
        ctx.strokeStyle = '#f0f9ff';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        segs.forEach(s => {
          ctx.moveTo((s.c1 + 0.5) * cell, (s.r1 + 0.5) * cell);
          ctx.lineTo((s.c2 + 0.5) * cell, (s.r2 + 0.5) * cell);
        });
        ctx.stroke();

        // Animated light pulses traveling along beams
        const phase = (t * 2.2) % 1;
        ctx.fillStyle = '#ffffff';
        segs.forEach(s => {
          const x = ((s.c1 + (s.c2 - s.c1) * phase) + 0.5) * cell;
          const y = ((s.r1 + (s.r2 - s.r1) * phase) + 0.5) * cell;
          ctx.beginPath();
          ctx.arc(x, y, 2.5, 0, Math.PI * 2);
          ctx.fill();
        });

        // Impact sparks
        this.traceResult.impacts.forEach(imp => {
          const ix = (imp.c + 0.5) * cell;
          const iy = (imp.r + 0.5) * cell;
          ctx.fillStyle = 'rgba(224, 242, 254, 0.9)';
          ctx.beginPath();
          ctx.arc(ix, iy, 3.2 + Math.sin(t * 14) * 1, 0, Math.PI * 2);
          ctx.fill();
        });

        ctx.restore();
      }

      // Targets (Crystal Diamonds)
      lvl.targets.forEach(tg => {
        const cx = (tg.c + 0.5) * cell;
        const cy = (tg.r + 0.5) * cell;
        const isLit = this.traceResult && this.traceResult.litTargets.has(`${tg.r},${tg.c}`);
        const rad = cell * 0.28;

        ctx.save();
        ctx.translate(cx, cy);
        if (isLit) {
          ctx.shadowColor = '#34d399';
          ctx.shadowBlur = 22;
        }
        ctx.beginPath();
        ctx.moveTo(0, -rad);
        ctx.lineTo(rad, 0);
        ctx.lineTo(0, rad);
        ctx.lineTo(-rad, 0);
        ctx.closePath();

        ctx.fillStyle = isLit ? '#34d399' : 'rgba(30, 41, 59, 0.9)';
        ctx.fill();
        ctx.strokeStyle = isLit ? '#ecfdf5' : '#64748b';
        ctx.lineWidth = isLit ? 2.5 : 2;
        ctx.stroke();

        // Inner crystal facet
        ctx.beginPath();
        ctx.arc(0, 0, rad * 0.32, 0, Math.PI * 2);
        ctx.fillStyle = isLit ? '#ffffff' : 'rgba(148, 163, 184, 0.35)';
        ctx.fill();
        ctx.restore();
      });

      // Emitters (Laser Cannons)
      lvl.emitters.forEach(em => {
        const cx = (em.c + 0.5) * cell;
        const cy = (em.r + 0.5) * cell;
        const angle = em.dir * (Math.PI / 2);

        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(angle);

        // Base housing
        const r = cell * 0.32;
        ctx.fillStyle = '#1e293b';
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2.2;
        this.roundRect(ctx, -r, -r * 0.85, r * 1.75, r * 1.7, 7);
        ctx.fill();
        ctx.stroke();

        // Emitter nozzle
        ctx.fillStyle = '#0ea5e9';
        ctx.fillRect(r * 0.55, -r * 0.32, r * 0.55, r * 0.64);

        // Glowing core
        ctx.shadowColor = '#38bdf8';
        ctx.shadowBlur = 12;
        ctx.fillStyle = '#e0f2fe';
        ctx.beginPath();
        ctx.arc(-r * 0.12, 0, r * 0.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });

      // Fixed Mirrors
      lvl.fixedMirrors.forEach(fm => {
        const cx = (fm.c + 0.5) * cell;
        const cy = (fm.r + 0.5) * cell;
        this.drawOpticBlade(ctx, cx, cy, cell * 0.36, fm.ori, 'fixed_mirror', false);
      });

      // Player Mirrors & Splitters
      Object.entries(this.playerPieces).forEach(([key, piece]) => {
        const [r, c] = key.split(',').map(Number);
        const cx = (c + 0.5) * cell;
        const cy = (r + 0.5) * cell;
        this.drawOpticBlade(ctx, cx, cy, cell * 0.36, piece.ori, piece.type, false);
      });
    }

    drawOpticBlade(ctx, cx, cy, halfLen, ori, type, isGhost) {
      ctx.save();
      ctx.translate(cx, cy);
      const dx = ori === '/' ? halfLen : halfLen;
      const dy = ori === '/' ? -halfLen : halfLen;

      if (type === 'splitter') {
        // Half-silvered cyan prism splitter
        ctx.strokeStyle = isGhost ? 'rgba(251, 191, 36, 0.85)' : '#22d3ee';
        ctx.lineWidth = isGhost ? 4 : 6;
        ctx.lineCap = 'round';
        ctx.shadowColor = '#22d3ee';
        ctx.shadowBlur = isGhost ? 4 : 12;
        ctx.beginPath();
        ctx.moveTo(-dx, -dy);
        ctx.lineTo(dx, dy);
        ctx.stroke();

        // Dashed prism core to distinguish from solid mirror
        ctx.shadowBlur = 0;
        ctx.strokeStyle = '#ecfeff';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(-dx, -dy);
        ctx.lineTo(dx, dy);
        ctx.stroke();
        ctx.setLineDash([]);

        // Center diamond node
        ctx.fillStyle = '#0891b2';
        ctx.strokeStyle = '#cffafe';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        // Solid reflective mirror (amber-silver for player, slate-steel for fixed)
        const isFixed = type === 'fixed_mirror';
        ctx.lineCap = 'round';
        ctx.strokeStyle = isGhost
          ? 'rgba(251, 191, 36, 0.85)'
          : isFixed ? '#94a3b8' : '#fbbf24';
        ctx.lineWidth = isGhost ? 4.5 : 7;
        ctx.shadowColor = isFixed ? '#94a3b8' : '#fbbf24';
        ctx.shadowBlur = isGhost ? 4 : 10;
        ctx.beginPath();
        ctx.moveTo(-dx, -dy);
        ctx.lineTo(dx, dy);
        ctx.stroke();

        // Bright specular mirror surface
        ctx.shadowBlur = 0;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(-dx * 0.9, -dy * 0.9);
        ctx.lineTo(dx * 0.9, dy * 0.9);
        ctx.stroke();

        // Lock rivet for fixed mirrors
        if (isFixed) {
          ctx.fillStyle = '#0f172a';
          ctx.strokeStyle = '#cbd5e1';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    roundRect(ctx, x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    window.laserGame = new LaserGame();
  });

  return { LEVELS, traceLasers, reflectDir };
});
