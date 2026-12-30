(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.QueensLogic = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const DIFF_META = {
    easy:   { label: '쉬움',   size: 5, color: '#34d399' },
    normal: { label: '보통',   size: 6, color: '#38bdf8' },
    hard:   { label: '어려움', size: 7, color: '#a855f7' },
    master: { label: '마스터', size: 8, color: '#fb7185' }
  };

  const SIZE_TO_DIFF = { 5: 'easy', 6: 'normal', 7: 'hard', 8: 'master' };
  const DIRS4 = [[-1, 0], [1, 0], [0, -1], [0, 1]];

  // Mulberry32 deterministic PRNG
  function createRng(seed) {
    let a = (seed >>> 0) || 1;
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffleWith(arr, rng) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = a[i];
      a[i] = a[j];
      a[j] = tmp;
    }
    return a;
  }

  // Check if a single region is 4-connected and return its cell count
  function checkRegionConnected(regions, regId) {
    const N = regions.length;
    let startR = -1, startC = -1, total = 0;
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        if (regions[r][c] === regId) {
          total++;
          if (startR === -1) { startR = r; startC = c; }
        }
      }
    }
    if (total === 0) return { connected: false, count: 0 };
    const visited = new Uint8Array(N * N);
    const queue = [startR * N + startC];
    visited[startR * N + startC] = 1;
    let head = 0;
    while (head < queue.length) {
      const idx = queue[head++];
      const r = (idx / N) | 0;
      const c = idx % N;
      for (let d = 0; d < 4; d++) {
        const nr = r + DIRS4[d][0];
        const nc = c + DIRS4[d][1];
        if (nr >= 0 && nr < N && nc >= 0 && nc < N && regions[nr][nc] === regId) {
          const nIdx = nr * N + nc;
          if (!visited[nIdx]) {
            visited[nIdx] = 1;
            queue.push(nIdx);
          }
        }
      }
    }
    return { connected: queue.length === total, count: total };
  }

  // Fast MRV backtracking solver: finds up to `limit` valid solutions
  function findSolutions(regions, limit = 2) {
    const N = regions.length;
    if (N === 0) return [];

    const regionCells = Array.from({ length: N }, () => []);
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        const reg = regions[r][c];
        if (reg < 0 || reg >= N) return [];
        regionCells[reg].push(r * N + c);
      }
    }
    for (let reg = 0; reg < N; reg++) {
      if (regionCells[reg].length === 0) return [];
    }

    const solutions = [];
    const rowQueenCol = new Int8Array(N).fill(-1);
    let usedRow = 0;
    let usedCol = 0;
    let usedReg = 0;

    function backtrack(placed) {
      if (solutions.length >= limit) return;
      if (placed === N) {
        const sol = [];
        for (let r = 0; r < N; r++) {
          sol.push({ r, c: rowQueenCol[r] });
        }
        solutions.push(sol);
        return;
      }

      // Dynamic MRV: choose unassigned region with fewest legal candidate cells
      let bestReg = -1;
      let bestCount = 9999;
      let bestCandidates = null;

      for (let reg = 0; reg < N; reg++) {
        if (usedReg & (1 << reg)) continue;
        const cells = regionCells[reg];
        let count = 0;
        for (let i = 0; i < cells.length; i++) {
          const idx = cells[i];
          const r = (idx / N) | 0;
          const c = idx % N;
          if ((usedRow & (1 << r)) || (usedCol & (1 << c))) continue;
          if (r > 0 && rowQueenCol[r - 1] !== -1 && Math.abs(rowQueenCol[r - 1] - c) <= 1) continue;
          if (r + 1 < N && rowQueenCol[r + 1] !== -1 && Math.abs(rowQueenCol[r + 1] - c) <= 1) continue;
          count++;
        }
        if (count === 0) return; // Immediate dead-end pruning
        if (count < bestCount) {
          bestCount = count;
          bestReg = reg;
          if (count === 1) break; // Forced placement
        }
      }

      if (bestReg === -1) return;

      bestCandidates = regionCells[bestReg];
      usedReg |= (1 << bestReg);

      for (let i = 0; i < bestCandidates.length; i++) {
        const idx = bestCandidates[i];
        const r = (idx / N) | 0;
        const c = idx % N;
        if ((usedRow & (1 << r)) || (usedCol & (1 << c))) continue;
        if (r > 0 && rowQueenCol[r - 1] !== -1 && Math.abs(rowQueenCol[r - 1] - c) <= 1) continue;
        if (r + 1 < N && rowQueenCol[r + 1] !== -1 && Math.abs(rowQueenCol[r + 1] - c) <= 1) continue;

        usedRow |= (1 << r);
        usedCol |= (1 << c);
        rowQueenCol[r] = c;

        backtrack(placed + 1);

        rowQueenCol[r] = -1;
        usedRow &= ~(1 << r);
        usedCol &= ~(1 << c);

        if (solutions.length >= limit) break;
      }

      usedReg &= ~(1 << bestReg);
    }

    backtrack(0);
    return solutions;
  }

  function countSolutions(regions, limit = 2) {
    return findSolutions(regions, limit).length;
  }

  // Validate a board (2D grid where 2/'Q'/true is crown) OR an array of { r, c } queens
  function validateQueens(regions, boardOrQueens) {
    const N = regions.length;
    const queens = [];

    if (Array.isArray(boardOrQueens) && boardOrQueens.length > 0 && !Array.isArray(boardOrQueens[0])) {
      for (const q of boardOrQueens) {
        if (q && typeof q.r === 'number' && typeof q.c === 'number') {
          const validCoord = q.r >= 0 && q.r < N && q.c >= 0 && q.c < N;
          queens.push({
            r: q.r,
            c: q.c,
            region: validCoord ? regions[q.r][q.c] : -1
          });
        }
      }
    } else if (Array.isArray(boardOrQueens)) {
      for (let r = 0; r < N; r++) {
        const row = boardOrQueens[r];
        if (!Array.isArray(row)) continue;
        for (let c = 0; c < N; c++) {
          const v = row[c];
          if (v === 2 || v === 'Q' || v === true) {
            queens.push({ r, c, region: regions[r][c] });
          }
        }
      }
    }

    const rowMap = new Map();
    const colMap = new Map();
    const regMap = new Map();
    const conflictCells = new Set();
    const conflictRows = new Set();
    const conflictCols = new Set();
    const conflictRegs = new Set();
    const touches = [];
    let outOfBounds = false;

    for (const q of queens) {
      if (q.r < 0 || q.r >= N || q.c < 0 || q.c >= N || q.region < 0 || q.region >= N) {
        outOfBounds = true;
        continue;
      }
      if (!rowMap.has(q.r)) rowMap.set(q.r, []);
      rowMap.get(q.r).push(q);

      if (!colMap.has(q.c)) colMap.set(q.c, []);
      colMap.get(q.c).push(q);

      if (!regMap.has(q.region)) regMap.set(q.region, []);
      regMap.get(q.region).push(q);
    }

    for (const [r, list] of rowMap.entries()) {
      if (list.length > 1) {
        conflictRows.add(r);
        list.forEach(q => conflictCells.add(`${q.r},${q.c}`));
      }
    }
    for (const [c, list] of colMap.entries()) {
      if (list.length > 1) {
        conflictCols.add(c);
        list.forEach(q => conflictCells.add(`${q.r},${q.c}`));
      }
    }
    for (const [reg, list] of regMap.entries()) {
      if (list.length > 1) {
        conflictRegs.add(reg);
        list.forEach(q => conflictCells.add(`${q.r},${q.c}`));
      }
    }

    // No-Touch rule (8-neighborhood including diagonals)
    for (let i = 0; i < queens.length; i++) {
      for (let j = i + 1; j < queens.length; j++) {
        const a = queens[i];
        const b = queens[j];
        if (Math.abs(a.r - b.r) <= 1 && Math.abs(a.c - b.c) <= 1) {
          touches.push([{ r: a.r, c: a.c }, { r: b.r, c: b.c }]);
          conflictCells.add(`${a.r},${a.c}`);
          conflictCells.add(`${b.r},${b.c}`);
        }
      }
    }

    const messages = [];
    if (touches.length > 0) messages.push('왕관끼리 대각선 포함 인접할 수 없습니다!');
    if (conflictRows.size > 0) messages.push('같은 가로줄에 왕관이 2개 이상 있습니다!');
    if (conflictCols.size > 0) messages.push('같은 세로줄에 왕관이 2개 이상 있습니다!');
    if (conflictRegs.size > 0) messages.push('같은 색상 구역에 왕관이 2개 이상 있습니다!');
    if (outOfBounds) messages.push('유효하지 않은 좌표에 왕관이 있습니다!');

    const valid = messages.length === 0;
    const complete = valid && queens.length === N;

    return {
      valid,
      complete,
      isWin: complete,
      queenCount: queens.length,
      targetCount: N,
      queens,
      conflictCells,
      conflicts: {
        rows: Array.from(conflictRows),
        cols: Array.from(conflictCols),
        regions: Array.from(conflictRegs),
        touches
      },
      messages
    };
  }

  // Generate a random valid no-touch N-queens placement: permutation col[r] with |col[r] - col[r-1]| >= 2
  function generateNoTouchPlacement(N, rng) {
    const col = new Array(N).fill(-1);
    const used = new Uint8Array(N);

    function dfs(r) {
      if (r === N) return true;
      const order = [];
      for (let c = 0; c < N; c++) {
        if (used[c]) continue;
        if (r > 0 && Math.abs(c - col[r - 1]) <= 1) continue;
        order.push(c);
      }
      const shuffled = shuffleWith(order, rng);
      for (let i = 0; i < shuffled.length; i++) {
        const c = shuffled[i];
        col[r] = c;
        used[c] = 1;
        if (dfs(r + 1)) return true;
        used[c] = 0;
        col[r] = -1;
      }
      return false;
    }

    if (!dfs(0)) return null;
    return col;
  }

  // Grow N contiguous regions organically from the N queen seeds
  function growRegionsFromSeeds(N, queenCols, rng) {
    const regions = Array.from({ length: N }, () => new Array(N).fill(-1));
    const regionCells = Array.from({ length: N }, () => []);
    let assigned = 0;

    for (let r = 0; r < N; r++) {
      const c = queenCols[r];
      regions[r][c] = r;
      regionCells[r].push([r, c]);
      assigned++;
    }

    // Helper to list unassigned 4-neighbors of a region
    function getFrontier(reg) {
      const out = [];
      const seen = new Set();
      const cells = regionCells[reg];
      for (let i = 0; i < cells.length; i++) {
        const r = cells[i][0];
        const c = cells[i][1];
        for (let d = 0; d < 4; d++) {
          const nr = r + DIRS4[d][0];
          const nc = c + DIRS4[d][1];
          if (nr >= 0 && nr < N && nc >= 0 && nc < N && regions[nr][nc] === -1) {
            const k = nr * N + nc;
            if (!seen.has(k)) {
              seen.add(k);
              out.push([nr, nc]);
            }
          }
        }
      }
      return out;
    }

    // Pass 1: expand every region at least once (size >= 2) if possible
    const regOrder = shuffleWith(Array.from({ length: N }, (_, i) => i), rng);
    for (const reg of regOrder) {
      const front = getFrontier(reg);
      if (front.length > 0) {
        const pick = front[Math.floor(rng() * front.length)];
        regions[pick[0]][pick[1]] = reg;
        regionCells[reg].push(pick);
        assigned++;
      }
    }

    // Varied growth weights so some regions stay small (2-4) and others grow larger -> cleaner logical deductions
    const weights = Array.from({ length: N }, (_, idx) => {
      if (idx < 2) return 0.35 + rng() * 0.45;
      if (idx < Math.ceil(N * 0.6)) return 0.9 + rng() * 0.9;
      return 1.6 + rng() * 1.6;
    });
    const shuffledWeights = shuffleWith(weights, rng);

    // Pass 2: weighted organic growth until full board is partitioned
    let safety = 0;
    while (assigned < N * N && safety < N * N * 12) {
      safety++;
      const active = [];
      let totalW = 0;
      for (let reg = 0; reg < N; reg++) {
        const front = getFrontier(reg);
        if (front.length > 0) {
          const w = shuffledWeights[reg] / Math.pow(regionCells[reg].length, 0.25);
          active.push({ reg, front, w });
          totalW += w;
        }
      }
      if (active.length === 0) break;

      let roll = rng() * totalW;
      let chosen = active[active.length - 1];
      for (let i = 0; i < active.length; i++) {
        roll -= active[i].w;
        if (roll <= 0) {
          chosen = active[i];
          break;
        }
      }

      // Slightly bias toward cells adjacent to more cells of same region for nicer organic clusters
      const front = chosen.front;
      const pick = front[Math.floor(rng() * front.length)];
      regions[pick[0]][pick[1]] = chosen.reg;
      regionCells[chosen.reg].push(pick);
      assigned++;
    }

    return assigned === N * N ? regions : null;
  }

  // Guaranteed Unique-Solution Queens Puzzle Generator
  function generateQueensLevel(diffOrSize, seed) {
    let diff = 'easy';
    let N = 5;
    if (typeof diffOrSize === 'number') {
      N = Math.max(4, Math.min(8, Math.floor(diffOrSize)));
      diff = SIZE_TO_DIFF[N] || 'easy';
    } else if (typeof diffOrSize === 'string' && DIFF_META[diffOrSize]) {
      diff = diffOrSize;
      N = DIFF_META[diff].size;
    }

    const usedSeed = (typeof seed === 'number' && Number.isFinite(seed))
      ? (seed >>> 0)
      : ((Math.floor(Math.random() * 0x7fffffff) + 1) >>> 0);
    const rng = createRng(usedSeed);

    const maxAttempts = 220;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const queenCols = generateNoTouchPlacement(N, rng);
      if (!queenCols) continue;

      const regions = growRegionsFromSeeds(N, queenCols, rng);
      if (!regions) continue;

      const isPlantedQueen = (r, c) => queenCols[r] === c;
      const minRequiredSize = attempt < 150 ? 2 : 1;

      // Refine region boundaries if multiple solutions exist:
      // Moving any non-planted cell from alt-solution into an adjacent region preserves the planted solution
      // while eliminating the alternate solution!
      let sols = findSolutions(regions, 2);
      let refineSteps = 0;
      while (sols.length > 1 && refineSteps < 28) {
        refineSteps++;
        // Pick an alternate solution distinct from our planted queenCols
        const alt = sols.find(s => s.some(q => queenCols[q.r] !== q.c));
        if (!alt) break;

        // Collect alternate queen cells that are NOT planted queens
        const diffCells = shuffleWith(
          alt.filter(q => !isPlantedQueen(q.r, q.c)),
          rng
        );

        let changed = false;
        for (const cell of diffCells) {
          const { r, c } = cell;
          const regA = regions[r][c];

          // Gather distinct adjacent neighbor regions
          const adjRegs = [];
          for (let d = 0; d < 4; d++) {
            const nr = r + DIRS4[d][0];
            const nc = c + DIRS4[d][1];
            if (nr >= 0 && nr < N && nc >= 0 && nc < N) {
              const regB = regions[nr][nc];
              if (regB !== regA && !adjRegs.includes(regB)) {
                adjRegs.push(regB);
              }
            }
          }

          if (adjRegs.length === 0) continue;

          // Test removing (r, c) from regA -> must stay contiguous and respect minRequiredSize
          const shuffledAdj = shuffleWith(adjRegs, rng);
          const regB = shuffledAdj[0];
          regions[r][c] = regB;

          const checkA = checkRegionConnected(regions, regA);
          if (checkA.connected && checkA.count >= minRequiredSize) {
            changed = true;
            break;
          } else {
            regions[r][c] = regA; // revert
          }
        }

        if (!changed) break;
        sols = findSolutions(regions, 2);
      }

      if (sols.length !== 1) continue;

      // Verify every region is contiguous & meets minRequiredSize
      let allGood = true;
      for (let reg = 0; reg < N; reg++) {
        const chk = checkRegionConnected(regions, reg);
        if (!chk.connected || chk.count < minRequiredSize) {
          allGood = false;
          break;
        }
      }
      if (!allGood) continue;

      // Randomly permute color IDs (0..N-1) for vibrant visual diversity
      const colorPerm = shuffleWith(Array.from({ length: N }, (_, i) => i), rng);
      const finalRegions = regions.map(row => row.map(v => colorPerm[v]));
      const solution = queenCols.map((c, r) => ({ r, c }));

      // Final mathematical verification
      if (countSolutions(finalRegions, 2) === 1 && validateQueens(finalRegions, solution).complete) {
        return {
          id: 'rand_' + usedSeed,
          diff,
          size: N,
          isRandom: true,
          seed: usedSeed,
          title: `🎲 랜덤 ${DIFF_META[diff].label} 도전`,
          desc: `유일한 정답이 수학적으로 검증된 실시간 ${DIFF_META[diff].label} (${N}×${N}) 퀸즈 퍼즐입니다!`,
          regions: finalRegions,
          solution
        };
      }
    }

    throw new Error(`Failed to generate unique Queens level for size ${N}`);
  }

  // 20 Deterministic Verified Stages (5 per difficulty: 5x5, 6x6, 7x7, 8x8)
  const STAGE_SPECS = [
    // EASY (5x5)
    { id: 1,  diff: 'easy',   seed: 10501, title: '왕관의 서막',     desc: '작은 색상 구역부터 후보를 좁혀 보세요. 각 가로·세로줄과 색상에 왕관 1개씩!' },
    { id: 2,  diff: 'easy',   seed: 10507, title: '대각선의 경계',   desc: '왕관 주변 8칸(대각선 포함)에는 다른 왕관이 올 수 없습니다.' },
    { id: 3,  diff: 'easy',   seed: 10519, title: '파스텔 정원',     desc: '한 줄에 특정 색상이 몰려 있다면 나머지 칸을 ×로 지워 보세요.' },
    { id: 4,  diff: 'easy',   seed: 10531, title: '오색의 균형',     desc: '드래그로 빈 칸에 ×를 빠르게 표시하면 정답 자리가 선명해집니다.' },
    { id: 5,  diff: 'easy',   seed: 10547, title: '초급 왕좌전',     desc: '5×5 입문 마지막 관문! 논리적으로 단 하나의 정답을 찾아보세요.' },

    // NORMAL (6x6)
    { id: 6,  diff: 'normal', seed: 20603, title: '육각의 궁전',     desc: '6×6 보드 개방! 가장 작은 구역에서 첫 번째 단서를 포착하세요.' },
    { id: 7,  diff: 'normal', seed: 20611, title: '네온 회랑',       desc: '특정 구역의 모든 칸이 같은 행에 있다면 그 행의 다른 색은 모두 ×입니다.' },
    { id: 8,  diff: 'normal', seed: 20627, title: '쌍둥이 영토',     desc: '두 구역이 두 줄을 독점하면 나머지 구역의 후보를 대거 지울 수 있습니다.' },
    { id: 9,  diff: 'normal', seed: 20641, title: '보석의 미로',     desc: '대각선 인접 금지 규칙으로 구역 안의 막다른 칸을 지워 나가세요.' },
    { id: 10, diff: 'normal', seed: 20663, title: '황금빛 대관식',   desc: '6×6 보통 난이도 최종 스테이지! 흔들림 없는 추리를 보여주세요.' },

    // HARD (7x7)
    { id: 11, diff: 'hard',   seed: 30703, title: '칠색의 성채',     desc: '7×7 어려움 개방! 7개의 색상 영토가 정교하게 맞물려 있습니다.' },
    { id: 12, diff: 'hard',   seed: 30713, title: '교차하는 왕국',   desc: '행과 열의 남은 후보를 교차 비교해 숨겨진 유일 칸을 찾아보세요.' },
    { id: 13, diff: 'hard',   seed: 30729, title: '프리즘 영지',     desc: '한 칸에 왕관을 놓았을 때 다른 구역 전체가 막힌다면 그 칸은 ×입니다.' },
    { id: 14, diff: 'hard',   seed: 30743, title: '왕녀의 연대기',   desc: '자동 X 표시를 활용해 연쇄 소거의 쾌감을 느껴 보세요.' },
    { id: 15, diff: 'hard',   seed: 30757, title: '크라운 챌린지',   desc: '7×7 어려움 보스 스테이지! 정밀한 배제 추론이 필요합니다.' },

    // MASTER (8x8)
    { id: 16, diff: 'master', seed: 40801, title: '마스터 아레나',   desc: '8×8 마스터 보드 개방! 8개의 화려한 네온 영토를 정복하세요.' },
    { id: 17, diff: 'master', seed: 40819, title: '여덟 왕관의 맹세', desc: '체스판 크기의 8×8 무대! 작은 단서 하나가 전체 보드를 열어젖힙니다.' },
    { id: 18, diff: 'master', seed: 40841, title: '네온 모자이크',   desc: '복잡하게 얽힌 경계선 속에서 단 하나의 수학적 유일 해를 추리하세요.' },
    { id: 19, diff: 'master', seed: 40867, title: '로열 래버린스',   desc: '인접 금지와 구역 독점 규칙을 결합해 고난도 퍼즐을 돌파하세요.' },
    { id: 20, diff: 'master', seed: 40897, title: '그랜드 크라운',   desc: '최종 20스테이지! 모든 규칙을 마스터한 진정한 퀸즈 챔피언의 무대입니다.' }
  ];

  const STAGES = STAGE_SPECS.map(spec => {
    const gen = generateQueensLevel(spec.diff, spec.seed);
    return {
      id: spec.id,
      diff: spec.diff,
      size: gen.size,
      isRandom: false,
      seed: spec.seed,
      title: spec.title,
      desc: spec.desc,
      regions: gen.regions,
      solution: gen.solution
    };
  });

  // Node.js / Non-DOM Export
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return { STAGES, DIFF_META, generateQueensLevel, countSolutions, validateQueens };
  }

  // ==================== BROWSER UI & AUDIO ====================
  const SAVE_KEY = 'ssampong_queens_logic_v1';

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
    markX() {
      this.tone(420, 0.045, 'triangle', 0.055);
    }
    erase() {
      this.tone(310, 0.055, 'sine', 0.05);
    }
    placeCrown() {
      this.tone(587.33, 0.11, 'triangle', 0.085, 0);
      this.tone(880, 0.13, 'sine', 0.075, 0.04);
    }
    conflict() {
      this.tone(210, 0.12, 'sawtooth', 0.055, 0);
      this.tone(175, 0.15, 'sawtooth', 0.05, 0.07);
    }
    hint() {
      this.tone(783.99, 0.11, 'sine', 0.075, 0);
      this.tone(1046.5, 0.13, 'sine', 0.07, 0.055);
      this.tone(1318.5, 0.16, 'triangle', 0.065, 0.11);
    }
    win() {
      [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98].forEach((f, i) => {
        this.tone(f, 0.24, 'triangle', 0.085, i * 0.07);
      });
    }
  }

  class QueensGame {
    constructor() {
      this.boardEl = document.getElementById('queens-board');
      this.audio = new SoundFX();

      this.clearedMap = this.loadCleared();
      this.selectedDiff = 'easy';
      this.stageIdx = 0;
      this.currentLevel = STAGES[0];
      this.autoX = true;

      // Start at first uncleared stage if any
      const firstUncleared = STAGES.findIndex(s => !this.clearedMap[s.id]);
      if (firstUncleared !== -1) this.stageIdx = firstUncleared;

      // Manual board state: 0 = empty, 1 = manual X, 2 = crown
      this.board = [];
      this.autoXGrid = [];
      this.cellEls = [];
      this.hintHaloKey = null;
      this.hintMessage = null;
      this.stageSolved = false;
      this.dragState = null;

      this.bindEvents();
      this.loadStageByIndex(this.stageIdx);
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

    bindEvents() {
      // Prevent context menu on board
      this.boardEl.addEventListener('contextmenu', e => e.preventDefault());

      // Pointer drag-marking X + clean single-click cycling
      this.boardEl.addEventListener('pointerdown', e => {
        if (this.stageSolved) return;
        const cellEl = e.target.closest('.q-cell');
        if (!cellEl) return;
        e.preventDefault();

        const r = Number(cellEl.dataset.r);
        const c = Number(cellEl.dataset.c);
        this.dragState = {
          pointerId: e.pointerId,
          button: e.button,
          startR: r,
          startC: c,
          lastR: r,
          lastC: c,
          moved: false,
          mode: null
        };
      });

      window.addEventListener('pointermove', e => {
        if (!this.dragState || this.stageSolved) return;
        const el = document.elementFromPoint(e.clientX, e.clientY);
        const cellEl = el ? el.closest('.q-cell') : null;
        if (!cellEl || !this.boardEl.contains(cellEl)) return;

        const r = Number(cellEl.dataset.r);
        const c = Number(cellEl.dataset.c);
        if (r === this.dragState.lastR && c === this.dragState.lastC) return;

        if (!this.dragState.moved) {
          this.dragState.moved = true;
          const startVal = this.board[this.dragState.startR][this.dragState.startC];
          this.dragState.mode = (startVal === 1) ? 'eraseX' : 'paintX';
          this.applyDragToCell(this.dragState.startR, this.dragState.startC, this.dragState.mode);
        }

        this.dragState.lastR = r;
        this.dragState.lastC = c;
        this.applyDragToCell(r, c, this.dragState.mode);
      });

      const finishPointer = () => {
        if (!this.dragState) return;
        const ds = this.dragState;
        this.dragState = null;

        if (!ds.moved && !this.stageSolved) {
          if (ds.button === 2) {
            this.toggleRightClickX(ds.startR, ds.startC);
          } else {
            this.cycleCell(ds.startR, ds.startC);
          }
        }
      };

      window.addEventListener('pointerup', finishPointer);
      window.addEventListener('pointercancel', () => { this.dragState = null; });

      // Difficulty tabs
      document.querySelectorAll('.diff-btn').forEach(btn => {
        btn.addEventListener('click', () => this.selectDifficulty(btn.dataset.diff));
      });

      // Random button
      document.getElementById('btn-random').addEventListener('click', () => {
        this.startRandomPuzzle(this.selectedDiff);
      });

      // Stage nav
      document.getElementById('btn-prev').addEventListener('click', () => {
        this.loadStageByIndex((this.stageIdx - 1 + STAGES.length) % STAGES.length);
      });
      document.getElementById('btn-next').addEventListener('click', () => {
        this.loadStageByIndex((this.stageIdx + 1) % STAGES.length);
      });

      // Auto-X Toggle
      document.getElementById('btn-auto-x').addEventListener('click', () => this.toggleAutoX());

      // Hint & Clear
      document.getElementById('btn-hint').addEventListener('click', () => this.useHint());
      document.getElementById('btn-clear').addEventListener('click', () => this.resetBoard());

      // Win overlay actions
      document.getElementById('btn-win-replay').addEventListener('click', () => {
        document.getElementById('win-overlay').classList.add('hidden');
      });
      document.getElementById('btn-win-next').addEventListener('click', () => {
        document.getElementById('win-overlay').classList.add('hidden');
        if (this.currentLevel.isRandom) {
          this.startRandomPuzzle(this.selectedDiff);
        } else {
          this.loadStageByIndex((this.stageIdx + 1) % STAGES.length);
        }
      });

      // Stage modal
      document.getElementById('btn-stage-modal').addEventListener('click', () => this.openStageModal());
      document.getElementById('btn-close-modal').addEventListener('click', () => this.closeStageModal());
      document.getElementById('stage-modal').addEventListener('click', e => {
        if (e.target.id === 'stage-modal') this.closeStageModal();
      });

      // Keyboard shortcuts
      window.addEventListener('keydown', e => {
        if (e.key === 'Escape') {
          this.closeStageModal();
          return;
        }
        if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
        const k = e.key.toLowerCase();
        if (k === 'h') this.useHint();
        else if (k === 'a') this.toggleAutoX();
        else if (k === 'r') this.resetBoard();
        else if (k === 'n') this.startRandomPuzzle(this.selectedDiff);
      });
    }

    selectDifficulty(diff) {
      this.selectedDiff = diff;
      this.syncDiffButtons();
      const inDiff = STAGES.map((s, i) => ({ s, i })).filter(x => x.s.diff === diff);
      const nextTarget = inDiff.find(x => !this.clearedMap[x.s.id]) || inDiff[0];
      if (nextTarget) this.loadStageByIndex(nextTarget.i);
    }

    startRandomPuzzle(diff) {
      this.selectedDiff = diff;
      this.syncDiffButtons();
      const randLvl = generateQueensLevel(diff);
      this.loadLevelObject(randLvl);
      this.audio.hint();
    }

    syncDiffButtons() {
      document.querySelectorAll('.diff-btn').forEach(b => {
        b.classList.toggle('active', b.dataset.diff === this.selectedDiff);
      });
    }

    toggleAutoX() {
      this.autoX = !this.autoX;
      const btn = document.getElementById('btn-auto-x');
      btn.classList.toggle('toggle-on', this.autoX);
      this.audio.markX();
      this.updateBoardUI();
    }

    resetBoard() {
      const N = this.currentLevel.size;
      this.board = Array.from({ length: N }, () => new Array(N).fill(0));
      this.hintHaloKey = null;
      this.hintMessage = null;
      this.stageSolved = false;
      this.boardEl.classList.remove('solved');
      document.getElementById('win-overlay').classList.add('hidden');
      this.audio.erase();
      this.updateBoardUI();
    }

    loadStageByIndex(idx) {
      this.stageIdx = idx;
      const lvl = STAGES[idx];
      this.selectedDiff = lvl.diff;
      this.syncDiffButtons();
      this.loadLevelObject(lvl);
    }

    loadLevelObject(lvl) {
      this.currentLevel = lvl;
      const N = lvl.size;
      this.board = Array.from({ length: N }, () => new Array(N).fill(0));
      this.autoXGrid = Array.from({ length: N }, () => new Array(N).fill(false));
      this.hintHaloKey = null;
      this.hintMessage = null;
      this.stageSolved = false;
      this.dragState = null;

      document.getElementById('win-overlay').classList.add('hidden');

      const badge = document.getElementById('stage-diff-badge');
      badge.className = `diff-dot ${lvl.diff}`;
      badge.innerText = DIFF_META[lvl.diff].label;

      document.getElementById('stage-num').innerText = lvl.isRandom ? 'RANDOM' : `STAGE ${lvl.id}`;
      document.getElementById('stage-title').innerText = lvl.title;

      this.buildBoardDOM();
      this.buildRegionChips();
      this.updateBoardUI();
      this.updateClearedCounts();
    }

    buildBoardDOM() {
      const lvl = this.currentLevel;
      const N = lvl.size;
      const regs = lvl.regions;

      this.boardEl.innerHTML = '';
      this.boardEl.className = `queens-board size-${N}`;
      this.boardEl.style.gridTemplateColumns = `repeat(${N}, 1fr)`;
      this.boardEl.style.gridTemplateRows = `repeat(${N}, 1fr)`;

      this.cellEls = Array.from({ length: N }, () => new Array(N));

      for (let r = 0; r < N; r++) {
        for (let c = 0; c < N; c++) {
          const reg = regs[r][c];
          const cell = document.createElement('div');
          cell.className = `q-cell reg-${reg % 8}`;
          cell.dataset.r = String(r);
          cell.dataset.c = String(c);
          cell.setAttribute('role', 'gridcell');
          cell.setAttribute('aria-label', `${r + 1}행 ${c + 1}열`);

          // Crisp thick borders along region boundaries
          if (r === 0 || regs[r - 1][c] !== reg) cell.classList.add('b-top');
          if (r === N - 1 || regs[r + 1][c] !== reg) cell.classList.add('b-bottom');
          if (c === 0 || regs[r][c - 1] !== reg) cell.classList.add('b-left');
          if (c === N - 1 || regs[r][c + 1] !== reg) cell.classList.add('b-right');

          const mark = document.createElement('div');
          mark.className = 'cell-mark';
          cell.appendChild(mark);

          this.boardEl.appendChild(cell);
          this.cellEls[r][c] = cell;
        }
      }
    }

    buildRegionChips() {
      const N = this.currentLevel.size;
      const container = document.getElementById('region-chips');
      container.innerHTML = '';
      for (let reg = 0; reg < N; reg++) {
        const chip = document.createElement('div');
        chip.className = `region-chip reg-${reg % 8}`;
        chip.id = `region-chip-${reg}`;
        chip.title = `색상 구역 ${reg + 1}`;
        container.appendChild(chip);
      }
    }

    applyDragToCell(r, c, mode) {
      const cur = this.board[r][c];
      if (cur === 2) return; // Never overwrite placed crowns while drag-marking X
      if (mode === 'paintX' && cur === 0) {
        this.board[r][c] = 1;
        this.hintMessage = null;
        this.audio.markX();
        this.updateBoardUI();
      } else if (mode === 'eraseX' && cur === 1) {
        this.board[r][c] = 0;
        this.hintMessage = null;
        this.audio.erase();
        this.updateBoardUI();
      }
    }

    cycleCell(r, c) {
      const cur = this.board[r][c];
      const isAuto = this.autoX && this.autoXGrid[r][c];
      this.hintMessage = null;

      if (cur === 0) {
        if (isAuto) {
          // Cell already visually shows auto-X -> clicking advances straight to Crown so user can test/place smoothly
          this.board[r][c] = 2;
          this.playPlacementSound();
        } else {
          this.board[r][c] = 1;
          this.audio.markX();
        }
      } else if (cur === 1) {
        this.board[r][c] = 2;
        this.playPlacementSound();
      } else {
        this.board[r][c] = 0;
        if (this.hintHaloKey === `${r},${c}`) this.hintHaloKey = null;
        this.audio.erase();
      }

      this.updateBoardUI();
    }

    toggleRightClickX(r, c) {
      const cur = this.board[r][c];
      this.hintMessage = null;
      if (cur === 1) {
        this.board[r][c] = 0;
        this.audio.erase();
      } else {
        if (cur === 2 && this.hintHaloKey === `${r},${c}`) this.hintHaloKey = null;
        this.board[r][c] = 1;
        this.audio.markX();
      }
      this.updateBoardUI();
    }

    playPlacementSound() {
      const res = validateQueens(this.currentLevel.regions, this.board);
      if (!res.valid) {
        this.audio.conflict();
      } else {
        this.audio.placeCrown();
      }
    }

    computeAutoX() {
      const N = this.currentLevel.size;
      const regs = this.currentLevel.regions;
      const grid = Array.from({ length: N }, () => new Array(N).fill(false));

      if (!this.autoX) {
        this.autoXGrid = grid;
        return;
      }

      const crowns = [];
      for (let r = 0; r < N; r++) {
        for (let c = 0; c < N; c++) {
          if (this.board[r][c] === 2) {
            crowns.push({ r, c, reg: regs[r][c] });
          }
        }
      }

      for (const q of crowns) {
        for (let r = 0; r < N; r++) {
          for (let c = 0; c < N; c++) {
            if (r === q.r && c === q.c) continue;
            if (this.board[r][c] !== 0) continue;
            const sameRow = r === q.r;
            const sameCol = c === q.c;
            const sameReg = regs[r][c] === q.reg;
            const adjacent = Math.abs(r - q.r) <= 1 && Math.abs(c - q.c) <= 1;
            if (sameRow || sameCol || sameReg || adjacent) {
              grid[r][c] = true;
            }
          }
        }
      }

      this.autoXGrid = grid;
    }

    useHint() {
      if (this.stageSolved) return;
      const lvl = this.currentLevel;
      const N = lvl.size;
      const solSet = new Set(lvl.solution.map(q => `${q.r},${q.c}`));

      // 1. Check if user placed any wrong crown -> highlight & clear it with explanation
      for (let r = 0; r < N; r++) {
        for (let c = 0; c < N; c++) {
          if (this.board[r][c] === 2 && !solSet.has(`${r},${c}`)) {
            this.board[r][c] = 1; // Mark as X since we know it's not a queen
            if (this.hintHaloKey === `${r},${c}`) this.hintHaloKey = null;
            this.hintMessage = `💡 힌트: (${r + 1}행 ${c + 1}열)의 왕관은 정답 위치가 아니어서 ×로 교정했습니다.`;
            this.audio.conflict();
            this.updateBoardUI();

            const cell = this.cellEls[r][c];
            cell.classList.remove('hint-removed');
            void cell.offsetWidth;
            cell.classList.add('hint-removed');
            this.flashInfoStrip();
            return;
          }
        }
      }

      // 2. Otherwise place 1 correct crown from the unique solution (prefer smallest unsolved region!)
      const regionSizes = new Array(N).fill(0);
      for (let r = 0; r < N; r++) {
        for (let c = 0; c < N; c++) {
          regionSizes[lvl.regions[r][c]]++;
        }
      }

      const missing = lvl.solution.filter(q => this.board[q.r][q.c] !== 2);
      if (missing.length === 0) return;

      missing.sort((a, b) => regionSizes[lvl.regions[a.r][a.c]] - regionSizes[lvl.regions[b.r][b.c]]);
      const pick = missing[0];

      this.board[pick.r][pick.c] = 2;
      this.hintHaloKey = `${pick.r},${pick.c}`;
      this.hintMessage = `💡 힌트: (${pick.r + 1}행 ${pick.c + 1}열)에 정답 왕관 👑을 배치했습니다!`;
      this.audio.hint();
      this.updateBoardUI();
      this.flashInfoStrip();
    }

    flashInfoStrip() {
      const strip = document.getElementById('info-strip');
      strip.classList.add('hint-flash');
      clearTimeout(this._flashTimer);
      this._flashTimer = setTimeout(() => strip.classList.remove('hint-flash'), 1600);
    }

    updateBoardUI() {
      const lvl = this.currentLevel;
      const N = lvl.size;
      const regs = lvl.regions;

      this.computeAutoX();
      const val = validateQueens(regs, this.board);

      const conflictRowSet = new Set(val.conflicts.rows);
      const conflictColSet = new Set(val.conflicts.cols);
      const conflictRegSet = new Set(val.conflicts.regions);

      // Update grid cells
      for (let r = 0; r < N; r++) {
        for (let c = 0; c < N; c++) {
          const cell = this.cellEls[r][c];
          const mark = cell.firstElementChild;
          const state = this.board[r][c];
          const key = `${r},${c}`;
          const isAuto = this.autoX && state === 0 && this.autoXGrid[r][c];
          const isConflict = val.conflictCells.has(key);
          const inConflictZone =
            conflictRowSet.has(r) ||
            conflictColSet.has(c) ||
            conflictRegSet.has(regs[r][c]);

          cell.classList.toggle('manual-x', state === 1);
          cell.classList.toggle('auto-x', isAuto);
          cell.classList.toggle('has-crown', state === 2);
          cell.classList.toggle('conflict', isConflict);
          cell.classList.toggle('conflict-zone', inConflictZone && !isConflict);
          cell.classList.toggle('hint-halo', state === 2 && this.hintHaloKey === key && !isConflict);

          if (state === 2) {
            if (!mark.firstElementChild) {
              const badge = document.createElement('span');
              badge.className = 'crown-badge';
              badge.textContent = '👑';
              mark.appendChild(badge);
            }
          } else {
            if (mark.firstElementChild) mark.innerHTML = '';
          }
        }
      }

      // Update progress pill
      document.getElementById('crown-progress').innerText = `${val.queenCount} / ${N}`;

      // Update region tracker chips
      const regCounts = new Array(N).fill(0);
      val.queens.forEach(q => {
        if (q.region >= 0 && q.region < N) regCounts[q.region]++;
      });
      for (let reg = 0; reg < N; reg++) {
        const chip = document.getElementById(`region-chip-${reg}`);
        if (!chip) continue;
        const cnt = regCounts[reg];
        chip.classList.toggle('solved', cnt === 1 && !conflictRegSet.has(reg));
        chip.classList.toggle('conflict', cnt > 1);
        chip.textContent = cnt === 1 ? '👑' : (cnt > 1 ? '!' : '');
      }

      // Update info / conflict warning strip
      const strip = document.getElementById('info-strip');
      const badge = document.getElementById('conflict-badge');
      const desc = document.getElementById('stage-desc');

      if (!val.valid) {
        strip.classList.add('has-conflict');
        badge.classList.remove('hidden');
        badge.innerText = '⚠️ 규칙 위반';
        desc.innerText = val.messages.join(' · ');
      } else {
        strip.classList.remove('has-conflict');
        badge.classList.add('hidden');
        desc.innerText = this.hintMessage || lvl.desc;
      }

      // Check win
      if (val.isWin && !this.stageSolved) {
        this.handleWin();
      }
    }

    handleWin() {
      const lvl = this.currentLevel;
      this.stageSolved = true;
      this.hintHaloKey = null;
      this.boardEl.classList.add('solved');

      if (!lvl.isRandom) {
        this.clearedMap[lvl.id] = true;
        this.saveCleared();
        this.updateClearedCounts();
      }

      this.audio.win();

      if (lvl.isRandom) {
        document.getElementById('win-title').innerText = `🎲 랜덤 ${DIFF_META[lvl.diff].label} 클리어!`;
        document.getElementById('win-sub').innerText = `${lvl.size}×${lvl.size} 유일 해 보드를 완벽하게 정복했습니다! 새 랜덤 퍼즐에 도전해 보세요.`;
        document.getElementById('btn-win-next').innerText = '새 랜덤 퍼즐 ▶';
      } else if (lvl.id === STAGES.length) {
        document.getElementById('win-title').innerText = '🏆 20스테이지 그랜드 마스터!';
        document.getElementById('win-sub').innerText = '모든 퀸즈 컬러 퍼즐 스테이지를 클리어했습니다! 이제 랜덤 도전으로 무한 즐겨 보세요.';
        document.getElementById('btn-win-next').innerText = 'STAGE 1부터 다시 ▶';
      } else {
        document.getElementById('win-title').innerText = `STAGE ${lvl.id} 클리어!`;
        document.getElementById('win-sub').innerText = `"${lvl.title}" (${DIFF_META[lvl.diff].label} ${lvl.size}×${lvl.size}) — 모든 왕관이 완벽하게 배치되었습니다.`;
        document.getElementById('btn-win-next').innerText = '다음 스테이지 ▶';
      }

      setTimeout(() => {
        if (this.stageSolved) {
          document.getElementById('win-overlay').classList.remove('hidden');
          if (typeof confetti === 'function') {
            confetti({ particleCount: 95, spread: 75, origin: { y: 0.55 } });
          }
        }
      }, 280);
    }

    updateClearedCounts() {
      const total = STAGES.filter(s => this.clearedMap[s.id]).length;
      document.getElementById('total-cleared').innerText = `${total} / ${STAGES.length}`;

      ['easy', 'normal', 'hard', 'master'].forEach(d => {
        const subset = STAGES.filter(s => s.diff === d);
        const clr = subset.filter(s => this.clearedMap[s.id]).length;
        const el = document.getElementById(`diff-cnt-${d}`);
        if (el) el.innerText = `${clr}/${subset.length}`;
      });
    }

    openStageModal() {
      const body = document.getElementById('stage-modal-body');
      body.innerHTML = '';

      ['easy', 'normal', 'hard', 'master'].forEach(diff => {
        const group = document.createElement('div');
        const subset = STAGES.map((lvl, idx) => ({ lvl, idx })).filter(x => x.lvl.diff === diff);
        const clrCount = subset.filter(x => this.clearedMap[x.lvl.id]).length;

        const heading = document.createElement('div');
        heading.className = 'modal-group-title';
        heading.innerHTML = `
          <span class="diff-dot ${diff}">${DIFF_META[diff].label}</span>
          <span>${DIFF_META[diff].size}×${DIFF_META[diff].size} 보드</span>
          <span style="color:#94a3b8;font-weight:600;">(${clrCount} / ${subset.length} 클리어)</span>
        `;
        group.appendChild(heading);

        const grid = document.createElement('div');
        grid.className = 'stage-grid';

        subset.forEach(({ lvl, idx }) => {
          const isClr = !!this.clearedMap[lvl.id];
          const isCur = !this.currentLevel.isRandom && this.currentLevel.id === lvl.id;
          const card = document.createElement('button');
          card.className = 'stage-card' + (isClr ? ' cleared' : '') + (isCur ? ' active' : '');
          card.innerHTML = `
            <div class="stage-card-top">
              <span>STAGE ${lvl.id}</span>
              <span>${isClr ? '✅ 클리어' : `👑 ${lvl.size}개`}</span>
            </div>
            <div class="stage-card-name">${lvl.title}</div>
            <div class="stage-card-meta">${lvl.size}×${lvl.size} · 유일 해 검증 완료</div>
          `;
          card.addEventListener('click', () => {
            this.closeStageModal();
            this.loadStageByIndex(idx);
          });
          grid.appendChild(card);
        });

        group.appendChild(grid);
        body.appendChild(group);
      });

      document.getElementById('stage-modal').classList.remove('hidden');
    }

    closeStageModal() {
      document.getElementById('stage-modal').classList.add('hidden');
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    window.__queensGame = new QueensGame();
  });

  return { STAGES, DIFF_META, generateQueensLevel, countSolutions, validateQueens };
});
