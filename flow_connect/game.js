(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.FlowConnect = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const STORAGE_KEY = 'ssampong_flow_connect_v1';

  const DR = [0, 1, 0, -1];
  const DC = [1, 0, -1, 0];

  const PALETTE = [
    { name: '코랄',     hex: '#ff4d6d', light: '#ff9eb0', rgb: '255, 77, 109' },
    { name: '시안',     hex: '#06e6f5', light: '#99f6ff', rgb: '6, 230, 245' },
    { name: '에메랄드', hex: '#10e898', light: '#86f7cb', rgb: '16, 232, 152' },
    { name: '앰버',     hex: '#fbbf24', light: '#fde68a', rgb: '251, 191, 36' },
    { name: '바이올렛', hex: '#a855f7', light: '#d8b4fe', rgb: '168, 85, 247' },
    { name: '핑크',     hex: '#f43fb5', light: '#fbcfe8', rgb: '244, 63, 181' },
    { name: '라임',     hex: '#a3e635', light: '#d9f99d', rgb: '163, 230, 53' },
    { name: '스카이',   hex: '#3b82f6', light: '#93c5fd', rgb: '59, 130, 246' },
    { name: '오렌지',   hex: '#fb7d24', light: '#fed7aa', rgb: '251, 125, 36' }
  ];

  const DIFF_META = {
    easy:   { label: '쉬움',   size: 5, minColors: 5, maxColors: 5, color: '#34d399' },
    normal: { label: '보통',   size: 6, minColors: 6, maxColors: 7, color: '#38bdf8' },
    hard:   { label: '어려움', size: 7, minColors: 7, maxColors: 8, color: '#a855f7' },
    master: { label: '마스터', size: 8, minColors: 8, maxColors: 9, color: '#fb7185' }
  };

  const DIFF_ORDER = ['easy', 'normal', 'hard', 'master'];

  // Deterministic PRNG (Mulberry32)
  function mulberry32(seed) {
    let a = (seed >>> 0) || 1;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function manhattan(a, b) {
    return Math.abs(a.r - b.r) + Math.abs(a.c - b.c);
  }

  function diffForSize(size) {
    if (size <= 5) return 'easy';
    if (size === 6) return 'normal';
    if (size === 7) return 'hard';
    return 'master';
  }

  // ==================== BACKBITE HAMILTONIAN + OPTIMAL K-SEGMENT DP ====================
  function buildNeighborTable(size) {
    const total = size * size;
    const nbrs = new Array(total);
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const list = [];
        for (let d = 0; d < 4; d++) {
          const nr = r + DR[d];
          const nc = c + DC[d];
          if (nr >= 0 && nr < size && nc >= 0 && nc < size) {
            list.push(nr * size + nc);
          }
        }
        nbrs[r * size + c] = list;
      }
    }
    return nbrs;
  }

  function initSnakePath(size) {
    const total = size * size;
    const path = new Int32Array(total);
    const pos = new Int32Array(total);
    let idx = 0;
    for (let r = 0; r < size; r++) {
      if (r % 2 === 0) {
        for (let c = 0; c < size; c++) {
          const cell = r * size + c;
          path[idx] = cell;
          pos[cell] = idx++;
        }
      } else {
        for (let c = size - 1; c >= 0; c--) {
          const cell = r * size + c;
          path[idx] = cell;
          pos[cell] = idx++;
        }
      }
    }
    return { path, pos };
  }

  function reverseSlice(path, pos, left, right) {
    while (left < right) {
      const a = path[left];
      const b = path[right];
      path[left] = b;
      path[right] = a;
      pos[b] = left;
      pos[a] = right;
      left++;
      right--;
    }
  }

  function runBackbiteSteps(state, nbrs, steps, rng) {
    const { path, pos } = state;
    const M = path.length;
    for (let s = 0; s < steps; s++) {
      if (rng() < 0.5) {
        // Tail backbite
        const u = path[M - 1];
        const adj = nbrs[u];
        const w = adj[Math.floor(rng() * adj.length)];
        const idx = pos[w];
        if (idx <= M - 3) {
          reverseSlice(path, pos, idx + 1, M - 1);
        }
      } else {
        // Head backbite
        const u = path[0];
        const adj = nbrs[u];
        const w = adj[Math.floor(rng() * adj.length)];
        const idx = pos[w];
        if (idx >= 2) {
          reverseSlice(path, pos, 0, idx - 1);
        }
      }
    }
  }

  function splitHamiltonianOptimal(path, size, K, rng, maxLenOverride) {
    const M = path.length;
    const rows = new Int32Array(M);
    const cols = new Int32Array(M);
    for (let i = 0; i < M; i++) {
      rows[i] = Math.floor(path[i] / size);
      cols[i] = path[i] % size;
    }

    const minLen = 3;
    const targetAvg = M / K;
    const maxLen = maxLenOverride || Math.max(Math.ceil(targetAvg) + 5, 9);

    // Precompute valid segment costs and self-adjacency counts for each [a..b]
    // Store sparse adjacency list of transitions from a -> { b, cost, selfAdj, turns }
    const transitions = new Array(M);
    for (let a = 0; a < M; a++) {
      const list = [];
      const bMax = Math.min(M - 1, a + maxLen - 1);
      let selfAdj = 0;
      let turns = 0;

      for (let b = a + 1; b <= bMax; b++) {
        const rb = rows[b];
        const cb = cols[b];

        // Count orthogonal adjacencies from b to earlier non-consecutive cells in [a..b-2]
        for (let t = a; t <= b - 2; t++) {
          if (Math.abs(rb - rows[t]) + Math.abs(cb - cols[t]) === 1) {
            selfAdj++;
          }
        }
        if (b >= a + 2) {
          const dr1 = rows[b - 1] - rows[b - 2];
          const dr2 = rb - rows[b - 1];
          if (dr1 !== dr2) turns++;
        }

        const len = b - a + 1;
        if (len < minLen) continue;

        const endDist = Math.abs(rb - rows[a]) + Math.abs(cb - cols[a]);
        if (endDist < 2) continue; // Hard rule: endpoints must never be orthogonally adjacent

        const lenDiff = len - targetAvg;
        let segCost =
          selfAdj * 1000 +
          lenDiff * lenDiff * 2.2 +
          (turns === 0 ? 22 : 0) +
          (endDist === len - 1 ? 8 : 0) -
          Math.min(turns, 4) * 2.8 +
          rng() * 1.4;

        list.push({ b, cost: segCost, selfAdj, turns });
      }
      transitions[a] = list;
    }

    const INF = 1e15;
    const dp = Array.from({ length: K + 1 }, () => new Float64Array(M + 1).fill(INF));
    const choice = Array.from({ length: K + 1 }, () => new Int32Array(M + 1).fill(-1));
    dp[0][M] = 0;

    for (let k = 1; k <= K; k++) {
      const maxPos = M - k * minLen;
      for (let pos = maxPos; pos >= 0; pos--) {
        const trans = transitions[pos];
        let best = INF;
        let bestNext = -1;
        for (let i = 0; i < trans.length; i++) {
          const tr = trans[i];
          const nxt = tr.b + 1;
          const rem = dp[k - 1][nxt];
          if (rem >= INF) continue;
          const cand = tr.cost + rem;
          if (cand < best) {
            best = cand;
            bestNext = nxt;
          }
        }
        dp[k][pos] = best;
        choice[k][pos] = bestNext;
      }
    }

    if (dp[K][0] >= INF) return null;

    // Reconstruct segments and score puzzle quality
    const segments = [];
    let cur = 0;
    let totalSelfAdj = 0;
    let totalTurns = 0;
    let straightCount = 0;
    let minSegLen = M;
    let maxSegLen = 0;

    for (let k = K; k >= 1; k--) {
      const nxt = choice[k][cur];
      const b = nxt - 1;
      const len = nxt - cur;
      if (len < minSegLen) minSegLen = len;
      if (len > maxSegLen) maxSegLen = len;

      const seg = [];
      let segTurns = 0;
      let segSelfAdj = 0;
      for (let i = cur; i < nxt; i++) {
        seg.push({ r: rows[i], c: cols[i] });
        if (i >= cur + 2) {
          if ((rows[i] - rows[i - 1]) !== (rows[i - 1] - rows[i - 2])) segTurns++;
          for (let t = cur; t <= i - 2; t++) {
            if (Math.abs(rows[i] - rows[t]) + Math.abs(cols[i] - cols[t]) === 1) {
              segSelfAdj++;
            }
          }
        }
      }
      totalSelfAdj += segSelfAdj;
      totalTurns += segTurns;
      if (segTurns === 0) straightCount++;
      segments.push(seg);
      cur = nxt;
    }

    const score =
      totalSelfAdj * 1000 +
      straightCount * 30 +
      (maxSegLen - minSegLen) * 2.5 -
      totalTurns * 1.4;

    return {
      segments,
      score,
      stats: {
        selfAdjacencies: totalSelfAdj,
        totalTurns,
        straightCount,
        minLen: minSegLen,
        maxLen: maxSegLen
      }
    };
  }

  /**
   * Generates a 100% full-grid-coverage Flow Connect level via Backbite Hamiltonian Path + Optimal K-Split DP.
   * Supports:
   *   generateFlowLevel(size, colorCount, seed)
   *   generateFlowLevel('easy' | 'normal' | 'hard' | 'master', seed?)
   *   generateFlowLevel({ size, colorCount, diff, seed })
   */
  function generateFlowLevel(sizeOrOpts, colorCountOpt, seedOpt) {
    const t0 = typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();

    let size = 5;
    let diff = null;
    let colorCount = null;
    let seed = null;

    if (typeof sizeOrOpts === 'string' && DIFF_META[sizeOrOpts]) {
      diff = sizeOrOpts;
      size = DIFF_META[diff].size;
      seed = typeof colorCountOpt === 'number' ? colorCountOpt : null;
    } else if (typeof sizeOrOpts === 'object' && sizeOrOpts !== null) {
      diff = sizeOrOpts.diff && DIFF_META[sizeOrOpts.diff] ? sizeOrOpts.diff : null;
      size = sizeOrOpts.size || (diff ? DIFF_META[diff].size : 5);
      colorCount = sizeOrOpts.colorCount || null;
      seed = sizeOrOpts.seed != null ? sizeOrOpts.seed : null;
    } else {
      size = typeof sizeOrOpts === 'number' ? sizeOrOpts : 5;
      colorCount = typeof colorCountOpt === 'number' ? colorCountOpt : null;
      seed = seedOpt != null ? seedOpt : null;
    }

    if (!diff) diff = diffForSize(size);
    if (seed == null) {
      seed = ((Date.now() & 0xffffffff) ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;
    }

    const rng = mulberry32(seed);
    const meta = DIFF_META[diff] || DIFF_META.easy;
    if (colorCount == null) {
      if (meta.minColors === meta.maxColors) {
        colorCount = meta.minColors;
      } else {
        colorCount = meta.minColors + Math.floor(rng() * (meta.maxColors - meta.minColors + 1));
      }
    }

    const maxPossibleColors = Math.min(PALETTE.length, Math.floor((size * size) / 3));
    colorCount = Math.max(2, Math.min(colorCount, maxPossibleColors));

    const M = size * size;
    const nbrs = buildNeighborTable(size);
    const state = initSnakePath(size);

    // Initial deep mixing so snake bias completely disappears
    runBackbiteSteps(state, nbrs, 36 * M, rng);

    let bestResult = null;
    const maxCandidates = 24;

    for (let attempt = 0; attempt < maxCandidates; attempt++) {
      if (attempt > 0) {
        runBackbiteSteps(state, nbrs, 12 * M, rng);
      }

      let res = splitHamiltonianOptimal(state.path, size, colorCount, rng, null);
      if (!res) {
        res = splitHamiltonianOptimal(state.path, size, colorCount, rng, M);
      }

      if (res && (!bestResult || res.score < bestResult.score)) {
        bestResult = res;
      }

      // Fast early stop once we have a crisp zero-self-adjacency, all-bending puzzle
      if (bestResult && attempt >= 4 && bestResult.stats.selfAdjacencies === 0 && bestResult.stats.straightCount === 0) {
        break;
      }
    }

    // Extra safety fallback (should almost never trigger)
    if (!bestResult) {
      for (let extra = 0; extra < 40 && !bestResult; extra++) {
        runBackbiteSteps(state, nbrs, 16 * M, rng);
        bestResult = splitHamiltonianOptimal(state.path, size, colorCount, rng, M);
      }
    }

    // Shuffle segment order so color indices are nicely scattered across the board
    const ordered = bestResult.segments.slice();
    for (let i = ordered.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = ordered[i];
      ordered[i] = ordered[j];
      ordered[j] = tmp;
    }

    const pairs = [];
    const solutionPaths = [];
    for (let c = 0; c < ordered.length; c++) {
      const seg = ordered[c];
      pairs.push({
        color: c,
        start: { r: seg[0].r, c: seg[0].c },
        end: { r: seg[seg.length - 1].r, c: seg[seg.length - 1].c }
      });
      solutionPaths.push(seg);
    }

    const t1 = typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
    bestResult.stats.genMs = Math.round((t1 - t0) * 100) / 100;

    return {
      size,
      diff,
      colorCount: pairs.length,
      seed,
      pairs,
      solutionPaths,
      stats: bestResult.stats
    };
  }

  /**
   * Validates a Flow Connect solution (or player's current paths) against a level.
   */
  function validateFlowSolution(level, pathsInput) {
    const size = level.size;
    const totalCells = size * size;
    const pairs = level.pairs;
    const totalPairs = pairs.length;
    const paths = pathsInput || level.solutionPaths;

    if (!paths) {
      return {
        valid: false,
        reason: '경로 데이터가 없습니다.',
        connectedCount: 0,
        totalPairs,
        filledCells: 0,
        totalCells,
        fillPercent: 0
      };
    }

    const visited = new Set();
    let connectedCount = 0;
    let firstError = null;

    for (let i = 0; i < totalPairs; i++) {
      const pair = pairs[i];
      if (manhattan(pair.start, pair.end) < 2) {
        if (!firstError) firstError = `색상 ${i}의 두 점이 인접해 있습니다.`;
      }

      const path = Array.isArray(paths) ? paths[i] : paths[i];
      if (!Array.isArray(path) || path.length === 0) {
        if (!firstError) firstError = `색상 ${i}의 파이프가 비어 있습니다.`;
        continue;
      }

      let pathValid = true;
      for (let k = 0; k < path.length; k++) {
        const cell = path[k];
        if (!cell || cell.r < 0 || cell.r >= size || cell.c < 0 || cell.c >= size) {
          pathValid = false;
          if (!firstError) firstError = `색상 ${i}의 좌표가 보드 범위를 벗어났습니다.`;
          break;
        }
        const key = `${cell.r},${cell.c}`;
        if (visited.has(key)) {
          pathValid = false;
          if (!firstError) firstError = `셀 (${cell.r},${cell.c})이 중복 점유되었습니다.`;
          break;
        }
        visited.add(key);

        if (k > 0) {
          const prev = path[k - 1];
          if (Math.abs(cell.r - prev.r) + Math.abs(cell.c - prev.c) !== 1) {
            pathValid = false;
            if (!firstError) firstError = `색상 ${i}의 경로가 직교 인접하지 않습니다.`;
            break;
          }
        }
      }

      if (pathValid && path.length >= 3) {
        const first = path[0];
        const last = path[path.length - 1];
        const forward =
          first.r === pair.start.r && first.c === pair.start.c &&
          last.r === pair.end.r && last.c === pair.end.c;
        const backward =
          first.r === pair.end.r && first.c === pair.end.c &&
          last.r === pair.start.r && last.c === pair.start.c;

        if (forward || backward) {
          connectedCount++;
        } else if (!firstError) {
          firstError = `색상 ${i}의 양 끝점이 일치하지 않습니다.`;
        }
      } else if (pathValid && path.length < 3) {
        if (!firstError) firstError = `색상 ${i}의 경로 길이가 3 미만입니다.`;
      }
    }

    const filledCells = visited.size;
    const fillPercent = Math.round((filledCells / totalCells) * 100);

    if (!firstError && connectedCount === totalPairs && filledCells !== totalCells) {
      firstError = `전체 칸(${totalCells}) 중 ${filledCells}칸만 채워졌습니다.`;
    }

    const valid = !firstError && connectedCount === totalPairs && filledCells === totalCells;

    return {
      valid,
      reason: valid ? null : firstError || '아직 완료되지 않았습니다.',
      connectedCount,
      totalPairs,
      filledCells,
      totalCells,
      fillPercent
    };
  }

  // ==================== 20 DETERMINISTIC VERIFIED STAGES ====================
  const STAGE_BLUEPRINTS = [
    // EASY 5x5 (5 stages)
    { id: 1,  diff: 'easy',   size: 5, colors: 5, seed: 10501, title: '네온의 시작',       desc: '같은 색 점을 드래그해 파이프로 연결하고, 5×5 보드의 모든 칸을 100% 채워보세요.' },
    { id: 2,  diff: 'easy',   size: 5, colors: 5, seed: 10507, title: '다섯 빛깔 회로',    desc: '파이프는 서로 겹칠 수 없습니다. 빈 칸이 남지 않게 경로를 그려보세요.' },
    { id: 3,  diff: 'easy',   size: 5, colors: 5, seed: 10519, title: '코너의 법칙',       desc: '모서리 칸을 통과해야 하는 색부터 찾으면 전체 흐름이 한눈에 보입니다.' },
    { id: 4,  diff: 'easy',   size: 5, colors: 5, seed: 10531, title: '유연한 우회',       desc: '다른 파이프를 가로질러 드래그하면 자동으로 절단되어 편하게 수정할 수 있습니다.' },
    { id: 5,  diff: 'easy',   size: 5, colors: 5, seed: 10547, title: '완벽한 밀도',       desc: '25개의 모든 칸을 5가지 네온 파이프로 빈틈없이 채워 쉬움 난이도를 정복하세요.' },

    // NORMAL 6x6 (5 stages)
    { id: 6,  diff: 'normal', size: 6, colors: 6, seed: 20603, title: '육각 스펙트럼',     desc: '6×6 보드에 6가지 네온 컬러가 펼쳐집니다. 외곽 통로부터 차근차근 연결해 보세요.' },
    { id: 7,  diff: 'normal', size: 6, colors: 6, seed: 20617, title: '교차 회피',         desc: '중앙을 가로지르는 색이 다른 점의 출구를 막지 않도록 우회 경로를 설계하세요.' },
    { id: 8,  diff: 'normal', size: 6, colors: 6, seed: 20629, title: '네온 나선',         desc: '안쪽으로 감겨 들어가는 흐름을 읽어내면 36칸이 깔끔하게 맞물립니다.' },
    { id: 9,  diff: 'normal', size: 6, colors: 7, seed: 20641, title: '일곱 빛깔 무지개',  desc: '7개의 컬러 페어가 6×6 보드를 채웁니다. 각 색의 연결 영역을 나눠 생각해 보세요.' },
    { id: 10, diff: 'normal', size: 6, colors: 7, seed: 20663, title: '정밀 배선',         desc: '모든 색이 연결되어도 빈 칸이 남으면 클리어가 아닙니다! 100% 채움을 노려보세요.' },

    // HARD 7x7 (5 stages)
    { id: 11, diff: 'hard',   size: 7, colors: 7, seed: 30707, title: '고밀도 매트릭스',   desc: '7×7 보드의 49칸! 긴 파이프가 보드 가장자리를 감싸고 도는 구조를 추리해 보세요.' },
    { id: 12, diff: 'hard',   size: 7, colors: 7, seed: 30721, title: '프리즘 미로',       desc: '고립된 빈 칸이 생기지 않도록 벽면과 모서리의 파이프부터 확정하세요.' },
    { id: 13, diff: 'hard',   size: 7, colors: 7, seed: 30739, title: '병렬 회로',         desc: '여러 파이프가 나란히 흐르는 평행 구간을 찾으면 복잡한 중앙이 풀립니다.' },
    { id: 14, diff: 'hard',   size: 7, colors: 8, seed: 30757, title: '옥타 네온',         desc: '8가지 네온 파이프가 정교하게 얽혀 있습니다. 막히면 💡 힌트를 부담 없이 활용해 보세요.' },
    { id: 15, diff: 'hard',   size: 7, colors: 8, seed: 30781, title: '시그널 웨이브',     desc: '물결처럼 굽이치는 8개의 파이프를 완성해 7×7 회로를 100% 가동하세요.' },

    // MASTER 8x8 (5 stages)
    { id: 16, diff: 'master', size: 8, colors: 8, seed: 40811, title: '마스터 그리드',     desc: '8×8 보드 64칸의 본격 도전! 코너와 막힌 구역부터 논리적으로 좁혀가세요.' },
    { id: 17, diff: 'master', size: 8, colors: 8, seed: 40831, title: '사이버 코어',       desc: '중앙 코어를 둘러싼 8개의 네온 라인이 한 치의 오차 없이 맞물립니다.' },
    { id: 18, diff: 'master', size: 8, colors: 8, seed: 40847, title: '광섬유 터널',       desc: '길게 우회하는 핵심 파이프 하나를 찾아내면 나머지 색들이 연쇄적으로 풀립니다.' },
    { id: 19, diff: 'master', size: 8, colors: 9, seed: 40871, title: '나인 스펙트럼',     desc: '최고 밀도 9컬러 도전! 9가지 네온 파이프로 64칸 전체를 완벽하게 채워보세요.' },
    { id: 20, diff: 'master', size: 8, colors: 9, seed: 40897, title: '궁극의 컬러 파이프', desc: '마스터 최종 관문! 9개의 네온 회로를 100% 완성해 진정한 마스터가 되세요.' }
  ];

  const STAGES = STAGE_BLUEPRINTS.map(bp => {
    const gen = generateFlowLevel(bp.size, bp.colors, bp.seed);
    return {
      id: bp.id,
      diff: bp.diff,
      size: bp.size,
      colorCount: gen.colorCount,
      seed: bp.seed,
      title: bp.title,
      desc: bp.desc,
      pairs: gen.pairs,
      solutionPaths: gen.solutionPaths
    };
  });

  // ==================== WEB AUDIO SYNTHESIZER ====================
  class SoundFX {
    constructor() {
      this.ctx = null;
      this.scale = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0];
    }

    ensure() {
      if (typeof window === 'undefined') return null;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      if (!this.ctx) {
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    playPop(stepIndex) {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime;
      const freq = this.scale[Math.min(stepIndex, this.scale.length - 1)] * 1.15;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq * 0.85, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.22, now + 0.055);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.11, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.08);
    }

    playRetract() {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(210, now + 0.05);

      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.06);
    }

    playCut() {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(160, now + 0.07);

      gain.gain.setValueAtTime(0.065, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.08);
    }

    playConnect() {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime;
      const notes = [523.25, 659.25, 783.99];
      notes.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        const t = now + idx * 0.045;
        osc.frequency.setValueAtTime(f, t);
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.11, t + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.21);
      });
    }

    playClear() {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(360, now);
      osc.frequency.exponentialRampToValueAtTime(170, now + 0.09);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.1);
    }

    playHint() {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime;
      const notes = [587.33, 739.99, 880.0, 1174.66];
      notes.forEach((f, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        const t = now + i * 0.05;
        osc.frequency.setValueAtTime(f, t);
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.09, t + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.23);
      });
    }

    playWin() {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 987.77, 1046.5];
      notes.forEach((f, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        const t = now + i * 0.075;
        osc.frequency.setValueAtTime(f, t);
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.13, t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.44);
      });
    }
  }

  // ==================== INTERACTIVE FLOW CONNECT GAME ====================
  class FlowGame {
    constructor() {
      this.canvas = document.getElementById('flow-canvas');
      this.ctx = this.canvas.getContext('2d');
      this.sfx = new SoundFX();

      this.clearedIds = this.loadProgress();
      this.currentStageIdx = 0;
      this.isRandomMode = false;
      this.randomCount = 0;
      this.activeDiff = 'easy';
      this.level = null;

      // Player state
      this.paths = [];           // Array of cell arrays [{r, c}, ...] indexed by color
      this.undoStack = [];
      this.moveCount = 0;
      this.stageSolved = false;

      // Drag state
      this.dragging = false;
      this.dragColor = -1;
      this.dragPointerId = null;
      this.dragStartWasEndpoint = false;
      this.dragMoved = false;
      this.dragStartSnapshot = null;

      // Visual FX
      this.pulses = [];          // { r, c, colorHex, startTime, maxR }
      this.hintFlash = null;     // { color, path, startTime }
      this.highlightColor = -1;
      this.highlightUntil = 0;

      // DOM elements
      this.elStageDiffBadge = document.getElementById('stage-diff-badge');
      this.elStageNum = document.getElementById('stage-num');
      this.elStageTitle = document.getElementById('stage-title');
      this.elStageDesc = document.getElementById('stage-desc');
      this.elConnectProgress = document.getElementById('connect-progress');
      this.elFillProgress = document.getElementById('fill-progress');
      this.elTotalCleared = document.getElementById('total-cleared');
      this.elColorStrip = document.getElementById('color-strip');

      this.elWinOverlay = document.getElementById('win-overlay');
      this.elWinTitle = document.getElementById('win-title');
      this.elWinSub = document.getElementById('win-sub');
      this.elWinStats = document.getElementById('win-stats');
      this.elWinNext = document.getElementById('btn-win-next');

      this.elModal = document.getElementById('stage-modal');
      this.elModalBody = document.getElementById('stage-modal-body');
      this.elBtnUndo = document.getElementById('btn-undo');

      this.bindEvents();
      this.resizeCanvas();
      this.loadStage(0);
      this.startRenderLoop();
    }

    loadProgress() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return new Set();
        const data = JSON.parse(raw);
        if (Array.isArray(data)) return new Set(data);
        if (data && Array.isArray(data.cleared)) return new Set(data.cleared);
      } catch (e) {
        // Ignore storage errors
      }
      return new Set();
    }

    saveProgress() {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({
          cleared: Array.from(this.clearedIds).sort((a, b) => a - b)
        }));
      } catch (e) {
        // Ignore storage errors
      }
    }

    bindEvents() {
      window.addEventListener('resize', () => this.resizeCanvas());

      // Pointer drag events on Canvas
      this.canvas.addEventListener('pointerdown', (e) => this.onPointerDown(e));
      this.canvas.addEventListener('pointermove', (e) => this.onPointerMove(e));
      this.canvas.addEventListener('pointerup', (e) => this.onPointerUp(e));
      this.canvas.addEventListener('pointercancel', (e) => this.onPointerUp(e));
      this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

      // Navigation buttons
      document.getElementById('btn-prev').addEventListener('click', () => {
        if (this.isRandomMode) {
          this.loadStage(this.currentStageIdx);
        } else {
          const prev = (this.currentStageIdx - 1 + STAGES.length) % STAGES.length;
          this.loadStage(prev);
        }
      });

      document.getElementById('btn-next').addEventListener('click', () => {
        if (this.isRandomMode) {
          this.startRandomLevel(this.activeDiff);
        } else {
          const next = (this.currentStageIdx + 1) % STAGES.length;
          this.loadStage(next);
        }
      });

      // Difficulty buttons
      document.querySelectorAll('.diff-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          const diff = btn.dataset.diff;
          this.activeDiff = diff;
          const firstIdx = STAGES.findIndex(s => s.diff === diff);
          if (firstIdx !== -1) {
            // Jump to first uncleared stage in this difficulty, or first stage
            const unclearedIdx = STAGES.findIndex(s => s.diff === diff && !this.clearedIds.has(s.id));
            this.loadStage(unclearedIdx !== -1 ? unclearedIdx : firstIdx);
          }
        });
      });

      // Random Challenge
      document.getElementById('btn-random').addEventListener('click', () => {
        this.startRandomLevel(this.activeDiff);
      });

      // Quick Actions
      this.elBtnUndo.addEventListener('click', () => this.undo());
      document.getElementById('btn-hint').addEventListener('click', () => this.applyHint());
      document.getElementById('btn-clear').addEventListener('click', () => this.resetBoard());

      // Win overlay buttons
      document.getElementById('btn-win-replay').addEventListener('click', () => {
        this.elWinOverlay.classList.add('hidden');
      });
      this.elWinNext.addEventListener('click', () => {
        this.elWinOverlay.classList.add('hidden');
        if (this.isRandomMode) {
          this.startRandomLevel(this.activeDiff);
        } else {
          const next = (this.currentStageIdx + 1) % STAGES.length;
          this.loadStage(next);
        }
      });

      // Stage Select Modal
      document.getElementById('btn-stage-modal').addEventListener('click', () => this.openStageModal());
      document.getElementById('btn-close-modal').addEventListener('click', () => this.closeStageModal());
      this.elModal.addEventListener('click', (e) => {
        if (e.target === this.elModal) this.closeStageModal();
      });

      // Keyboard Shortcuts
      window.addEventListener('keydown', (e) => {
        if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
        const key = e.key.toLowerCase();
        if (key === 'escape') {
          this.closeStageModal();
          return;
        }
        if (!this.elModal.classList.contains('hidden')) return;

        if (key === 'h') {
          e.preventDefault();
          this.applyHint();
        } else if (key === 'r') {
          e.preventDefault();
          this.resetBoard();
        } else if (key === 'z') {
          e.preventDefault();
          this.undo();
        } else if (key === 'n') {
          e.preventDefault();
          this.startRandomLevel(this.activeDiff);
        } else if (e.key === 'ArrowLeft') {
          const prev = (this.currentStageIdx - 1 + STAGES.length) % STAGES.length;
          this.loadStage(prev);
        } else if (e.key === 'ArrowRight') {
          if (this.isRandomMode) {
            this.startRandomLevel(this.activeDiff);
          } else {
            const next = (this.currentStageIdx + 1) % STAGES.length;
            this.loadStage(next);
          }
        }
      });
    }

    resizeCanvas() {
      const rect = this.canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cssSize = Math.max(240, Math.floor(rect.width));
      this.canvas.width = Math.floor(cssSize * dpr);
      this.canvas.height = Math.floor(cssSize * dpr);
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.boardPx = cssSize;
    }

    loadStage(idx) {
      this.currentStageIdx = idx;
      this.isRandomMode = false;
      const stage = STAGES[idx];
      this.activeDiff = stage.diff;
      this.initLevel(stage);
    }

    startRandomLevel(diff) {
      this.isRandomMode = true;
      this.randomCount++;
      this.activeDiff = diff || 'easy';
      const meta = DIFF_META[this.activeDiff];
      const gen = generateFlowLevel(this.activeDiff);
      gen.id = null;
      gen.title = `랜덤 #${this.randomCount} (${gen.colorCount}색)`;
      gen.desc = `${meta.label} ${gen.size}×${gen.size} 무한 랜덤 퍼즐! ${gen.colorCount}개의 파이프를 연결하고 100% 채우세요.`;
      this.initLevel(gen);
    }

    initLevel(level) {
      this.level = level;
      this.paths = Array.from({ length: level.pairs.length }, () => []);
      this.undoStack = [];
      this.moveCount = 0;
      this.stageSolved = false;
      this.dragging = false;
      this.dragColor = -1;
      this.pulses = [];
      this.hintFlash = null;
      this.highlightColor = -1;

      this.elWinOverlay.classList.add('hidden');
      this.buildColorStrip();
      this.updateHUD();
    }

    clonePaths() {
      return this.paths.map(p => p.map(cell => ({ r: cell.r, c: cell.c })));
    }

    pathsEqual(a, b) {
      if (a.length !== b.length) return false;
      for (let i = 0; i < a.length; i++) {
        if (a[i].length !== b[i].length) return false;
        for (let j = 0; j < a[i].length; j++) {
          if (a[i][j].r !== b[i][j].r || a[i][j].c !== b[i][j].c) return false;
        }
      }
      return true;
    }

    pushUndo(snapshot) {
      this.undoStack.push(snapshot);
      if (this.undoStack.length > 40) this.undoStack.shift();
      this.elBtnUndo.disabled = this.undoStack.length === 0;
    }

    undo() {
      if (this.undoStack.length === 0) return;
      this.paths = this.undoStack.pop();
      this.stageSolved = false;
      this.elWinOverlay.classList.add('hidden');
      this.sfx.playRetract();
      this.updateHUD();
    }

    resetBoard() {
      const hasAny = this.paths.some(p => p.length > 0);
      if (!hasAny) return;
      this.pushUndo(this.clonePaths());
      this.paths = Array.from({ length: this.level.pairs.length }, () => []);
      this.stageSolved = false;
      this.hintFlash = null;
      this.elWinOverlay.classList.add('hidden');
      this.sfx.playClear();
      this.updateHUD();
    }

    // ==================== BOARD QUERIES ====================
    getEndpointColorAt(r, c) {
      const pairs = this.level.pairs;
      for (let i = 0; i < pairs.length; i++) {
        const p = pairs[i];
        if ((p.start.r === r && p.start.c === c) || (p.end.r === r && p.end.c === c)) {
          return i;
        }
      }
      return -1;
    }

    getOtherEndpoint(color, r, c) {
      const pair = this.level.pairs[color];
      if (pair.start.r === r && pair.start.c === c) return pair.end;
      return pair.start;
    }

    isColorConnected(color) {
      const path = this.paths[color];
      if (!path || path.length < 2) return false;
      const pair = this.level.pairs[color];
      const first = path[0];
      const last = path[path.length - 1];
      return (
        (first.r === pair.start.r && first.c === pair.start.c && last.r === pair.end.r && last.c === pair.end.c) ||
        (first.r === pair.end.r && first.c === pair.end.c && last.r === pair.start.r && last.c === pair.start.c)
      );
    }

    findPipeAt(r, c) {
      for (let cid = 0; cid < this.paths.length; cid++) {
        const path = this.paths[cid];
        for (let idx = 0; idx < path.length; idx++) {
          if (path[idx].r === r && path[idx].c === c) {
            return { color: cid, index: idx };
          }
        }
      }
      return null;
    }

    getCellFromPointer(e) {
      const rect = this.canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const size = this.level.size;
      const pad = this.getBoardPadding();
      const gridPx = rect.width - pad * 2;
      const cellPx = gridPx / size;
      const c = Math.floor((x - pad) / cellPx);
      const r = Math.floor((y - pad) / cellPx);
      if (r < 0 || r >= size || c < 0 || c >= size) return null;
      return { r, c };
    }

    getBoardPadding() {
      return 8;
    }

    // ==================== SMOOTH POINTER DRAG CONTROLS ====================
    onPointerDown(e) {
      if (e.button === 2) return;
      if (this.stageSolved) return;

      const cell = this.getCellFromPointer(e);
      if (!cell) return;

      const epColor = this.getEndpointColorAt(cell.r, cell.c);
      const existing = this.findPipeAt(cell.r, cell.c);

      if (epColor !== -1) {
        this.dragStartSnapshot = this.clonePaths();
        this.dragging = true;
        this.dragColor = epColor;
        this.dragPointerId = e.pointerId;
        this.dragStartWasEndpoint = true;
        this.dragMoved = false;

        // Start a fresh pipe from this endpoint
        this.paths[epColor] = [{ r: cell.r, c: cell.c }];
        this.sfx.playPop(0);
        this.spawnPulse(cell.r, cell.c, PALETTE[epColor % PALETTE.length].hex, 0.55);
      } else if (existing) {
        this.dragStartSnapshot = this.clonePaths();
        this.dragging = true;
        this.dragColor = existing.color;
        this.dragPointerId = e.pointerId;
        this.dragStartWasEndpoint = false;
        this.dragMoved = false;

        // Resume dragging from this point along the existing pipe
        this.paths[existing.color] = this.paths[existing.color].slice(0, existing.index + 1);
        this.sfx.playPop(existing.index);
      } else {
        return;
      }

      try {
        this.canvas.setPointerCapture(e.pointerId);
      } catch (err) {
        // Ignore capture errors
      }
      this.updateHUD();
    }

    onPointerMove(e) {
      if (!this.dragging || this.dragPointerId !== e.pointerId) return;
      const cell = this.getCellFromPointer(e);
      if (!cell) return;

      const path = this.paths[this.dragColor];
      if (!path || path.length === 0) return;

      const head = path[path.length - 1];
      if (head.r === cell.r && head.c === cell.c) return;

      // Fast-drag interpolation: step one orthogonal cell at a time up to target cell
      let guard = 0;
      const maxSteps = this.level.size * 2;
      while (guard++ < maxSteps) {
        const curHead = path[path.length - 1];
        if (curHead.r === cell.r && curHead.c === cell.c) break;

        // If target cell is already in our own path, immediately retract to it!
        const selfIdx = path.findIndex(p => p.r === cell.r && p.c === cell.c);
        if (selfIdx !== -1) {
          this.paths[this.dragColor] = path.slice(0, selfIdx + 1);
          this.dragMoved = true;
          this.sfx.playRetract();
          break;
        }

        // If pipe is already connected to its target endpoint, stop extending
        if (this.isColorConnected(this.dragColor)) break;

        const dr = cell.r - curHead.r;
        const dc = cell.c - curHead.c;
        const dist = Math.abs(dr) + Math.abs(dc);

        let nextStep = null;
        if (dist === 1) {
          nextStep = { r: cell.r, c: cell.c };
        } else {
          // Try stepping along the dominant axis first, then fallback to secondary axis
          const candidates = [];
          if (Math.abs(dr) >= Math.abs(dc)) {
            if (dr !== 0) candidates.push({ r: curHead.r + Math.sign(dr), c: curHead.c });
            if (dc !== 0) candidates.push({ r: curHead.r, c: curHead.c + Math.sign(dc) });
          } else {
            if (dc !== 0) candidates.push({ r: curHead.r, c: curHead.c + Math.sign(dc) });
            if (dr !== 0) candidates.push({ r: curHead.r + Math.sign(dr), c: curHead.c });
          }

          for (const cand of candidates) {
            const epC = this.getEndpointColorAt(cand.r, cand.c);
            if (epC === -1 || epC === this.dragColor) {
              nextStep = cand;
              break;
            }
          }
        }

        if (!nextStep) break;
        const moved = this.stepPipeTo(nextStep.r, nextStep.c);
        if (!moved) break;
      }

      this.updateHUD();
    }

    stepPipeTo(nr, nc) {
      const cid = this.dragColor;
      const path = this.paths[cid];

      // Check self-retract
      const selfIdx = path.findIndex(p => p.r === nr && p.c === nc);
      if (selfIdx !== -1) {
        if (selfIdx === path.length - 1) return false;
        this.paths[cid] = path.slice(0, selfIdx + 1);
        this.dragMoved = true;
        this.sfx.playRetract();
        return true;
      }

      // Cannot extend further if already connected to the other endpoint
      if (this.isColorConnected(cid)) return false;

      // Cannot enter another color's endpoint dot
      const epColor = this.getEndpointColorAt(nr, nc);
      if (epColor !== -1 && epColor !== cid) {
        return false;
      }

      // If another color's pipe occupies (nr, nc), cleanly truncate/cut it at the intersection!
      let didCut = false;
      for (let other = 0; other < this.paths.length; other++) {
        if (other === cid) continue;
        const otherPath = this.paths[other];
        const hitIdx = otherPath.findIndex(p => p.r === nr && p.c === nc);
        if (hitIdx !== -1) {
          const cutPath = otherPath.slice(0, hitIdx);
          this.paths[other] = cutPath.length >= 2 ? cutPath : [];
          didCut = true;
        }
      }

      path.push({ r: nr, c: nc });
      this.dragMoved = true;

      if (this.isColorConnected(cid)) {
        this.sfx.playConnect();
        this.spawnPulse(nr, nc, PALETTE[cid % PALETTE.length].hex, 0.85);
      } else if (didCut) {
        this.sfx.playCut();
      } else {
        this.sfx.playPop(path.length - 1);
      }

      return true;
    }

    onPointerUp(e) {
      if (!this.dragging || this.dragPointerId !== e.pointerId) return;
      this.dragging = false;
      const cid = this.dragColor;
      this.dragColor = -1;
      this.dragPointerId = null;

      try {
        this.canvas.releasePointerCapture(e.pointerId);
      } catch (err) {
        // Ignore
      }

      // Clicking an endpoint without dragging clears that color's pipe cleanly
      if (this.dragStartWasEndpoint && !this.dragMoved) {
        const hadPipe = this.dragStartSnapshot && this.dragStartSnapshot[cid] && this.dragStartSnapshot[cid].length > 0;
        this.paths[cid] = [];
        if (hadPipe) {
          this.sfx.playClear();
        }
      } else if (this.paths[cid] && this.paths[cid].length === 1) {
        // Never leave an orphaned 1-cell stub on an endpoint
        this.paths[cid] = [];
      }

      if (this.dragStartSnapshot && !this.pathsEqual(this.dragStartSnapshot, this.paths)) {
        this.pushUndo(this.dragStartSnapshot);
        this.moveCount++;
      }
      this.dragStartSnapshot = null;

      this.updateHUD();
      this.checkWin();
    }

    // ==================== SMART PENALTY-FREE HINT ====================
    doesPathMatchSolution(cid) {
      const cur = this.paths[cid];
      const sol = this.level.solutionPaths[cid];
      if (!cur || !sol || cur.length !== sol.length) return false;
      let matchFwd = true;
      let matchBwd = true;
      const n = sol.length;
      for (let i = 0; i < n; i++) {
        if (cur[i].r !== sol[i].r || cur[i].c !== sol[i].c) matchFwd = false;
        if (cur[i].r !== sol[n - 1 - i].r || cur[i].c !== sol[n - 1 - i].c) matchBwd = false;
      }
      return matchFwd || matchBwd;
    }

    applyHint() {
      if (this.stageSolved || !this.level || !this.level.solutionPaths) return;

      const total = this.level.pairs.length;
      let targetColor = -1;

      // Priority 1: pick an unconnected color
      for (let i = 0; i < total; i++) {
        if (!this.isColorConnected(i)) {
          targetColor = i;
          break;
        }
      }

      // Priority 2: if all connected (but < 100% filled), pick a misrouted color
      if (targetColor === -1) {
        for (let i = 0; i < total; i++) {
          if (!this.doesPathMatchSolution(i)) {
            targetColor = i;
            break;
          }
        }
      }

      if (targetColor === -1) {
        this.checkWin();
        return;
      }

      this.pushUndo(this.clonePaths());

      const solPath = this.level.solutionPaths[targetColor];
      const solKeys = new Set(solPath.map(p => `${p.r},${p.c}`));

      // Cleanly truncate or remove any other player pipes colliding with the hinted solution cells
      for (let other = 0; other < total; other++) {
        if (other === targetColor) continue;
        const p = this.paths[other];
        if (!p || p.length === 0) continue;
        const firstHit = p.findIndex(cell => solKeys.has(`${cell.r},${cell.c}`));
        if (firstHit !== -1) {
          const trimmed = p.slice(0, firstHit);
          this.paths[other] = trimmed.length >= 2 ? trimmed : [];
        }
      }

      this.paths[targetColor] = solPath.map(cell => ({ r: cell.r, c: cell.c }));
      this.hintFlash = {
        color: targetColor,
        path: solPath,
        startTime: performance.now()
      };

      const hex = PALETTE[targetColor % PALETTE.length].hex;
      this.spawnPulse(solPath[0].r, solPath[0].c, hex, 0.9);
      this.spawnPulse(solPath[solPath.length - 1].r, solPath[solPath.length - 1].c, hex, 0.9);
      this.sfx.playHint();

      this.updateHUD();
      this.checkWin();
    }

    // ==================== PROGRESS & WIN CHECK ====================
    computeProgress() {
      const totalPairs = this.level.pairs.length;
      const totalCells = this.level.size * this.level.size;
      let connectedCount = 0;
      const occupied = new Set();

      for (let i = 0; i < totalPairs; i++) {
        if (this.isColorConnected(i)) connectedCount++;
        const path = this.paths[i];
        if (path && path.length >= 2) {
          for (let k = 0; k < path.length; k++) {
            occupied.add(`${path[k].r},${path[k].c}`);
          }
        }
      }

      const filledCells = occupied.size;
      const fillPercent = Math.round((filledCells / totalCells) * 100);
      return { connectedCount, totalPairs, filledCells, totalCells, fillPercent, occupied };
    }

    checkWin() {
      if (this.stageSolved) return;
      const res = validateFlowSolution(this.level, this.paths);
      if (!res.valid) return;

      this.stageSolved = true;
      this.sfx.playWin();

      // Celebrate pulses on every endpoint
      this.level.pairs.forEach((pair, cid) => {
        const hex = PALETTE[cid % PALETTE.length].hex;
        this.spawnPulse(pair.start.r, pair.start.c, hex, 1.0);
        this.spawnPulse(pair.end.r, pair.end.c, hex, 1.0);
      });

      if (!this.isRandomMode && this.level.id != null) {
        this.clearedIds.add(this.level.id);
        this.saveProgress();
      }
      this.updateHUD();

      if (typeof confetti === 'function') {
        confetti({
          particleCount: 85,
          spread: 72,
          origin: { y: 0.62 },
          colors: ['#ff4d6d', '#06e6f5', '#10e898', '#fbbf24', '#a855f7', '#f43fb5']
        });
      }

      setTimeout(() => {
        if (!this.stageSolved) return;
        this.elWinTitle.textContent = this.isRandomMode
          ? `${this.level.title} 클리어!`
          : `STAGE ${this.level.id} 클리어!`;
        this.elWinSub.textContent = `${this.level.size}×${this.level.size} 보드의 ${this.level.pairs.length}개 컬러 파이프를 빈틈없이 100% 연결했습니다.`;
        this.elWinStats.innerHTML = `
          <span>연결 ${this.level.pairs.length}/${this.level.pairs.length}</span>
          <span>채움 100%</span>
          <span>이동 ${this.moveCount}회</span>
        `;
        this.elWinNext.textContent = this.isRandomMode ? '새 랜덤 퍼즐 ▶' : '다음 스테이지 ▶';
        this.elWinOverlay.classList.remove('hidden');
      }, 360);
    }

    // ==================== HUD & MODAL ====================
    buildColorStrip() {
      this.elColorStrip.innerHTML = '';
      this.level.pairs.forEach((pair, cid) => {
        const col = PALETTE[cid % PALETTE.length];
        const btn = document.createElement('button');
        btn.className = 'color-chip';
        btn.dataset.cid = String(cid);
        btn.style.setProperty('--chip-color', col.hex);
        btn.title = `${col.name} 점 위치 강조 (클릭)`;
        btn.innerHTML = `
          <span class="chip-dot"></span>
          <span>${col.name}</span>
          <span class="chip-check"></span>
        `;
        btn.addEventListener('click', () => {
          this.highlightColor = cid;
          this.highlightUntil = performance.now() + 1400;
          this.spawnPulse(pair.start.r, pair.start.c, col.hex, 0.9);
          this.spawnPulse(pair.end.r, pair.end.c, col.hex, 0.9);
          this.sfx.playPop(cid);
        });
        this.elColorStrip.appendChild(btn);
      });
    }

    updateHUD() {
      const lvl = this.level;
      const meta = DIFF_META[lvl.diff] || DIFF_META.easy;
      const prog = this.computeProgress();

      // Stage pill
      this.elStageDiffBadge.textContent = meta.label;
      this.elStageDiffBadge.className = `diff-dot ${lvl.diff}`;
      this.elStageNum.textContent = this.isRandomMode ? 'RANDOM' : `STAGE ${lvl.id}`;
      this.elStageTitle.textContent = lvl.title;

      // Progress stats
      this.elConnectProgress.textContent = `${prog.connectedCount} / ${prog.totalPairs}`;
      this.elFillProgress.textContent = `${prog.fillPercent}%`;
      this.elFillProgress.className = `val ${prog.fillPercent === 100 ? 'green' : 'amber'}`;
      this.elTotalCleared.textContent = `${this.clearedIds.size} / ${STAGES.length}`;

      // Helpful nudge if all pairs connected but board isn't 100% full
      if (!this.stageSolved && prog.connectedCount === prog.totalPairs && prog.filledCells < prog.totalCells) {
        const missing = prog.totalCells - prog.filledCells;
        this.elStageDesc.textContent = `모든 색이 연결되었지만 빈 칸 ${missing}개가 남아있습니다! 빈 칸을 모두 지나 100% 채워보세요.`;
        this.elStageDesc.classList.add('warn');
      } else {
        this.elStageDesc.textContent = lvl.desc;
        this.elStageDesc.classList.remove('warn');
      }

      // Difficulty buttons
      document.querySelectorAll('.diff-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.diff === this.activeDiff);
      });
      DIFF_ORDER.forEach(d => {
        const stagesInDiff = STAGES.filter(s => s.diff === d);
        const cleared = stagesInDiff.filter(s => this.clearedIds.has(s.id)).length;
        const el = document.getElementById(`diff-cnt-${d}`);
        if (el) el.textContent = `${cleared}/${stagesInDiff.length}`;
      });

      // Undo button state
      this.elBtnUndo.disabled = this.undoStack.length === 0;

      // Color chips
      this.elColorStrip.querySelectorAll('.color-chip').forEach(chip => {
        const cid = Number(chip.dataset.cid);
        const connected = this.isColorConnected(cid);
        chip.classList.toggle('connected', connected);
        const check = chip.querySelector('.chip-check');
        if (check) check.textContent = connected ? '✓' : '';
      });
    }

    openStageModal() {
      this.elModalBody.innerHTML = '';
      DIFF_ORDER.forEach(diff => {
        const meta = DIFF_META[diff];
        const stages = STAGES.filter(s => s.diff === diff);
        const cleared = stages.filter(s => this.clearedIds.has(s.id)).length;

        const group = document.createElement('div');
        const heading = document.createElement('div');
        heading.className = 'modal-group-title';
        heading.innerHTML = `
          <span class="diff-dot ${diff}">${meta.label}</span>
          <span>${meta.size}×${meta.size} 보드</span>
          <span style="color: var(--muted); font-weight: 600; margin-left: auto;">${cleared} / ${stages.length} 클리어</span>
        `;
        group.appendChild(heading);

        const grid = document.createElement('div');
        grid.className = 'stage-grid';

        stages.forEach(stage => {
          const isCleared = this.clearedIds.has(stage.id);
          const isActive = !this.isRandomMode && this.level && this.level.id === stage.id;
          const card = document.createElement('button');
          card.className = `stage-card${isCleared ? ' cleared' : ''}${isActive ? ' active' : ''}`;
          card.innerHTML = `
            <div class="stage-card-top">
              <span>STAGE ${stage.id}</span>
              <span>${isCleared ? '✓ CLEAR' : `${stage.colorCount}색`}</span>
            </div>
            <div class="stage-card-name">${stage.title}</div>
            <div class="stage-card-meta">${stage.size}×${stage.size} · ${stage.colorCount} 컬러</div>
          `;
          card.addEventListener('click', () => {
            const idx = STAGES.findIndex(s => s.id === stage.id);
            if (idx !== -1) this.loadStage(idx);
            this.closeStageModal();
          });
          grid.appendChild(card);
        });

        group.appendChild(grid);
        this.elModalBody.appendChild(group);
      });

      this.elModal.classList.remove('hidden');
    }

    closeStageModal() {
      this.elModal.classList.add('hidden');
    }

    // ==================== VISUAL RENDERING ====================
    spawnPulse(r, c, colorHex, maxR) {
      this.pulses.push({
        r,
        c,
        colorHex,
        startTime: performance.now(),
        duration: 460,
        maxR: maxR || 0.7
      });
    }

    startRenderLoop() {
      const loop = (now) => {
        this.render(now);
        requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
    }

    render(now) {
      const ctx = this.ctx;
      const lvl = this.level;
      if (!lvl) return;

      const W = this.boardPx || 560;
      const size = lvl.size;
      const pad = this.getBoardPadding();
      const gridPx = W - pad * 2;
      const cell = gridPx / size;
      const t = now * 0.001;

      // 1. Background
      ctx.clearRect(0, 0, W, W);
      ctx.fillStyle = '#080e1d';
      ctx.fillRect(0, 0, W, W);

      // Build quick map of cell occupancy for soft neon cell glow
      const cellOwner = Array.from({ length: size }, () => new Int32Array(size).fill(-1));
      const connectedFlags = lvl.pairs.map((_, cid) => this.isColorConnected(cid));
      let connectedCount = 0;
      let filledCount = 0;

      for (let cid = 0; cid < this.paths.length; cid++) {
        if (connectedFlags[cid]) connectedCount++;
        const path = this.paths[cid];
        if (path && path.length >= 2) {
          for (let k = 0; k < path.length; k++) {
            const p = path[k];
            cellOwner[p.r][p.c] = cid;
            filledCount++;
          }
        }
      }

      const highlightEmpty =
        !this.stageSolved &&
        connectedCount === lvl.pairs.length &&
        filledCount < size * size;

      // 2. Grid tiles + neon cell wash
      const tileGap = Math.max(2.5, cell * 0.045);
      const tileRadius = Math.max(5, cell * 0.14);

      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          const x = pad + c * cell + tileGap;
          const y = pad + r * cell + tileGap;
          const s = cell - tileGap * 2;
          const owner = cellOwner[r][c];

          this.roundRect(ctx, x, y, s, s, tileRadius);
          if (owner !== -1) {
            const col = PALETTE[owner % PALETTE.length];
            const alpha = connectedFlags[owner] ? 0.17 : 0.11;
            ctx.fillStyle = `rgba(${col.rgb}, ${alpha})`;
            ctx.fill();
            ctx.strokeStyle = `rgba(${col.rgb}, ${connectedFlags[owner] ? 0.34 : 0.2})`;
            ctx.lineWidth = 1.2;
            ctx.stroke();
          } else {
            ctx.fillStyle = '#0f192f';
            ctx.fill();
            if (highlightEmpty) {
              const pulse = 0.35 + 0.35 * Math.sin(t * 6);
              ctx.strokeStyle = `rgba(251, 191, 36, ${pulse})`;
              ctx.lineWidth = 2;
              ctx.stroke();
            } else {
              ctx.strokeStyle = 'rgba(148, 163, 184, 0.11)';
              ctx.lineWidth = 1;
              ctx.stroke();
            }
          }
        }
      }

      // 3. Glowing Neon Pipes
      for (let cid = 0; cid < this.paths.length; cid++) {
        const path = this.paths[cid];
        if (!path || path.length < 2) continue;

        const col = PALETTE[cid % PALETTE.length];
        const isConn = connectedFlags[cid];
        const isDraggingThis = this.dragging && this.dragColor === cid;

        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        const tracePath = () => {
          ctx.beginPath();
          for (let k = 0; k < path.length; k++) {
            const px = pad + (path[k].c + 0.5) * cell;
            const py = pad + (path[k].r + 0.5) * cell;
            if (k === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
        };

        // Pass A: Soft outer neon bloom
        tracePath();
        ctx.strokeStyle = `rgba(${col.rgb}, ${isConn ? 0.32 : 0.22})`;
        ctx.lineWidth = cell * 0.44;
        ctx.shadowColor = col.hex;
        ctx.shadowBlur = isConn ? 18 : 11;
        ctx.stroke();

        // Pass B: Vibrant neon tube core
        tracePath();
        ctx.strokeStyle = col.hex;
        ctx.lineWidth = cell * 0.29;
        ctx.shadowColor = col.hex;
        ctx.shadowBlur = isDraggingThis ? 14 : 8;
        ctx.stroke();

        // Pass C: Glossy specular inner highlight
        tracePath();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.44)';
        ctx.lineWidth = Math.max(2, cell * 0.085);
        ctx.stroke();

        // Pass D: Animated energy pulse bead traveling along connected pipes
        if (isConn) {
          const segCount = path.length - 1;
          const speed = 1.8;
          const progress = ((t * speed + cid * 0.37) % 1) * segCount;
          const segIdx = Math.min(Math.floor(progress), segCount - 1);
          const frac = progress - segIdx;
          const p0 = path[segIdx];
          const p1 = path[segIdx + 1];
          const bx = pad + (p0.c + (p1.c - p0.c) * frac + 0.5) * cell;
          const by = pad + (p0.r + (p1.r - p0.r) * frac + 0.5) * cell;

          ctx.fillStyle = '#ffffff';
          ctx.shadowColor = col.light;
          ctx.shadowBlur = 10;
          ctx.beginPath();
          ctx.arc(bx, by, Math.max(2.6, cell * 0.07), 0, Math.PI * 2);
          ctx.fill();
        }

        // Active drag head halo
        if (isDraggingThis) {
          const head = path[path.length - 1];
          const hx = pad + (head.c + 0.5) * cell;
          const hy = pad + (head.r + 0.5) * cell;
          ctx.shadowBlur = 0;
          ctx.strokeStyle = `rgba(${col.rgb}, 0.78)`;
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.arc(hx, hy, cell * (0.28 + Math.sin(t * 12) * 0.03), 0, Math.PI * 2);
          ctx.stroke();
        }

        ctx.restore();
      }

      // 4. Hint golden shimmer overlay
      if (this.hintFlash) {
        const age = now - this.hintFlash.startTime;
        if (age > 900) {
          this.hintFlash = null;
        } else {
          const alpha = 1 - age / 900;
          const hp = this.hintFlash.path;
          ctx.save();
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.strokeStyle = `rgba(253, 224, 71, ${alpha * 0.85})`;
          ctx.lineWidth = cell * 0.36;
          ctx.shadowColor = '#fbbf24';
          ctx.shadowBlur = 18;
          ctx.beginPath();
          for (let k = 0; k < hp.length; k++) {
            const px = pad + (hp[k].c + 0.5) * cell;
            const py = pad + (hp[k].r + 0.5) * cell;
            if (k === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.stroke();
          ctx.restore();
        }
      }

      // 5. Endpoint Orbs
      const dotR = cell * 0.31;
      for (let cid = 0; cid < lvl.pairs.length; cid++) {
        const pair = lvl.pairs[cid];
        const col = PALETTE[cid % PALETTE.length];
        const isConn = connectedFlags[cid];
        const isHighlighted = this.highlightColor === cid && now < this.highlightUntil;

        [pair.start, pair.end].forEach(pt => {
          const cx = pad + (pt.c + 0.5) * cell;
          const cy = pad + (pt.r + 0.5) * cell;

          ctx.save();

          // Highlight ring from clicking color chip
          if (isHighlighted) {
            const ringR = dotR * (1.28 + Math.sin(t * 14) * 0.14);
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 2.5;
            ctx.shadowColor = col.hex;
            ctx.shadowBlur = 12;
            ctx.beginPath();
            ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
            ctx.stroke();
          }

          // Outer connected glow ring
          if (isConn) {
            ctx.strokeStyle = `rgba(${col.rgb}, 0.65)`;
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.arc(cx, cy, dotR * 1.18, 0, Math.PI * 2);
            ctx.stroke();
          }

          // Dark socket halo for crisp contrast against pipe
          ctx.fillStyle = '#070c18';
          ctx.beginPath();
          ctx.arc(cx, cy, dotR * 1.08, 0, Math.PI * 2);
          ctx.fill();

          // 3D Neon Orb gradient
          const grad = ctx.createRadialGradient(
            cx - dotR * 0.28,
            cy - dotR * 0.28,
            dotR * 0.1,
            cx,
            cy,
            dotR
          );
          grad.addColorStop(0, col.light);
          grad.addColorStop(0.48, col.hex);
          grad.addColorStop(1, `rgba(${col.rgb}, 0.85)`);

          ctx.shadowColor = col.hex;
          ctx.shadowBlur = isConn ? 18 : 11;
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(cx, cy, dotR, 0, Math.PI * 2);
          ctx.fill();

          // Crisp rim
          ctx.shadowBlur = 0;
          ctx.strokeStyle = isConn ? 'rgba(255, 255, 255, 0.85)' : 'rgba(255, 255, 255, 0.35)';
          ctx.lineWidth = isConn ? 2 : 1.3;
          ctx.stroke();

          // Top-left glossy specular highlight
          ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
          ctx.beginPath();
          ctx.ellipse(
            cx - dotR * 0.3,
            cy - dotR * 0.32,
            dotR * 0.26,
            dotR * 0.15,
            -Math.PI / 4,
            0,
            Math.PI * 2
          );
          ctx.fill();

          // Center gleaming core dot when connected
          if (isConn) {
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(cx, cy, dotR * 0.22, 0, Math.PI * 2);
            ctx.fill();
          }

          ctx.restore();
        });
      }

      // 6. Expanding ripple pulses
      for (let i = this.pulses.length - 1; i >= 0; i--) {
        const p = this.pulses[i];
        const frac = (now - p.startTime) / p.duration;
        if (frac >= 1) {
          this.pulses.splice(i, 1);
          continue;
        }
        const cx = pad + (p.c + 0.5) * cell;
        const cy = pad + (p.r + 0.5) * cell;
        const r = cell * (0.28 + frac * p.maxR);

        ctx.save();
        ctx.strokeStyle = p.colorHex;
        ctx.globalAlpha = (1 - frac) * 0.85;
        ctx.lineWidth = 3 * (1 - frac * 0.6);
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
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

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    window.addEventListener('DOMContentLoaded', () => {
      window.flowGame = new FlowGame();
    });
  }

  return {
    STAGES,
    generateFlowLevel,
    validateFlowSolution,
    PALETTE,
    DIFF_META
  };
});
