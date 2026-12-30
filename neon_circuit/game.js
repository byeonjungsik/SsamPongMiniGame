(() => {
  'use strict';

  // =========================================================
  // 1. Constants & Direction Bitmasks
  // =========================================================
  const N = 1; // 0001 (dr = -1, dc =  0)
  const E = 2; // 0010 (dr =  0, dc = +1)
  const S = 4; // 0100 (dr = +1, dc =  0)
  const W = 8; // 1000 (dr =  0, dc = -1)

  const DIRS = [
    { bit: N, opp: S, dr: -1, dc: 0 },
    { bit: E, opp: W, dr: 0, dc: 1 },
    { bit: S, opp: N, dr: 1, dc: 0 },
    { bit: W, opp: E, dr: 0, dc: -1 }
  ];

  const DIFF_CONFIG = {
    easy: {
      key: 'easy',
      label: '쉬움',
      size: 5,
      defaultLockCount: 0,
      defaultLockSource: true,
      crossPenalty: 0.04,
      dfsBias: 0.35
    },
    normal: {
      key: 'normal',
      label: '보통',
      size: 6,
      defaultLockCount: 1,
      defaultLockSource: false,
      crossPenalty: 0.05,
      dfsBias: 0.45
    },
    hard: {
      key: 'hard',
      label: '어려움',
      size: 7,
      defaultLockCount: 3,
      defaultLockSource: false,
      crossPenalty: 0.06,
      dfsBias: 0.50
    },
    master: {
      key: 'master',
      label: '마스터',
      size: 8,
      defaultLockCount: 4,
      defaultLockSource: false,
      crossPenalty: 0.07,
      dfsBias: 0.55
    }
  };

  const DIFF_ORDER = ['easy', 'normal', 'hard', 'master'];
  const STORAGE_KEY = 'ssampong_neon_circuit_v1';

  // =========================================================
  // 2. Deterministic PRNG & Bitmask Helpers
  // =========================================================
  function mulberry32(seed) {
    let a = (seed >>> 0) || 0x9e3779b9;
    return function next() {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function rotateMaskCW(mask, steps = 1) {
    const k = ((steps % 4) + 4) % 4;
    let m = mask & 15;
    for (let i = 0; i < k; i++) {
      m = ((m << 1) & 15) | ((m & 8) ? 1 : 0);
    }
    return m;
  }

  function popcount4(mask) {
    let c = 0;
    let m = mask & 15;
    while (m) {
      c += m & 1;
      m >>= 1;
    }
    return c;
  }

  function maskToShape(mask) {
    const m = mask & 15;
    switch (m) {
      // Degree 1 (Bulb / terminal)
      case 1:  return { type: 'bulb', baseMask: N, solutionRotation: 0 };
      case 2:  return { type: 'bulb', baseMask: N, solutionRotation: 1 };
      case 4:  return { type: 'bulb', baseMask: N, solutionRotation: 2 };
      case 8:  return { type: 'bulb', baseMask: N, solutionRotation: 3 };
      // Degree 2 (Straight)
      case 10: return { type: 'straight', baseMask: E | W, solutionRotation: 0 };
      case 5:  return { type: 'straight', baseMask: E | W, solutionRotation: 1 };
      // Degree 2 (Corner)
      case 3:  return { type: 'corner', baseMask: N | E, solutionRotation: 0 };
      case 6:  return { type: 'corner', baseMask: N | E, solutionRotation: 1 };
      case 12: return { type: 'corner', baseMask: N | E, solutionRotation: 2 };
      case 9:  return { type: 'corner', baseMask: N | E, solutionRotation: 3 };
      // Degree 3 (T-junction)
      case 11: return { type: 'tee', baseMask: N | E | W, solutionRotation: 0 };
      case 7:  return { type: 'tee', baseMask: N | E | W, solutionRotation: 1 };
      case 14: return { type: 'tee', baseMask: N | E | W, solutionRotation: 2 };
      case 13: return { type: 'tee', baseMask: N | E | W, solutionRotation: 3 };
      // Degree 4 (Cross)
      case 15: return { type: 'cross', baseMask: N | E | S | W, solutionRotation: 0 };
      default: return { type: 'empty', baseMask: 0, solutionRotation: 0 };
    }
  }

  function getTileMask(tile) {
    return rotateMaskCW(tile.baseMask, tile.rotation);
  }

  // =========================================================
  // 3. Circuit Evaluator (Real-Time BFS & Leak Detection)
  // =========================================================
  function evaluateCircuit(boardOrTiles, maybeSize) {
    let tiles;
    let size;
    if (Array.isArray(boardOrTiles)) {
      tiles = boardOrTiles;
      size = typeof maybeSize === 'number' ? maybeSize : Math.round(Math.sqrt(tiles.length));
    } else if (boardOrTiles && Array.isArray(boardOrTiles.tiles)) {
      tiles = boardOrTiles.tiles;
      size = boardOrTiles.size || Math.round(Math.sqrt(tiles.length));
    } else {
      throw new Error('evaluateCircuit requires (tiles, size) or a circuit object with { size, tiles }');
    }

    const totalTiles = size * size;
    const masks = new Array(totalTiles);
    const powered = new Array(totalTiles).fill(false);
    const depth = new Array(totalTiles).fill(-1);
    const danglingTiles = new Array(totalTiles).fill(false);
    const danglingBits = new Array(totalTiles).fill(0);
    const poweredEdges = []; // { from, to, dirBit, depth }
    const queue = [];

    let totalBulbs = 0;

    for (let i = 0; i < totalTiles; i++) {
      const t = tiles[i];
      masks[i] = getTileMask(t);
      if (t.isBulb) totalBulbs++;
      if (t.isSource) {
        powered[i] = true;
        depth[i] = 0;
        queue.push(i);
      }
    }

    // BFS from all power sources through mutually connected ports
    let head = 0;
    while (head < queue.length) {
      const u = queue[head++];
      const ur = Math.floor(u / size);
      const uc = u % size;
      const uMask = masks[u];

      for (let d = 0; d < 4; d++) {
        const dir = DIRS[d];
        if (!(uMask & dir.bit)) continue;
        const vr = ur + dir.dr;
        const vc = uc + dir.dc;
        if (vr < 0 || vr >= size || vc < 0 || vc >= size) continue;
        const v = vr * size + vc;
        if (!(masks[v] & dir.opp)) continue;

        if (!powered[v]) {
          powered[v] = true;
          depth[v] = depth[u] + 1;
          queue.push(v);
          poweredEdges.push({ from: u, to: v, dirBit: dir.bit, depth: depth[u] });
        } else if (depth[v] >= depth[u] && u < v) {
          // Include secondary edges if cycles ever exist
          poweredEdges.push({ from: u, to: v, dirBit: dir.bit, depth: depth[u] });
        }
      }
    }

    // Count powered tiles, lit bulbs, and dangling (unmatched) ports
    let poweredCount = 0;
    let litBulbs = 0;
    let danglingPorts = 0;

    for (let i = 0; i < totalTiles; i++) {
      if (powered[i]) {
        poweredCount++;
        if (tiles[i].isBulb) litBulbs++;
      }

      const r = Math.floor(i / size);
      const c = i % size;
      const m = masks[i];
      let dBits = 0;

      for (let d = 0; d < 4; d++) {
        const dir = DIRS[d];
        if (!(m & dir.bit)) continue;
        const nr = r + dir.dr;
        const nc = c + dir.dc;
        if (nr < 0 || nr >= size || nc < 0 || nc >= size) {
          danglingPorts++;
          dBits |= dir.bit;
        } else {
          const ni = nr * size + nc;
          if (!(masks[ni] & dir.opp)) {
            danglingPorts++;
            dBits |= dir.bit;
          }
        }
      }

      if (dBits !== 0) {
        danglingTiles[i] = true;
        danglingBits[i] = dBits;
      }
    }

    const isSolved = poweredCount === totalTiles && danglingPorts === 0 && totalBulbs > 0;

    return {
      powered,
      depth,
      poweredCount,
      totalTiles,
      totalBulbs,
      litBulbs,
      danglingPorts,
      danglingTiles,
      danglingBits,
      poweredEdges,
      isSolved
    };
  }

  // =========================================================
  // 4. Spanning Tree Circuit Generator
  // =========================================================
  function generateCircuit(difficultyOrOptions = 'easy', explicitSeed) {
    let opts = {};
    if (typeof difficultyOrOptions === 'string') {
      const cfg = DIFF_CONFIG[difficultyOrOptions] || DIFF_CONFIG.easy;
      opts = {
        difficulty: cfg.key,
        size: cfg.size,
        lockCount: cfg.defaultLockCount,
        lockSource: cfg.defaultLockSource,
        crossPenalty: cfg.crossPenalty,
        dfsBias: cfg.dfsBias
      };
    } else if (difficultyOrOptions && typeof difficultyOrOptions === 'object') {
      const cfg = DIFF_CONFIG[difficultyOrOptions.difficulty] || DIFF_CONFIG.easy;
      opts = {
        difficulty: cfg.key,
        size: difficultyOrOptions.size || cfg.size,
        lockCount:
          typeof difficultyOrOptions.lockCount === 'number'
            ? difficultyOrOptions.lockCount
            : cfg.defaultLockCount,
        lockSource:
          typeof difficultyOrOptions.lockSource === 'boolean'
            ? difficultyOrOptions.lockSource
            : cfg.defaultLockSource,
        crossPenalty:
          typeof difficultyOrOptions.crossPenalty === 'number'
            ? difficultyOrOptions.crossPenalty
            : cfg.crossPenalty,
        dfsBias:
          typeof difficultyOrOptions.dfsBias === 'number'
            ? difficultyOrOptions.dfsBias
            : cfg.dfsBias,
        sourcePos: difficultyOrOptions.sourcePos || null,
        seed: difficultyOrOptions.seed,
        id: difficultyOrOptions.id,
        title: difficultyOrOptions.title,
        desc: difficultyOrOptions.desc
      };
    }

    const seed =
      typeof explicitSeed === 'number'
        ? explicitSeed >>> 0
        : typeof opts.seed === 'number'
          ? opts.seed >>> 0
          : ((Date.now() ^ (Math.random() * 0xffffffff)) >>> 0);

    const rng = mulberry32(seed);
    const size = opts.size;
    const total = size * size;

    // Choose power source coordinate
    let sr;
    let sc;
    if (opts.sourcePos && Array.isArray(opts.sourcePos)) {
      sr = Math.max(0, Math.min(size - 1, opts.sourcePos[0]));
      sc = Math.max(0, Math.min(size - 1, opts.sourcePos[1]));
    } else {
      const mid = Math.floor(size / 2);
      const offsetR = Math.floor(rng() * 3) - 1; // -1, 0, +1
      const offsetC = Math.floor(rng() * 3) - 1;
      sr = Math.max(0, Math.min(size - 1, mid + offsetR));
      sc = Math.max(0, Math.min(size - 1, mid + offsetC));
    }
    const sourceIndex = sr * size + sc;

    // Build randomized spanning tree with controlled branching
    const inTree = new Array(total).fill(false);
    const solutionMasks = new Array(total).fill(0);
    const degrees = new Array(total).fill(0);
    const frontier = []; // { u, v, bit, opp }

    function addToTree(idx) {
      inTree[idx] = true;
      const r = Math.floor(idx / size);
      const c = idx % size;
      for (let d = 0; d < 4; d++) {
        const dir = DIRS[d];
        const nr = r + dir.dr;
        const nc = c + dir.dc;
        if (nr < 0 || nr >= size || nc < 0 || nc >= size) continue;
        const ni = nr * size + nc;
        if (!inTree[ni]) {
          frontier.push({ u: idx, v: ni, bit: dir.bit, opp: dir.opp });
        }
      }
    }

    function connectEdge(u, v, bit, opp) {
      solutionMasks[u] |= bit;
      solutionMasks[v] |= opp;
      degrees[u]++;
      degrees[v]++;
      addToTree(v);
    }

    addToTree(sourceIndex);

    // Guarantee Power Source starts with 2 or 3 branches (never a 1-port stub, avoids 4-way unless forced)
    const initialBranches = Math.min(
      frontier.length,
      rng() < 0.58 ? 2 : 3
    );
    // Shuffle initial frontier
    for (let i = frontier.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = frontier[i];
      frontier[i] = frontier[j];
      frontier[j] = tmp;
    }
    const sourceInitialEdges = frontier.splice(0, initialBranches);
    for (const edge of sourceInitialEdges) {
      if (!inTree[edge.v]) {
        connectEdge(edge.u, edge.v, edge.bit, edge.opp);
      }
    }

    // Grow spanning tree over all remaining cells
    let treeSize = 1 + sourceInitialEdges.length;
    while (treeSize < total && frontier.length > 0) {
      // Prune stale frontier entries whose target is already in tree
      let validCount = 0;
      for (let i = 0; i < frontier.length; i++) {
        if (!inTree[frontier[i].v]) {
          frontier[validCount++] = frontier[i];
        }
      }
      frontier.length = validCount;
      if (frontier.length === 0) break;

      // Prefer expanding from nodes with degree < 3 to minimize trivial 4-way crosses
      const nonCrossIndices = [];
      for (let i = 0; i < frontier.length; i++) {
        const edge = frontier[i];
        if (degrees[edge.u] < 3) {
          nonCrossIndices.push(i);
        }
      }

      let pickIdx;
      const pool =
        nonCrossIndices.length > 0 && rng() >= opts.crossPenalty
          ? nonCrossIndices
          : null;

      if (pool) {
        if (rng() < opts.dfsBias) {
          // Pick among the newest 25% of valid non-cross edges (creates winding paths)
          const windowSize = Math.max(1, Math.ceil(pool.length * 0.25));
          const offset = pool.length - 1 - Math.floor(rng() * windowSize);
          pickIdx = pool[offset];
        } else {
          pickIdx = pool[Math.floor(rng() * pool.length)];
        }
      } else {
        pickIdx = Math.floor(rng() * frontier.length);
      }

      const chosen = frontier[pickIdx];
      frontier[pickIdx] = frontier[frontier.length - 1];
      frontier.pop();

      if (inTree[chosen.v]) continue;
      connectEdge(chosen.u, chosen.v, chosen.bit, chosen.opp);
      treeSize++;
    }

    // Build tile objects
    const tiles = new Array(total);
    let bulbCount = 0;

    for (let i = 0; i < total; i++) {
      const r = Math.floor(i / size);
      const c = i % size;
      const solMask = solutionMasks[i];
      const shape = maskToShape(solMask);
      const isSource = i === sourceIndex;
      const isBulb = !isSource && shape.type === 'bulb';
      if (isBulb) bulbCount++;

      tiles[i] = {
        index: i,
        r,
        c,
        type: shape.type,
        baseMask: shape.baseMask,
        solutionMask: solMask,
        solutionRotation: shape.solutionRotation,
        initialRotation: shape.solutionRotation,
        rotation: shape.solutionRotation,
        isSource,
        isBulb,
        locked: false
      };
    }

    // Select locked anchor tiles
    let lockCount = 0;
    if (opts.lockSource) {
      tiles[sourceIndex].locked = true;
      lockCount++;
    }

    const extraLocks = Math.max(0, opts.lockCount || 0);
    if (extraLocks > 0) {
      const candidates = [];
      for (let i = 0; i < total; i++) {
        const t = tiles[i];
        // Prefer locking non-source, non-cross tiles (corner, tee, straight, bulb)
        if (!t.locked && !t.isSource && t.type !== 'cross') {
          candidates.push(i);
        }
      }
      // Deterministic Fisher-Yates shuffle
      for (let i = candidates.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        const tmp = candidates[i];
        candidates[i] = candidates[j];
        candidates[j] = tmp;
      }
      const toLock = Math.min(extraLocks, candidates.length);
      for (let k = 0; k < toLock; k++) {
        tiles[candidates[k]].locked = true;
        lockCount++;
      }
    }

    // Scramble non-locked tiles
    let misalignedCount = 0;
    const rotatableNonCross = [];

    for (let i = 0; i < total; i++) {
      const t = tiles[i];
      if (t.locked || t.type === 'cross') {
        t.initialRotation = t.solutionRotation;
        t.rotation = t.solutionRotation;
        continue;
      }
      rotatableNonCross.push(t);

      let offset = 0;
      if (t.type === 'straight') {
        // 72% chance misaligned (offset 1 or 3), 28% chance aligned (0 or 2)
        if (rng() < 0.72) {
          offset = rng() < 0.5 ? 1 : 3;
        } else {
          offset = rng() < 0.5 ? 0 : 2;
        }
      } else {
        // Bulb, Corner, Tee: 82% chance misaligned (1, 2, or 3), 18% aligned (0)
        if (rng() < 0.82) {
          offset = 1 + Math.floor(rng() * 3);
        } else {
          offset = 0;
        }
      }

      t.initialRotation = (t.solutionRotation + offset) % 4;
      t.rotation = t.initialRotation;
      if (getTileMask(t) !== t.solutionMask) {
        misalignedCount++;
      }
    }

    // Guarantee initial state is genuinely unsolved
    let initialEval = evaluateCircuit(tiles, size);
    if (initialEval.isSolved || misalignedCount < Math.min(3, rotatableNonCross.length)) {
      for (let i = 0; i < rotatableNonCross.length; i++) {
        const t = rotatableNonCross[i];
        if (getTileMask(t) === t.solutionMask) {
          t.initialRotation = (t.solutionRotation + 1) % 4;
          t.rotation = t.initialRotation;
          misalignedCount++;
          initialEval = evaluateCircuit(tiles, size);
          if (!initialEval.isSolved && misalignedCount >= Math.min(3, rotatableNonCross.length)) {
            break;
          }
        }
      }
    }

    return {
      id: opts.id || null,
      difficulty: opts.difficulty,
      size,
      seed,
      title: opts.title || '랜덤 회로 챌린지',
      desc:
        opts.desc ||
        '발전기(⚡)에서 모든 전구(💡)까지 끊김 없이 네온 회로를 완성하세요.',
      sourceIndex,
      bulbCount,
      lockCount,
      tiles
    };
  }

  // =========================================================
  // 5. 20 Verified Curated Deterministic Stages
  // =========================================================
  const STAGE_BLUEPRINTS = [
    // --- 쉬움 (5×5, Stages 1-5) ---
    {
      id: 1,
      difficulty: 'easy',
      size: 5,
      seed: 10101,
      lockSource: true,
      lockCount: 0,
      sourcePos: [2, 2],
      title: '첫 번째 전류',
      desc: '중앙 발전기(⚡)는 고정되어 있습니다. 주변 전선을 클릭해 모든 전구(💡)에 불을 켜세요.'
    },
    {
      id: 2,
      difficulty: 'easy',
      size: 5,
      seed: 20209,
      lockSource: true,
      lockCount: 0,
      sourcePos: [2, 2],
      title: '네온 분기점',
      desc: 'T자 분기선(┴)으로 전류를 양쪽으로 나누어 구석의 전구까지 모두 연결하세요.'
    },
    {
      id: 3,
      difficulty: 'easy',
      size: 5,
      seed: 30317,
      lockSource: true,
      lockCount: 0,
      sourcePos: [1, 2],
      title: '코너 회로망',
      desc: '가장자리와 모서리 타일은 벽을 향할 수 없다는 점을 활용하면 빠르게 풀 수 있습니다.'
    },
    {
      id: 4,
      difficulty: 'easy',
      size: 5,
      seed: 40429,
      lockSource: false,
      lockCount: 0,
      sourcePos: [2, 2],
      title: '회전 발전기',
      desc: '이제 발전기(⚡)도 직접 회전시킬 수 있습니다! 모든 포트에 빈틈이 없도록 맞추세요.'
    },
    {
      id: 5,
      difficulty: 'easy',
      size: 5,
      seed: 50543,
      lockSource: false,
      lockCount: 0,
      sourcePos: [2, 1],
      title: '스파크 매트릭스',
      desc: '쉬움 난이도의 마지막 테스트! 우클릭으로 반시계 방향 회전도 활용해 보세요.'
    },

    // --- 보통 (6×6, Stages 6-10) ---
    {
      id: 6,
      difficulty: 'normal',
      size: 6,
      seed: 60607,
      lockSource: true,
      lockCount: 0,
      sourcePos: [2, 2],
      title: '전압 증폭기',
      desc: '6×6 회로판에 오신 것을 환영합니다. 고정된 발전기에서 시작해 차근차근 확장해 보세요.'
    },
    {
      id: 7,
      difficulty: 'normal',
      size: 6,
      seed: 70717,
      lockSource: false,
      lockCount: 0,
      sourcePos: [3, 3],
      title: '교차 배선',
      desc: '직선과 꺾임 배선이 얽혀 있습니다. 막힌 끝이 없도록 외곽부터 정리해 보세요.'
    },
    {
      id: 8,
      difficulty: 'normal',
      size: 6,
      seed: 80831,
      lockSource: false,
      lockCount: 0,
      sourcePos: [1, 4],
      title: '트윈 브릿지',
      desc: '발전기가 외곽 가까이에 배치되어 있습니다. 긴 전력 간선을 찾아 연결하세요.'
    },
    {
      id: 9,
      difficulty: 'normal',
      size: 6,
      seed: 90947,
      lockSource: false,
      lockCount: 1,
      sourcePos: [2, 3],
      title: '고정 릴레이',
      desc: '🔒 고정 타일은 회전하지 않지만 정확한 정답 방향입니다. 핵심 단서로 삼으세요!'
    },
    {
      id: 10,
      difficulty: 'normal',
      size: 6,
      seed: 101063,
      lockSource: false,
      lockCount: 2,
      sourcePos: [3, 2],
      title: '네온 코어',
      desc: '2개의 고정 배선을 기점으로 6×6 네온 코어를 완벽하게 점등하세요.'
    },

    // --- 어려움 (7×7, Stages 11-15) ---
    {
      id: 11,
      difficulty: 'hard',
      size: 7,
      seed: 111119,
      lockSource: false,
      lockCount: 2,
      sourcePos: [3, 3],
      title: '고압 변전소',
      desc: '7×7 고밀도 변전소입니다. 고정 타일과 벽면 제약을 함께 추리해 보세요.'
    },
    {
      id: 12,
      difficulty: 'hard',
      size: 7,
      seed: 121229,
      lockSource: false,
      lockCount: 2,
      sourcePos: [1, 3],
      title: '미로 배전반',
      desc: '복잡한 분기 구조 속에서 누전(미연결 포트) 없이 모든 전구에 전기를 보내세요.'
    },
    {
      id: 13,
      difficulty: 'hard',
      size: 7,
      seed: 131357,
      lockSource: false,
      lockCount: 3,
      sourcePos: [3, 2],
      title: '크리스탈 회로',
      desc: '3개의 고정 릴레이가 배치되어 있습니다. 막히면 언제든 💡 힌트를 눌러 보세요.'
    },
    {
      id: 14,
      difficulty: 'hard',
      size: 7,
      seed: 141481,
      lockSource: false,
      lockCount: 3,
      sourcePos: [4, 4],
      title: '과부하 링',
      desc: '모든 전구가 켜져도 열린 포트가 남아 있다면 아직 미완성입니다!'
    },
    {
      id: 15,
      difficulty: 'hard',
      size: 7,
      seed: 151597,
      lockSource: false,
      lockCount: 4,
      sourcePos: [3, 3],
      title: '플라즈마 격자',
      desc: '어려움 난이도의 최종 관문! 49칸 전체를 하나의 완벽한 회로로 통합하세요.'
    },

    // --- 마스터 (8×8, Stages 16-20) ---
    {
      id: 16,
      difficulty: 'master',
      size: 8,
      seed: 161617,
      lockSource: false,
      lockCount: 3,
      sourcePos: [3, 4],
      title: '퀀텀 백본',
      desc: '8×8 마스터 그리드! 64개 타일의 초고밀도 회로를 논리적으로 풀어내세요.'
    },
    {
      id: 17,
      difficulty: 'master',
      size: 8,
      seed: 171733,
      lockSource: false,
      lockCount: 4,
      sourcePos: [4, 3],
      title: '사이버 메인보드',
      desc: '외곽 T자 타일과 모서리 코너를 먼저 확정하면 거대한 회로도 술술 풀립니다.'
    },
    {
      id: 18,
      difficulty: 'master',
      size: 8,
      seed: 181849,
      lockSource: false,
      lockCount: 4,
      sourcePos: [1, 6],
      title: '하이퍼 노드',
      desc: '우측 상단 발전기에서 반대편 끝까지 끊어지지 않는 에너지 흐름을 완성하세요.'
    },
    {
      id: 19,
      difficulty: 'master',
      size: 8,
      seed: 191969,
      lockSource: false,
      lockCount: 5,
      sourcePos: [4, 4],
      title: '오버클럭 코어',
      desc: '5개의 고정 타일을 나침반 삼아 오버클럭 코어 전체에 전력을 공급하세요.'
    },
    {
      id: 20,
      difficulty: 'master',
      size: 8,
      seed: 202087,
      lockSource: false,
      lockCount: 5,
      sourcePos: [3, 3],
      title: '싱귤래리티 그리드',
      desc: '최종 마스터 스테이지! 모든 네온 전구를 점등해 완벽한 회로를 증명하세요.'
    }
  ];

  const STAGES = STAGE_BLUEPRINTS.map((bp) => generateCircuit(bp, bp.seed));

  // =========================================================
  // 6. Node.js Module Export
  // =========================================================
  if (typeof module === 'object' && module.exports) {
    module.exports = { STAGES, generateCircuit, evaluateCircuit };
  }

  // Stop here when imported in Node.js (headless verification)
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return;
  }

  // =========================================================
  // 7. Web Audio Synthesizer (Crisp Electric FX)
  // =========================================================
  class CircuitAudio {
    constructor() {
      this.ctx = null;
      this.enabled = true;
    }

    ensure() {
      if (!this.enabled) return null;
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        try {
          this.ctx = new AC();
        } catch {
          return null;
        }
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    playRotate(poweredIncreased) {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime;

      // Crisp mechanical-electric relay click
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const baseFreq = poweredIncreased ? 560 : 380;
      osc.frequency.setValueAtTime(baseFreq, now);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.45, now + 0.045);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.09, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.07);
    }

    playBulbLit() {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(784, now); // G5
      osc.frequency.exponentialRampToValueAtTime(1046.5, now + 0.08); // C6

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.08, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.19);
    }

    playLocked() {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(150, now);
      osc.frequency.exponentialRampToValueAtTime(95, now + 0.07);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.055, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.09);
    }

    playHint() {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime;
      const notes = [659.25, 880, 1174.66]; // E5, A5, D6
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        const t = now + i * 0.055;
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(0.075, t + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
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
      const chord = [523.25, 659.25, 783.99, 1046.5, 1318.51]; // C5 E5 G5 C6 E6
      chord.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = idx % 2 === 0 ? 'triangle' : 'sine';
        const t = now + idx * 0.07;
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(0.095, t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.58);
      });
    }
  }

  // =========================================================
  // 8. Browser Game Controller & High-DPI Canvas Renderer
  // =========================================================
  const audio = new CircuitAudio();

  // DOM References
  const canvas = document.getElementById('circuit-canvas');
  const ctx = canvas.getContext('2d');
  const boardFrame = document.querySelector('.board-frame');

  const elStageDiffBadge = document.getElementById('stage-diff-badge');
  const elStageNum = document.getElementById('stage-num');
  const elStageTitle = document.getElementById('stage-title');
  const elStageDesc = document.getElementById('stage-desc');
  const elBulbProgress = document.getElementById('bulb-progress');
  const elTotalCleared = document.getElementById('total-cleared');

  const elTelePowered = document.getElementById('tele-powered');
  const elTeleDangling = document.getElementById('tele-dangling');
  const elTeleDanglingDot = elTeleDangling.previousElementSibling.previousElementSibling;
  const elTeleMoves = document.getElementById('tele-moves');

  const elWinOverlay = document.getElementById('win-overlay');
  const elWinTitle = document.getElementById('win-title');
  const elWinSub = document.getElementById('win-sub');
  const elWinStats = document.getElementById('win-stats');
  const btnWinReplay = document.getElementById('btn-win-replay');
  const btnWinNext = document.getElementById('btn-win-next');

  const elStageModal = document.getElementById('stage-modal');
  const elStageModalBody = document.getElementById('stage-modal-body');

  const btnPrev = document.getElementById('btn-prev');
  const btnNext = document.getElementById('btn-next');
  const btnStageModal = document.getElementById('btn-stage-modal');
  const btnCloseModal = document.getElementById('btn-close-modal');
  const btnRandom = document.getElementById('btn-random');
  const btnHint = document.getElementById('btn-hint');
  const btnReset = document.getElementById('btn-reset');
  const btnSound = document.getElementById('btn-sound');
  const diffBtns = Array.from(document.querySelectorAll('.diff-btn'));

  // Game State
  let clearedSet = new Set();
  let currentMode = 'stage'; // 'stage' | 'random'
  let currentStageIdx = 0;
  let currentDiff = 'easy';
  let randomCounter = 0;

  let puzzle = null;        // Active puzzle clone with animation fields
  let evalState = null;     // Result of evaluateCircuit()
  let moveCount = 0;
  let hasWon = false;
  let hoverIdx = -1;
  let winRevealTimer = null;

  // Layout metrics
  let canvasSize = 600;
  let boardPad = 14;
  let cellSize = 100;

  // Load saved progress
  function loadProgress() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed.cleared)) {
        clearedSet = new Set(
          parsed.cleared.filter((id) => Number.isInteger(id) && id >= 1 && id <= STAGES.length)
        );
      }
      if (typeof parsed.soundEnabled === 'boolean') {
        audio.enabled = parsed.soundEnabled;
      }
    } catch {
      // Ignore storage errors
    }
  }

  function saveProgress() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          cleared: Array.from(clearedSet).sort((a, b) => a - b),
          soundEnabled: audio.enabled
        })
      );
    } catch {
      // Ignore storage errors
    }
  }

  function clonePuzzleForPlay(template) {
    return {
      ...template,
      tiles: template.tiles.map((t) => ({
        ...t,
        rotation: t.initialRotation,
        turnSteps: t.initialRotation,
        visualAngle: t.initialRotation * (Math.PI / 2),
        hintGlowUntil: 0,
        hintLockUntil: 0,
        hintVerified: false,
        shakeUntil: 0,
        pulseFlashUntil: 0
      }))
    };
  }

  function loadStage(index) {
    if (winRevealTimer) {
      clearTimeout(winRevealTimer);
      winRevealTimer = null;
    }
    const clamped = ((index % STAGES.length) + STAGES.length) % STAGES.length;
    currentMode = 'stage';
    currentStageIdx = clamped;
    const template = STAGES[clamped];
    currentDiff = template.difficulty;

    puzzle = clonePuzzleForPlay(template);
    moveCount = 0;
    hasWon = false;
    hoverIdx = -1;
    elWinOverlay.classList.add('hidden');
    boardFrame.classList.remove('solved');

    recomputeAndSyncUI(false);
  }

  function loadRandomChallenge(diffKey = currentDiff) {
    if (winRevealTimer) {
      clearTimeout(winRevealTimer);
      winRevealTimer = null;
    }
    currentMode = 'random';
    currentDiff = diffKey;
    randomCounter++;
    const cfg = DIFF_CONFIG[diffKey] || DIFF_CONFIG.easy;

    const generated = generateCircuit({
      difficulty: diffKey,
      size: cfg.size,
      lockCount: cfg.defaultLockCount,
      lockSource: cfg.defaultLockSource,
      title: `무한 랜덤 #${randomCounter}`,
      desc: `${cfg.label} (${cfg.size}×${cfg.size}) 실시간 생성 회로입니다. 발전기(⚡)에서 모든 전구(💡)를 점등하세요!`
    });

    puzzle = clonePuzzleForPlay(generated);
    moveCount = 0;
    hasWon = false;
    hoverIdx = -1;
    elWinOverlay.classList.add('hidden');
    boardFrame.classList.remove('solved');

    recomputeAndSyncUI(false);
  }

  function resetCurrentBoard() {
    if (!puzzle) return;
    if (winRevealTimer) {
      clearTimeout(winRevealTimer);
      winRevealTimer = null;
    }
    for (const t of puzzle.tiles) {
      t.rotation = t.initialRotation;
      t.turnSteps = t.initialRotation;
      t.hintGlowUntil = 0;
      t.hintLockUntil = 0;
      t.hintVerified = false;
      t.shakeUntil = 0;
    }
    moveCount = 0;
    hasWon = false;
    elWinOverlay.classList.add('hidden');
    boardFrame.classList.remove('solved');
    audio.playRotate(false);
    recomputeAndSyncUI(false);
  }

  function recomputeAndSyncUI(playSoundFeedback = true) {
    const prevLit = evalState ? evalState.litBulbs : 0;
    const prevPowered = evalState ? evalState.poweredCount : 0;

    evalState = evaluateCircuit(puzzle.tiles, puzzle.size);

    if (playSoundFeedback && !evalState.isSolved) {
      if (evalState.litBulbs > prevLit) {
        audio.playBulbLit();
      } else {
        audio.playRotate(evalState.poweredCount > prevPowered);
      }
    }

    updateHUD();

    if (evalState.isSolved && !hasWon) {
      handleWin();
    }
  }

  function handleWin() {
    hasWon = true;
    boardFrame.classList.add('solved');
    audio.playWin();

    if (currentMode === 'stage' && puzzle.id) {
      clearedSet.add(puzzle.id);
      saveProgress();
      updateHUD();
    }

    if (typeof confetti === 'function') {
      try {
        confetti({
          particleCount: 75,
          spread: 70,
          origin: { y: 0.62 },
          colors: ['#38bdf8', '#34d399', '#fbbf24', '#a855f7']
        });
      } catch {
        // Ignore confetti errors
      }
    }

    winRevealTimer = setTimeout(() => {
      if (!hasWon) return;
      if (currentMode === 'stage') {
        elWinTitle.textContent = `STAGE ${puzzle.id} 클리어!`;
        elWinSub.textContent = `「${puzzle.title}」의 모든 네온 전구가 완벽하게 점등되었습니다.`;
        btnWinNext.textContent =
          currentStageIdx < STAGES.length - 1 ? '다음 스테이지 ▶' : '🎲 랜덤 도전 ▶';
      } else {
        const cfg = DIFF_CONFIG[currentDiff];
        elWinTitle.textContent = `랜덤 회로 클리어!`;
        elWinSub.textContent = `${cfg.label} (${cfg.size}×${cfg.size}) 네온 회로를 빈틈없이 완성했습니다.`;
        btnWinNext.textContent = '새 랜덤 회로 🎲';
      }
      elWinStats.textContent = `총 회전 ${moveCount}회 · 전구 ${evalState.totalBulbs}/${evalState.totalBulbs} 점등`;
      elWinOverlay.classList.remove('hidden');
    }, 480);
  }

  function updateHUD() {
    const cfg = DIFF_CONFIG[puzzle.difficulty] || DIFF_CONFIG.easy;

    elStageDiffBadge.textContent = cfg.label;
    elStageDiffBadge.className = `diff-dot ${cfg.key}`;

    if (currentMode === 'stage') {
      elStageNum.textContent = `STAGE ${puzzle.id}`;
      elStageTitle.textContent = puzzle.title;
    } else {
      elStageNum.textContent = 'RANDOM';
      elStageTitle.textContent = `${cfg.label} ${cfg.size}×${cfg.size}`;
    }

    elStageDesc.textContent = puzzle.desc;
    elBulbProgress.textContent = `${evalState.litBulbs} / ${evalState.totalBulbs}`;
    elBulbProgress.className =
      evalState.litBulbs === evalState.totalBulbs ? 'val green' : 'val amber';

    elTotalCleared.textContent = `${clearedSet.size} / ${STAGES.length}`;

    // Difficulty bar active state & clear counts
    diffBtns.forEach((btn) => {
      const d = btn.dataset.diff;
      btn.classList.toggle('active', d === currentDiff);
      const countEl = document.getElementById(`diff-cnt-${d}`);
      if (countEl) {
        const group = STAGES.filter((s) => s.difficulty === d);
        const clearedInGroup = group.filter((s) => clearedSet.has(s.id)).length;
        countEl.textContent = `${clearedInGroup}/${group.length}`;
      }
    });

    // Telemetry strip
    elTelePowered.textContent = `${evalState.poweredCount} / ${evalState.totalTiles}`;
    elTelePowered.className =
      evalState.poweredCount === evalState.totalTiles ? 'tele-val green' : 'tele-val cyan';

    if (evalState.danglingPorts === 0) {
      elTeleDangling.textContent = '0 (완벽!)';
      elTeleDangling.className = 'tele-val green';
      if (elTeleDanglingDot) elTeleDanglingDot.className = 'tele-dot green';
    } else {
      elTeleDangling.textContent = `${evalState.danglingPorts}개`;
      elTeleDangling.className = 'tele-val amber';
      if (elTeleDanglingDot) elTeleDanglingDot.className = 'tele-dot amber';
    }

    elTeleMoves.textContent = `${moveCount}회`;

    // Sound icon
    btnSound.textContent = audio.enabled ? '🔊' : '🔇';
    btnSound.classList.toggle('muted', !audio.enabled);
  }

  // =========================================================
  // 9. Tile Interaction & Smart Penalty-Free Hint
  // =========================================================
  function rotateTileAt(idx, dirStep) {
    if (!puzzle || hasWon) return;
    if (idx < 0 || idx >= puzzle.tiles.length) return;
    const tile = puzzle.tiles[idx];
    const now = performance.now();

    if (tile.locked || now < tile.hintLockUntil) {
      tile.shakeUntil = now + 260;
      audio.playLocked();
      return;
    }

    tile.rotation = (tile.rotation + dirStep + 4) % 4;
    tile.turnSteps += dirStep;
    tile.hintVerified = getTileMask(tile) === tile.solutionMask && tile.hintVerified;
    moveCount++;

    recomputeAndSyncUI(true);
  }

  function applySmartHint() {
    if (!puzzle || hasWon) return;
    const now = performance.now();
    const size = puzzle.size;

    const frontierCandidates = [];
    const otherCandidates = [];

    for (let i = 0; i < puzzle.tiles.length; i++) {
      const t = puzzle.tiles[i];
      if (t.locked) continue;
      if (getTileMask(t) === t.solutionMask) continue;

      // Check if adjacent to an already powered tile
      let nearPowered = evalState.powered[i];
      if (!nearPowered) {
        for (let d = 0; d < 4; d++) {
          const nr = t.r + DIRS[d].dr;
          const nc = t.c + DIRS[d].dc;
          if (nr >= 0 && nr < size && nc >= 0 && nc < size) {
            if (evalState.powered[nr * size + nc]) {
              nearPowered = true;
              break;
            }
          }
        }
      }

      if (nearPowered) {
        frontierCandidates.push(t);
      } else {
        otherCandidates.push(t);
      }
    }

    const pool = frontierCandidates.length > 0 ? frontierCandidates : otherCandidates;
    if (pool.length === 0) {
      // Fallback: if all tiles match solutionMask it's already solved
      return;
    }

    // Prefer source first if misaligned, otherwise first frontier/candidate
    let chosen = pool.find((t) => t.isSource) || pool[0];

    // Calculate shortest step to reach solutionMask
    let deltaSteps = 1;
    if (chosen.type === 'straight') {
      deltaSteps = 1;
    } else {
      const diff = (chosen.solutionRotation - chosen.rotation + 4) % 4;
      deltaSteps = diff === 3 ? -1 : diff;
    }

    chosen.rotation = (chosen.rotation + deltaSteps + 4) % 4;
    chosen.turnSteps += deltaSteps;
    chosen.hintGlowUntil = now + 2600;
    chosen.hintLockUntil = now + 900;
    chosen.hintVerified = true;

    audio.playHint();
    recomputeAndSyncUI(false);
  }

  // =========================================================
  // 10. Stage Select Modal
  // =========================================================
  function openStageModal() {
    elStageModalBody.innerHTML = '';

    DIFF_ORDER.forEach((diffKey) => {
      const cfg = DIFF_CONFIG[diffKey];
      const groupStages = STAGES.filter((s) => s.difficulty === diffKey);
      const clearedInGroup = groupStages.filter((s) => clearedSet.has(s.id)).length;

      const section = document.createElement('div');
      const heading = document.createElement('div');
      heading.className = 'modal-group-title';
      heading.innerHTML = `
        <span class="diff-dot ${cfg.key}">${cfg.label}</span>
        <span>${cfg.size}×${cfg.size} 그리드</span>
        <span style="margin-left:auto;color:#94a3b8;font-size:0.75rem;">${clearedInGroup} / ${groupStages.length} 클리어</span>
      `;
      section.appendChild(heading);

      const grid = document.createElement('div');
      grid.className = 'stage-grid';

      groupStages.forEach((st) => {
        const card = document.createElement('button');
        const isCleared = clearedSet.has(st.id);
        const isActive = currentMode === 'stage' && STAGES[currentStageIdx].id === st.id;
        card.className = `stage-card${isCleared ? ' cleared' : ''}${isActive ? ' active' : ''}`;
        const lockLabel = st.lockCount > 0 ? ` · 🔒${st.lockCount}` : '';
        card.innerHTML = `
          <div class="stage-card-top">
            <span>STAGE ${st.id}</span>
            <span>${isCleared ? '✓ 클리어' : `${st.size}×${st.size}`}</span>
          </div>
          <div class="stage-card-name">${st.title}</div>
          <div class="stage-card-meta">💡 전구 ${st.bulbCount}개${lockLabel}</div>
        `;
        card.addEventListener('click', () => {
          closeStageModal();
          loadStage(st.id - 1);
        });
        grid.appendChild(card);
      });

      section.appendChild(grid);
      elStageModalBody.appendChild(section);
    });

    elStageModal.classList.remove('hidden');
  }

  function closeStageModal() {
    elStageModal.classList.add('hidden');
  }

  // =========================================================
  // 11. Canvas Coordinate Mapping & Responsive Sizing
  // =========================================================
  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    const cssSize = Math.max(260, Math.round(rect.width || 540));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvasSize = cssSize;
    canvas.width = Math.round(cssSize * dpr);
    canvas.height = Math.round(cssSize * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (puzzle) {
      boardPad = Math.max(10, Math.round(cssSize * 0.028));
      cellSize = (cssSize - boardPad * 2) / puzzle.size;
    }
  }

  function getTileIndexFromEvent(evt) {
    if (!puzzle) return -1;
    const rect = canvas.getBoundingClientRect();
    const x = evt.clientX - rect.left;
    const y = evt.clientY - rect.top;
    const c = Math.floor((x - boardPad) / cellSize);
    const r = Math.floor((y - boardPad) / cellSize);
    if (r < 0 || r >= puzzle.size || c < 0 || c >= puzzle.size) return -1;
    return r * puzzle.size + c;
  }

  // =========================================================
  // 12. Canvas Drawing Routines (Smooth 90° Animation + Energy Pulses)
  // =========================================================
  function drawRoundedRect(x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  function drawLightningBolt(cx, cy, r, color) {
    ctx.save();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(cx + r * 0.12, cy - r * 0.72);
    ctx.lineTo(cx - r * 0.44, cy + r * 0.08);
    ctx.lineTo(cx - r * 0.03, cy + r * 0.08);
    ctx.lineTo(cx - r * 0.16, cy + r * 0.72);
    ctx.lineTo(cx + r * 0.46, cy - r * 0.10);
    ctx.lineTo(cx + r * 0.05, cy - r * 0.10);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawPadlockBadge(x, y, sz) {
    ctx.save();
    // Tiny dark pill behind lock
    ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(x, y, sz * 0.72, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Shackle
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = Math.max(1.3, sz * 0.17);
    ctx.beginPath();
    ctx.arc(x, y - sz * 0.12, sz * 0.24, Math.PI, 0);
    ctx.stroke();

    // Body
    ctx.fillStyle = '#e2e8f0';
    drawRoundedRect(x - sz * 0.34, y - sz * 0.08, sz * 0.68, sz * 0.5, sz * 0.12);
    ctx.fill();
    ctx.restore();
  }

  function drawBulbIcon(cx, cy, r, isLit, isSolvedAll, now) {
    ctx.save();

    if (isLit) {
      const pulse = 0.88 + 0.12 * Math.sin(now * 0.006 + cx * 0.05);
      const glowRadius = r * (isSolvedAll ? 2.1 : 1.75) * pulse;
      const grad = ctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, glowRadius);
      if (isSolvedAll) {
        grad.addColorStop(0, 'rgba(254, 240, 138, 0.95)');
        grad.addColorStop(0.38, 'rgba(52, 211, 153, 0.55)');
        grad.addColorStop(1, 'rgba(52, 211, 153, 0)');
      } else {
        grad.addColorStop(0, 'rgba(254, 240, 138, 0.95)');
        grad.addColorStop(0.42, 'rgba(251, 191, 36, 0.55)');
        grad.addColorStop(1, 'rgba(251, 191, 36, 0)');
      }
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, glowRadius, 0, Math.PI * 2);
      ctx.fill();
    }

    // Metallic socket ring
    ctx.fillStyle = isLit ? '#334155' : '#1e293b';
    ctx.strokeStyle = isLit ? (isSolvedAll ? '#6ee7b7' : '#fde68a') : '#475569';
    ctx.lineWidth = Math.max(1.6, r * 0.14);
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.92, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Inner glass bulb dome
    const domeGrad = ctx.createRadialGradient(
      cx - r * 0.22,
      cy - r * 0.24,
      r * 0.08,
      cx,
      cy,
      r * 0.72
    );
    if (isLit) {
      domeGrad.addColorStop(0, '#ffffff');
      domeGrad.addColorStop(0.45, '#fef08a');
      domeGrad.addColorStop(1, isSolvedAll ? '#34d399' : '#f59e0b');
    } else {
      domeGrad.addColorStop(0, '#475569');
      domeGrad.addColorStop(0.65, '#1e293b');
      domeGrad.addColorStop(1, '#0f172a');
    }
    ctx.fillStyle = domeGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.7, 0, Math.PI * 2);
    ctx.fill();

    // Filament detail
    ctx.strokeStyle = isLit ? '#ffffff' : '#64748b';
    ctx.lineWidth = Math.max(1.2, r * 0.11);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.28, Math.PI * 0.2, Math.PI * 1.8);
    ctx.stroke();

    ctx.restore();
  }

  function drawPowerSourceCore(cx, cy, r, isSolvedAll, now) {
    ctx.save();
    const pulse = 0.9 + 0.1 * Math.sin(now * 0.005);

    // Outer electric aura
    const aura = ctx.createRadialGradient(cx, cy, r * 0.2, cx, cy, r * 1.9 * pulse);
    if (isSolvedAll) {
      aura.addColorStop(0, 'rgba(110, 231, 183, 0.75)');
      aura.addColorStop(0.5, 'rgba(16, 185, 129, 0.3)');
      aura.addColorStop(1, 'rgba(16, 185, 129, 0)');
    } else {
      aura.addColorStop(0, 'rgba(56, 189, 248, 0.78)');
      aura.addColorStop(0.5, 'rgba(14, 165, 233, 0.28)');
      aura.addColorStop(1, 'rgba(14, 165, 233, 0)');
    }
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 1.9 * pulse, 0, Math.PI * 2);
    ctx.fill();

    // Reactor body
    const coreGrad = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    coreGrad.addColorStop(0, isSolvedAll ? '#059669' : '#0284c7');
    coreGrad.addColorStop(1, '#0f172a');
    ctx.fillStyle = coreGrad;
    ctx.strokeStyle = isSolvedAll ? '#6ee7b7' : '#7dd3fc';
    ctx.lineWidth = Math.max(2, r * 0.15);
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.98, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Rotating subtle energy ring
    ctx.strokeStyle = isSolvedAll ? 'rgba(167, 243, 208, 0.7)' : 'rgba(186, 230, 253, 0.65)';
    ctx.lineWidth = Math.max(1.2, r * 0.08);
    ctx.setLineDash([r * 0.45, r * 0.3]);
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.72, now * 0.002, now * 0.002 + Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Crisp lightning bolt
    drawLightningBolt(cx, cy, r * 0.78, '#fef08a');

    ctx.restore();
  }

  function drawTileWires(tile, half, isPowered, isSolvedAll) {
    const mask = tile.baseMask;
    const armLen = half;
    const outerWidth = Math.max(8, half * 0.34);
    const coreWidth = Math.max(4.5, half * 0.19);
    const filamentWidth = Math.max(1.8, half * 0.075);

    const arms = [];
    if (mask & N) arms.push([0, -armLen]);
    if (mask & E) arms.push([armLen, 0]);
    if (mask & S) arms.push([0, armLen]);
    if (mask & W) arms.push([-armLen, 0]);

    function strokeShape(width, color, glowColor, glowBlur) {
      ctx.save();
      ctx.lineWidth = width;
      ctx.strokeStyle = color;
      ctx.lineCap = 'butt';
      ctx.lineJoin = 'round';
      if (glowColor && glowBlur > 0) {
        ctx.shadowColor = glowColor;
        ctx.shadowBlur = glowBlur;
      }

      if (tile.type === 'corner') {
        // Smooth curved elbow between N and E (canonical baseMask = N|E)
        ctx.beginPath();
        ctx.moveTo(0, -armLen);
        ctx.quadraticCurveTo(0, 0, armLen, 0);
        ctx.stroke();
      } else if (tile.type === 'straight') {
        ctx.beginPath();
        ctx.moveTo(-armLen, 0);
        ctx.lineTo(armLen, 0);
        ctx.stroke();
      } else {
        ctx.beginPath();
        for (let i = 0; i < arms.length; i++) {
          ctx.moveTo(0, 0);
          ctx.lineTo(arms[i][0], arms[i][1]);
        }
        ctx.stroke();
      }

      // Smooth center hub cap for T-junction / Cross / Bulb
      if (tile.type === 'tee' || tile.type === 'cross' || tile.type === 'bulb') {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(0, 0, width * 0.52, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 1. Dark metallic conduit casing
    strokeShape(outerWidth, isPowered ? '#16263f' : '#1b2538', null, 0);

    // 2. Main conductor
    if (isPowered) {
      const mainColor = isSolvedAll ? '#34d399' : '#38bdf8';
      const glowColor = isSolvedAll ? 'rgba(52, 211, 153, 0.8)' : 'rgba(56, 189, 248, 0.85)';
      strokeShape(coreWidth, mainColor, glowColor, Math.max(8, half * 0.35));

      // 3. Inner hot electric filament
      const filColor = isSolvedAll ? '#d1fae5' : '#e0f2fe';
      strokeShape(filamentWidth, filColor, null, 0);
    } else {
      strokeShape(coreWidth, '#475569', null, 0);
      strokeShape(filamentWidth, '#64748b', null, 0);
    }

    // 4. Edge connector collars
    const collarLen = Math.max(2.5, half * 0.08);
    const collarW = outerWidth * 1.12;
    ctx.fillStyle = isPowered ? (isSolvedAll ? '#6ee7b7' : '#7dd3fc') : '#334155';
    for (let i = 0; i < arms.length; i++) {
      const [ax, ay] = arms[i];
      if (ay !== 0) {
        const py = ay < 0 ? -armLen : armLen - collarLen;
        ctx.fillRect(-collarW / 2, py, collarW, collarLen);
      } else {
        const px = ax < 0 ? -armLen : armLen - collarLen;
        ctx.fillRect(px, -collarW / 2, collarLen, collarW);
      }
    }
  }

  function renderFrame(now) {
    if (!puzzle || !evalState) {
      requestAnimationFrame(renderFrame);
      return;
    }

    const size = puzzle.size;
    boardPad = Math.max(10, Math.round(canvasSize * 0.028));
    cellSize = (canvasSize - boardPad * 2) / size;
    const half = cellSize / 2;
    const isSolvedAll = evalState.isSolved;

    // Update smooth angular interpolation for every tile
    for (let i = 0; i < puzzle.tiles.length; i++) {
      const t = puzzle.tiles[i];
      const targetAngle = t.turnSteps * (Math.PI / 2);
      const diff = targetAngle - t.visualAngle;
      if (Math.abs(diff) < 0.002) {
        t.visualAngle = targetAngle;
      } else {
        t.visualAngle += diff * 0.28;
      }
    }

    // Clear board canvas with deep PCB substrate
    const bgGrad = ctx.createLinearGradient(0, 0, canvasSize, canvasSize);
    bgGrad.addColorStop(0, '#09101f');
    bgGrad.addColorStop(1, '#060a14');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, canvasSize, canvasSize);

    // Subtle background micro-dot grid
    ctx.fillStyle = 'rgba(148, 163, 184, 0.08)';
    for (let r = 0; r <= size; r++) {
      for (let c = 0; c <= size; c++) {
        const gx = boardPad + c * cellSize;
        const gy = boardPad + r * cellSize;
        ctx.beginPath();
        ctx.arc(gx, gy, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Pass 1: Tile pads & borders
    const tileGap = Math.max(2, cellSize * 0.045);
    for (let i = 0; i < puzzle.tiles.length; i++) {
      const t = puzzle.tiles[i];
      const isPowered = evalState.powered[i];
      const isHovered = i === hoverIdx && !hasWon;
      const x = boardPad + t.c * cellSize;
      const y = boardPad + t.r * cellSize;
      const padX = x + tileGap;
      const padY = y + tileGap;
      const padS = cellSize - tileGap * 2;
      const radius = Math.max(6, cellSize * 0.12);

      // Shake offset if player clicked a locked tile
      let shakeX = 0;
      if (now < t.shakeUntil) {
        const remain = (t.shakeUntil - now) / 260;
        shakeX = Math.sin(now * 0.07) * 3.5 * remain;
      }

      ctx.save();
      ctx.translate(shakeX, 0);

      // Tile pad fill
      if (isPowered) {
        ctx.fillStyle = isSolvedAll
          ? 'rgba(16, 185, 129, 0.11)'
          : 'rgba(14, 165, 233, 0.09)';
      } else {
        ctx.fillStyle = t.locked ? 'rgba(30, 41, 59, 0.72)' : 'rgba(15, 23, 42, 0.76)';
      }
      drawRoundedRect(padX, padY, padS, padS, radius);
      ctx.fill();

      // Tile pad border
      if (isHovered) {
        ctx.strokeStyle = t.locked ? 'rgba(251, 113, 133, 0.5)' : 'rgba(56, 189, 248, 0.65)';
        ctx.lineWidth = 1.6;
      } else if (isPowered) {
        ctx.strokeStyle = isSolvedAll
          ? 'rgba(52, 211, 153, 0.32)'
          : 'rgba(56, 189, 248, 0.24)';
        ctx.lineWidth = 1.1;
      } else {
        ctx.strokeStyle = t.locked
          ? 'rgba(148, 163, 184, 0.28)'
          : 'rgba(148, 163, 184, 0.11)';
        ctx.lineWidth = 1;
      }
      ctx.stroke();

      // Subtle corner rivets on locked tiles
      if (t.locked) {
        ctx.fillStyle = 'rgba(148, 163, 184, 0.45)';
        const riv = Math.max(4, padS * 0.1);
        const corners = [
          [padX + riv, padY + riv],
          [padX + padS - riv, padY + riv],
          [padX + riv, padY + padS - riv]
        ];
        for (const [rx, ry] of corners) {
          ctx.beginPath();
          ctx.arc(rx, ry, 1.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Faint verified gold pip if hinted and still aligned
      if (t.hintVerified && !t.locked && !isSolvedAll && now >= t.hintGlowUntil) {
        ctx.fillStyle = 'rgba(251, 191, 36, 0.72)';
        ctx.beginPath();
        ctx.arc(padX + padS - Math.max(6, padS * 0.12), padY + Math.max(6, padS * 0.12), 2.8, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }

    // Pass 2: Rotatable Wire Conduits (drawn edge-to-edge cleanly across cells)
    for (let i = 0; i < puzzle.tiles.length; i++) {
      const t = puzzle.tiles[i];
      const isPowered = evalState.powered[i];
      const cx = boardPad + t.c * cellSize + half;
      const cy = boardPad + t.r * cellSize + half;

      let shakeX = 0;
      if (now < t.shakeUntil) {
        const remain = (t.shakeUntil - now) / 260;
        shakeX = Math.sin(now * 0.07) * 3.5 * remain;
      }

      ctx.save();
      ctx.translate(cx + shakeX, cy);
      ctx.rotate(t.visualAngle);
      drawTileWires(t, half, isPowered, isSolvedAll);
      ctx.restore();
    }

    // Pass 3: Animated Energy Pulses flowing outward along powered edges
    if (evalState.poweredEdges.length > 0) {
      ctx.save();
      const speed = isSolvedAll ? 0.0022 : 0.0016;
      const pulseRadius = Math.max(2.6, cellSize * 0.055);

      for (let i = 0; i < evalState.poweredEdges.length; i++) {
        const edge = evalState.poweredEdges[i];
        const u = puzzle.tiles[edge.from];
        const v = puzzle.tiles[edge.to];
        // Skip pulse while either endpoint is mid-rotation
        if (
          Math.abs(u.visualAngle - u.turnSteps * (Math.PI / 2)) > 0.18 ||
          Math.abs(v.visualAngle - v.turnSteps * (Math.PI / 2)) > 0.18
        ) {
          continue;
        }

        const phase = (now * speed - edge.depth * 0.27) % 1;
        const frac = phase < 0 ? phase + 1 : phase;

        const ux = boardPad + u.c * cellSize + half;
        const uy = boardPad + u.r * cellSize + half;
        const vx = boardPad + v.c * cellSize + half;
        const vy = boardPad + v.r * cellSize + half;

        const px = ux + (vx - ux) * frac;
        const py = uy + (vy - uy) * frac;

        ctx.shadowColor = isSolvedAll ? '#6ee7b7' : '#7dd3fc';
        ctx.shadowBlur = 10;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(px, py, pulseRadius, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Pass 4: Subtle amber spark tips on powered dangling (leaking) ports
    if (!isSolvedAll) {
      const sparkAlpha = 0.5 + 0.45 * Math.sin(now * 0.01);
      for (let i = 0; i < puzzle.tiles.length; i++) {
        if (!evalState.powered[i]) continue;
        const dBits = evalState.danglingBits[i];
        if (!dBits) continue;
        const t = puzzle.tiles[i];
        // Only show once settled
        if (Math.abs(t.visualAngle - t.turnSteps * (Math.PI / 2)) > 0.12) continue;

        const cx = boardPad + t.c * cellSize + half;
        const cy = boardPad + t.r * cellSize + half;

        ctx.save();
        ctx.fillStyle = `rgba(251, 191, 36, ${sparkAlpha.toFixed(2)})`;
        ctx.shadowColor = '#f59e0b';
        ctx.shadowBlur = 8;
        for (let d = 0; d < 4; d++) {
          if (!(dBits & DIRS[d].bit)) continue;
          const sx = cx + DIRS[d].dc * (half - 2.5);
          const sy = cy + DIRS[d].dr * (half - 2.5);
          ctx.beginPath();
          ctx.arc(sx, sy, Math.max(2.6, cellSize * 0.052), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    // Pass 5: Upright Icons (Power Source, Bulbs, Padlock Badges, Hint Golden Pulse)
    for (let i = 0; i < puzzle.tiles.length; i++) {
      const t = puzzle.tiles[i];
      const cx = boardPad + t.c * cellSize + half;
      const cy = boardPad + t.r * cellSize + half;

      let shakeX = 0;
      if (now < t.shakeUntil) {
        const remain = (t.shakeUntil - now) / 260;
        shakeX = Math.sin(now * 0.07) * 3.5 * remain;
      }

      if (t.isSource) {
        drawPowerSourceCore(cx + shakeX, cy, cellSize * 0.25, isSolvedAll, now);
      } else if (t.isBulb) {
        drawBulbIcon(cx + shakeX, cy, cellSize * 0.23, evalState.powered[i], isSolvedAll, now);
      }

      if (t.locked) {
        const badgeOffset = cellSize * 0.3;
        drawPadlockBadge(
          cx + shakeX + badgeOffset,
          cy + badgeOffset,
          Math.max(8, cellSize * 0.14)
        );
      }

      // Golden pulse glow on newly hinted tile
      if (now < t.hintGlowUntil) {
        const remain = (t.hintGlowUntil - now) / 2600;
        const pulse = 0.5 + 0.5 * Math.sin(now * 0.014);
        const padX = boardPad + t.c * cellSize + tileGap;
        const padY = boardPad + t.r * cellSize + tileGap;
        const padS = cellSize - tileGap * 2;
        const radius = Math.max(6, cellSize * 0.12);

        ctx.save();
        ctx.strokeStyle = `rgba(251, 191, 36, ${(remain * (0.65 + 0.35 * pulse)).toFixed(3)})`;
        ctx.lineWidth = 2.6;
        ctx.shadowColor = '#fbbf24';
        ctx.shadowBlur = 16;
        drawRoundedRect(padX + 1, padY + 1, padS - 2, padS - 2, radius);
        ctx.stroke();

        ctx.fillStyle = `rgba(251, 191, 36, ${(remain * 0.16).toFixed(3)})`;
        ctx.fill();
        ctx.restore();
      }
    }

    requestAnimationFrame(renderFrame);
  }

  // =========================================================
  // 13. Event Listeners
  // =========================================================
  canvas.addEventListener('click', (evt) => {
    const idx = getTileIndexFromEvent(evt);
    if (idx !== -1) rotateTileAt(idx, 1);
  });

  canvas.addEventListener('contextmenu', (evt) => {
    evt.preventDefault();
    const idx = getTileIndexFromEvent(evt);
    if (idx !== -1) rotateTileAt(idx, -1);
  });

  canvas.addEventListener('mousemove', (evt) => {
    const idx = getTileIndexFromEvent(evt);
    hoverIdx = idx;
    if (idx !== -1 && puzzle && puzzle.tiles[idx].locked) {
      canvas.style.cursor = 'not-allowed';
    } else if (idx !== -1) {
      canvas.style.cursor = 'pointer';
    } else {
      canvas.style.cursor = 'default';
    }
  });

  canvas.addEventListener('mouseleave', () => {
    hoverIdx = -1;
    canvas.style.cursor = 'default';
  });

  btnPrev.addEventListener('click', () => {
    if (currentMode === 'random') {
      loadStage(currentStageIdx);
    } else {
      loadStage(currentStageIdx - 1);
    }
  });

  btnNext.addEventListener('click', () => {
    if (currentMode === 'random') {
      loadRandomChallenge(currentDiff);
    } else {
      loadStage(currentStageIdx + 1);
    }
  });

  btnStageModal.addEventListener('click', openStageModal);
  btnCloseModal.addEventListener('click', closeStageModal);
  elStageModal.addEventListener('click', (evt) => {
    if (evt.target === elStageModal) closeStageModal();
  });

  diffBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetDiff = btn.dataset.diff;
      const group = STAGES.filter((s) => s.difficulty === targetDiff);
      // Jump to first uncleared stage in that difficulty, or first stage of that difficulty
      const firstUncleared = group.find((s) => !clearedSet.has(s.id)) || group[0];
      if (firstUncleared) {
        loadStage(firstUncleared.id - 1);
      }
    });
  });

  btnRandom.addEventListener('click', () => loadRandomChallenge(currentDiff));
  btnHint.addEventListener('click', applySmartHint);
  btnReset.addEventListener('click', resetCurrentBoard);

  btnSound.addEventListener('click', () => {
    audio.enabled = !audio.enabled;
    saveProgress();
    updateHUD();
    if (audio.enabled) audio.playRotate(true);
  });

  btnWinReplay.addEventListener('click', () => {
    elWinOverlay.classList.add('hidden');
  });

  btnWinNext.addEventListener('click', () => {
    if (currentMode === 'random') {
      loadRandomChallenge(currentDiff);
    } else if (currentStageIdx < STAGES.length - 1) {
      loadStage(currentStageIdx + 1);
    } else {
      loadRandomChallenge(currentDiff);
    }
  });

  window.addEventListener('keydown', (evt) => {
    if (evt.ctrlKey || evt.metaKey || evt.altKey) return;
    if (!elStageModal.classList.contains('hidden')) {
      if (evt.key === 'Escape') closeStageModal();
      return;
    }
    const k = evt.key.toLowerCase();
    if (k === 'h') {
      evt.preventDefault();
      applySmartHint();
    } else if (k === 'r') {
      evt.preventDefault();
      resetCurrentBoard();
    } else if (k === 'n') {
      evt.preventDefault();
      loadRandomChallenge(currentDiff);
    } else if (evt.key === 'ArrowLeft') {
      evt.preventDefault();
      loadStage(currentStageIdx - 1);
    } else if (evt.key === 'ArrowRight') {
      evt.preventDefault();
      loadStage(currentStageIdx + 1);
    }
  });

  window.addEventListener('resize', resizeCanvas);

  // =========================================================
  // 14. Boot
  // =========================================================
  loadProgress();
  const firstUnclearedStage = STAGES.find((s) => !clearedSet.has(s.id)) || STAGES[0];
  loadStage(firstUnclearedStage.id - 1);
  resizeCanvas();
  requestAnimationFrame(renderFrame);
})();
