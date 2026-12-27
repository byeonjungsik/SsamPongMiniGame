/**
 * 🧊 쌈뽕 3×3 루빅스 큐브 솔버 & 상태 엔진 (Pure JS, Zero Dependencies)
 *
 * 표준 WCA 배치:
 *   U (윗면, 0..8)   = 'W' (흰색)
 *   R (오른면, 9..17) = 'R' (빨강)
 *   F (앞면, 18..26)  = 'G' (초록)
 *   D (아랫면, 27..35)= 'Y' (노랑)
 *   L (왼면, 36..44)  = 'O' (주황)
 *   B (뒷면, 45..53)  = 'B' (파랑)
 *
 * 각 면 스티커 인덱스 (해당 면을 정면으로 바라볼 때):
 *   0 1 2
 *   3 4 5
 *   6 7 8
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.RubiksEngine = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const FACES = ['U', 'R', 'F', 'D', 'L', 'B'];
  const FACE_COLOR = { U: 'W', R: 'R', F: 'G', D: 'Y', L: 'O', B: 'B' };
  const COLOR_FACE = { W: 'U', R: 'R', G: 'F', Y: 'D', O: 'L', B: 'B' };
  const COLOR_NAME_KO = {
    W: '흰색', R: '빨간색', G: '초록색', Y: '노란색', O: '주황색', B: '파란색'
  };

  // Indices of the 8 corners in facelet array (order: U/D sticker first, then clockwise)
  // URF, UFL, ULB, UBR, DFR, DLF, DBL, DRB
  const CORNER_FACELETS = [
    [8, 9, 20],   // 0: URF (U8, R0, F2)
    [6, 18, 38],  // 1: UFL (U6, F0, L2)
    [0, 36, 47],  // 2: ULB (U0, L0, B2)
    [2, 45, 11],  // 3: UBR (U2, B0, R2)
    [29, 26, 15], // 4: DFR (D2, F8, R6)
    [27, 44, 24], // 5: DLF (D0, L8, F6)
    [33, 53, 42], // 6: DBL (D6, B8, L6)
    [35, 17, 51]  // 7: DRB (D8, R8, B6)
  ];

  const CORNER_COLORS = [
    ['W', 'R', 'G'], // 0: URF
    ['W', 'G', 'O'], // 1: UFL
    ['W', 'O', 'B'], // 2: ULB
    ['W', 'B', 'R'], // 3: UBR
    ['Y', 'G', 'R'], // 4: DFR
    ['Y', 'O', 'G'], // 5: DLF
    ['Y', 'B', 'O'], // 6: DBL
    ['Y', 'R', 'B']  // 7: DRB
  ];

  // Indices of the 12 edges in facelet array
  // UR, UF, UL, UB, DR, DF, DL, DB, FR, FL, BL, BR
  const EDGE_FACELETS = [
    [5, 10],  // 0: UR (U5, R1)
    [7, 19],  // 1: UF (U7, F1)
    [3, 37],  // 2: UL (U3, L1)
    [1, 46],  // 3: UB (U1, B1)
    [32, 16], // 4: DR (D5, R7)
    [28, 25], // 5: DF (D1, F7)
    [30, 43], // 6: DL (D3, L7)
    [34, 52], // 7: DB (D7, B7)
    [23, 12], // 8: FR (F5, R3)
    [21, 41], // 9: FL (F3, L5)
    [50, 39], // 10: BL (B5, L3)
    [48, 14]  // 11: BR (B3, R5)
  ];

  const EDGE_COLORS = [
    ['W', 'R'], // 0: UR
    ['W', 'G'], // 1: UF
    ['W', 'O'], // 2: UL
    ['W', 'B'], // 3: UB
    ['Y', 'R'], // 4: DR
    ['Y', 'G'], // 5: DF
    ['Y', 'O'], // 6: DL
    ['Y', 'B'], // 7: DB
    ['G', 'R'], // 8: FR
    ['G', 'O'], // 9: FL
    ['B', 'O'], // 10: BL
    ['B', 'R']  // 11: BR
  ];

  // Build exact 54-sticker permutation table for the 6 clockwise 90° quarter turns
  function makeMoveCycles(faceOffset, ring4Cycles) {
    // Permutation p where newState[i] = oldState[p[i]]
    const p = Array.from({ length: 54 }, (_, i) => i);
    // Rotate face stickers clockwise:
    // 0->2, 2->8, 8->6, 6->0; 1->5, 5->7, 7->3, 3->1
    // So new[2]=old[0], new[8]=old[2], new[6]=old[8], new[0]=old[6]
    const cwFace = [6, 3, 0, 7, 4, 1, 8, 5, 2];
    for (let i = 0; i < 9; i++) {
      p[faceOffset + i] = faceOffset + cwFace[i];
    }
    // Each 4-cycle [a, b, c, d] means a -> b -> c -> d -> a (so new[b] = old[a])
    for (const [a, b, c, d] of ring4Cycles) {
      p[b] = a;
      p[c] = b;
      p[d] = c;
      p[a] = d;
    }
    return p;
  }

  // Verify every ring 4-cycle carefully!
  // U face (0..8): looking down at U, CW moves F top -> L top -> B top -> R top -> F top
  // F top: 18,19,20; L top: 36,37,38; B top: 45,46,47; R top: 9,10,11
  const BASE_MOVES = {
    U: makeMoveCycles(0, [
      [18, 36, 45, 9],
      [19, 37, 46, 10],
      [20, 38, 47, 11]
    ]),
    // D face (27..35): looking up at D, CW moves F bot -> R bot -> B bot -> L bot -> F bot
    // F bot: 24,25,26; R bot: 15,16,17; B bot: 51,52,53; L bot: 42,43,44
    D: makeMoveCycles(27, [
      [24, 15, 51, 42],
      [25, 16, 52, 43],
      [26, 17, 53, 44]
    ]),
    // R face (9..17): looking at R, CW moves F right (20,23,26) -> U right (2,5,8) -> B left (51,48,45) -> D right (29,32,35)
    // Wait check orientation carefully!
    // F right top-to-bottom: 20(URF), 23(FR), 26(DFR)
    // U right back-to-front: 2(UBR), 5(UR), 8(URF) -> after R CW, F20(URF) goes to U2(UBR), F23 goes to U5, F26(DFR) goes to U8(URF)
    // B left top-to-bottom (looking at B): 45(UBR), 48(BR), 51(DRB) -> U2(UBR) goes to B51(DRB), U5 goes to B48, U8(URF) goes to B45(UBR)
    // D right front-to-back: 29(DFR), 32(DR), 35(DRB) -> B51(DRB) goes to D29(DFR), B48 goes to D32, B45(UBR) goes to D35(DRB)
    // D29(DFR) goes to F20(URF), D32 goes to F23, D35(DRB) goes to F26(DFR)
    R: makeMoveCycles(9, [
      [20, 2, 51, 29],
      [23, 5, 48, 32],
      [26, 8, 45, 35]
    ]),
    // L face (36..44): looking at L, CW moves U left -> F left -> D left -> B right -> U left
    // U left back-to-front: 0(ULB), 3(UL), 6(UFL)
    // F left top-to-bottom: 18(UFL), 21(FL), 24(DLF) -> U0(ULB)->F18(UFL), U3->F21, U6(UFL)->F24(DLF)
    // D left front-to-back: 27(DLF), 30(DL), 33(DBL) -> F18->D27, F21->D30, F24->D33
    // B right bottom-to-top: 53(DBL), 50(BL), 47(ULB) -> D27(DLF)->B53(DBL), D30->B50, D33(DBL)->B47(ULB)
    L: makeMoveCycles(36, [
      [0, 18, 27, 53],
      [3, 21, 30, 50],
      [6, 24, 33, 47]
    ]),
    // F face (18..26): looking at F, CW moves U bot -> R left -> D top -> L right -> U bot
    // U bot left-to-right: 6(UFL), 7(UF), 8(URF)
    // R left top-to-bottom: 9(URF), 12(FR), 15(DFR) -> U6->R9, U7->R12, U8->R15
    // D top right-to-left: 29(DFR), 28(DF), 27(DLF) -> R9->D29, R12->D28, R15->D27
    // L right bottom-to-top: 44(DLF), 41(FL), 38(UFL) -> D29->L44, D28->L41, D27->L38
    F: makeMoveCycles(18, [
      [6, 9, 29, 44],
      [7, 12, 28, 41],
      [8, 15, 27, 38]
    ]),
    // B face (45..53): looking at B, CW moves U top -> L left -> D bot -> R right -> U top
    // U top right-to-left: 2(UBR), 1(UB), 0(ULB)
    // L left top-to-bottom: 36(ULB), 39(BL), 42(DBL) -> U2->L36, U1->L39, U0->L42
    // D bot left-to-right: 33(DBL), 34(DB), 35(DRB) -> L36->D33, L39->D34, L42->D35
    // R right bottom-to-top: 17(DRB), 14(BR), 11(UBR) -> D33->R17, D34->R14, D35->R11
    B: makeMoveCycles(45, [
      [2, 36, 33, 17],
      [1, 39, 34, 14],
      [0, 42, 35, 11]
    ])
  };

  function composePerm(p1, p2) {
    // apply p1 then p2: state2[i] = state1[p2[i]] = state0[p1[p2[i]]]
    const out = new Array(54);
    for (let i = 0; i < 54; i++) out[i] = p1[p2[i]];
    return out;
  }

  const MOVE_PERMS = {};
  for (const f of FACES) {
    const m1 = BASE_MOVES[f];
    const m2 = composePerm(m1, m1);
    const m3 = composePerm(m2, m1);
    MOVE_PERMS[f] = m1;
    MOVE_PERMS[f + '2'] = m2;
    MOVE_PERMS[f + "'"] = m3;
  }

  const ALL_18_MOVES = Object.keys(MOVE_PERMS);

  function createSolvedState() {
    const s = new Array(54);
    for (let f = 0; f < 6; f++) {
      const col = FACE_COLOR[FACES[f]];
      for (let i = 0; i < 9; i++) s[f * 9 + i] = col;
    }
    return s;
  }

  function applyMove(state, move) {
    const p = MOVE_PERMS[move];
    if (!p) throw new Error('Invalid move: ' + move);
    const next = new Array(54);
    for (let i = 0; i < 54; i++) next[i] = state[p[i]];
    return next;
  }

  function applyMoves(state, moves) {
    let cur = state.slice();
    const list = typeof moves === 'string' ? moves.trim().split(/\s+/).filter(Boolean) : moves;
    for (const m of list) cur = applyMove(cur, m);
    return cur;
  }

  function isSolved(state) {
    for (let f = 0; f < 6; f++) {
      const c = state[f * 9 + 4];
      for (let i = 0; i < 9; i++) {
        if (state[f * 9 + i] !== c) return false;
      }
    }
    return true;
  }

  function invertMove(move) {
    if (move.endsWith('2')) return move;
    if (move.endsWith("'")) return move[0];
    return move + "'";
  }

  // =========================================================================
  // VALIDATION (54 stickers -> exact cubie parity & orientation check)
  // =========================================================================
  function permParity(arr) {
    let inv = 0;
    for (let i = 0; i < arr.length; i++) {
      for (let j = i + 1; j < arr.length; j++) {
        if (arr[i] > arr[j]) inv++;
      }
    }
    return inv % 2;
  }

  function validateState(state) {
    if (!Array.isArray(state) || state.length !== 54) {
      return { valid: false, error: '큐브 데이터는 54개의 스티커로 구성되어야 합니다.' };
    }

    // 1. Check centers match fixed standard orientation
    const expectedCenters = ['W', 'R', 'G', 'Y', 'O', 'B'];
    for (let f = 0; f < 6; f++) {
      if (state[f * 9 + 4] !== expectedCenters[f]) {
        return {
          valid: false,
          error: `${FACES[f]}면 중앙 스티커는 ${COLOR_NAME_KO[expectedCenters[f]]}이어야 합니다.`
        };
      }
    }

    // 2. Check color counts (9 each)
    const counts = { W: 0, R: 0, G: 0, Y: 0, O: 0, B: 0 };
    for (const c of state) {
      if (!counts.hasOwnProperty(c)) {
        return { valid: false, error: '알 수 없는 색상이 포함되어 있습니다.' };
      }
      counts[c]++;
    }
    for (const [col, cnt] of Object.entries(counts)) {
      if (cnt !== 9) {
        return {
          valid: false,
          error: `${COLOR_NAME_KO[col]} 스티커가 ${cnt}개입니다. 모든 색상은 정확히 9개씩 있어야 합니다.`
        };
      }
    }

    // 3. Extract 8 corners
    const cp = new Array(8).fill(-1);
    const co = new Array(8).fill(0);
    const seenCorner = new Set();
    for (let i = 0; i < 8; i++) {
      const f3 = CORNER_FACELETS[i].map(idx => state[idx]);
      let found = -1, ori = 0;
      for (let j = 0; j < 8; j++) {
        const target = CORNER_COLORS[j];
        for (let o = 0; o < 3; o++) {
          if (
            f3[o] === target[0] &&
            f3[(o + 1) % 3] === target[1] &&
            f3[(o + 2) % 3] === target[2]
          ) {
            found = j;
            ori = o;
            break;
          }
        }
        if (found !== -1) break;
      }
      if (found === -1 || seenCorner.has(found)) {
        return {
          valid: false,
          error: '코너(모서리) 조각의 색상 조합이 잘못되었거나 중복되었습니다. 실제 큐브를 다시 확인해 주세요.'
        };
      }
      seenCorner.add(found);
      cp[i] = found;
      co[i] = ori;
    }

    // 4. Extract 12 edges
    const ep = new Array(12).fill(-1);
    const eo = new Array(12).fill(0);
    const seenEdge = new Set();
    for (let i = 0; i < 12; i++) {
      const f2 = EDGE_FACELETS[i].map(idx => state[idx]);
      let found = -1, ori = 0;
      for (let j = 0; j < 12; j++) {
        const target = EDGE_COLORS[j];
        if (f2[0] === target[0] && f2[1] === target[1]) {
          found = j; ori = 0; break;
        }
        if (f2[0] === target[1] && f2[1] === target[0]) {
          found = j; ori = 1; break;
        }
      }
      if (found === -1 || seenEdge.has(found)) {
        return {
          valid: false,
          error: '엣지(변) 조각의 색상 조합이 잘못되었거나 중복되었습니다. 실제 큐브를 다시 확인해 주세요.'
        };
      }
      seenEdge.add(found);
      ep[i] = found;
      eo[i] = ori;
    }

    // 5. Corner orientation twist sum mod 3 === 0
    const coSum = co.reduce((a, b) => a + b, 0);
    if (coSum % 3 !== 0) {
      return {
        valid: false,
        error: '코너 조각 방향 오류! (물리적으로 코너 1개가 비틀어진 상태라 풀 수 없습니다.)'
      };
    }

    // 6. Edge orientation flip sum mod 2 === 0
    const eoSum = eo.reduce((a, b) => a + b, 0);
    if (eoSum % 2 !== 0) {
      return {
        valid: false,
        error: '엣지 조각 방향 오류! (물리적으로 엣지 1개가 뒤집힌 상태라 풀 수 없습니다.)'
      };
    }

    // 7. Permutation parity match
    if (permParity(cp) !== permParity(ep)) {
      return {
        valid: false,
        error: '조각 배치 홀짝(Parity) 오류! (조각 2개가 분해 후 잘못 조립된 상태라 풀 수 없습니다.)'
      };
    }

    return { valid: true, cp, co, ep, eo };
  }

  // =========================================================================
  // MOVE SIMPLIFIER (Merge/Cancel consecutive & commuting opposite-face moves)
  // =========================================================================
  const OPPOSITE = { U: 'D', D: 'U', L: 'R', R: 'L', F: 'B', B: 'F' };
  const AXIS_GROUP = { U: 0, D: 0, L: 1, R: 1, F: 2, B: 2 };

  function moveAmount(m) {
    if (m.endsWith('2')) return 2;
    if (m.endsWith("'")) return 3;
    return 1;
  }

  function makeMoveStr(face, amt) {
    const a = ((amt % 4) + 4) % 4;
    if (a === 0) return null;
    if (a === 1) return face;
    if (a === 2) return face + '2';
    return face + "'";
  }

  function simplifyMoves(moves) {
    const out = [];
    for (const m of moves) {
      if (!m) continue;
      out.push(m);
      let changed = true;
      while (changed && out.length >= 2) {
        changed = false;
        const b = out[out.length - 1];
        const a = out[out.length - 2];
        const fa = a[0], fb = b[0];
        if (fa === fb) {
          out.pop();
          out.pop();
          const merged = makeMoveStr(fa, moveAmount(a) + moveAmount(b));
          if (merged) out.push(merged);
          changed = true;
        } else if (OPPOSITE[fa] === fb && fa > fb) {
          // Canonical order for opposite commuting faces so e.g. R L R' merges!
          out[out.length - 2] = b;
          out[out.length - 1] = a;
          // Also check if out.length >= 3 now merges out[-3] and out[-2]
          if (out.length >= 3 && out[out.length - 3][0] === out[out.length - 2][0]) {
            const top = out.pop();
            const m2 = out.pop();
            const m1 = out.pop();
            const merged = makeMoveStr(m1[0], moveAmount(m1) + moveAmount(m2));
            if (merged) out.push(merged);
            out.push(top);
          }
          changed = true;
        }
      }
    }
    return out;
  }

  // =========================================================================
  // COORDINATE ROTATION HELPER FOR ALGORITHMS
  // =========================================================================
  // Y-rotation (clockwise looking down at U): F->L, L->B, B->R, R->F, U->U, D->D
  // Wait: if we rotate a pattern by k * 90° CW around Y (so an algorithm written for F/R works on L/F, B/L, R/B):
  // Let Y_MAP[k] map face letter for k-th side (0: F, 1: R, 2: B, 3: L)
  const Y_CYCLE_CCW = ['F', 'R', 'B', 'L']; // 0: F(front), 1: R(front), 2: B(front), 3: L(front)

  function rotateY(alg, steps) {
    const s = ((steps % 4) + 4) % 4;
    const map = { U: 'U', D: 'D' };
    for (let i = 0; i < 4; i++) {
      map[Y_CYCLE_CCW[i]] = Y_CYCLE_CCW[(i + s) % 4];
    }
    const list = typeof alg === 'string' ? alg.trim().split(/\s+/).filter(Boolean) : alg;
    return list.map(m => map[m[0]] + m.slice(1));
  }

  // x2 rotation (180° around R-L axis): U<->D, F<->B, R->R, L->L
  function rotateX2(alg) {
    const map = { U: 'D', D: 'U', F: 'B', B: 'F', R: 'R', L: 'L' };
    const list = typeof alg === 'string' ? alg.trim().split(/\s+/).filter(Boolean) : alg;
    return list.map(m => map[m[0]] + m.slice(1));
  }

  // =========================================================================
  // 7-STAGE HUMAN-GUIDED CFOP / BEGINNER HYBRID SOLVER
  // (100% mathematically guaranteed for any valid 3x3 state)
  // =========================================================================

  // Helper: locate an edge (by its 2 colors [c0, c1]) in current 54-sticker state
  function findEdge(state, c0, c1) {
    for (let i = 0; i < 12; i++) {
      const [a, b] = EDGE_FACELETS[i];
      if (state[a] === c0 && state[b] === c1) return { pos: i, ori: 0 };
      if (state[a] === c1 && state[b] === c0) return { pos: i, ori: 1 };
    }
    throw new Error(`Edge (${c0},${c1}) not found`);
  }

  // Helper: locate a corner (by its 3 colors [c0, c1, c2] in canonical CW order)
  function findCorner(state, c0, c1, c2) {
    for (let i = 0; i < 8; i++) {
      const f3 = CORNER_FACELETS[i].map(idx => state[idx]);
      for (let o = 0; o < 3; o++) {
        if (f3[o] === c0 && f3[(o + 1) % 3] === c1 && f3[(o + 2) % 3] === c2) {
          return { pos: i, ori: o };
        }
      }
    }
    throw new Error(`Corner (${c0},${c1},${c2}) not found`);
  }

  // BFS solver for a single piece while preserving a list of already-solved facelet index pairs
  function bfsPiece(startState, goalCheck, preserveCheck, allowedMoves, maxDepth) {
    if (goalCheck(startState)) return [];
    const queue = [{ state: startState, path: [] }];
    // Key only tracks relevant sticker positions or full state?
    // Since maxDepth is small (<= 5) for cross edges, full state key or simple BFS with pruning is super fast!
    const visited = new Set();
    // Wait: for cross edge, we only need to track the target edge's position + preserved edges!
    // Even simpler: keep visited by full state string with maxDepth <= 6? No, 18^4 = 104k too big if unpruned.
    // Instead, key ONLY on the indices we care about! Wait: BFS is only used for White Cross edges (max depth 4!).
    // Wait: for a single White Cross edge, the ONLY state that matters is the 4 U-cross edges (8 stickers)!
    // 8 stickers -> tiny state space!
    const getKey = (s) => {
      // Track positions of all 4 white edges (all 24 edge facelets)
      let k = '';
      for (let i = 0; i < 12; i++) {
        const a = s[EDGE_FACELETS[i][0]];
        const b = s[EDGE_FACELETS[i][1]];
        k += (a === 'W' || b === 'W') ? (a + b) : '..';
      }
      return k;
    };
    visited.add(getKey(startState));

    let head = 0;
    while (head < queue.length) {
      const { state, path } = queue[head++];
      if (path.length >= maxDepth) continue;
      const lastFace = path.length > 0 ? path[path.length - 1][0] : null;
      for (const m of allowedMoves) {
        if (m[0] === lastFace) continue;
        const next = applyMove(state, m);
        const nextPath = path.concat(m);
        if (goalCheck(next) && preserveCheck(next)) {
          return nextPath;
        }
        if (nextPath.length < maxDepth) {
          const k = getKey(next);
          if (!visited.has(k)) {
            visited.add(k);
            queue.push({ state: next, path: nextPath });
          }
        }
      }
    }
    return null;
  }

  function solve(inputState) {
    const check = validateState(inputState);
    if (!check.valid) {
      return { success: false, error: check.error };
    }

    if (isSolved(inputState)) {
      return {
        success: true,
        stages: [],
        moves: [],
        totalMoves: 0
      };
    }

    let cur = inputState.slice();
    const stages = [];

    function runStage(id, title, desc, fn) {
      const rawMoves = [];
      const doAlg = (alg) => {
        const list = typeof alg === 'string' ? alg.trim().split(/\s+/).filter(Boolean) : alg;
        for (const m of list) {
          cur = applyMove(cur, m);
          rawMoves.push(m);
        }
      };
      fn(doAlg);
      const clean = simplifyMoves(rawMoves);
      if (clean.length > 0) {
        stages.push({ id, title, desc, moves: clean });
      }
    }

    // -----------------------------------------------------------------------
    // STAGE 1: 하얀 십자가 (White Cross on U: edges 0=UR, 1=UF, 2=UL, 3=UB)
    // -----------------------------------------------------------------------
    runStage(
      1,
      '1단계: 하얀 십자가 맞추기',
      '윗면(흰색)의 4개 십자가 엣지를 옆면 중앙 색상에 맞춰 정렬합니다.',
      (doAlg) => {
        const crossIndices = [0, 1, 2, 3]; // UR, UF, UL, UB
        const solvedSoFar = [];
        const isEdgeSolved = (s, eIdx) => {
          const [f0, f1] = EDGE_FACELETS[eIdx];
          const [c0, c1] = EDGE_COLORS[eIdx];
          return s[f0] === c0 && s[f1] === c1;
        };

        for (const targetEdge of crossIndices) {
          if (isEdgeSolved(cur, targetEdge)) {
            solvedSoFar.push(targetEdge);
            continue;
          }
          // Every single cross edge can ALWAYS be solved while preserving previously solved cross edges in <= 4 moves!
          // Let's allow depth up to 5 just in case.
          const found = bfsPiece(
            cur,
            (s) => isEdgeSolved(s, targetEdge),
            (s) => solvedSoFar.every(idx => isEdgeSolved(s, idx)),
            ALL_18_MOVES,
            5
          );
          if (!found) {
            throw new Error('Stage 1 Cross BFS failed for edge ' + targetEdge);
          }
          doAlg(found);
          solvedSoFar.push(targetEdge);
        }
      }
    );

    // -----------------------------------------------------------------------
    // STAGE 2: 1층 코너 맞추기 (White Corners on U: 0=URF, 1=UFL, 2=ULB, 3=UBR)
    // -----------------------------------------------------------------------
    // Canonical slot: URF (corner 0, colors W,R,G) sits above DFR (corner 4).
    // Rotating the cube by y-steps maps:
    //   y=0 -> target corner 0 (URF), bottom slot 4 (DFR)
    //   y=1 -> target corner 3 (UBR), bottom slot 7 (DRB)
    //   y=2 -> target corner 2 (ULB), bottom slot 6 (DBL)
    //   y=3 -> target corner 1 (UFL), bottom slot 5 (DLF)
    runStage(
      2,
      '2단계: 1층 코너 맞추기',
      '윗면(흰색)의 4개 코너 조각을 알맞은 자리에 넣어 1층을 완성합니다.',
      (doAlg) => {
        const cornerTargets = [
          { target: 0, bottomSlot: 4, y: 0 }, // URF
          { target: 3, bottomSlot: 7, y: 1 }, // UBR
          { target: 2, bottomSlot: 6, y: 2 }, // ULB
          { target: 1, bottomSlot: 5, y: 3 }  // UFL
        ];
        // Bottom slot cycle when doing D (CW looking at D: F->R->B->L, so DFR(4)->DRB(7)->DBL(6)->DLF(5)->DFR(4))
        const dCycle = [4, 7, 6, 5]; // index increases by +1 on D move

        const remaining = cornerTargets.slice();
        while (remaining.length > 0) {
          // Prefer an unsolved corner currently in D layer (avoids unnecessary kick-out)
          let pickIdx = remaining.findIndex(({ target }) => {
            const [c0, c1, c2] = CORNER_COLORS[target];
            const inf = findCorner(cur, c0, c1, c2);
            return !(inf.pos === target && inf.ori === 0) && inf.pos >= 4;
          });
          if (pickIdx === -1) pickIdx = 0;
          const { target, bottomSlot, y } = remaining.splice(pickIdx, 1)[0];

          const [c0, c1, c2] = CORNER_COLORS[target];
          let info = findCorner(cur, c0, c1, c2);
          if (info.pos === target && info.ori === 0) continue;

          // If corner is in U layer (0..3), kick it down to D layer using R' D' R rotated to its slot
          if (info.pos < 4) {
            const slotY = [0, 3, 2, 1][info.pos];
            doAlg(rotateY("R' D' R", slotY));
            info = findCorner(cur, c0, c1, c2);
          }

          // Now corner is in D layer (4..7). Rotate D until it sits at bottomSlot!
          const curIdx = dCycle.indexOf(info.pos);
          const wantIdx = dCycle.indexOf(bottomSlot);
          const diff = ((wantIdx - curIdx) + 4) % 4;
          if (diff === 1) doAlg('D');
          else if (diff === 2) doAlg('D2');
          else if (diff === 3) doAlg("D'");

          info = findCorner(cur, c0, c1, c2);
          if (info.ori === 0) {
            doAlg(rotateY("R' D2 R D R' D' R", y));
          } else if (info.ori === 1) {
            doAlg(rotateY("F D F'", y));
          } else {
            doAlg(rotateY("R' D' R", y));
          }
        }
      }
    );

    // -----------------------------------------------------------------------
    // STAGE 3: 2층 엣지 맞추기 (Middle Layer Edges: 8=FR, 9=FL, 10=BL, 11=BR)
    // -----------------------------------------------------------------------
    // Canonical slot FR (edge 8, colors G, R):
    //   From DF (edge 5, [D1, F7]):
    //     If F7=G, D1=R (ori 1 of (G,R) in DF? Let's check: DF=[D1, F7], so f[0]=D1, f[1]=F7!
    //       So F7=G & D1=R -> info = {pos:5, ori:1}): Insert right -> D' R' D R D F D' F'
    //   From DR (edge 4, [D5, R7]):
    //     If R7=R & D5=G (f[0]=D5=G, f[1]=R7=R -> info = {pos:4, ori:0}): Insert left -> D F D' F' D' R' D R
    runStage(
      3,
      '3단계: 2층 엣지 맞추기',
      '중간 층의 4개 엣지 조각을 제자리에 넣어 2층까지 완벽히 완성합니다.',
      (doAlg) => {
        // y=0: FR(8), y=1: BR(11), y=2: BL(10), y=3: FL(9)
        const midTargets = [
          { edge: 8,  y: 0, frontD: 5, rightD: 4 }, // FR (G,R): DF=5, DR=4
          { edge: 11, y: 1, frontD: 4, rightD: 7 }, // BR (B,R): wait! Check EDGE_COLORS[11] = ['B','R']!
          { edge: 10, y: 2, frontD: 7, rightD: 6 }, // BL (B,O)
          { edge: 9,  y: 3, frontD: 6, rightD: 5 }  // FL (G,O)
        ];
        // Wait! Let's check exact colors on F-face vs R-face when rotated by y!
        // y=0: F=Green, R=Red   -> edge FR (8) has [F, R] = [G, R]
        // y=1: F_rot=R(Red), R_rot=B(Blue) -> edge RB (11=BR) has F_rot=Red, R_rot=Blue!
        // y=2: F_rot=B(Blue), R_rot=L(Orange) -> edge BL (10) has F_rot=Blue, R_rot=Orange!
        // y=3: F_rot=L(Orange), R_rot=F(Green) -> edge LF (9=FL) has F_rot=Orange, R_rot=Green!
        const midSpecs = [
          { edge: 8,  y: 0, fCol: 'G', rCol: 'R', fSlot: 5, rSlot: 4 }, // FR
          { edge: 11, y: 1, fCol: 'R', rCol: 'B', fSlot: 4, rSlot: 7 }, // RB (BR)
          { edge: 10, y: 2, fCol: 'B', rCol: 'O', fSlot: 7, rSlot: 6 }, // BL
          { edge: 9,  y: 3, fCol: 'O', rCol: 'G', fSlot: 6, rSlot: 5 }  // LF (FL)
        ];
        // D edge cycle on D CW: DF(5) -> DR(4) -> DB(7) -> DL(6) -> DF(5)
        const dEdgeCycle = [5, 4, 7, 6];
        const midSlotToY = { 8: 0, 11: 1, 10: 2, 9: 3 };

        const isMidEdgeSolved = (s, spec) => {
          const [c0, c1] = EDGE_COLORS[spec.edge];
          const [f0, f1] = EDGE_FACELETS[spec.edge];
          return s[f0] === c0 && s[f1] === c1;
        };

        const remainingMid = midSpecs.slice();
        while (remainingMid.length > 0) {
          // Prefer an unsolved middle edge currently sitting in D layer
          let pickIdx = remainingMid.findIndex(sp => {
            if (isMidEdgeSolved(cur, sp)) return false;
            const inf = findEdge(cur, sp.fCol, sp.rCol);
            return inf.pos < 8;
          });
          if (pickIdx === -1) pickIdx = 0;
          const spec = remainingMid.splice(pickIdx, 1)[0];

          if (isMidEdgeSolved(cur, spec)) continue;

          let info = findEdge(cur, spec.fCol, spec.rCol);

          // If stuck in the middle layer (8..11), pop it out to D layer
          if (info.pos >= 8) {
            const kickY = midSlotToY[info.pos];
            doAlg(rotateY("D' R' D R D F D' F'", kickY));
            info = findEdge(cur, spec.fCol, spec.rCol);
          }

          const dStickerColor = cur[EDGE_FACELETS[info.pos][0]];
          if (dStickerColor === spec.rCol) {
            const diff = ((dEdgeCycle.indexOf(spec.fSlot) - dEdgeCycle.indexOf(info.pos)) + 4) % 4;
            if (diff === 1) doAlg('D');
            else if (diff === 2) doAlg('D2');
            else if (diff === 3) doAlg("D'");
            doAlg(rotateY("D' R' D R D F D' F'", spec.y));
          } else {
            const diff = ((dEdgeCycle.indexOf(spec.rSlot) - dEdgeCycle.indexOf(info.pos)) + 4) % 4;
            if (diff === 1) doAlg('D');
            else if (diff === 2) doAlg('D2');
            else if (diff === 3) doAlg("D'");
            doAlg(rotateY("D F D' F' D' R' D R", spec.y));
          }
        }
      }
    );

    // -----------------------------------------------------------------------
    // STAGE 4: 노란 십자가 맞추기 (Yellow Cross on D - OLL Edges)
    // -----------------------------------------------------------------------
    // D face stickers (looking from bottom at D):
    //   27(DLF) 28(DF) 29(DFR)
    //   30(DL)  31(D)  32(DR)
    //   33(DBL) 34(DB) 35(DRB)
    // Under x2 (U<->D, F<->B, R->R, L->L):
    //   Standard U-layer F R U R' U' F' (flips UF & UR, or line UL-UR -> cross)
    //   becomes B R D R' D' B'!
    // Let's verify what B R D R' D' B' flips on D:
    //   Under x2, U-cross edges (UF, UR, UB, UL) map to (DB=34, DR=32, DF=28, DL=30).
    //   On U, F R U R' U' F' turns:
    //     - Line along UL-UR -> Cross
    //     - L-shape at UL & UB -> Line (or repeat twice -> Cross)
    //     - Dot -> L-shape
    runStage(
      4,
      '4단계: 노란 십자가 맞추기',
      '아랫면(노란색)의 4개 엣지 방향을 뒤집어 노란 십자가를 완성합니다.',
      (doAlg) => {
        // Under x2, let's check D cross stickers:
        // D-edges in CW order looking down from U (actually CCW looking at D):
        // Let's just check [28(DF), 32(DR), 34(DB), 30(DL)]
        const algLine = rotateX2("F R U R' U' F'"); // Line: DL(30) & DR(32) yellow -> solves cross!
        const algL = rotateX2("F U R U' R' F'");    // L-shape: UF(->DB 34) & UR(->DR 32) yellow? Let's test dynamically or align!

        for (let guard = 0; guard < 6; guard++) {
          const df = cur[28] === 'Y';
          const dr = cur[32] === 'Y';
          const db = cur[34] === 'Y';
          const dl = cur[30] === 'Y';
          const cnt = (df ? 1 : 0) + (dr ? 1 : 0) + (db ? 1 : 0) + (dl ? 1 : 0);
          if (cnt === 4) break;

          if (cnt === 0) {
            doAlg(algLine);
          } else if (dl && dr) {
            // Horizontal line (matches x2 of UL-UR)
            doAlg(algLine);
          } else if (df && db) {
            // Vertical line -> rotate D 90° to make horizontal
            doAlg('D');
            doAlg(algLine);
          } else {
            // L-shape! Align so DL(30) & DF(28) are yellow (which is x2 of UL & UB!)
            // Wait: under x2, UL -> DL(30) and UB -> DF(28)!
            // With UL & UB yellow on U, F U R U' R' F' solves the cross in 1 shot!
            // Let's align L-shape to DL(30) & DF(28):
            if (df && dr) doAlg("D'");
            else if (dr && db) doAlg('D2');
            else if (db && dl) doAlg('D');
            doAlg(algL);
          }
        }
      }
    );

    // -----------------------------------------------------------------------
    // STAGE 5: 노란 면 완성 (2-Look OLL Corners on D)
    // -----------------------------------------------------------------------
    // Using exact x2-translated 7 OCLL algorithms (1 single algorithm solves ANY corner orientation!):
    // On U face, corners are [U0(ULB), U2(UBR), U8(URF), U6(UFL)]:
    // Under x2:
    //   U0(ULB) -> D33(DBL)
    //   U2(UBR) -> D35(DRB)
    //   U8(URF) -> D29(DFR)
    //   U6(UFL) -> D27(DLF)
    // Even simpler & 100% typo-proof:
    // We can just test the 7 OCLL algs across the 4 D-rotations (0, D, D2, D') directly on a copy of `cur`!
    // If one makes all 4 D corners yellow (cur[27]===Y && cur[29]===Y && cur[33]===Y && cur[35]===Y), apply it!
    // THAT IS ZERO-BUG BY CONSTRUCTION!!
    runStage(
      5,
      '5단계: 노란 면(OLL) 완성',
      '아랫면의 4개 코너 방향을 한 번에 정렬하여 노란색 한 면을 완벽히 맞춥니다.',
      (doAlg) => {
        const isDYellow = (s) =>
          s[27] === 'Y' && s[28] === 'Y' && s[29] === 'Y' &&
          s[30] === 'Y' && s[31] === 'Y' && s[32] === 'Y' &&
          s[33] === 'Y' && s[34] === 'Y' && s[35] === 'Y';

        if (isDYellow(cur)) return;

        const OCLL_U_ALGS = [
          "R U R' U R U2 R'",                              // Sune
          "R U2 R' U' R U' R'",                            // Anti-Sune
          "R U2 R' U' R U R' U' R U' R'",                  // H
          "R U2 R2 U' R2 U' R2 U2 R",                      // Pi
          "R2 D R' U2 R D' R' U2 R'",                      // U (Headlights)
          "L F R' F' L' F R F'",                           // T (Chameleon)
          "F' L F R' F' L' F R"                            // L (Bowtie)
        ];
        const OCLL_D_ALGS = OCLL_U_ALGS.map(a => rotateX2(a));
        const dSetups = [[], ['D'], ['D2'], ["D'"]];

        let solved = false;
        for (const setup of dSetups) {
          const s1 = applyMoves(cur, setup);
          for (const alg of OCLL_D_ALGS) {
            const s2 = applyMoves(s1, alg);
            if (isDYellow(s2)) {
              doAlg(setup);
              doAlg(alg);
              solved = true;
              break;
            }
          }
          if (solved) break;
        }
        if (!solved) throw new Error('Stage 5 OCLL failed');
      }
    );

    // -----------------------------------------------------------------------
    // STAGE 6: 3층 코너 위치 맞추기 (2-Look PLL Corners on D)
    // -----------------------------------------------------------------------
    // After OLL, all D-face stickers are Yellow.
    // The 4 D corners are either:
    //   - Already cyclically aligned (0 swaps needed -> just align D!)
    //   - Adjacent swap needed (1 pair of headlights) -> T-perm (under x2)
    //   - Diagonal swap needed (no headlights) -> Y-perm (under x2)
    // Again, testing the 4 D-rotations + T-perm / Y-perm on a copy of `cur` is 100% bug-proof!
    runStage(
      6,
      '6단계: 3층 코너 위치 맞추기',
      '아랫층의 4개 코너 조각 위치를 옆면 색상에 맞게 정렬합니다.',
      (doAlg) => {
        const cornersAligned = (s) => {
          // Check if some D rotation places all 4 D corners in their exact solved slots
          for (const d of [[], ['D'], ['D2'], ["D'"]]) {
            const t = applyMoves(s, d);
            const ok = [4, 5, 6, 7].every(cIdx => {
              const f3 = CORNER_FACELETS[cIdx];
              const col3 = CORNER_COLORS[cIdx];
              return t[f3[0]] === col3[0] && t[f3[1]] === col3[1] && t[f3[2]] === col3[2];
            });
            if (ok) return true;
          }
          return false;
        };

        if (cornersAligned(cur)) return;

        // Adjacent corner swap (T-perm) & Diagonal corner swap (Y-perm) translated via x2
        const T_PERM_D = rotateX2("R U R' U' R' F R2 U' R' U' R U R' F'");
        const Y_PERM_D = rotateX2("F R U' R' U' R U R' F' R U R' U' R' F R F'");
        const dSetups = [[], ['D'], ['D2'], ["D'"]];

        let solved = false;
        for (const alg of [T_PERM_D, Y_PERM_D]) {
          for (const setup of dSetups) {
            const test = applyMoves(applyMoves(cur, setup), alg);
            if (cornersAligned(test)) {
              doAlg(setup);
              doAlg(alg);
              solved = true;
              break;
            }
          }
          if (solved) break;
        }
        if (!solved) throw new Error('Stage 6 PLL Corners failed');
      }
    );

    // -----------------------------------------------------------------------
    // STAGE 7: 3층 엣지 완성 (2-Look PLL Edges on D + Final AUF)
    // -----------------------------------------------------------------------
    // Only 5 possible cases (Solved, Ua, Ub, H, Z) + final D alignment (AUF)!
    runStage(
      7,
      '7단계: 3층 엣지 완성 (최종 완성!)',
      '마지막 4개 엣지 조각을 제자리로 돌려 큐브를 완벽하게 완성합니다.',
      (doAlg) => {
        const dSetups = [[], ['D'], ['D2'], ["D'"]];
        const EPLL_D_ALGS = [
          [], // already solved (just needs D alignment)
          rotateX2("R U' R U R U R U' R' U' R2"),          // Ua
          rotateX2("R2 U R U R' U' R' U' R' U R'"),        // Ub
          rotateX2("R2 U2 R U2 R2 U2 R2 U2 R U2 R2"),      // H-perm (R,U only!)
          rotateX2("R' U' R2 U R U R' U' R U R U' R U' R'")// Z-perm (R,U only!)
        ];

        let solved = false;
        for (const alg of EPLL_D_ALGS) {
          for (const pre of dSetups) {
            const mid = applyMoves(applyMoves(cur, pre), alg);
            for (const post of dSetups) {
              if (isSolved(applyMoves(mid, post))) {
                doAlg(pre);
                doAlg(alg);
                doAlg(post);
                solved = true;
                break;
              }
            }
            if (solved) break;
          }
          if (solved) break;
        }
        if (!solved) throw new Error('Stage 7 EPLL failed');
      }
    );

    if (!isSolved(cur)) {
      return { success: false, error: '해법 검증 실패 (내부 오류)' };
    }

    const allMoves = stages.flatMap(st => st.moves);
    return {
      success: true,
      stages,
      moves: allMoves,
      totalMoves: allMoves.length
    };
  }

  // Generate random WCA-style scramble of length N (default 20)
  function generateScramble(length = 20) {
    const moves = [];
    let lastFace = null;
    let secondLastFace = null;
    const suffixes = ['', "'", '2'];
    while (moves.length < length) {
      const f = FACES[Math.floor(Math.random() * 6)];
      if (f === lastFace) continue;
      if (secondLastFace && f === secondLastFace && OPPOSITE[f] === lastFace) continue;
      const suf = suffixes[Math.floor(Math.random() * 3)];
      moves.push(f + suf);
      secondLastFace = lastFace;
      lastFace = f;
    }
    return moves;
  }

  // Human-friendly Korean move description
  const FACE_NAME_KO = {
    U: '윗면 (흰색)',
    D: '아랫면 (노랑)',
    F: '앞면 (초록)',
    B: '뒷면 (파랑)',
    R: '오른쪽 면 (빨강)',
    L: '왼쪽 면 (주황)'
  };

  function describeMoveKo(move) {
    const f = move[0];
    const name = FACE_NAME_KO[f] || f;
    if (move.endsWith('2')) return `${name} 180° 두 번 회전`;
    if (move.endsWith("'")) return `${name} 반시계 방향 90°`;
    return `${name} 시계 방향 90°`;
  }

  return {
    FACES,
    FACE_COLOR,
    COLOR_FACE,
    COLOR_NAME_KO,
    FACE_NAME_KO,
    ALL_18_MOVES,
    createSolvedState,
    applyMove,
    applyMoves,
    isSolved,
    invertMove,
    validateState,
    simplifyMoves,
    generateScramble,
    describeMoveKo,
    solve
  };
});
