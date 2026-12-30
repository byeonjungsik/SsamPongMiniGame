(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.IceSlide = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Directions: 0 = Up, 1 = Right, 2 = Down, 3 = Left
  const DR = [-1, 0, 1, 0];
  const DC = [0, 1, 0, -1];
  const DIR_ARROWS = ['⬆', '➡', '⬇', '⬅'];
  const DIR_NAMES = ['위쪽', '오른쪽', '아래쪽', '왼쪽'];

  const STORAGE_KEY = 'ssampong_ice_slide_v1';

  const DIFF_CONFIG = {
    easy: {
      label: '쉬움',
      size: 7,
      minMoves: 4,
      maxMoves: 6,
      rockMin: 9,
      rockMax: 13,
      snowMin: 0,
      snowMax: 0,
      portals: 0,
      requirePortal: false,
      color: '#34d399'
    },
    normal: {
      label: '보통',
      size: 8,
      minMoves: 6,
      maxMoves: 9,
      rockMin: 13,
      rockMax: 18,
      snowMin: 2,
      snowMax: 3,
      portals: 0,
      requirePortal: false,
      color: '#38bdf8'
    },
    hard: {
      label: '어려움',
      size: 9,
      minMoves: 8,
      maxMoves: 12,
      rockMin: 17,
      rockMax: 23,
      snowMin: 1,
      snowMax: 3,
      portals: 1,
      requirePortal: true,
      color: '#c084fc'
    },
    master: {
      label: '마스터',
      size: 10,
      minMoves: 10,
      maxMoves: 16,
      rockMin: 22,
      rockMax: 30,
      snowMin: 2,
      snowMax: 4,
      portals: 2,
      requirePortal: true,
      color: '#fb7185'
    }
  };

  // ==================== DETERMINISTIC PRNG ====================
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

  function randInt(rng, min, max) {
    return min + Math.floor(rng() * (max - min + 1));
  }

  // ==================== FAST GRID LOOKUP CACHE ====================
  // Tile codes: 0 = ice, 1 = rock, 2 = snow, 3 = goal
  function buildGridIndex(level) {
    const N = level.size;
    const tiles = new Uint8Array(N * N);
    const portalDest = new Int16Array(N * N).fill(-1);
    const portalIdAt = new Array(N * N).fill(null);

    if (level.rocks) {
      for (let i = 0; i < level.rocks.length; i++) {
        const p = level.rocks[i];
        tiles[p.r * N + p.c] = 1;
      }
    }
    if (level.snow) {
      for (let i = 0; i < level.snow.length; i++) {
        const p = level.snow[i];
        tiles[p.r * N + p.c] = 2;
      }
    }
    if (level.portals) {
      for (let i = 0; i < level.portals.length; i++) {
        const pair = level.portals[i];
        const idxA = pair.a.r * N + pair.a.c;
        const idxB = pair.b.r * N + pair.b.c;
        portalDest[idxA] = idxB;
        portalDest[idxB] = idxA;
        portalIdAt[idxA] = pair.id;
        portalIdAt[idxB] = pair.id;
      }
    }
    let goalIdx = -1;
    if (level.goal) {
      goalIdx = level.goal.r * N + level.goal.c;
      tiles[goalIdx] = 3;
    }

    return { N, tiles, portalDest, portalIdAt, goalIdx };
  }

  const gridCache = typeof WeakMap === 'function' ? new WeakMap() : null;

  function getGridIndex(level) {
    if (gridCache && level && typeof level === 'object') {
      let cached = gridCache.get(level);
      if (cached && cached.goalIdx === (level.goal ? level.goal.r * level.size + level.goal.c : -1)) {
        return cached;
      }
      cached = buildGridIndex(level);
      gridCache.set(level, cached);
      return cached;
    }
    return buildGridIndex(level);
  }

  // ==================== SLIDE PHYSICS ====================
  /**
   * Simulates sliding from (startR, startC) in direction `dir` (0=U, 1=R, 2=D, 3=L).
   * Stops before rocks/borders, on Snow Stop Pads, or immediately on Goal.
   * Portals teleport mid-slide and continue in the same direction.
   */
  function simulateSlide(level, startR, startC, dir, options) {
    const idxData = (options && options.gridIndex) || getGridIndex(level);
    const ignoreGoal = !!(options && options.ignoreGoal);
    const N = idxData.N;
    const tiles = idxData.tiles;
    const portalDest = idxData.portalDest;
    const portalIdAt = idxData.portalIdAt;
    const goalIdx = ignoreGoal ? -1 : idxData.goalIdx;

    const dr = DR[dir];
    const dc = DC[dir];

    let cr = startR;
    let cc = startC;
    let curSegment = [{ r: cr, c: cc }];
    const segments = [curSegment];
    const teleports = [];
    const touched = [];
    const visitedPortalEntry = new Set();

    let reachedGoal = false;
    let stopReason = 'blocked';
    let steps = 0;
    const maxSteps = N * N * 4;

    while (steps < maxSteps) {
      const nr = cr + dr;
      const nc = cc + dc;

      if (nr < 0 || nr >= N || nc < 0 || nc >= N) {
        if (steps > 0) stopReason = 'wall';
        break;
      }

      const nIdx = nr * N + nc;
      if (tiles[nIdx] === 1) {
        if (steps > 0) stopReason = 'rock';
        break;
      }

      cr = nr;
      cc = nc;
      steps++;
      curSegment.push({ r: cr, c: cc });
      touched.push(nIdx);

      // Immediate win if sliding onto goal
      if (nIdx === goalIdx) {
        reachedGoal = true;
        stopReason = 'goal';
        break;
      }

      // Stop right on snow pad
      if (tiles[nIdx] === 2) {
        stopReason = 'snow';
        break;
      }

      // Portal teleport continuing in the same direction
      const destIdx = portalDest[nIdx];
      if (destIdx !== -1) {
        const pKey = nIdx * 4 + dir;
        if (visitedPortalEntry.has(pKey)) {
          stopReason = 'loop';
          break;
        }
        visitedPortalEntry.add(pKey);
        const destR = (destIdx / N) | 0;
        const destC = destIdx % N;
        const pid = portalIdAt[nIdx];
        teleports.push({
          id: pid,
          from: { r: cr, c: cc },
          to: { r: destR, c: destC }
        });
        cr = destR;
        cc = destC;
        touched.push(destIdx);
        curSegment = [{ r: cr, c: cc }];
        segments.push(curSegment);

        if (destIdx === goalIdx) {
          reachedGoal = true;
          stopReason = 'goal';
          break;
        }
      }
    }

    const moved = steps > 0;
    return {
      r: cr,
      c: cc,
      moved,
      reachedGoal,
      stopReason,
      segments,
      teleports,
      touched,
      steps
    };
  }

  // ==================== EXACT SHORTEST-PATH BFS SOLVER ====================
  function solveIceMaze(level, fromPos) {
    const start = fromPos || level.start;
    if (!level || !start || !level.goal) {
      return { solvable: false, minMoves: -1, moves: [], path: [], usedPortals: [], usedSnow: false };
    }

    const gridIndex = getGridIndex(level);
    const N = gridIndex.N;
    const total = N * N;
    const startIdx = start.r * N + start.c;
    const goalIdx = level.goal.r * N + level.goal.c;

    if (startIdx === goalIdx) {
      return {
        solvable: true,
        minMoves: 0,
        moves: [],
        path: [{ r: start.r, c: start.c }],
        usedPortals: [],
        usedSnow: false
      };
    }

    const visited = new Uint8Array(total);
    const parentIdx = new Int16Array(total).fill(-1);
    const parentDir = new Int8Array(total).fill(-1);
    const parentPortals = new Array(total).fill(null);
    const parentSnow = new Uint8Array(total);

    const queue = new Int16Array(total);
    let head = 0;
    let tail = 0;

    visited[startIdx] = 1;
    queue[tail++] = startIdx;

    let found = false;

    while (head < tail) {
      const u = queue[head++];
      const ur = (u / N) | 0;
      const uc = u % N;

      for (let d = 0; d < 4; d++) {
        const res = simulateSlide(level, ur, uc, d, { gridIndex });
        if (!res.moved) continue;
        const v = res.r * N + res.c;
        if (visited[v]) continue;

        visited[v] = 1;
        parentIdx[v] = u;
        parentDir[v] = d;
        parentPortals[v] = res.teleports.length > 0 ? res.teleports.map(t => t.id) : null;
        parentSnow[v] = res.stopReason === 'snow' ? 1 : 0;

        if (res.reachedGoal || v === goalIdx) {
          found = true;
          break;
        }
        queue[tail++] = v;
      }
      if (found) break;
    }

    if (!found) {
      return { solvable: false, minMoves: -1, moves: [], path: [], usedPortals: [], usedSnow: false };
    }

    // Reconstruct optimal moves & path
    const moves = [];
    const path = [];
    const portalSet = new Set();
    let usedSnow = false;

    let cur = goalIdx;
    while (cur !== -1) {
      path.push({ r: (cur / N) | 0, c: cur % N });
      if (parentDir[cur] !== -1) {
        moves.push(parentDir[cur]);
        if (parentPortals[cur]) {
          for (const pid of parentPortals[cur]) portalSet.add(pid);
        }
        if (parentSnow[cur]) usedSnow = true;
      }
      cur = parentIdx[cur];
    }

    moves.reverse();
    path.reverse();

    return {
      solvable: true,
      minMoves: moves.length,
      moves,
      path,
      usedPortals: Array.from(portalSet),
      usedSnow
    };
  }

  // ==================== BFS-VERIFIED PUZZLE GENERATOR ====================
  /**
   * Generates a 100% BFS-verified Ice Slide puzzle matching difficulty constraints.
   * Uses the exact single-pass touch-distance BFS theorem to inspect all N^2 candidate
   * goal tiles per layout, then confirms the chosen puzzle with solveIceMaze().
   */
  function generateIceLevel(diff, seed, meta) {
    const cfg = DIFF_CONFIG[diff] || DIFF_CONFIG.easy;
    const N = cfg.size;
    const total = N * N;
    const actualSeed = (seed != null) ? (seed >>> 0) : ((Date.now() ^ (Math.random() * 0x7fffffff)) >>> 0);
    const rng = createRng(actualSeed);

    const targetMin = (meta && meta.minMoves != null) ? meta.minMoves : cfg.minMoves;
    const targetMax = (meta && meta.maxMoves != null) ? meta.maxMoves : cfg.maxMoves;

    const maxAttempts = 600;
    let bestFallback = null;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const occupied = new Uint8Array(total);
      const rocks = [];
      const snow = [];
      const portals = [];

      // 1. Place Start
      const startIdx = randInt(rng, 0, total - 1);
      const start = { r: (startIdx / N) | 0, c: startIdx % N };
      occupied[startIdx] = 1;

      // 2. Place Rocks
      const rockCount = randInt(rng, cfg.rockMin, cfg.rockMax);
      let tries = 0;
      while (rocks.length < rockCount && tries < 250) {
        tries++;
        const idx = randInt(rng, 0, total - 1);
        if (occupied[idx]) continue;
        occupied[idx] = 1;
        rocks.push({ r: (idx / N) | 0, c: idx % N });
      }

      // 3. Place Snow Stop Pads
      const snowCount = randInt(rng, cfg.snowMin, cfg.snowMax);
      tries = 0;
      while (snow.length < snowCount && tries < 100) {
        tries++;
        const idx = randInt(rng, 0, total - 1);
        if (occupied[idx]) continue;
        const r = (idx / N) | 0;
        const c = idx % N;
        // Prefer interior snow pads where they meaningfully interrupt slides
        if ((r === 0 || r === N - 1) && (c === 0 || c === N - 1)) continue;
        occupied[idx] = 1;
        snow.push({ r, c });
      }

      // 4. Place Portal Pairs (A, and B for master)
      const portalIds = ['A', 'B'];
      let portalOk = true;
      for (let p = 0; p < cfg.portals; p++) {
        let aIdx = -1;
        let bIdx = -1;
        for (let t = 0; t < 120; t++) {
          const cand = randInt(rng, 0, total - 1);
          if (occupied[cand]) continue;
          if (aIdx === -1) {
            aIdx = cand;
          } else if (cand !== aIdx) {
            const ar = (aIdx / N) | 0, ac = aIdx % N;
            const br = (cand / N) | 0, bc = cand % N;
            // Ensure portals aren't adjacent
            if (Math.abs(ar - br) + Math.abs(ac - bc) >= 3) {
              bIdx = cand;
              break;
            }
          }
        }
        if (aIdx === -1 || bIdx === -1) {
          portalOk = false;
          break;
        }
        occupied[aIdx] = 1;
        occupied[bIdx] = 1;
        portals.push({
          id: portalIds[p],
          a: { r: (aIdx / N) | 0, c: aIdx % N },
          b: { r: (bIdx / N) | 0, c: bIdx % N }
        });
      }
      if (!portalOk) continue;

      const draft = { size: N, start, goal: null, rocks, snow, portals };
      const gridIndex = buildGridIndex(draft);

      // Ensure start has at least 2 valid slide directions so opening isn't trivial
      let openDirs = 0;
      for (let d = 0; d < 4; d++) {
        const sr = start.r + DR[d], sc = start.c + DC[d];
        if (sr >= 0 && sr < N && sc >= 0 && sc < N && gridIndex.tiles[sr * N + sc] !== 1) {
          openDirs++;
        }
      }
      if (openDirs < 2) continue;

      // Single-pass exact touch-distance BFS from start
      const stopDist = new Int16Array(total).fill(-1);
      const touchDist = new Int16Array(total).fill(999);
      const touchPortalMask = new Uint8Array(total);
      const stopPortalMask = new Uint8Array(total);
      const stopSnowUsed = new Uint8Array(total);

      const q = new Int16Array(total);
      let head = 0, tail = 0;
      stopDist[startIdx] = 0;
      touchDist[startIdx] = 0;
      q[tail++] = startIdx;

      while (head < tail) {
        const u = q[head++];
        const distU = stopDist[u];
        if (distU >= targetMax) continue;

        const ur = (u / N) | 0;
        const uc = u % N;
        const uMask = stopPortalMask[u];
        const uSnow = stopSnowUsed[u];

        for (let d = 0; d < 4; d++) {
          const res = simulateSlide(draft, ur, uc, d, { gridIndex, ignoreGoal: true });
          if (!res.moved) continue;
          if (res.stopReason === 'loop') continue;

          let moveMask = uMask;
          for (let t = 0; t < res.teleports.length; t++) {
            moveMask |= (res.teleports[t].id === 'A' ? 1 : 2);
          }
          const nextDist = distU + 1;

          // Update earliest move that touches each traversed cell
          for (let i = 0; i < res.touched.length; i++) {
            const cell = res.touched[i];
            if (nextDist < touchDist[cell]) {
              touchDist[cell] = nextDist;
              touchPortalMask[cell] = moveMask;
            } else if (nextDist === touchDist[cell]) {
              touchPortalMask[cell] |= moveMask;
            }
          }

          const v = res.r * N + res.c;
          if (stopDist[v] === -1) {
            stopDist[v] = nextDist;
            stopPortalMask[v] = moveMask;
            stopSnowUsed[v] = uSnow || (res.stopReason === 'snow' ? 1 : 0);
            q[tail++] = v;
          }
        }
      }

      // Evaluate all candidate empty ice cells as goal
      const candidates = [];
      for (let idx = 0; idx < total; idx++) {
        if (occupied[idx]) continue; // Goal sits on clean ice tile (not rock/snow/portal/start)
        const d = touchDist[idx];
        if (d < targetMin || d > targetMax) continue;

        const r = (idx / N) | 0;
        const c = idx % N;
        const manhattan = Math.abs(r - start.r) + Math.abs(c - start.c);
        if (manhattan < 2) continue;

        const pMask = touchPortalMask[idx];
        if (cfg.requirePortal && pMask === 0) continue;

        // Score candidate: prefer deeper par, portal usage, and landing on a stop cell
        let score = d * 10 + manhattan;
        if (stopDist[idx] === d) score += 8;
        if (pMask === 3) score += 25; // Master using BOTH A and B!
        else if (pMask > 0) score += 10;
        candidates.push({ idx, r, c, d, score });
      }

      if (candidates.length === 0) continue;

      candidates.sort((a, b) => b.score - a.score);

      // Verify top candidates with exact solveIceMaze()
      const checkLimit = Math.min(candidates.length, 6);
      for (let ci = 0; ci < checkLimit; ci++) {
        const cand = candidates[ci];
        const level = {
          id: (meta && meta.id) || 0,
          diff,
          size: N,
          title: (meta && meta.title) || `${cfg.label} 랜덤 빙판`,
          desc: (meta && meta.desc) || getDefaultDesc(diff),
          start: { r: start.r, c: start.c },
          goal: { r: cand.r, c: cand.c },
          rocks,
          snow,
          portals,
          seed: actualSeed,
          isRandom: !(meta && meta.id)
        };

        const solved = solveIceMaze(level);
        if (!solved.solvable) continue;
        if (solved.minMoves < targetMin || solved.minMoves > targetMax) continue;
        if (cfg.requirePortal && solved.usedPortals.length === 0) continue;

        level.par = solved.minMoves;
        level.solution = solved.moves;

        // On normal, prefer levels that use snow if available, otherwise accept after some tries
        if (diff === 'normal' && snow.length > 0 && !solved.usedSnow && attempt < 40) {
          if (!bestFallback) bestFallback = level;
          continue;
        }
        // On master, prefer levels that use both portals or snow, otherwise accept cleanly
        if (diff === 'master' && solved.usedPortals.length < 2 && attempt < 60) {
          if (!bestFallback || solved.minMoves > bestFallback.par) bestFallback = level;
          continue;
        }

        return level;
      }
    }

    if (bestFallback) return bestFallback;

    // Guaranteed safe recursive fallback with fresh seed shift
    return generateIceLevel(diff, (actualSeed + 7919) >>> 0, meta);
  }

  function getDefaultDesc(diff) {
    if (diff === 'easy') return '방향키(WASD) 또는 스와이프로 빙판 위를 미끄러져 🏁 목표 깃발에 도달하세요.';
    if (diff === 'normal') return '⏹ 눈 정지패드 위에서는 즉시 멈춥니다! 바위와 눈 패드를 활용해 최적 경로를 찾으세요.';
    if (diff === 'hard') return '🌀 워프 포털 A에 들어가면 같은 진행 방향을 유지한 채 반대편 포털로 순간이동합니다!';
    return '🌀 포털 A/B와 ⏹ 눈 정지패드가 어우러진 최고 난이도 빙판 미로! 최적 이동(Par)에 도전하세요.';
  }

  // ==================== 20 DETERMINISTIC VERIFIED STAGES ====================
  const STAGE_SPECS = [
    // EASY (7x7, par 4..6)
    { id: 1,  diff: 'easy',   seed: 10101, minMoves: 4, maxMoves: 4, title: '첫 미끄럼틀',       desc: '얼음 바위(🪨)나 벽에 부딪힐 때까지 쭉 미끄러집니다! 4수 만에 🏁 깃발에 도달해 보세요.' },
    { id: 2,  diff: 'easy',   seed: 10207, minMoves: 5, maxMoves: 5, title: '겨울 호수의 모퉁이', desc: '빙판 모서리와 바위를 지렛대 삼아 꺾어 들어가는 감각을 익혀 보세요.' },
    { id: 3,  diff: 'easy',   seed: 10313, minMoves: 5, maxMoves: 5, title: '얼음 바위 징검다리', desc: '직진만으로는 지나쳐 버립니다! 바위 뒤편에서 정확히 방향을 틀어 보세요.' },
    { id: 4,  diff: 'easy',   seed: 10429, minMoves: 6, maxMoves: 6, title: '수정 회랑',         desc: '지나치기 쉬운 깃발을 바위 각도로 정확히 조준해 보세요. 막히면 💡 힌트를 눌러보세요!' },
    { id: 5,  diff: 'easy',   seed: 10559, minMoves: 6, maxMoves: 6, title: '빙하의 관문',       desc: '쉬움 난이도의 마지막 관문! 6수 최적 기록(Par) 달성에 도전해 보세요.' },

    // NORMAL (8x8, par 6..9, Snow Stop Pads)
    { id: 6,  diff: 'normal', seed: 20117, minMoves: 6, maxMoves: 7, title: '포근한 눈 정지패드', desc: '신규 기믹 [⏹ 눈 정지패드] 등장! 밟는 즉시 미끄러짐을 멈추고 다음 방향을 정할 수 있습니다.' },
    { id: 7,  diff: 'normal', seed: 20231, minMoves: 7, maxMoves: 7, title: '설원의 쉼터',       desc: '바위와 눈 패드를 번갈아 밟으며 8×8 빙판 미로를 가로질러 보세요.' },
    { id: 8,  diff: 'normal', seed: 20347, minMoves: 7, maxMoves: 8, title: '눈꽃 교차로',       desc: '어느 쪽 눈 패드를 먼저 밟느냐에 따라 경로가 완전히 달라집니다.' },
    { id: 9,  diff: 'normal', seed: 20477, minMoves: 8, maxMoves: 9, title: '서리 미궁',         desc: '겉보기엔 가까운 깃발도 돌아가야 닿을 수 있습니다. 거꾸로 추론해 보세요!' },
    { id: 10, diff: 'normal', seed: 20611, minMoves: 8, maxMoves: 9, title: '만년설의 시험',     desc: '보통 난이도 최종 스테이지! 눈 패드를 발판 삼아 최적 경로를 완성하세요.' },

    // HARD (9x9, par 8..12, Portal A + Snow)
    { id: 11, diff: 'hard',   seed: 30109, minMoves: 8, maxMoves: 9,  title: '차원의 얼음 문',   desc: '신규 기믹 [🌀 워프 포털 A] 등장! 포털에 진입하면 같은 방향으로 계속 미끄러져 나옵니다.' },
    { id: 12, diff: 'hard',   seed: 30223, minMoves: 9, maxMoves: 10, title: '거울 차원 점프',   desc: '포털의 어느 방향에서 들어가느냐에 따라 탈출 지점이 완전히 달라집니다.' },
    { id: 13, diff: 'hard',   seed: 30367, minMoves: 9, maxMoves: 11, title: '극야의 회오리',     desc: '바위 울타리 너머로 넘어갈 유일한 열쇠는 포털 A입니다!' },
    { id: 14, diff: 'hard',   seed: 30491, minMoves: 10, maxMoves: 12, title: '빙결 시공간',      desc: '눈 패드에서 멈춰 각도를 잡은 뒤 포털로 단숨에 도약해 보세요.' },
    { id: 15, diff: 'hard',   seed: 30631, minMoves: 11, maxMoves: 12, title: '오로라의 회랑',    desc: '어려움 난이도 최종 도전! 9×9 얼음 미로에서 정확한 워프 각도를 찾아내세요.' },

    // MASTER (10x10, par 10..16, Portals A & B + Snow)
    { id: 16, diff: 'master', seed: 40123, minMoves: 10, maxMoves: 12, title: '쌍둥이 워프',       desc: '최고 난이도 10×10! 보라색 포털 A와 황금색 포털 B가 동시에 등장합니다.' },
    { id: 17, diff: 'master', seed: 40277, minMoves: 11, maxMoves: 13, title: '빙하 대미궁',       desc: '두 쌍의 포털과 눈 패드를 연쇄적으로 연결해 깊은 얼음 성채를 돌파하세요.' },
    { id: 18, diff: 'master', seed: 40429, minMoves: 12, maxMoves: 14, title: '절대영도의 궤적',   desc: '막다른 길에 빠졌다면 Z키(되돌리기)로 바로 이전 분기점으로 돌아갈 수 있습니다.' },
    { id: 19, diff: 'master', seed: 40591, minMoves: 13, maxMoves: 15, title: '극지의 천문대',     desc: '포털 A에서 포털 B로 이어지는 환상적인 연쇄 슬라이드를 설계해 보세요!' },
    { id: 20, diff: 'master', seed: 40759, minMoves: 14, maxMoves: 16, title: '그랜드 아크틱 마스터', desc: '최종 보스 스테이지! 모든 빙판 기술을 총동원해 전설의 Par 기록에 도전하세요.' }
  ];

  const STAGES = STAGE_SPECS.map(spec => generateIceLevel(spec.diff, spec.seed, spec));

  // ==================== WEB AUDIO FX ====================
  const AudioFX = (function () {
    let ctx = null;
    function getCtx() {
      if (typeof window === 'undefined') return null;
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) ctx = new AC();
      }
      if (ctx && ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      return ctx;
    }

    function playSlide() {
      const c = getCtx();
      if (!c) return;
      const now = c.currentTime;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(980, now + 0.11);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(now);
      osc.stop(now + 0.14);
    }

    function playThud() {
      const c = getCtx();
      if (!c) return;
      const now = c.currentTime;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(175, now);
      osc.frequency.exponentialRampToValueAtTime(62, now + 0.08);
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(now);
      osc.stop(now + 0.1);
    }

    function playSnow() {
      const c = getCtx();
      if (!c) return;
      const now = c.currentTime;
      const bufferSize = Math.floor(c.sampleRate * 0.09);
      const buffer = c.createBuffer(1, bufferSize, c.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
      }
      const noise = c.createBufferSource();
      noise.buffer = buffer;
      const filter = c.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1800, now);
      const gain = c.createGain();
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      noise.connect(filter);
      filter.connect(gain);
      gain.connect(c.destination);
      noise.start(now);
    }

    function playPortal() {
      const c = getCtx();
      if (!c) return;
      const now = c.currentTime;
      [440, 660].forEach((freq, idx) => {
        const osc = c.createOscillator();
        const gain = c.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.03);
        osc.frequency.exponentialRampToValueAtTime(freq * 1.9, now + 0.18 + idx * 0.03);
        gain.gain.setValueAtTime(0.07, now + idx * 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22 + idx * 0.03);
        osc.connect(gain);
        gain.connect(c.destination);
        osc.start(now + idx * 0.03);
        osc.stop(now + 0.23 + idx * 0.03);
      });
    }

    function playHint() {
      const c = getCtx();
      if (!c) return;
      const now = c.currentTime;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(784, now);
      osc.frequency.setValueAtTime(1046.5, now + 0.06);
      gain.gain.setValueAtTime(0.07, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(now);
      osc.stop(now + 0.23);
    }

    function playWarn() {
      const c = getCtx();
      if (!c) return;
      const now = c.currentTime;
      [220, 175].forEach((f, idx) => {
        const osc = c.createOscillator();
        const gain = c.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f, now + idx * 0.1);
        gain.gain.setValueAtTime(0.045, now + idx * 0.1);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.1 + 0.11);
        osc.connect(gain);
        gain.connect(c.destination);
        osc.start(now + idx * 0.1);
        osc.stop(now + idx * 0.1 + 0.12);
      });
    }

    function playWin() {
      const c = getCtx();
      if (!c) return;
      const now = c.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.5, 1174.66];
      notes.forEach((f, idx) => {
        const osc = c.createOscillator();
        const gain = c.createGain();
        osc.type = 'triangle';
        const t = now + idx * 0.07;
        osc.frequency.setValueAtTime(f, t);
        gain.gain.setValueAtTime(0.09, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
        osc.connect(gain);
        gain.connect(c.destination);
        osc.start(t);
        osc.stop(t + 0.34);
      });
    }

    return { playSlide, playThud, playSnow, playPortal, playHint, playWarn, playWin };
  })();

  // ==================== BROWSER RUNTIME ====================
  function initBrowserApp() {
    if (typeof document === 'undefined') return;
    const canvas = document.getElementById('ice-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    // DOM elements
    const elStageDiffBadge = document.getElementById('stage-diff-badge');
    const elStageNum = document.getElementById('stage-num');
    const elStageTitle = document.getElementById('stage-title');
    const elMoveCounter = document.getElementById('move-counter');
    const elParDisplay = document.getElementById('par-display');
    const elTotalCleared = document.getElementById('total-cleared');
    const elInfoStrip = document.getElementById('info-strip');
    const elStageDesc = document.getElementById('stage-desc');
    const elWinOverlay = document.getElementById('win-overlay');
    const elWinIcon = document.getElementById('win-icon');
    const elWinTitle = document.getElementById('win-title');
    const elWinBadge = document.getElementById('win-badge');
    const elWinSub = document.getElementById('win-sub');
    const elBtnWinNext = document.getElementById('btn-win-next');
    const elBtnUndo = document.getElementById('btn-undo');
    const elStageModal = document.getElementById('stage-modal');
    const elStageModalBody = document.getElementById('stage-modal-body');

    const diffButtons = Array.from(document.querySelectorAll('.diff-btn'));
    const dpadButtons = Array.from(document.querySelectorAll('.dpad-btn'));

    // Progress Persistence
    function loadProgress() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          return {
            cleared: Array.isArray(parsed.cleared) ? parsed.cleared : [],
            bestMoves: parsed.bestMoves && typeof parsed.bestMoves === 'object' ? parsed.bestMoves : {},
            randomCleared: Number(parsed.randomCleared) || 0
          };
        }
      } catch (_) {}
      return { cleared: [], bestMoves: {}, randomCleared: 0 };
    }

    function saveProgress() {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
      } catch (_) {}
    }

    const progress = loadProgress();

    // Game State
    let currentStageIdx = 0;
    let currentDiff = 'easy';
    let currentLevel = STAGES[0];
    let randomCounter = 0;

    let playerPos = { r: 0, c: 0 };
    let facingDir = 1; // 0=U, 1=R, 2=D, 3=L
    let moveCount = 0;
    let history = []; // stack of { r, c, facingDir }
    let hasWon = false;

    // Live hint state
    let activeHint = null; // { dir, remainingMoves, slideRes }

    // Animation State
    let slideAnim = null; // { segments, teleports, segIdx, segProgress, dir, endPos, reachedGoal, stopReason, speedCellsPerSec }
    let queuedDir = null;
    let shake = { x: 0, y: 0, time: 0 };

    // Visual FX Particles
    const particles = [];
    const trailPoints = []; // { x, y, alpha, radius }
    const ambientSnow = [];
    for (let i = 0; i < 34; i++) {
      ambientSnow.push({
        x: Math.random(),
        y: Math.random(),
        r: 0.9 + Math.random() * 1.9,
        vy: 0.015 + Math.random() * 0.03,
        vx: (Math.random() - 0.5) * 0.012,
        phase: Math.random() * Math.PI * 2
      });
    }

    // Canvas sizing (HiDPI crisp)
    let boardPx = 520;
    function resizeCanvas() {
      const rect = canvas.getBoundingClientRect();
      const size = Math.max(260, Math.round(rect.width || 520));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(size * dpr);
      canvas.height = Math.round(size * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      boardPx = size;
    }

    function cellCenter(r, c, N) {
      const pad = 10;
      const cellSize = (boardPx - pad * 2) / N;
      return {
        x: pad + (c + 0.5) * cellSize,
        y: pad + (r + 0.5) * cellSize,
        cellSize,
        pad
      };
    }

    function spawnBurst(r, c, color, count, speedScale) {
      const pt = cellCenter(r, c, currentLevel.size);
      const sp = speedScale || 1;
      for (let i = 0; i < count; i++) {
        const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
        const speed = (38 + Math.random() * 95) * sp;
        particles.push({
          x: pt.x,
          y: pt.y,
          vx: Math.cos(ang) * speed,
          vy: Math.sin(ang) * speed,
          life: 0.35 + Math.random() * 0.3,
          maxLife: 0.65,
          size: 2 + Math.random() * 3.5,
          color
        });
      }
    }

    function setInfoMessage(text, mode) {
      elStageDesc.textContent = text;
      elInfoStrip.classList.remove('hint-active', 'warn-active');
      if (mode === 'hint') elInfoStrip.classList.add('hint-active');
      else if (mode === 'warn') elInfoStrip.classList.add('warn-active');
    }

    function updateHud() {
      const diffCfg = DIFF_CONFIG[currentLevel.diff] || DIFF_CONFIG.easy;
      elStageDiffBadge.textContent = diffCfg.label;
      elStageDiffBadge.className = `diff-dot ${currentLevel.diff}`;

      if (currentLevel.isRandom) {
        elStageNum.textContent = `RANDOM #${randomCounter}`;
        elStageTitle.textContent = `${diffCfg.label} ${currentLevel.size}×${currentLevel.size}`;
      } else {
        elStageNum.textContent = `STAGE ${currentLevel.id}`;
        elStageTitle.textContent = currentLevel.title;
      }

      elMoveCounter.textContent = String(moveCount);
      elParDisplay.textContent = `Par ${currentLevel.par}`;
      elTotalCleared.textContent = `${progress.cleared.length} / ${STAGES.length}`;
      elBtnUndo.disabled = history.length === 0 || hasWon;

      // Update difficulty tabs active & counts
      diffButtons.forEach(btn => {
        const d = btn.dataset.diff;
        btn.classList.toggle('active', d === currentDiff);
        const stagesOfDiff = STAGES.filter(s => s.diff === d);
        const clearedCount = stagesOfDiff.filter(s => progress.cleared.includes(s.id)).length;
        const cntEl = document.getElementById(`diff-cnt-${d}`);
        if (cntEl) cntEl.textContent = `${clearedCount}/${stagesOfDiff.length}`;
      });
    }

    function loadLevel(level, stageIdx) {
      currentLevel = level;
      if (typeof stageIdx === 'number') {
        currentStageIdx = stageIdx;
      }
      currentDiff = level.diff;
      playerPos = { r: level.start.r, c: level.start.c };
      facingDir = 1;
      moveCount = 0;
      history = [];
      hasWon = false;
      activeHint = null;
      slideAnim = null;
      queuedDir = null;
      trailPoints.length = 0;
      particles.length = 0;
      elWinOverlay.classList.add('hidden');
      setInfoMessage(level.desc, null);
      updateHud();
    }

    function loadStageByIndex(idx) {
      const clamped = (idx + STAGES.length) % STAGES.length;
      loadLevel(STAGES[clamped], clamped);
    }

    function startRandomChallenge(diff) {
      const targetDiff = diff || currentDiff;
      randomCounter++;
      const seed = ((Date.now() ^ (Math.random() * 0x7fffffff) ^ (randomCounter * 2654435761)) >>> 0);
      const lvl = generateIceLevel(targetDiff, seed);
      loadLevel(lvl);
      AudioFX.playHint();
    }

    function resetLevel() {
      playerPos = { r: currentLevel.start.r, c: currentLevel.start.c };
      facingDir = 1;
      moveCount = 0;
      history = [];
      hasWon = false;
      activeHint = null;
      slideAnim = null;
      queuedDir = null;
      trailPoints.length = 0;
      elWinOverlay.classList.add('hidden');
      setInfoMessage(currentLevel.desc, null);
      updateHud();
    }

    function undoMove() {
      if (history.length === 0 || hasWon) return;
      slideAnim = null;
      queuedDir = null;
      trailPoints.length = 0;
      const prev = history.pop();
      playerPos = { r: prev.r, c: prev.c };
      facingDir = prev.facingDir;
      moveCount = Math.max(0, moveCount - 1);
      activeHint = null;
      setInfoMessage(currentLevel.desc, null);
      updateHud();
      AudioFX.playSnow();
    }

    function showLiveHint() {
      if (hasWon || slideAnim) return;
      const solved = solveIceMaze(currentLevel, playerPos);
      if (!solved.solvable) {
        activeHint = null;
        setInfoMessage('⚠️ 막다른 길입니다! 되돌리기(Z) 또는 초기화(R)를 눌러보세요.', 'warn');
        AudioFX.playWarn();
        return;
      }
      if (solved.moves.length === 0) return;

      const bestDir = solved.moves[0];
      const slideRes = simulateSlide(currentLevel, playerPos.r, playerPos.c, bestDir);
      activeHint = {
        dir: bestDir,
        remainingMoves: solved.minMoves,
        slideRes
      };
      setInfoMessage(
        `💡 최적 힌트: ${DIR_NAMES[bestDir]}(${DIR_ARROWS[bestDir]})으로 슬라이드하세요! (목표까지 남은 최적 이동: ${solved.minMoves}수)`,
        'hint'
      );
      AudioFX.playHint();
    }

    function triggerWin() {
      hasWon = true;
      activeHint = null;
      AudioFX.playWin();
      spawnBurst(currentLevel.goal.r, currentLevel.goal.c, '#34d399', 26, 1.35);
      spawnBurst(currentLevel.goal.r, currentLevel.goal.c, '#7dd3fc', 18, 1.0);

      if (typeof confetti === 'function') {
        try {
          confetti({
            particleCount: 75,
            spread: 68,
            origin: { y: 0.62 },
            colors: ['#38bdf8', '#7dd3fc', '#34d399', '#c084fc', '#fbbf24']
          });
        } catch (_) {}
      }

      const isPerfect = moveCount <= currentLevel.par;
      if (currentLevel.isRandom) {
        progress.randomCleared = (progress.randomCleared || 0) + 1;
        elWinTitle.textContent = `랜덤 빙판 #${randomCounter} 클리어!`;
        elBtnWinNext.textContent = '🎲 새 랜덤 퍼즐';
      } else {
        if (!progress.cleared.includes(currentLevel.id)) {
          progress.cleared.push(currentLevel.id);
        }
        const prevBest = progress.bestMoves[currentLevel.id];
        if (!prevBest || moveCount < prevBest) {
          progress.bestMoves[currentLevel.id] = moveCount;
        }
        elWinTitle.textContent = `STAGE ${currentLevel.id} 클리어!`;
        elBtnWinNext.textContent = currentStageIdx < STAGES.length - 1 ? '다음 스테이지 ▶' : '🎲 랜덤 도전';
      }
      saveProgress();
      updateHud();

      if (isPerfect) {
        elWinIcon.textContent = '🏆❄️✨';
        elWinBadge.textContent = `⭐ 퍼펙트! 최적 이동 달성 (${moveCount} / Par ${currentLevel.par})`;
        elWinBadge.className = 'win-badge gold';
        elWinSub.textContent = `단 ${moveCount}번의 슬라이드로 BFS 최단 경로와 똑같이 완주했습니다!`;
      } else {
        elWinIcon.textContent = '❄️🏁❄️';
        elWinBadge.textContent = `✨ 클리어 (${moveCount}수 · 최적 Par ${currentLevel.par}수)`;
        elWinBadge.className = 'win-badge';
        elWinSub.textContent = `${moveCount}번 만에 깃발에 도달했습니다. Par ${currentLevel.par}수 기록에도 도전해 보세요!`;
      }

      setTimeout(() => {
        if (hasWon) elWinOverlay.classList.remove('hidden');
      }, 280);
    }

    function attemptSlide(dir) {
      if (hasWon) return;
      if (slideAnim) {
        queuedDir = dir;
        return;
      }

      facingDir = dir;
      const res = simulateSlide(currentLevel, playerPos.r, playerPos.c, dir);
      if (!res.moved) {
        // Tiny bump feedback when pushing directly into rock/border
        shake = { x: DC[dir] * 4, y: DR[dir] * 4, time: 0.1 };
        AudioFX.playThud();
        return;
      }

      // Save undo snapshot & clear old hint
      history.push({ r: playerPos.r, c: playerPos.c, facingDir });
      moveCount++;
      activeHint = null;
      setInfoMessage(currentLevel.desc, null);
      updateHud();

      AudioFX.playSlide();

      // Build smooth slide animation across segments
      const segLengths = res.segments.map(seg => Math.max(0, seg.length - 1));
      slideAnim = {
        segments: res.segments,
        segLengths,
        teleports: res.teleports,
        segIdx: 0,
        segDist: 0,
        dir,
        endPos: { r: res.r, c: res.c },
        reachedGoal: res.reachedGoal,
        stopReason: res.stopReason,
        speed: Math.max(15, currentLevel.size * 2.15) // cells per second
      };
    }

    function finishSlideAnim() {
      const anim = slideAnim;
      slideAnim = null;
      playerPos = { r: anim.endPos.r, c: anim.endPos.c };

      if (anim.reachedGoal) {
        triggerWin();
        return;
      }

      if (anim.stopReason === 'snow') {
        AudioFX.playSnow();
        spawnBurst(playerPos.r, playerPos.c, '#e0f2fe', 14, 0.75);
      } else if (anim.stopReason === 'rock' || anim.stopReason === 'wall') {
        AudioFX.playThud();
        shake = { x: DC[anim.dir] * 4.5, y: DR[anim.dir] * 4.5, time: 0.12 };
        spawnBurst(playerPos.r, playerPos.c, '#bae6fd', 10, 0.65);
      }

      if (queuedDir !== null) {
        const nextD = queuedDir;
        queuedDir = null;
        attemptSlide(nextD);
      }
    }

    // ==================== STAGE SELECT MODAL ====================
    function renderStageModal() {
      elStageModalBody.innerHTML = '';
      const order = ['easy', 'normal', 'hard', 'master'];

      order.forEach(diff => {
        const cfg = DIFF_CONFIG[diff];
        const groupStages = STAGES.filter(s => s.diff === diff);
        const clearedInGroup = groupStages.filter(s => progress.cleared.includes(s.id)).length;

        const section = document.createElement('div');
        const heading = document.createElement('div');
        heading.className = 'modal-group-title';
        heading.innerHTML = `<span class="diff-dot ${diff}">${cfg.label}</span> <span>${cfg.size}×${cfg.size} 보드</span> <span style="color:#94a3b8;font-weight:600;margin-left:auto;">${clearedInGroup} / ${groupStages.length} 클리어</span>`;
        section.appendChild(heading);

        const grid = document.createElement('div');
        grid.className = 'stage-grid';

        groupStages.forEach(stage => {
          const isCleared = progress.cleared.includes(stage.id);
          const best = progress.bestMoves[stage.id];
          const isActive = !currentLevel.isRandom && currentLevel.id === stage.id;

          const card = document.createElement('button');
          card.className = `stage-card${isCleared ? ' cleared' : ''}${isActive ? ' active' : ''}`;
          const star = best && best <= stage.par ? ' ⭐' : '';
          card.innerHTML = `
            <div class="stage-card-top">
              <span>STAGE ${stage.id}</span>
              <span>${isCleared ? `✓ ${best || stage.par}수${star}` : `Par ${stage.par}`}</span>
            </div>
            <div class="stage-card-name">${stage.title}</div>
            <div class="stage-card-meta">최적 ${stage.par}수${stage.portals.length ? ` · 포털 ${stage.portals.length}쌍` : ''}${stage.snow.length ? ` · 눈패드 ${stage.snow.length}` : ''}</div>
          `;
          card.addEventListener('click', () => {
            const idx = STAGES.findIndex(s => s.id === stage.id);
            loadStageByIndex(idx);
            elStageModal.classList.add('hidden');
          });
          grid.appendChild(card);
        });

        section.appendChild(grid);
        elStageModalBody.appendChild(section);
      });
    }

    // ==================== RENDERING ====================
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

    function drawSnowflake(cx, cy, radius, color) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(1.4, radius * 0.14);
      ctx.lineCap = 'round';
      for (let i = 0; i < 6; i++) {
        ctx.rotate(Math.PI / 3);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -radius);
        ctx.moveTo(0, -radius * 0.55);
        ctx.lineTo(-radius * 0.24, -radius * 0.78);
        ctx.moveTo(0, -radius * 0.55);
        ctx.lineTo(radius * 0.24, -radius * 0.78);
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawRockTile(x, y, cs) {
      const m = cs * 0.08;
      const rx = x + m;
      const ry = y + m;
      const rw = cs - m * 2;
      const rh = cs - m * 2;
      const rad = cs * 0.2;

      // Drop shadow
      ctx.save();
      ctx.fillStyle = 'rgba(2, 6, 23, 0.55)';
      drawRoundedRect(rx + 2, ry + 4, rw, rh, rad);
      ctx.fill();

      // Main glacier rock body
      const grad = ctx.createLinearGradient(rx, ry, rx + rw, ry + rh);
      grad.addColorStop(0, '#475569');
      grad.addColorStop(0.55, '#1e293b');
      grad.addColorStop(1, '#0f172a');
      ctx.fillStyle = grad;
      drawRoundedRect(rx, ry, rw, rh, rad);
      ctx.fill();

      // Crystalline facet bevel
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Inner crystal facet polygon
      ctx.fillStyle = 'rgba(125, 211, 252, 0.14)';
      ctx.beginPath();
      ctx.moveTo(rx + rw * 0.18, ry + rh * 0.22);
      ctx.lineTo(rx + rw * 0.65, ry + rh * 0.15);
      ctx.lineTo(rx + rw * 0.82, ry + rh * 0.45);
      ctx.lineTo(rx + rw * 0.35, ry + rh * 0.52);
      ctx.closePath();
      ctx.fill();

      // Frosted snow cap on top edge
      const capGrad = ctx.createLinearGradient(rx, ry, rx, ry + rh * 0.34);
      capGrad.addColorStop(0, 'rgba(224, 242, 254, 0.85)');
      capGrad.addColorStop(1, 'rgba(186, 230, 253, 0.18)');
      ctx.fillStyle = capGrad;
      ctx.beginPath();
      ctx.moveTo(rx + rad * 0.7, ry + 1.5);
      ctx.lineTo(rx + rw - rad * 0.7, ry + 1.5);
      ctx.quadraticCurveTo(rx + rw - 2, ry + rh * 0.22, rx + rw * 0.72, ry + rh * 0.27);
      ctx.quadraticCurveTo(rx + rw * 0.48, ry + rh * 0.18, rx + rw * 0.26, ry + rh * 0.3);
      ctx.quadraticCurveTo(rx + 2, ry + rh * 0.24, rx + rad * 0.7, ry + 1.5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    function drawSnowPad(x, y, cs, time) {
      const m = cs * 0.1;
      const sx = x + m;
      const sy = y + m;
      const sw = cs - m * 2;
      const sh = cs - m * 2;
      const pulse = 0.5 + 0.5 * Math.sin(time * 2.5);

      ctx.save();
      const grad = ctx.createRadialGradient(
        x + cs * 0.5, y + cs * 0.5, cs * 0.05,
        x + cs * 0.5, y + cs * 0.5, cs * 0.46
      );
      grad.addColorStop(0, 'rgba(240, 249, 255, 0.34)');
      grad.addColorStop(1, 'rgba(125, 211, 252, 0.14)');
      ctx.fillStyle = grad;
      drawRoundedRect(sx, sy, sw, sh, cs * 0.18);
      ctx.fill();

      ctx.strokeStyle = `rgba(186, 230, 253, ${0.52 + pulse * 0.28})`;
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Corner stop brackets (communicates "STOP")
      const b = cs * 0.13;
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 2;
      ctx.beginPath();
      // TL
      ctx.moveTo(sx + 3, sy + 3 + b); ctx.lineTo(sx + 3, sy + 3); ctx.lineTo(sx + 3 + b, sy + 3);
      // TR
      ctx.moveTo(sx + sw - 3 - b, sy + 3); ctx.lineTo(sx + sw - 3, sy + 3); ctx.lineTo(sx + sw - 3, sy + 3 + b);
      // BL
      ctx.moveTo(sx + 3, sy + sh - 3 - b); ctx.lineTo(sx + 3, sy + sh - 3); ctx.lineTo(sx + 3 + b, sy + sh - 3);
      // BR
      ctx.moveTo(sx + sw - 3 - b, sy + sh - 3); ctx.lineTo(sx + sw - 3, sy + sh - 3); ctx.lineTo(sx + sw - 3, sy + sh - 3 - b);
      ctx.stroke();

      drawSnowflake(x + cs * 0.5, y + cs * 0.5, cs * 0.21, 'rgba(224, 242, 254, 0.92)');
      ctx.restore();
    }

    function drawPortal(cx, cy, cs, id, time) {
      const isA = id === 'A';
      const primary = isA ? '#c084fc' : '#fbbf24';
      const glow = isA ? 'rgba(192, 132, 252, 0.45)' : 'rgba(251, 191, 36, 0.45)';
      const core = isA ? '#4c1d95' : '#78350f';
      const rad = cs * 0.36;

      ctx.save();
      ctx.translate(cx, cy);

      // Ambient halo
      const halo = ctx.createRadialGradient(0, 0, rad * 0.2, 0, 0, rad * 1.35);
      halo.addColorStop(0, glow);
      halo.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, rad * 1.35, 0, Math.PI * 2);
      ctx.fill();

      // Core disc
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(0, 0, rad * 0.72, 0, Math.PI * 2);
      ctx.fill();

      // Rotating swirling arcs
      ctx.save();
      ctx.rotate(time * (isA ? 2.6 : -2.6));
      ctx.strokeStyle = primary;
      ctx.lineWidth = Math.max(2, cs * 0.055);
      ctx.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        const a0 = (i * Math.PI * 2) / 3;
        ctx.beginPath();
        ctx.arc(0, 0, rad * 0.92, a0, a0 + 1.15);
        ctx.stroke();
      }
      ctx.restore();

      ctx.save();
      ctx.rotate(-time * (isA ? 3.5 : -3.5));
      ctx.strokeStyle = '#ffffff';
      ctx.globalAlpha = 0.75;
      ctx.lineWidth = Math.max(1.3, cs * 0.032);
      for (let i = 0; i < 2; i++) {
        const a0 = i * Math.PI;
        ctx.beginPath();
        ctx.arc(0, 0, rad * 0.62, a0, a0 + 1.1);
        ctx.stroke();
      }
      ctx.restore();

      // Center Label A / B
      ctx.fillStyle = '#ffffff';
      ctx.font = `800 ${Math.round(cs * 0.34)}px Pretendard, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(id, 0, 1);

      ctx.restore();
    }

    function drawGoalFlag(cx, cy, cs, time) {
      const pulse = 0.5 + 0.5 * Math.sin(time * 4);
      const rad = cs * 0.36;

      ctx.save();
      ctx.translate(cx, cy);

      // Pulsing emerald beacon ring
      ctx.strokeStyle = `rgba(52, 211, 153, ${0.35 + pulse * 0.45})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, rad * (0.95 + pulse * 0.16), 0, Math.PI * 2);
      ctx.stroke();

      // Pedestal glow
      const glow = ctx.createRadialGradient(0, 0, rad * 0.1, 0, 0, rad * 1.15);
      glow.addColorStop(0, 'rgba(52, 211, 153, 0.42)');
      glow.addColorStop(1, 'rgba(52, 211, 153, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, rad * 1.15, 0, Math.PI * 2);
      ctx.fill();

      // Ice pedestal base
      ctx.fillStyle = 'rgba(16, 185, 129, 0.25)';
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(0, cs * 0.2, cs * 0.24, cs * 0.1, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Flag pole
      const poleX = -cs * 0.11;
      const poleTop = -cs * 0.28;
      const poleBot = cs * 0.2;
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = Math.max(2, cs * 0.05);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(poleX, poleBot);
      ctx.lineTo(poleX, poleTop);
      ctx.stroke();

      // Animated waving pennant flag
      const wave = Math.sin(time * 5.2) * cs * 0.04;
      const flagGrad = ctx.createLinearGradient(poleX, poleTop, poleX + cs * 0.34, poleTop + cs * 0.2);
      flagGrad.addColorStop(0, '#34d399');
      flagGrad.addColorStop(1, '#38bdf8');
      ctx.fillStyle = flagGrad;
      ctx.beginPath();
      ctx.moveTo(poleX + 1, poleTop);
      ctx.quadraticCurveTo(poleX + cs * 0.18, poleTop + wave, poleX + cs * 0.34, poleTop + cs * 0.1 + wave * 0.7);
      ctx.quadraticCurveTo(poleX + cs * 0.18, poleTop + cs * 0.22 + wave, poleX + 1, poleTop + cs * 0.24);
      ctx.closePath();
      ctx.fill();

      // Star emblem on flag
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(poleX + cs * 0.13, poleTop + cs * 0.11 + wave * 0.4, cs * 0.04, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    function drawPenguinPlayer(px, py, cs, dir, isSliding, time) {
      const r = cs * 0.34;
      const bob = isSliding ? 0 : Math.sin(time * 4.2) * (cs * 0.03);
      const sx = isSliding && (dir === 1 || dir === 3) ? 1.12 : 1;
      const sy = isSliding && (dir === 0 || dir === 2) ? 1.12 : (isSliding ? 0.9 : 1);

      ctx.save();
      ctx.translate(px, py + bob);
      ctx.scale(sx, sy);

      // Luminous crystal orb aura
      const aura = ctx.createRadialGradient(0, 0, r * 0.3, 0, 0, r * 1.55);
      aura.addColorStop(0, 'rgba(56, 189, 248, 0.55)');
      aura.addColorStop(0.6, 'rgba(125, 211, 252, 0.18)');
      aura.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.55, 0, Math.PI * 2);
      ctx.fill();

      // Contact shadow
      ctx.fillStyle = 'rgba(2, 6, 23, 0.45)';
      ctx.beginPath();
      ctx.ellipse(0, r * 0.85, r * 0.78, r * 0.28, 0, 0, Math.PI * 2);
      ctx.fill();

      // Penguin outer glossy body (dark arctic blue-slate)
      const bodyGrad = ctx.createRadialGradient(-r * 0.25, -r * 0.35, r * 0.1, 0, 0, r);
      bodyGrad.addColorStop(0, '#38bdf8');
      bodyGrad.addColorStop(0.35, '#1e3a8a');
      bodyGrad.addColorStop(1, '#0f172a');
      ctx.fillStyle = bodyGrad;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(186, 230, 253, 0.82)';
      ctx.lineWidth = Math.max(1.5, cs * 0.036);
      ctx.stroke();

      // White penguin face/belly mask
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.ellipse(0, r * 0.16, r * 0.68, r * 0.66, 0, 0, Math.PI * 2);
      ctx.fill();

      // Cute eyes shifting slightly toward facing direction
      const lookX = DC[dir] * r * 0.14;
      const lookY = DR[dir] * r * 0.1;
      const eyeY = -r * 0.06 + lookY;
      const eyeSpacing = r * 0.28;

      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(-eyeSpacing + lookX, eyeY, r * 0.125, 0, Math.PI * 2);
      ctx.arc(eyeSpacing + lookX, eyeY, r * 0.125, 0, Math.PI * 2);
      ctx.fill();

      // Eye sparkles
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-eyeSpacing + lookX - r * 0.04, eyeY - r * 0.04, r * 0.045, 0, Math.PI * 2);
      ctx.arc(eyeSpacing + lookX - r * 0.04, eyeY - r * 0.04, r * 0.045, 0, Math.PI * 2);
      ctx.fill();

      // Rosy cheeks
      ctx.fillStyle = 'rgba(251, 113, 133, 0.55)';
      ctx.beginPath();
      ctx.ellipse(-r * 0.42 + lookX * 0.5, r * 0.12 + lookY * 0.5, r * 0.13, r * 0.08, 0, 0, Math.PI * 2);
      ctx.ellipse(r * 0.42 + lookX * 0.5, r * 0.12 + lookY * 0.5, r * 0.13, r * 0.08, 0, 0, Math.PI * 2);
      ctx.fill();

      // Golden-orange penguin beak
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.moveTo(-r * 0.16 + lookX * 0.8, r * 0.08 + lookY * 0.8);
      ctx.lineTo(r * 0.16 + lookX * 0.8, r * 0.08 + lookY * 0.8);
      ctx.lineTo(lookX * 0.9, r * 0.28 + lookY * 0.8);
      ctx.closePath();
      ctx.fill();

      // Top crystal specular gloss
      ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.beginPath();
      ctx.ellipse(-r * 0.28, -r * 0.52, r * 0.24, r * 0.12, -0.4, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    function drawHintOverlay(N, cs, pad, time) {
      if (!activeHint || !activeHint.slideRes) return;
      const pulse = 0.5 + 0.5 * Math.sin(time * 6.5);
      const res = activeHint.slideRes;

      ctx.save();
      // Draw dotted golden slide preview along each segment
      ctx.strokeStyle = `rgba(251, 191, 36, ${0.55 + pulse * 0.35})`;
      ctx.lineWidth = Math.max(3, cs * 0.08);
      ctx.setLineDash([7, 7]);
      ctx.lineDashOffset = -time * 38;
      ctx.lineCap = 'round';

      res.segments.forEach(seg => {
        if (seg.length < 2) return;
        const first = cellCenter(seg[0].r, seg[0].c, N);
        const last = cellCenter(seg[seg.length - 1].r, seg[seg.length - 1].c, N);
        ctx.beginPath();
        ctx.moveTo(first.x, first.y);
        ctx.lineTo(last.x, last.y);
        ctx.stroke();
      });
      ctx.setLineDash([]);

      // Target landing tile pulsing golden ring
      const land = cellCenter(res.r, res.c, N);
      ctx.strokeStyle = `rgba(251, 191, 36, ${0.65 + pulse * 0.35})`;
      ctx.fillStyle = `rgba(251, 191, 36, ${0.12 + pulse * 0.12})`;
      ctx.lineWidth = 2.6;
      const boxM = cs * 0.12;
      drawRoundedRect(
        pad + res.c * cs + boxM,
        pad + res.r * cs + boxM,
        cs - boxM * 2,
        cs - boxM * 2,
        cs * 0.18
      );
      ctx.fill();
      ctx.stroke();

      // Pulsing golden directional arrow right beside player
      const startPt = cellCenter(playerPos.r, playerPos.c, N);
      const offset = cs * (0.58 + pulse * 0.12);
      const ax = startPt.x + DC[activeHint.dir] * offset;
      const ay = startPt.y + DR[activeHint.dir] * offset;
      const angle = [ -Math.PI / 2, 0, Math.PI / 2, Math.PI ][activeHint.dir];

      ctx.save();
      ctx.translate(ax, ay);
      ctx.rotate(angle);
      ctx.fillStyle = '#fbbf24';
      ctx.shadowColor = 'rgba(251, 191, 36, 0.9)';
      ctx.shadowBlur = 12;
      const sz = cs * 0.24;
      ctx.beginPath();
      ctx.moveTo(sz, 0);
      ctx.lineTo(-sz * 0.6, -sz * 0.78);
      ctx.lineTo(-sz * 0.25, 0);
      ctx.lineTo(-sz * 0.6, sz * 0.78);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      ctx.restore();
    }

    // ==================== MAIN ANIMATION LOOP ====================
    let lastTime = performance.now();

    function getAnimatedPlayerScreenPos(dt) {
      const N = currentLevel.size;
      if (!slideAnim) {
        return cellCenter(playerPos.r, playerPos.c, N);
      }

      slideAnim.segDist += slideAnim.speed * dt;
      while (slideAnim && slideAnim.segDist >= slideAnim.segLengths[slideAnim.segIdx]) {
        const len = slideAnim.segLengths[slideAnim.segIdx];
        slideAnim.segDist -= len;

        // Check if moving to next segment (portal warp!)
        if (slideAnim.segIdx < slideAnim.segments.length - 1) {
          const warp = slideAnim.teleports[slideAnim.segIdx];
          if (warp) {
            const color = warp.id === 'A' ? '#c084fc' : '#fbbf24';
            spawnBurst(warp.from.r, warp.from.c, color, 16, 1.0);
            spawnBurst(warp.to.r, warp.to.c, color, 16, 1.0);
            AudioFX.playPortal();
          }
          slideAnim.segIdx++;
          trailPoints.length = 0; // Break ribbon across teleport
        } else {
          finishSlideAnim();
          return cellCenter(playerPos.r, playerPos.c, N);
        }
      }

      const seg = slideAnim.segments[slideAnim.segIdx];
      const len = slideAnim.segLengths[slideAnim.segIdx];
      const t = len > 0 ? Math.min(1, slideAnim.segDist / len) : 1;
      const p0 = seg[0];
      const p1 = seg[seg.length - 1];
      const interpR = p0.r + (p1.r - p0.r) * t;
      const interpC = p0.c + (p1.c - p0.c) * t;
      return cellCenter(interpR, interpC, N);
    }

    function render(now) {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const time = now / 1000;

      const N = currentLevel.size;
      const pad = 10;
      const cs = (boardPx - pad * 2) / N;

      // Update screen shake
      let sx = 0, sy = 0;
      if (shake.time > 0) {
        shake.time = Math.max(0, shake.time - dt);
        const k = shake.time / 0.12;
        sx = shake.x * k;
        sy = shake.y * k;
      }

      ctx.save();
      ctx.clearRect(0, 0, boardPx, boardPx);

      // Deep polar ice backdrop
      const bgGrad = ctx.createLinearGradient(0, 0, boardPx, boardPx);
      bgGrad.addColorStop(0, '#09172e');
      bgGrad.addColorStop(0.5, '#0c213f');
      bgGrad.addColorStop(1, '#071429');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, boardPx, boardPx);

      ctx.translate(sx, sy);

      // Draw crystalline ice grid tiles
      for (let r = 0; r < N; r++) {
        for (let c = 0; c < N; c++) {
          const x = pad + c * cs;
          const y = pad + r * cs;
          const checker = (r + c) % 2 === 0;
          ctx.fillStyle = checker ? 'rgba(56, 189, 248, 0.085)' : 'rgba(125, 211, 252, 0.045)';
          drawRoundedRect(x + 1.2, y + 1.2, cs - 2.4, cs - 2.4, cs * 0.12);
          ctx.fill();

          // Subtle diagonal ice sheen on alternate tiles
          if ((r * 3 + c * 5) % 7 === 0) {
            ctx.strokeStyle = 'rgba(224, 242, 254, 0.09)';
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.moveTo(x + cs * 0.2, y + cs * 0.78);
            ctx.lineTo(x + cs * 0.78, y + cs * 0.2);
            ctx.stroke();
          }

          ctx.strokeStyle = 'rgba(125, 211, 252, 0.11)';
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      }

      // Outer frosty ice rink border
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.36)';
      ctx.lineWidth = 2;
      drawRoundedRect(pad - 1, pad - 1, boardPx - pad * 2 + 2, boardPx - pad * 2 + 2, 10);
      ctx.stroke();

      // Start tile subtle marker
      const stPt = cellCenter(currentLevel.start.r, currentLevel.start.c, N);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.28)';
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(stPt.x, stPt.y, cs * 0.26, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Draw Snow Stop Pads
      for (let i = 0; i < currentLevel.snow.length; i++) {
        const s = currentLevel.snow[i];
        drawSnowPad(pad + s.c * cs, pad + s.r * cs, cs, time);
      }

      // Draw Portals
      for (let i = 0; i < currentLevel.portals.length; i++) {
        const p = currentLevel.portals[i];
        const ptA = cellCenter(p.a.r, p.a.c, N);
        const ptB = cellCenter(p.b.r, p.b.c, N);
        drawPortal(ptA.x, ptA.y, cs, p.id, time);
        drawPortal(ptB.x, ptB.y, cs, p.id, time);
      }

      // Draw Rocks
      for (let i = 0; i < currentLevel.rocks.length; i++) {
        const rk = currentLevel.rocks[i];
        drawRockTile(pad + rk.c * cs, pad + rk.r * cs, cs);
      }

      // Draw Goal Flag
      const goalPt = cellCenter(currentLevel.goal.r, currentLevel.goal.c, N);
      drawGoalFlag(goalPt.x, goalPt.y, cs, time);

      // Draw Live Hint Overlay
      drawHintOverlay(N, cs, pad, time);

      // Update & draw sliding trail + penguin
      const playerPt = getAnimatedPlayerScreenPos(dt);

      if (slideAnim) {
        trailPoints.push({ x: playerPt.x, y: playerPt.y, alpha: 0.85, radius: cs * 0.22 });
        if (Math.random() < 0.7) {
          particles.push({
            x: playerPt.x + (Math.random() - 0.5) * cs * 0.25,
            y: playerPt.y + (Math.random() - 0.5) * cs * 0.25,
            vx: (Math.random() - 0.5) * 30,
            vy: (Math.random() - 0.5) * 30,
            life: 0.25 + Math.random() * 0.2,
            maxLife: 0.45,
            size: 1.8 + Math.random() * 2.2,
            color: '#bae6fd'
          });
        }
      }

      // Render glowing frost ribbon trail
      for (let i = trailPoints.length - 1; i >= 0; i--) {
        const tp = trailPoints[i];
        tp.alpha -= dt * 3.1;
        if (tp.alpha <= 0) {
          trailPoints.splice(i, 1);
          continue;
        }
        ctx.fillStyle = `rgba(125, 211, 252, ${tp.alpha * 0.38})`;
        ctx.beginPath();
        ctx.arc(tp.x, tp.y, tp.radius * tp.alpha, 0, Math.PI * 2);
        ctx.fill();
      }

      // Draw Penguin / Crystal-Orb Player
      drawPenguinPlayer(playerPt.x, playerPt.y, cs, facingDir, !!slideAnim, time);

      // Update & draw burst particles
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.life -= dt;
        if (p.life <= 0) {
          particles.splice(i, 1);
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.94;
        p.vy *= 0.94;
        const a = Math.max(0, p.life / p.maxLife);
        ctx.globalAlpha = a;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * a, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Ambient drifting snow sparkles
      ctx.fillStyle = 'rgba(224, 242, 254, 0.35)';
      for (let i = 0; i < ambientSnow.length; i++) {
        const s = ambientSnow[i];
        s.y = (s.y + s.vy * dt) % 1;
        s.x = (s.x + (s.vx + Math.sin(time + s.phase) * 0.006) * dt + 1) % 1;
        ctx.beginPath();
        ctx.arc(s.x * boardPx, s.y * boardPx, s.r, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
      requestAnimationFrame(render);
    }

    // ==================== INPUT BINDINGS ====================
    document.getElementById('btn-prev').addEventListener('click', () => {
      loadStageByIndex(currentStageIdx - 1);
    });
    document.getElementById('btn-next').addEventListener('click', () => {
      loadStageByIndex(currentStageIdx + 1);
    });

    document.getElementById('btn-stage-modal').addEventListener('click', () => {
      renderStageModal();
      elStageModal.classList.remove('hidden');
    });
    document.getElementById('btn-close-modal').addEventListener('click', () => {
      elStageModal.classList.add('hidden');
    });
    elStageModal.addEventListener('click', e => {
      if (e.target === elStageModal) elStageModal.classList.add('hidden');
    });

    diffButtons.forEach(btn => {
      btn.addEventListener('click', () => {
        const d = btn.dataset.diff;
        const firstIdx = STAGES.findIndex(s => s.diff === d);
        if (firstIdx !== -1) loadStageByIndex(firstIdx);
      });
    });

    document.getElementById('btn-random').addEventListener('click', () => {
      startRandomChallenge(currentDiff);
    });

    document.getElementById('btn-hint').addEventListener('click', showLiveHint);
    document.getElementById('btn-undo').addEventListener('click', undoMove);
    document.getElementById('btn-reset').addEventListener('click', resetLevel);

    document.getElementById('btn-win-replay').addEventListener('click', resetLevel);
    elBtnWinNext.addEventListener('click', () => {
      if (currentLevel.isRandom) {
        startRandomChallenge(currentDiff);
      } else if (currentStageIdx < STAGES.length - 1) {
        loadStageByIndex(currentStageIdx + 1);
      } else {
        startRandomChallenge('master');
      }
    });

    dpadButtons.forEach(btn => {
      btn.addEventListener('click', () => {
        attemptSlide(Number(btn.dataset.dir));
      });
    });

    // Keyboard controls
    window.addEventListener('keydown', e => {
      if (!elStageModal.classList.contains('hidden')) {
        if (e.key === 'Escape') elStageModal.classList.add('hidden');
        return;
      }

      const key = e.key.toLowerCase();
      if (hasWon) {
        if (key === 'enter' || key === ' ') {
          e.preventDefault();
          elBtnWinNext.click();
        } else if (key === 'r') {
          e.preventDefault();
          resetLevel();
        }
        return;
      }

      if (e.key === 'ArrowUp' || key === 'w') {
        e.preventDefault();
        attemptSlide(0);
      } else if (e.key === 'ArrowRight' || key === 'd') {
        e.preventDefault();
        attemptSlide(1);
      } else if (e.key === 'ArrowDown' || key === 's') {
        e.preventDefault();
        attemptSlide(2);
      } else if (e.key === 'ArrowLeft' || key === 'a') {
        e.preventDefault();
        attemptSlide(3);
      } else if (key === 'z' || e.key === 'Backspace') {
        e.preventDefault();
        undoMove();
      } else if (key === 'r') {
        e.preventDefault();
        resetLevel();
      } else if (key === 'h') {
        e.preventDefault();
        showLiveHint();
      } else if (key === 'n') {
        e.preventDefault();
        startRandomChallenge(currentDiff);
      }
    });

    // Touch / Pointer Swipe on Canvas
    let swipeStart = null;
    const SWIPE_THRESHOLD = 22;

    canvas.addEventListener('pointerdown', e => {
      swipeStart = { x: e.clientX, y: e.clientY };
      if (canvas.setPointerCapture) {
        try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
      }
    });

    canvas.addEventListener('pointerup', e => {
      if (!swipeStart) return;
      const dx = e.clientX - swipeStart.x;
      const dy = e.clientY - swipeStart.y;
      swipeStart = null;

      if (Math.hypot(dx, dy) < SWIPE_THRESHOLD) return;
      if (Math.abs(dx) > Math.abs(dy)) {
        attemptSlide(dx > 0 ? 1 : 3);
      } else {
        attemptSlide(dy > 0 ? 2 : 0);
      }
    });

    canvas.addEventListener('pointercancel', () => {
      swipeStart = null;
    });

    window.addEventListener('resize', resizeCanvas);

    // Boot
    resizeCanvas();
    // Start on first uncleared stage if any, else Stage 1
    const firstUnclearedIdx = STAGES.findIndex(s => !progress.cleared.includes(s.id));
    loadStageByIndex(firstUnclearedIdx !== -1 ? firstUnclearedIdx : 0);
    requestAnimationFrame(render);
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', initBrowserApp);
    } else {
      initBrowserApp();
    }
  }

  return {
    STAGES,
    solveIceMaze,
    generateIceLevel,
    simulateSlide
  };
});
