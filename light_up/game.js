(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.LightUpGame = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const DR = [-1, 1, 0, 0];
  const DC = [0, 0, -1, 1];

  const DIFF_ORDER = ['easy', 'normal', 'hard', 'master'];

  const DIFF_META = {
    easy:   { label: '쉬움',   size: 6, wallMin: 0.22, wallMax: 0.27, clueRatio: 0.84, minBulbs: 5, color: '#34d399' },
    normal: { label: '보통',   size: 7, wallMin: 0.23, wallMax: 0.27, clueRatio: 0.78, minBulbs: 7, color: '#38bdf8' },
    hard:   { label: '어려움', size: 8, wallMin: 0.22, wallMax: 0.27, clueRatio: 0.72, minBulbs: 9, color: '#a855f7' },
    master: { label: '마스터', size: 9, wallMin: 0.23, wallMax: 0.28, clueRatio: 0.66, minBulbs: 11, color: '#fb7185' }
  };

  function hashSeed(seed) {
    if (typeof seed === 'number' && Number.isFinite(seed)) {
      return (seed >>> 0) || 1;
    }
    const str = String(seed);
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0) || 1;
  }

  function createRng(seed) {
    let a = hashSeed(seed);
    return function next() {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffleWithRng(arr, rng) {
    const out = arr.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = out[i];
      out[i] = out[j];
      out[j] = tmp;
    }
    return out;
  }

  function isWallVal(val) {
    return val !== null && val !== undefined;
  }

  function normalizeBulbs(bulbsInput, size) {
    const bulbSet = new Set();
    const bulbList = [];

    const add = (r, c) => {
      const key = `${r},${c}`;
      if (!bulbSet.has(key)) {
        bulbSet.add(key);
        bulbList.push({ r, c });
      }
    };

    if (!bulbsInput) return { bulbSet, bulbList };

    if (Array.isArray(bulbsInput)) {
      if (bulbsInput.length > 0 && Array.isArray(bulbsInput[0])) {
        // 2D boolean/number grid
        for (let r = 0; r < bulbsInput.length; r++) {
          for (let c = 0; c < bulbsInput[r].length; c++) {
            if (bulbsInput[r][c]) add(r, c);
          }
        }
      } else {
        for (const item of bulbsInput) {
          if (item && typeof item.r === 'number' && typeof item.c === 'number') {
            add(item.r, item.c);
          } else if (typeof item === 'string') {
            const parts = item.split(',').map(Number);
            if (parts.length === 2 && !Number.isNaN(parts[0]) && !Number.isNaN(parts[1])) {
              add(parts[0], parts[1]);
            }
          }
        }
      }
    } else if (bulbsInput instanceof Set) {
      for (const key of bulbsInput) {
        if (typeof key === 'string') {
          const [r, c] = key.split(',').map(Number);
          if (!Number.isNaN(r) && !Number.isNaN(c)) add(r, c);
        } else if (key && typeof key.r === 'number' && typeof key.c === 'number') {
          add(key.r, key.c);
        }
      }
    } else if (typeof bulbsInput === 'object') {
      for (const [key, val] of Object.entries(bulbsInput)) {
        if (!val) continue;
        const [r, c] = key.split(',').map(Number);
        if (!Number.isNaN(r) && !Number.isNaN(c)) add(r, c);
      }
    }

    // Keep size parameter available for bounds checks in validateAkari
    void size;
    return { bulbSet, bulbList };
  }

  /**
   * Validates an Akari (Light Up) board state against all 3 rules:
   * 1. Every non-wall cell is illuminated.
   * 2. Zero pairs of bulbs illuminate each other.
   * 3. Every numbered wall has the exact required number of orthogonally adjacent bulbs.
   */
  function validateAkari(puzzle, bulbsInput) {
    const size = puzzle.size || puzzle.grid.length;
    const grid = puzzle.grid;
    const { bulbSet, bulbList } = normalizeBulbs(bulbsInput, size);

    const litGrid = Array.from({ length: size }, () => Array(size).fill(0));
    let invalidPlacementCount = 0;

    // 1. Propagate illumination from each bulb
    for (const b of bulbList) {
      if (b.r < 0 || b.r >= size || b.c < 0 || b.c >= size || isWallVal(grid[b.r][b.c])) {
        invalidPlacementCount++;
        continue;
      }
      litGrid[b.r][b.c]++;
      for (let d = 0; d < 4; d++) {
        let nr = b.r + DR[d];
        let nc = b.c + DC[d];
        while (nr >= 0 && nr < size && nc >= 0 && nc < size && !isWallVal(grid[nr][nc])) {
          litGrid[nr][nc]++;
          nr += DR[d];
          nc += DC[d];
        }
      }
    }

    // 2. Detect bulb-to-bulb sightline conflicts (scan Right and Down to avoid duplicates)
    const conflictBulbs = new Set();
    const conflictBeams = [];
    const conflictCells = new Set();

    for (const b of bulbList) {
      if (b.r < 0 || b.r >= size || b.c < 0 || b.c >= size || isWallVal(grid[b.r][b.c])) continue;

      const scanDirs = [[0, 1], [1, 0]];
      for (const [dr, dc] of scanDirs) {
        const path = [];
        let nr = b.r + dr;
        let nc = b.c + dc;
        while (nr >= 0 && nr < size && nc >= 0 && nc < size && !isWallVal(grid[nr][nc])) {
          const key = `${nr},${nc}`;
          if (bulbSet.has(key)) {
            conflictBulbs.add(`${b.r},${b.c}`);
            conflictBulbs.add(key);
            conflictBeams.push({ r1: b.r, c1: b.c, r2: nr, c2: nc });
            for (const cellKey of path) conflictCells.add(cellKey);
            break; // next bulb along same line will be paired from (nr, nc)
          }
          path.push(key);
          nr += dr;
          nc += dc;
        }
      }
    }

    // 3. Count illuminated white cells and check numbered wall clues
    let totalWhite = 0;
    let litCount = 0;
    const unlitCells = [];
    const wallStatus = {};
    let cluesTotal = 0;
    let cluesExact = 0;
    let cluesOver = 0;

    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const val = grid[r][c];
        if (!isWallVal(val)) {
          totalWhite++;
          if (litGrid[r][c] > 0) {
            litCount++;
          } else {
            unlitCells.push({ r, c });
          }
        } else if (val >= 0) {
          cluesTotal++;
          let adj = 0;
          for (let d = 0; d < 4; d++) {
            const nr = r + DR[d];
            const nc = c + DC[d];
            if (nr >= 0 && nr < size && nc >= 0 && nc < size && bulbSet.has(`${nr},${nc}`)) {
              adj++;
            }
          }
          let state = 'need';
          if (adj === val) {
            state = 'exact';
            cluesExact++;
          } else if (adj > val) {
            state = 'over';
            cluesOver++;
          }
          wallStatus[`${r},${c}`] = { r, c, clue: val, count: adj, state };
        }
      }
    }

    const allLit = totalWhite > 0 && litCount === totalWhite;
    const zeroConflicts = conflictBeams.length === 0 && invalidPlacementCount === 0;
    const allCluesExact = cluesExact === cluesTotal;
    const valid = allLit && zeroConflicts && allCluesExact;

    return {
      valid,
      solved: valid,
      allLit,
      zeroConflicts,
      allCluesExact,
      litCount,
      totalWhite,
      unlitCells,
      litGrid,
      conflictBulbs,
      conflictBeams,
      conflictCells,
      wallStatus,
      cluesExact,
      cluesTotal,
      cluesOver,
      invalidPlacementCount
    };
  }

  /**
   * Checks if placing a wall at (r, c) creates a 2x2 solid wall block.
   */
  function wouldMake2x2Wall(walls, size, r, c) {
    const offsets = [
      [[0, -1], [-1, 0], [-1, -1]],
      [[0, 1], [-1, 0], [-1, 1]],
      [[0, -1], [1, 0], [1, -1]],
      [[0, 1], [1, 0], [1, 1]]
    ];
    for (const tri of offsets) {
      let allW = true;
      for (const [dr, dc] of tri) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr < 0 || nr >= size || nc < 0 || nc >= size || !walls[nr][nc]) {
          allW = false;
          break;
        }
      }
      if (allW) return true;
    }
    return false;
  }

  /**
   * Generates a 100% guaranteed valid & fun Akari puzzle.
   * Accepts diff ('easy'|'normal'|'hard'|'master') and optional deterministic seed.
   */
  function generateAkari(diff = 'easy', seed) {
    const cfg = DIFF_META[diff] || DIFF_META.easy;
    const safeDiff = DIFF_META[diff] ? diff : 'easy';
    const size = cfg.size;
    const actualSeed = (seed === undefined || seed === null)
      ? ((Math.floor(Math.random() * 0x7fffffff) ^ (Date.now() & 0x7fffffff)) >>> 0)
      : seed;

    const baseRng = createRng(actualSeed);

    for (let attempt = 0; attempt < 40; attempt++) {
      const rng = createRng(hashSeed(actualSeed) + attempt * 7919);

      // Step 1: Place symmetric / aesthetically clustered wall blocks (~22-28% of board)
      const walls = Array.from({ length: size }, () => Array(size).fill(false));
      const ratio = cfg.wallMin + rng() * (cfg.wallMax - cfg.wallMin);
      const targetWalls = Math.max(4, Math.round(size * size * ratio));
      let wallCount = 0;

      // Build list of half-board coordinates for 180° rotational symmetry
      const pairs = [];
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          const mr = size - 1 - r;
          const mc = size - 1 - c;
          if (r < mr || (r === mr && c <= mc)) {
            pairs.push({ r, c, mr, mc, isCenter: r === mr && c === mc });
          }
        }
      }

      const shuffledPairs = shuffleWithRng(pairs, rng);

      // First pass: place symmetric wall pairs avoiding 2x2 blobs
      for (const p of shuffledPairs) {
        if (wallCount >= targetWalls) break;
        const addCount = p.isCenter ? 1 : 2;
        if (wallCount + addCount > targetWalls + 1) continue;

        // Avoid crowding corners too heavily
        const isCorner = (p.r === 0 || p.r === size - 1) && (p.c === 0 || p.c === size - 1);
        if (isCorner && rng() < 0.55) continue;

        if (wouldMake2x2Wall(walls, size, p.r, p.c)) continue;
        walls[p.r][p.c] = true;
        if (!p.isCenter) {
          if (wouldMake2x2Wall(walls, size, p.mr, p.mc)) {
            walls[p.r][p.c] = false;
            continue;
          }
          walls[p.mr][p.mc] = true;
        }
        wallCount += addCount;
      }

      // Optional slight asymmetric cluster accent if still below targetWalls
      if (wallCount < targetWalls) {
        const singles = [];
        for (let r = 0; r < size; r++) {
          for (let c = 0; c < size; c++) {
            if (!walls[r][c]) singles.push({ r, c });
          }
        }
        for (const s of shuffleWithRng(singles, rng)) {
          if (wallCount >= targetWalls) break;
          if (wouldMake2x2Wall(walls, size, s.r, s.c)) continue;
          walls[s.r][s.c] = true;
          wallCount++;
        }
      }

      // Step 2: Greedily place non-conflicting bulbs until 100% of white cells are illuminated
      // Because every chosen cell is currently UNLIT, it can never see an already-placed bulb!
      const lit = Array.from({ length: size }, () => Array(size).fill(false));
      const solution = [];

      const countGain = (r, c) => {
        let gain = 1; // (r, c) itself is unlit
        for (let d = 0; d < 4; d++) {
          let nr = r + DR[d];
          let nc = c + DC[d];
          while (nr >= 0 && nr < size && nc >= 0 && nc < size && !walls[nr][nc]) {
            if (!lit[nr][nc]) gain++;
            nr += DR[d];
            nc += DC[d];
          }
        }
        return gain;
      };

      const illuminateFrom = (r, c) => {
        lit[r][c] = true;
        for (let d = 0; d < 4; d++) {
          let nr = r + DR[d];
          let nc = c + DC[d];
          while (nr >= 0 && nr < size && nc >= 0 && nc < size && !walls[nr][nc]) {
            lit[nr][nc] = true;
            nr += DR[d];
            nc += DC[d];
          }
        }
      };

      while (true) {
        let bestGain = -1;
        let candidates = [];

        for (let r = 0; r < size; r++) {
          for (let c = 0; c < size; c++) {
            if (walls[r][c] || lit[r][c]) continue;
            const g = countGain(r, c);
            if (g > bestGain) {
              bestGain = g;
              candidates = [{ r, c }];
            } else if (g === bestGain) {
              candidates.push({ r, c });
            }
          }
        }

        if (candidates.length === 0) break;

        // Shuffle ties and pick one
        const pick = candidates[Math.floor(rng() * candidates.length)];
        solution.push(pick);
        illuminateFrom(pick.r, pick.c);
      }

      if (solution.length < cfg.minBulbs && attempt < 30) continue;

      // Step 3: Build grid and assign clue numbers to ~65-85% of walls
      const bulbSet = new Set(solution.map(b => `${b.r},${b.c}`));
      const grid = Array.from({ length: size }, (_, r) =>
        Array.from({ length: size }, (_, c) => (walls[r][c] ? -1 : null))
      );

      const wallInfos = [];
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          if (!walls[r][c]) continue;
          let adjWhite = 0;
          let adjBulbs = 0;
          for (let d = 0; d < 4; d++) {
            const nr = r + DR[d];
            const nc = c + DC[d];
            if (nr >= 0 && nr < size && nc >= 0 && nc < size && !walls[nr][nc]) {
              adjWhite++;
              if (bulbSet.has(`${nr},${nc}`)) adjBulbs++;
            }
          }
          wallInfos.push({ r, c, adjWhite, adjBulbs });
        }
      }

      const informativeWalls = wallInfos.filter(w => w.adjWhite > 0);
      const targetClues = Math.min(
        informativeWalls.length,
        Math.max(3, Math.round(wallInfos.length * cfg.clueRatio))
      );

      // Prioritize walls with non-zero clues slightly while keeping authentic 0 clues in the mix
      const highClue = shuffleWithRng(informativeWalls.filter(w => w.adjBulbs >= 2), rng);
      const oneClue = shuffleWithRng(informativeWalls.filter(w => w.adjBulbs === 1), rng);
      const zeroClue = shuffleWithRng(informativeWalls.filter(w => w.adjBulbs === 0), rng);

      const prioritized = [...highClue, ...oneClue, ...zeroClue];
      // Shuffle with gentle weighting so 0s still appear naturally
      const selectedClues = [];
      const maxZeros = Math.max(1, Math.floor(targetClues * 0.25));
      let zeroUsed = 0;

      for (const w of prioritized) {
        if (selectedClues.length >= targetClues) break;
        if (w.adjBulbs === 0) {
          if (zeroUsed >= maxZeros && selectedClues.length + (highClue.length + oneClue.length) >= targetClues) {
            continue;
          }
          zeroUsed++;
        }
        selectedClues.push(w);
      }

      // If still short, fill from remaining informative walls
      if (selectedClues.length < targetClues) {
        const chosenSet = new Set(selectedClues.map(w => `${w.r},${w.c}`));
        for (const w of shuffleWithRng(informativeWalls, rng)) {
          if (selectedClues.length >= targetClues) break;
          if (!chosenSet.has(`${w.r},${w.c}`)) {
            selectedClues.push(w);
            chosenSet.add(`${w.r},${w.c}`);
          }
        }
      }

      for (const w of selectedClues) {
        grid[w.r][w.c] = w.adjBulbs;
      }

      // Sort solution top-to-bottom, left-to-right for deterministic hint ordering
      solution.sort((a, b) => (a.r - b.r) || (a.c - b.c));

      const puzzle = {
        id: 'rand_' + Math.floor(baseRng() * 1e9),
        diff: safeDiff,
        size,
        title: `🎲 랜덤 ${cfg.label} 도전`,
        desc: `${size}×${size} 무작위 라이트 업 퍼즐! 전구끼리 마주보지 않게 모든 빈 칸을 밝히고 숫자 벽을 만족시키세요.`,
        grid,
        solution,
        seed: actualSeed,
        isRandom: true
      };

      // Step 4: Verify solution passes all 3 Akari rules and empty board is unsolved
      const solCheck = validateAkari(puzzle, solution);
      const emptyCheck = validateAkari(puzzle, []);
      if (solCheck.valid && !emptyCheck.valid) {
        return puzzle;
      }
    }

    // Should never happen because greedy placement is mathematically guaranteed valid,
    // but keep an ultra-safe fallback just in case.
    const fallbackGrid = Array.from({ length: size }, () => Array(size).fill(null));
    fallbackGrid[1][1] = 1;
    const fallbackSol = [{ r: 0, c: 1 }];
    for (let r = 1; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (r === 1 && c === 1) continue;
        if (c === r) fallbackSol.push({ r, c });
      }
    }
    return {
      id: 'rand_fb_' + actualSeed,
      diff: safeDiff,
      size,
      title: `🎲 랜덤 ${cfg.label} 도전`,
      desc: '모든 빈 칸을 전구로 밝히세요.',
      grid: fallbackGrid,
      solution: fallbackSol,
      seed: actualSeed,
      isRandom: true
    };
  }

  // 20 Deterministic Seeded Stages (5 per difficulty: 쉬움 6x6, 보통 7x7, 어려움 8x8, 마스터 9x9)
  const STAGE_DEFS = [
    // EASY (6x6)
    {
      id: 1, diff: 'easy', seed: 10107,
      title: '첫 번째 불빛',
      desc: '빈 칸을 클릭해 전구(💡)를 켜세요! 숫자 벽은 상하좌우에 맞닿은 정확한 전구 개수를 뜻합니다.'
    },
    {
      id: 2, diff: 'easy', seed: 10219,
      title: '그림자 없는 방',
      desc: '전구는 가로·세로 직선으로 벽까지 빛을 비춥니다. 전구끼리 서로 비추면 빨간 충돌 경고가 뜹니다!'
    },
    {
      id: 3, diff: 'easy', seed: 10331,
      title: '0의 법칙',
      desc: '우클릭(또는 ✕ 표시 모드)으로 전구가 올 수 없는 칸에 ✕ 메모를 남기면 추리가 훨씬 빨라집니다.'
    },
    {
      id: 4, diff: 'easy', seed: 10457,
      title: '대칭 회랑',
      desc: '숫자가 큰 벽(2·3) 주변부터 확정해 나가면 나머지 구역이 연쇄적으로 풀립니다.'
    },
    {
      id: 5, diff: 'easy', seed: 10589,
      title: '황금빛 아트리움',
      desc: '쉬움 난이도의 마지막 관문! 모든 숫자 벽을 초록빛으로 완성해 보세요.'
    },

    // NORMAL (7x7)
    {
      id: 6, diff: 'normal', seed: 20113,
      title: '일곱 개의 등불',
      desc: '7×7 보드로 확장되었습니다! 숫자 없는 검은 벽은 빛만 막아주는 순수 장애물입니다.'
    },
    {
      id: 7, diff: 'normal', seed: 20249,
      title: '교차하는 시선',
      desc: '이미 다른 전구가 비추고 있는 칸에는 전구를 놓을 수 없습니다. 사각지대를 찾아보세요.'
    },
    {
      id: 8, diff: 'normal', seed: 20393,
      title: '모서리의 빛',
      desc: '구석진 칸은 비출 수 있는 후보 자리가 적습니다. 외곽부터 차근차근 밝혀 보세요.'
    },
    {
      id: 9, diff: 'normal', seed: 20507,
      title: '유리 정원',
      desc: '두 숫자 벽이 공유하는 칸에 전구를 두면 한 번에 두 조건을 함께 채울 수 있습니다.'
    },
    {
      id: 10, diff: 'normal', seed: 20641,
      title: '황혼의 미궁',
      desc: '보통 난이도 피날레! 막힐 땐 페널티 없는 💡 힌트 버튼으로 한 수씩 확인해 보세요.'
    },

    // HARD (8x8)
    {
      id: 11, diff: 'hard', seed: 30137,
      title: '어둠의 성채',
      desc: '8×8 본격 추리 스테이지! 숫자 없는 벽의 비중이 늘어나 공간 추론이 중요해집니다.'
    },
    {
      id: 12, diff: 'hard', seed: 30271,
      title: '쌍둥이 기둥',
      desc: '한 줄을 비추는 전구 하나가 멀리 떨어진 벽의 후보 칸을 지워줍니다.'
    },
    {
      id: 13, diff: 'hard', seed: 30403,
      title: '빛의 교차로',
      desc: '충돌 없이 좁은 통로들을 교차 조명해 숨은 어두운 칸을 찾아내세요.'
    },
    {
      id: 14, diff: 'hard', seed: 30559,
      title: '비밀의 회랑',
      desc: '어느 전구도 닿지 못하는 외로운 칸이 보인다면, 그 칸 자체가 정답 전구 자리입니다!'
    },
    {
      id: 15, diff: 'hard', seed: 30697,
      title: '별빛 천문대',
      desc: '어려움 난이도 최종 시험! 정밀한 ✕ 표시로 완벽한 조명을 설계하세요.'
    },

    // MASTER (9x9)
    {
      id: 16, diff: 'master', seed: 40153,
      title: '거장의 등대',
      desc: '9×9 마스터 등급! 최소한의 단서로 광활한 보드를 빈틈없이 밝혀 보세요.'
    },
    {
      id: 17, diff: 'master', seed: 40289,
      title: '무한 회랑',
      desc: '긴 직선 복도가 보드 전체를 가릅니다. 시선 충돌에 주의하며 균형을 잡으세요.'
    },
    {
      id: 18, diff: 'master', seed: 40427,
      title: '황금 비율',
      desc: '대칭 구조 속에 숨겨진 비대칭 해법을 논리적으로 좁혀 나가세요.'
    },
    {
      id: 19, diff: 'master', seed: 40591,
      title: '심야의 아카리',
      desc: '최상위 난이도의 고밀도 퍼즐! 모든 구역이 하나의 빛의 그물로 연결됩니다.'
    },
    {
      id: 20, diff: 'master', seed: 40751,
      title: '태양의 신전',
      desc: '마지막 마스터 스테이지! 20번째 성전을 황금빛으로 완성해 마스터에 등극하세요.'
    }
  ];

  const STAGES = STAGE_DEFS.map(def => {
    const generated = generateAkari(def.diff, def.seed);
    return {
      ...generated,
      id: def.id,
      diff: def.diff,
      title: def.title,
      desc: def.desc,
      isRandom: false
    };
  });

  // Node.js / headless environment export
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return { STAGES, generateAkari, validateAkari, DIFF_META };
  }

  // ==================== BROWSER STUDIO UI ====================
  const SAVE_KEY = 'ssampong_light_up_v1';

  const BULB_SVG = `
    <svg class="bulb-svg" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="M32 7C20.95 7 12 15.8 12 26.65C12 33.4 15.55 39.2 20.8 42.65C22.25 43.6 23.2 45.15 23.45 46.9L23.85 49.5H40.15L40.55 46.9C40.8 45.15 41.75 43.6 43.2 42.65C48.45 39.2 52 33.4 52 26.65C52 15.8 43.05 7 32 7Z" fill="url(#bulbCore)" stroke="#fef9c3" stroke-width="2.4"/>
      <path d="M25.5 34.5C25.5 30 28.2 26.5 32 26.5C35.8 26.5 38.5 30 38.5 34.5" stroke="#b45309" stroke-width="2.4" stroke-linecap="round"/>
      <rect x="24.5" y="49.5" width="15" height="4.2" rx="2" fill="#cbd5e1"/>
      <rect x="26.5" y="54.8" width="11" height="3.8" rx="1.9" fill="#94a3b8"/>
    </svg>
  `;

  const CONFLICT_BULB_SVG = `
    <svg class="bulb-svg" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="M32 7C20.95 7 12 15.8 12 26.65C12 33.4 15.55 39.2 20.8 42.65C22.25 43.6 23.2 45.15 23.45 46.9L23.85 49.5H40.15L40.55 46.9C40.8 45.15 41.75 43.6 43.2 42.65C48.45 39.2 52 33.4 52 26.65C52 15.8 43.05 7 32 7Z" fill="url(#bulbErr)" stroke="#ffe4e6" stroke-width="2.4"/>
      <path d="M26 23L38 35M38 23L26 35" stroke="#881337" stroke-width="3.2" stroke-linecap="round"/>
      <rect x="24.5" y="49.5" width="15" height="4.2" rx="2" fill="#fda4af"/>
      <rect x="26.5" y="54.8" width="11" height="3.8" rx="1.9" fill="#fb7185"/>
    </svg>
  `;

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
      gain.gain.exponentialRampToValueAtTime(vol, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    }
    bulbOn() {
      this.tone(587.33, 0.07, 'triangle', 0.085);
      this.tone(880, 0.1, 'sine', 0.06, 0.025);
    }
    bulbOff() {
      this.tone(340, 0.07, 'triangle', 0.065);
    }
    mark() {
      this.tone(460, 0.045, 'sine', 0.045);
    }
    clueExact() {
      this.tone(1046.5, 0.11, 'sine', 0.055, 0.03);
    }
    conflict() {
      this.tone(185, 0.11, 'sawtooth', 0.055);
      this.tone(155, 0.13, 'sawtooth', 0.05, 0.07);
    }
    hint() {
      this.tone(783.99, 0.1, 'sine', 0.07);
      this.tone(1174.66, 0.13, 'sine', 0.065, 0.055);
    }
    win() {
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
        this.tone(f, 0.24, 'triangle', 0.09, i * 0.068);
      });
    }
  }

  class AkariApp {
    constructor() {
      this.boardEl = document.getElementById('akari-board');
      this.svgEl = document.getElementById('conflict-svg');
      this.bannerEl = document.getElementById('status-banner');
      this.audio = new SoundFX();

      this.clearedMap = this.loadCleared();
      this.selectedDiff = 'easy';
      this.stageIdx = 0;
      this.currentPuzzle = STAGES[0];
      this.mode = 'bulb'; // 'bulb' | 'mark'

      this.bulbs = new Set(); // "r,c"
      this.marks = new Set(); // "r,c"
      this.cellEls = [];      // 2D array of DOM elements
      this.prevExactClues = new Set();
      this.stageSolved = false;
      this.bannerTimer = null;

      // Start at first uncleared stage if any
      const firstUncleared = STAGES.findIndex(s => !this.clearedMap[s.id]);
      if (firstUncleared !== -1) this.stageIdx = firstUncleared;

      this.bindEvents();
      this.loadStageByIndex(this.stageIdx);
    }

    loadCleared() {
      try {
        return JSON.parse(localStorage.getItem(SAVE_KEY) || '{}') || {};
      } catch {
        return {};
      }
    }

    saveCleared() {
      try {
        localStorage.setItem(SAVE_KEY, JSON.stringify(this.clearedMap));
      } catch { /* ignore storage errors */ }
    }

    bindEvents() {
      window.addEventListener('resize', () => this.drawConflictOverlay());

      // Mode dock buttons
      document.querySelectorAll('.tool-btn[data-mode]').forEach(btn => {
        btn.addEventListener('click', () => this.setMode(btn.dataset.mode));
      });

      // Difficulty tabs
      document.querySelectorAll('.diff-btn').forEach(btn => {
        btn.addEventListener('click', () => this.selectDifficulty(btn.dataset.diff));
      });

      // Random button
      document.getElementById('btn-random').addEventListener('click', () => {
        this.startRandomPuzzle(this.selectedDiff);
      });

      // Stage navigation
      document.getElementById('btn-prev').addEventListener('click', () => {
        this.loadStageByIndex((this.stageIdx - 1 + STAGES.length) % STAGES.length);
      });
      document.getElementById('btn-next').addEventListener('click', () => {
        this.loadStageByIndex((this.stageIdx + 1) % STAGES.length);
      });

      // Quick actions
      document.getElementById('btn-hint').addEventListener('click', () => this.applySmartHint());
      document.getElementById('btn-clear').addEventListener('click', () => this.resetBoard());

      // Win overlay buttons
      document.getElementById('btn-win-replay').addEventListener('click', () => {
        document.getElementById('win-overlay').classList.add('hidden');
      });
      document.getElementById('btn-win-next').addEventListener('click', () => {
        document.getElementById('win-overlay').classList.add('hidden');
        if (this.currentPuzzle.isRandom) {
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
        if (e.key === '1') this.setMode('bulb');
        else if (e.key === '2') this.setMode('mark');
        else if (e.key === 'h' || e.key === 'H') this.applySmartHint();
        else if (e.key === 'r' || e.key === 'R') this.resetBoard();
        else if (e.key === 'n' || e.key === 'N') this.startRandomPuzzle(this.selectedDiff);
        else if (e.key === 'Escape') this.closeStageModal();
      });
    }

    setMode(mode) {
      this.mode = mode;
      document.querySelectorAll('.tool-btn[data-mode]').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.mode === mode);
      });
    }

    selectDifficulty(diff) {
      this.selectedDiff = diff;
      this.syncDiffButtons();
      const inDiff = STAGES.map((s, i) => ({ s, i })).filter(x => x.s.diff === diff);
      const target = inDiff.find(x => !this.clearedMap[x.s.id]) || inDiff[0];
      if (target) this.loadStageByIndex(target.i);
    }

    startRandomPuzzle(diff) {
      this.selectedDiff = diff;
      this.syncDiffButtons();
      const puzzle = generateAkari(diff);
      this.loadPuzzleObject(puzzle);
      this.audio.hint();
    }

    syncDiffButtons() {
      document.querySelectorAll('.diff-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.diff === this.selectedDiff);
      });
    }

    loadStageByIndex(idx) {
      this.stageIdx = idx;
      const stage = STAGES[idx];
      this.selectedDiff = stage.diff;
      this.syncDiffButtons();
      this.loadPuzzleObject(stage);
    }

    loadPuzzleObject(puzzle) {
      this.currentPuzzle = puzzle;
      this.bulbs = new Set();
      this.marks = new Set();
      this.prevExactClues = new Set();
      this.stageSolved = false;
      this.hideBanner();
      document.getElementById('win-overlay').classList.add('hidden');

      const meta = DIFF_META[puzzle.diff];
      const badge = document.getElementById('stage-diff-badge');
      badge.className = `diff-dot ${puzzle.diff}`;
      badge.textContent = meta.label;

      document.getElementById('stage-num').textContent = puzzle.isRandom
        ? 'RANDOM'
        : `STAGE ${puzzle.id}`;
      document.getElementById('stage-title').textContent = puzzle.title;
      document.getElementById('stage-desc').textContent = puzzle.desc;

      this.buildBoardDOM();
      this.updateProgressCounts();
      this.recalculate(false);
    }

    resetBoard() {
      this.bulbs.clear();
      this.marks.clear();
      this.prevExactClues.clear();
      this.stageSolved = false;
      this.hideBanner();
      document.getElementById('win-overlay').classList.add('hidden');
      this.audio.bulbOff();
      this.recalculate(false);
    }

    buildBoardDOM() {
      const { size, grid } = this.currentPuzzle;
      this.boardEl.style.setProperty('--grid-size', size);
      this.boardEl.innerHTML = '';
      this.cellEls = Array.from({ length: size }, () => Array(size).fill(null));

      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          const val = grid[r][c];
          const el = document.createElement('div');
          el.className = 'cell';
          el.dataset.r = r;
          el.dataset.c = c;
          el.setAttribute('role', 'gridcell');

          if (isWallVal(val)) {
            el.classList.add('wall');
            if (val >= 0) {
              el.classList.add('clue-need');
              const numSpan = document.createElement('span');
              numSpan.className = 'wall-num';
              numSpan.textContent = String(val);
              el.appendChild(numSpan);
            } else {
              el.classList.add('wall-blank');
            }
          } else {
            el.classList.add('white');
            el.addEventListener('contextmenu', e => e.preventDefault());
            el.addEventListener('mousedown', e => {
              e.preventDefault();
              if (e.button === 2) {
                this.handleRightClick(r, c);
              } else if (e.button === 0) {
                this.handlePrimaryClick(r, c);
              }
            });
            el.addEventListener('touchstart', e => {
              if (e.touches.length !== 1) return;
              e.preventDefault();
              this.handlePrimaryClick(r, c);
            }, { passive: false });
          }

          this.boardEl.appendChild(el);
          this.cellEls[r][c] = el;
        }
      }
    }

    handlePrimaryClick(r, c) {
      if (this.stageSolved) return;
      const key = `${r},${c}`;
      if (this.mode === 'bulb') {
        if (this.bulbs.has(key)) {
          this.bulbs.delete(key);
          this.audio.bulbOff();
        } else {
          this.marks.delete(key);
          this.bulbs.add(key);
          this.audio.bulbOn();
        }
      } else {
        // X-mark mode
        if (this.marks.has(key)) {
          this.marks.delete(key);
          this.audio.mark();
        } else {
          this.bulbs.delete(key);
          this.marks.add(key);
          this.audio.mark();
        }
      }
      this.recalculate(true);
    }

    handleRightClick(r, c) {
      if (this.stageSolved) return;
      const key = `${r},${c}`;
      if (this.bulbs.has(key)) {
        this.bulbs.delete(key);
        this.audio.bulbOff();
      } else if (this.marks.has(key)) {
        this.marks.delete(key);
        this.audio.mark();
      } else {
        this.marks.add(key);
        this.audio.mark();
      }
      this.recalculate(true);
    }

    flashCell(r, c, cls) {
      const el = this.cellEls[r] && this.cellEls[r][c];
      if (!el) return;
      el.classList.remove('hint-pulse', 'hint-remove-pulse');
      // Force reflow so repeated pulses animate cleanly
      void el.offsetWidth;
      el.classList.add(cls);
      setTimeout(() => el.classList.remove(cls), 1150);
    }

    showBanner(msg, type = 'info') {
      clearTimeout(this.bannerTimer);
      this.bannerEl.textContent = msg;
      this.bannerEl.className = `status-banner ${type}`;
      this.bannerTimer = setTimeout(() => this.hideBanner(), 4200);
    }

    hideBanner() {
      clearTimeout(this.bannerTimer);
      this.bannerEl.className = 'status-banner hidden';
      this.bannerEl.textContent = '';
    }

    /**
     * Smart penalty-free hint:
     * 1. If player placed a conflicting/over-clue bulb or non-solution bulb -> highlights & removes it.
     * 2. Otherwise places 1 missing solution bulb with a golden pulse!
     */
    applySmartHint() {
      if (this.stageSolved) {
        this.showBanner('이미 퍼즐을 완성했습니다! 다음 스테이지에 도전해 보세요.', 'info');
        return;
      }

      const puzzle = this.currentPuzzle;
      const solSet = new Set(puzzle.solution.map(b => `${b.r},${b.c}`));
      const res = validateAkari(puzzle, this.bulbs);

      // 1a. Check conflicting bulbs first
      if (res.conflictBulbs.size > 0) {
        // Prefer removing a conflicting bulb that is not in solution
        let targetKey = null;
        for (const k of res.conflictBulbs) {
          if (!solSet.has(k)) { targetKey = k; break; }
        }
        if (!targetKey) targetKey = res.conflictBulbs.values().next().value;
        const [r, c] = targetKey.split(',').map(Number);
        this.bulbs.delete(targetKey);
        this.audio.hint();
        this.recalculate(false);
        this.flashCell(r, c, 'hint-remove-pulse');
        this.showBanner(`힌트: 충돌하는 전구 (${r + 1}행 ${c + 1}열)를 제거했습니다.`, 'warn');
        return;
      }

      // 1b. Check any bulb not in the verified solution
      for (const k of this.bulbs) {
        if (!solSet.has(k)) {
          const [r, c] = k.split(',').map(Number);
          this.bulbs.delete(k);
          this.audio.hint();
          this.recalculate(false);
          this.flashCell(r, c, 'hint-remove-pulse');
          this.showBanner(`힌트: 잘못된 위치의 전구 (${r + 1}행 ${c + 1}열)를 제거했습니다.`, 'warn');
          return;
        }
      }

      // 2. Place 1 missing solution bulb (prefer one adjacent to an unsatisfied numbered wall)
      const missing = puzzle.solution.filter(b => !this.bulbs.has(`${b.r},${b.c}`));
      if (missing.length === 0) return;

      let chosen = missing.find(b => {
        for (let d = 0; d < 4; d++) {
          const nr = b.r + DR[d];
          const nc = b.c + DC[d];
          const ws = res.wallStatus[`${nr},${nc}`];
          if (ws && ws.state === 'need') return true;
        }
        return false;
      });
      if (!chosen) chosen = missing[0];

      const key = `${chosen.r},${chosen.c}`;
      this.marks.delete(key);
      this.bulbs.add(key);
      this.audio.hint();
      this.recalculate(true);
      this.flashCell(chosen.r, chosen.c, 'hint-pulse');
      this.showBanner(`힌트: ${chosen.r + 1}행 ${chosen.c + 1}열에 정답 전구(💡)를 배치했습니다!`, 'info');
    }

    recalculate(triggerFeedback) {
      const puzzle = this.currentPuzzle;
      const res = validateAkari(puzzle, this.bulbs);
      this.lastResult = res;

      const { size, grid } = puzzle;

      // Update every cell's visual state
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          const el = this.cellEls[r][c];
          const val = grid[r][c];
          const key = `${r},${c}`;

          if (isWallVal(val)) {
            if (val >= 0) {
              const ws = res.wallStatus[key];
              el.classList.remove('clue-need', 'clue-exact', 'clue-over');
              el.classList.add(`clue-${ws.state}`);
            }
          } else {
            const hasBulb = this.bulbs.has(key);
            const hasMark = this.marks.has(key);
            const litVal = res.litGrid[r][c];
            const isConflictBulb = res.conflictBulbs.has(key);
            const isConflictBeam = res.conflictCells.has(key);

            el.classList.toggle('lit', litVal >= 1 && !isConflictBeam && !isConflictBulb);
            el.classList.toggle('lit-strong', litVal >= 2 && !isConflictBeam && !isConflictBulb);
            el.classList.toggle('has-bulb', hasBulb && !isConflictBulb);
            el.classList.toggle('conflict-bulb', isConflictBulb);
            el.classList.toggle('conflict-beam', isConflictBeam && !hasBulb);

            if (hasBulb) {
              const desiredMode = isConflictBulb ? 'err' : 'ok';
              if (el.dataset.render !== 'bulb-' + desiredMode) {
                el.innerHTML = isConflictBulb ? CONFLICT_BULB_SVG : BULB_SVG;
                el.dataset.render = 'bulb-' + desiredMode;
              }
            } else if (hasMark) {
              if (el.dataset.render !== 'mark') {
                el.innerHTML = '<span class="cell-mark">✕</span>';
                el.dataset.render = 'mark';
              }
            } else {
              if (el.dataset.render !== 'empty') {
                el.innerHTML = '';
                el.dataset.render = 'empty';
              }
            }
          }
        }
      }

      // Draw SVG crimson conflict beams between conflicting bulbs
      this.drawConflictOverlay();

      // Update live stats HUD
      document.getElementById('lit-progress').textContent = `${res.litCount} / ${res.totalWhite}`;
      document.getElementById('count-bulbs').textContent = String(this.bulbs.size);
      document.getElementById('count-marks').textContent = String(this.marks.size);

      const clueEl = document.getElementById('clue-progress');
      clueEl.textContent = `${res.cluesExact} / ${res.cluesTotal}`;
      clueEl.className = 'check-val ' + (res.cluesOver > 0 ? 'err' : (res.allCluesExact ? 'ok' : ''));

      const confEl = document.getElementById('conflict-count');
      confEl.textContent = String(res.conflictBeams.length);
      confEl.className = 'check-val ' + (res.conflictBeams.length > 0 ? 'err' : 'ok');

      const checkCard = document.getElementById('live-check-card');
      checkCard.classList.toggle('has-error', res.conflictBeams.length > 0 || res.cluesOver > 0);

      // Audio cues for newly satisfied walls or conflicts
      const nextExactClues = new Set();
      let newlyExact = false;
      for (const [k, ws] of Object.entries(res.wallStatus)) {
        if (ws.state === 'exact') {
          nextExactClues.add(k);
          if (!this.prevExactClues.has(k) && ws.clue > 0) newlyExact = true;
        }
      }
      this.prevExactClues = nextExactClues;

      if (triggerFeedback) {
        if (res.conflictBeams.length > 0 || res.cluesOver > 0) {
          this.audio.conflict();
        } else if (newlyExact && !res.valid) {
          this.audio.clueExact();
        }
      }

      // Check win condition!
      if (res.valid && !this.stageSolved) {
        this.handleWin();
      }
    }

    drawConflictOverlay() {
      const res = this.lastResult;
      const svg = this.svgEl;
      if (!svg || !res) return;

      const w = this.boardEl.clientWidth;
      const h = this.boardEl.clientHeight;
      if (!w || !h) return;

      svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
      svg.innerHTML = '';

      if (res.conflictBeams.length === 0) return;

      const ns = 'http://www.w3.org/2000/svg';
      const strokeW = Math.max(6, Math.min(14, (w / this.currentPuzzle.size) * 0.16));

      for (const beam of res.conflictBeams) {
        const el1 = this.cellEls[beam.r1] && this.cellEls[beam.r1][beam.c1];
        const el2 = this.cellEls[beam.r2] && this.cellEls[beam.r2][beam.c2];
        if (!el1 || !el2) continue;

        const x1 = el1.offsetLeft + el1.offsetWidth / 2;
        const y1 = el1.offsetTop + el1.offsetHeight / 2;
        const x2 = el2.offsetLeft + el2.offsetWidth / 2;
        const y2 = el2.offsetTop + el2.offsetHeight / 2;

        const glow = document.createElementNS(ns, 'line');
        glow.setAttribute('x1', x1);
        glow.setAttribute('y1', y1);
        glow.setAttribute('x2', x2);
        glow.setAttribute('y2', y2);
        glow.setAttribute('stroke-width', strokeW);
        glow.setAttribute('class', 'conflict-line-glow');
        svg.appendChild(glow);

        const core = document.createElementNS(ns, 'line');
        core.setAttribute('x1', x1);
        core.setAttribute('y1', y1);
        core.setAttribute('x2', x2);
        core.setAttribute('y2', y2);
        core.setAttribute('stroke-width', Math.max(2.5, strokeW * 0.34));
        core.setAttribute('class', 'conflict-line-core');
        svg.appendChild(core);
      }
    }

    handleWin() {
      this.stageSolved = true;
      const puzzle = this.currentPuzzle;

      if (!puzzle.isRandom) {
        this.clearedMap[puzzle.id] = true;
        this.saveCleared();
      }
      this.updateProgressCounts();
      this.audio.win();

      const winTitle = document.getElementById('win-title');
      const winSub = document.getElementById('win-sub');
      const winNext = document.getElementById('btn-win-next');

      if (puzzle.isRandom) {
        winTitle.textContent = `랜덤 ${DIFF_META[puzzle.diff].label} 클리어!`;
        winSub.textContent = `전구 ${this.bulbs.size}개로 ${puzzle.size}×${puzzle.size} 보드를 완벽하게 밝혔습니다.`;
        winNext.textContent = '새 랜덤 퍼즐 🎲';
      } else {
        winTitle.textContent = `STAGE ${puzzle.id} 클리어!`;
        winSub.textContent = `"${puzzle.title}"의 모든 칸이 충돌 없이 황금빛으로 밝혀졌습니다.`;
        winNext.textContent = this.stageIdx + 1 < STAGES.length ? '다음 스테이지 ▶' : '스테이지 1부터 다시 ▶';
      }

      document.getElementById('win-overlay').classList.remove('hidden');

      if (typeof confetti === 'function') {
        confetti({
          particleCount: 85,
          spread: 72,
          origin: { y: 0.62 },
          colors: ['#fbbf24', '#fde047', '#34d399', '#38bdf8', '#f472b6']
        });
      }
    }

    updateProgressCounts() {
      const total = STAGES.length;
      let clearedAll = 0;

      for (const diff of DIFF_ORDER) {
        const list = STAGES.filter(s => s.diff === diff);
        const done = list.filter(s => this.clearedMap[s.id]).length;
        clearedAll += done;
        const cntEl = document.getElementById(`diff-cnt-${diff}`);
        if (cntEl) cntEl.textContent = `${done}/${list.length}`;
      }

      document.getElementById('total-cleared').textContent = `${clearedAll} / ${total}`;
    }

    openStageModal() {
      const body = document.getElementById('stage-modal-body');
      body.innerHTML = '';

      for (const diff of DIFF_ORDER) {
        const meta = DIFF_META[diff];
        const groupStages = STAGES.filter(s => s.diff === diff);
        const doneCount = groupStages.filter(s => this.clearedMap[s.id]).length;

        const section = document.createElement('div');
        const heading = document.createElement('div');
        heading.className = 'modal-group-title';
        heading.innerHTML = `
          <span class="diff-dot ${diff}">${meta.label}</span>
          <span>${meta.size}×${meta.size}</span>
          <span style="color: var(--muted); font-weight: 600;">(${doneCount} / ${groupStages.length})</span>
        `;
        section.appendChild(heading);

        const gridEl = document.createElement('div');
        gridEl.className = 'stage-grid';

        groupStages.forEach(st => {
          const idx = STAGES.indexOf(st);
          const cleared = Boolean(this.clearedMap[st.id]);
          const isActive = !this.currentPuzzle.isRandom && this.currentPuzzle.id === st.id;

          const card = document.createElement('button');
          card.className = 'stage-card' + (cleared ? ' cleared' : '') + (isActive ? ' active' : '');
          card.innerHTML = `
            <div class="stage-card-top">
              <span>STAGE ${st.id}</span>
              <span>${cleared ? '✓ CLEAR' : `${st.size}×${st.size}`}</span>
            </div>
            <div class="stage-card-name">${st.title}</div>
            <div class="stage-card-meta">전구 ${st.solution.length}개 · ${meta.label}</div>
          `;
          card.addEventListener('click', () => {
            this.loadStageByIndex(idx);
            this.closeStageModal();
          });
          gridEl.appendChild(card);
        });

        section.appendChild(gridEl);
        body.appendChild(section);
      }

      document.getElementById('stage-modal').classList.remove('hidden');
    }

    closeStageModal() {
      document.getElementById('stage-modal').classList.add('hidden');
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    window.akariApp = new AkariApp();
  });

  return { STAGES, generateAkari, validateAkari, DIFF_META };
});
