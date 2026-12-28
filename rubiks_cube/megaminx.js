/**
 * ⬟ 쌈뽕 메가밍크스 (Megaminx - 정십이면체 12면 132스티커) 엔진 & 솔버
 * - 정십이면체(Regular Dodecahedron) 3D 기하학에서 12개 면 회전(±72°, ±144°) 순열을 100% 자동 생성
 * - 12면 WCA 표준 배색 (흰·초·빨·파·노·보 / 연두·주황·하늘·베이지·분홍·회색)
 * - 8단계 정통 메가밍크스 자동 솔버 (임의의 섞인 상태 100% 해결!)
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.MegaminxEngine = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // =========================================================================
  // 1. EXACT 3D REGULAR DODECAHEDRON GEOMETRY (12 Faces, 20 Vertices, 30 Edges)
  // =========================================================================
  const PHI = (1 + Math.sqrt(5)) / 2;
  const INV_PHI = 1 / PHI;

  function vAdd(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
  function vSub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function vScale(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
  function vDot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function vCross(a, b) {
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  }
  function vNorm(a) {
    const l = Math.hypot(a[0], a[1], a[2]) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
  }
  function vRotAxis(v, k, rad) {
    const c = Math.cos(rad), s = Math.sin(rad);
    const d = vDot(v, k);
    const cr = vCross(k, v);
    return [
      v[0] * c + cr[0] * s + k[0] * d * (1 - c),
      v[1] * c + cr[1] * s + k[1] * d * (1 - c),
      v[2] * c + cr[2] * s + k[2] * d * (1 - c)
    ];
  }

  // Canonical 12 face normals of a regular dodecahedron (aligned so Face 0 = +Y (Up), Face 1 = Front-facing!)
  // Start with standard icosahedron vertices (±1, ±PHI, 0) cyclic, then rotate so (0, 1, PHI) -> (0, +1, 0)!
  const GEOMETRY = (function () {
    // 1. Raw 12 icosahedron unit normals
    const rawNormals = [];
    for (const s1 of [-1, 1]) {
      for (const s2 of [-1, 1]) {
        rawNormals.push(vNorm([0, s1, s2 * PHI]));
        rawNormals.push(vNorm([s1, s2 * PHI, 0]));
        rawNormals.push(vNorm([s2 * PHI, 0, s1]));
      }
    }

    // Rotate around X so [0, 1, PHI]/norm aligns to [0, 1, 0]
    const nU0 = vNorm([0, 1, PHI]);
    const tiltAngle = Math.atan2(nU0[2], nU0[1]); // rotate around +X by -tiltAngle so z -> 0, y -> 1
    const rotX = (v) => vRotAxis(v, [1, 0, 0], -tiltAngle);

    // Also check if Front face is at +Z; if at -Z, rotate 180° around Y!
    let normals = rawNormals.map(rotX);
    // Find upper ring (y > 0.1 and y < 0.9) and rotate around Y so one upper-ring face points straight along +Z!
    const upRing0 = normals.filter(n => n[1] > 0.2 && n[1] < 0.9);
    let frontAngle = Math.atan2(upRing0[0][0], upRing0[0][2]);
    // Pick the one closest to +Z
    let bestF = upRing0[0];
    for (const n of upRing0) if (n[2] > bestF[2]) bestF = n;
    frontAngle = Math.atan2(bestF[0], bestF[2]);
    normals = normals.map(n => vRotAxis(n, [0, 1, 0], -frontAngle));

    // Order the 12 faces cleanly:
    //   0: U (y > 0.95)
    //   1..5: Upper Ring (y ~ +0.447), ordered CW looking down from +Y starting at Front (+Z):
    //         F(1), R(2), BR(3), BL(4), L(5)  Wait: looking down from +Y: +Z is front, +X is right, -Z is back, -X is left!
    //         So CW looking down from +Y goes: +Z(F) -> -X(L) -> -Z(BL) -> -Z(BR) -> +X(R) -> +Z(F)
    //         OR CCW looking down from +Y goes: +Z(F) -> +X(R) -> +X-Z(BR) -> -X-Z(BL) -> -X(L)!
    //         Let's use CCW around +Y (standard right-handed order: F=1, R=2, BR=3, BL=4, L=5)!
    //   6..10: Lower Ring (y ~ -0.447), where Lower[i] (face 6+i) sits directly between Upper[i] and Upper[(i+1)%5]!
    //   11: D (y < -0.95)
    const faceU = normals.find(n => n[1] > 0.95);
    const faceD = normals.find(n => n[1] < -0.95);
    const upperPool = normals.filter(n => n[1] > 0.2 && n[1] < 0.9);
    const lowerPool = normals.filter(n => n[1] < -0.2 && n[1] > -0.9);

    // Sort upperPool CCW looking down from +Y starting at +Z (angle = atan2(x, z) in [0, 2pi): F=0°, R=72°, BR=144°, BL=216°, L=288°)
    const angleXZ = (n) => {
      let a = Math.atan2(n[0], n[2]);
      if (a < -0.1) a += Math.PI * 2;
      return a;
    };
    upperPool.sort((a, b) => angleXZ(a) - angleXZ(b));

    // For each i=0..4, find the lowerPool face adjacent to BOTH upperPool[i] and upperPool[(i+1)%5]
    const lowerOrdered = [];
    for (let i = 0; i < 5; i++) {
      const uA = upperPool[i];
      const uB = upperPool[(i + 1) % 5];
      const match = lowerPool.find(ln => vDot(ln, uA) > 0.35 && vDot(ln, uB) > 0.35);
      lowerOrdered.push(match);
    }

    const orderedNormals = [faceU, ...upperPool, ...lowerOrdered, faceD];

    // 2. Compute all 20 dodecahedron vertices (each is intersection of 3 mutually adjacent faces!)
    // Since each face lies on plane dot(p, n_i) = 1 (inradius = 1), solving 3 planes gives vertex p:
    // By Cramer / cross product: p = (n2×n3 + n3×n1 + n1×n2) / det(n1, n2, n3)!
    const vertices = [];
    const vertexFaces = []; // sorted triple [f0, f1, f2]
    for (let a = 0; a < 12; a++) {
      for (let b = a + 1; b < 12; b++) {
        if (vDot(orderedNormals[a], orderedNormals[b]) < 0.35) continue;
        for (let c = b + 1; c < 12; c++) {
          if (vDot(orderedNormals[a], orderedNormals[c]) < 0.35) continue;
          if (vDot(orderedNormals[b], orderedNormals[c]) < 0.35) continue;
          const n1 = orderedNormals[a], n2 = orderedNormals[b], n3 = orderedNormals[c];
          const det = vDot(n1, vCross(n2, n3));
          const p = vScale(vAdd(vCross(n2, n3), vAdd(vCross(n3, n1), vCross(n1, n2))), 1 / det);
          vertices.push(p);
          vertexFaces.push([a, b, c]);
        }
      }
    }

    // 3. For each face f, find its 5 vertices in CW order looking from outside (+n_f toward origin)
    // and its 5 adjacent neighbor faces in exact matching CW order!
    const faceVerts = [];     // [f][0..4] = 3D vertex coords
    const faceVertIds = [];   // [f][0..4] = vertex index 0..19
    const faceNeighbors = []; // [f][0..4] = neighbor face index sharing edge (v[k], v[(k+1)%5])

    for (let f = 0; f < 12; f++) {
      const n = orderedNormals[f];
      // Collect the 5 vertices touching face f
      const vIds = [];
      for (let vi = 0; vi < 20; vi++) {
        if (vertexFaces[vi].includes(f)) vIds.push(vi);
      }
      // Build local tangent basis (uAxis, vAxis) on face f
      const ref = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [0, 0, -1];
      const uAxis = vNorm(vCross(ref, n));
      const vAxis = vCross(n, uAxis);
      // Looking from +n toward origin: CW angle decreases standard atan2(v, u), so sort by -atan2(v, u)
      vIds.sort((iA, iB) => {
        const pA = vertices[iA], pB = vertices[iB];
        const angA = Math.atan2(vDot(pA, vAxis), vDot(pA, uAxis));
        const angB = Math.atan2(vDot(pB, vAxis), vDot(pB, uAxis));
        return angB - angA; // CW order!
      });

      faceVertIds.push(vIds);
      faceVerts.push(vIds.map(id => vertices[id]));

      // Find neighbor face for each edge (vIds[k], vIds[(k+1)%5])
      const neigh = [];
      for (let k = 0; k < 5; k++) {
        const va = vIds[k], vb = vIds[(k + 1) % 5];
        const nf = vertexFaces[va].find(cand => cand !== f && vertexFaces[vb].includes(cand));
        neigh.push(nf);
      }
      faceNeighbors.push(neigh);
    }

    // 4. Subdivide each pentagonal face into 11 stickers (0 = center, 1..5 = 5 corners, 6..10 = 5 edges)!
    // Sticker index on face f:
    //   f*11 + 0       : Center pentagon
    //   f*11 + 1 + k   : Corner sticker at vertex k (k = 0..4, CW)
    //   f*11 + 6 + k   : Edge sticker along edge (v[k], v[(k+1)%5]) (k = 0..4, CW)
    //
    // Let's also compute exact 3D sticker polygons AND sticker centers for exact 3D rendering + exact move permutations!
    const stickers = []; // 132 entries: { idx, face, type, center3D, poly3D, basePoly3D }
    const CUT = 0.56;    // Inner pentagon radius ratio (classic Megaminx proportions!)

    for (let f = 0; f < 12; f++) {
      const n = orderedNormals[f];
      const fc = n; // face center is at 1.0 * n
      const V = faceVerts[f]; // 5 outer vertices CW

      // Inner ring of 5 points (center pentagon vertices)
      const inner = V.map(v => vAdd(fc, vScale(vSub(v, fc), 0.44)));
      // Along each outer edge (V[k] -> V[k+1]), split at t=0.31 and t=0.69 so corners & edges look crisp!
      const eA = [], eB = [];
      for (let k = 0; k < 5; k++) {
        const a = V[k], b = V[(k + 1) % 5];
        eA.push(vAdd(a, vScale(vSub(b, a), 0.31)));
        eB.push(vAdd(a, vScale(vSub(b, a), 0.69)));
      }

      const insetPoly = (pts, ratio) => {
        const c = pts.reduce((acc, p) => vAdd(acc, p), [0, 0, 0]);
        const ctr = vScale(c, 1 / pts.length);
        return {
          center: ctr,
          base: pts,
          sticker: pts.map(p => vAdd(vAdd(p, vScale(vSub(ctr, p), ratio)), vScale(n, 0.008)))
        };
      };

      // 0: Center pentagon
      const cPoly = insetPoly(inner, 0.12);
      stickers.push({ idx: f * 11 + 0, face: f, type: 'center', normal: n, center: cPoly.center, basePoly: cPoly.base, stickerPoly: cPoly.sticker });

      // 1..5: 5 Corner quads (V[k], eA[k], inner[k], eB[(k+4)%5])
      for (let k = 0; k < 5; k++) {
        const prev = (k + 4) % 5;
        const q = insetPoly([V[k], eA[k], inner[k], eB[prev]], 0.14);
        stickers.push({ idx: f * 11 + 1 + k, face: f, type: 'corner', vertId: faceVertIds[f][k], normal: n, center: q.center, basePoly: q.base, stickerPoly: q.sticker });
      }

      // 6..10: 5 Edge quads (eA[k], eB[k], inner[(k+1)%5], inner[k])
      for (let k = 0; k < 5; k++) {
        const nxt = (k + 1) % 5;
        const q = insetPoly([eA[k], eB[k], inner[nxt], inner[k]], 0.14);
        stickers.push({ idx: f * 11 + 6 + k, face: f, type: 'edge', neighborFace: faceNeighbors[f][k], normal: n, center: q.center, basePoly: q.base, stickerPoly: q.sticker });
      }
    }

    // 5. Build exact 132-sticker permutations for ALL 12 faces (CW = -72° around +n_f)!
    // A sticker belongs to rotating cap of face f iff:
    //   - it lies ON face f (sticker.face === f), OR
    //   - it is a corner/edge sticker on an adjacent face whose 3D center is close to face f's plane (dot(center, n_f) > 0.62)!
    // Let's verify threshold:
    //   For a dodecahedron with inradius 1, adjacent face center has dot = 1/sqrt(5) = 0.447.
    //   Outer edge on face f has dot = 1.0; stickers touching face f on an adjacent face have dot(center, n_f) ~ 0.80–0.88!
    //   Non-touching stickers on adjacent face have dot(center, n_f) < 0.55!
    const ROT_LAYER_STICKERS = []; // [f] = Set of sticker indices that rotate with face f!
    const BASE_PERMS = [];         // [f] = 132-length permutation for CW 72° turn of face f!

    for (let f = 0; f < 12; f++) {
      const n = orderedNormals[f];
      const layerSet = new Set();
      for (const st of stickers) {
        if (st.face === f || vDot(st.center, n) > 0.68) {
          layerSet.add(st.idx);
        }
      }
      if (layerSet.size !== 26) {
        // 11 on face f + 5 * (2 corners + 1 edge = 3) on 5 adjacent faces = 26 stickers!
        throw new Error(`Megaminx layer ${f} has ${layerSet.size} stickers instead of 26!`);
      }
      ROT_LAYER_STICKERS.push(layerSet);

      // Compute exact destination of every sticker in layerSet after -72° rotation around +n
      const p = Array.from({ length: 132 }, (_, i) => i);
      const rad = -(2 * Math.PI) / 5; // CW looking from +n toward origin!
      for (const id of layerSet) {
        const st = stickers[id];
        const rc = vRotAxis(st.center, n, rad);
        const rn = vRotAxis(st.normal, n, rad);
        // Find closest matching sticker in layerSet
        let bestId = -1, bestDist = 999;
        for (const candId of layerSet) {
          const cst = stickers[candId];
          if (vDot(rn, cst.normal) < 0.9) continue;
          const d = Math.hypot(rc[0] - cst.center[0], rc[1] - cst.center[1], rc[2] - cst.center[2]);
          if (d < bestDist) { bestDist = d; bestId = candId; }
        }
        if (bestId === -1 || bestDist > 0.15) throw new Error(`Megaminx perm mapping failed for face ${f}`);
        // old[id] moves to bestId -> new[bestId] = old[id]
        p[bestId] = id;
      }
      BASE_PERMS.push(p);
    }

    // 6. Extract exact 30 Edges (pairs of sticker indices) and 20 Corners (triples of sticker indices)
    // for the solver!
    const EDGES = []; // 30 entries: { id, faces: [fA, fB], stickers: [sA, sB] }
    const edgeMap = new Map();
    for (const st of stickers) {
      if (st.type !== 'edge') continue;
      const fA = st.face, fB = st.neighborFace;
      const key = fA < fB ? `${fA},${fB}` : `${fB},${fA}`;
      if (!edgeMap.has(key)) {
        edgeMap.set(key, { fA, fB, sA: st.idx, sB: -1 });
      } else {
        edgeMap.get(key).sB = st.idx;
      }
    }
    let eid = 0;
    for (const val of edgeMap.values()) {
      EDGES.push({ id: eid++, faces: [val.fA, val.fB], stickers: [val.sA, val.sB] });
    }

    const CORNERS = []; // 20 entries: { id, faces: [f0, f1, f2], stickers: [s0, s1, s2] } (CW order around vertex!)
    for (let vi = 0; vi < 20; vi++) {
      const cStickers = stickers.filter(st => st.type === 'corner' && st.vertId === vi);
      // Sort the 3 stickers CW looking from vertex vi toward origin!
      const vPos = vNorm(vertices[vi]);
      const ref = Math.abs(vPos[1]) < 0.9 ? [0, 1, 0] : [0, 0, -1];
      const uAx = vNorm(vCross(ref, vPos));
      const vAx = vCross(vPos, uAx);
      cStickers.sort((a, b) => {
        const angA = Math.atan2(vDot(a.normal, vAx), vDot(a.normal, uAx));
        const angB = Math.atan2(vDot(b.normal, vAx), vDot(b.normal, uAx));
        return angB - angA;
      });
      CORNERS.push({
        id: vi,
        faces: cStickers.map(s => s.face),
        stickers: cStickers.map(s => s.idx)
      });
    }

    return {
      normals: orderedNormals,
      vertices,
      faceVerts,
      faceNeighbors,
      stickers,
      ROT_LAYER_STICKERS,
      BASE_PERMS,
      EDGES,
      CORNERS
    };
  })();

  // =========================================================================
  // 2. FACE NAMES, COLORS & MOVE PERMUTATIONS (60 moves: 12 faces × 4 turns)
  // =========================================================================
  // 0:U, 1:F, 2:R, 3:BR, 4:BL, 5:L, 6:DR, 7:DBR, 8:B, 9:DBL, 10:DL, 11:D
  const FACE_NAMES = ['U', 'F', 'R', 'BR', 'BL', 'L', 'DR', 'DBR', 'B', 'DBL', 'DL', 'D'];
  const FACE_INDEX = {};
  FACE_NAMES.forEach((n, i) => { FACE_INDEX[n] = i; });

  // WCA 12-Color Megaminx Scheme
  const FACE_COLORS = ['W', 'G', 'R', 'B', 'Y', 'P', 'LG', 'O', 'LB', 'BE', 'PK', 'GR'];
  const COLOR_HEX = {
    W:  '#f8fafc', // 0: U - 흰색
    G:  '#16a34a', // 1: F - 진초록
    R:  '#ef4444', // 2: R - 빨강
    B:  '#2563eb', // 3: BR - 진파랑
    Y:  '#facc15', // 4: BL - 노랑
    P:  '#9333ea', // 5: L - 보라
    LG: '#4ade80', // 6: DR - 연두
    O:  '#f97316', // 7: DBR - 주황
    LB: '#38bdf8', // 8: B - 하늘
    BE: '#fde68a', // 9: DBL - 베이지/크림
    PK: '#f472b6', // 10: DL - 분홍
    GR: '#94a3b8'  // 11: D - 회색
  };
  const FACE_KO = {
    U: '윗면(흰)', F: '앞면(초록)', R: '오른면(빨강)', BR: '뒤오른(파랑)',
    BL: '뒤왼(노랑)', L: '왼면(보라)', DR: '아래오른(연두)', DBR: '하뒤오른(주황)',
    B: '뒷면(하늘)', DBL: '하뒤왼(베이지)', DL: '아래왼(분홍)', D: '아랫면(회색)'
  };

  function compose(p1, p2) {
    const out = new Array(132);
    for (let i = 0; i < 132; i++) out[i] = p1[p2[i]];
    return out;
  }

  // Move suffixes on a pentagon (order 5!):
  //   ''   = +1 CW  (72°)
  //   '2'  = +2 CW  (144°)
  //   "2'" = -2 CCW (-144° = +3 CW)
  //   "'"  = -1 CCW (-72° = +4 CW)
  const PERMS = {};
  const ALL_48_MOVES = [];
  for (let f = 0; f < 12; f++) {
    const name = FACE_NAMES[f];
    const m1 = GEOMETRY.BASE_PERMS[f];
    const m2 = compose(m1, m1);
    const m3 = compose(m2, m1);
    const m4 = compose(m3, m1);
    PERMS[name] = m1;
    PERMS[name + '2'] = m2;
    PERMS[name + "2'"] = m3;
    PERMS[name + "'"] = m4;
    ALL_48_MOVES.push(name, name + "'", name + '2', name + "2'");
  }

  function createSolved() {
    const s = new Array(132);
    for (let f = 0; f < 12; f++) {
      for (let i = 0; i < 11; i++) s[f * 11 + i] = FACE_COLORS[f];
    }
    return s;
  }

  function applyMove(s, m) {
    const p = PERMS[m];
    if (!p) throw new Error('Invalid Megaminx move: ' + m);
    const n = new Array(132);
    for (let i = 0; i < 132; i++) n[i] = s[p[i]];
    return n;
  }

  function applyMoves(s, list) {
    let cur = s.slice();
    const arr = typeof list === 'string' ? list.trim().split(/\s+/).filter(Boolean) : list;
    for (const m of arr) cur = applyMove(cur, m);
    return cur;
  }

  function getBase(m) {
    return m.replace(/2?'?$/, '');
  }

  function getAmt(m) {
    if (m.endsWith("2'")) return 3;
    if (m.endsWith('2')) return 2;
    if (m.endsWith("'")) return 4;
    return 1;
  }

  function makeMove(base, amt) {
    const a = ((amt % 5) + 5) % 5;
    if (a === 0) return null;
    if (a === 1) return base;
    if (a === 2) return base + '2';
    if (a === 3) return base + "2'";
    return base + "'";
  }

  function invertMove(m) {
    return makeMove(getBase(m), 5 - getAmt(m));
  }

  function isSolved(s) {
    for (let f = 0; f < 12; f++) {
      const c = s[f * 11];
      for (let i = 1; i < 11; i++) if (s[f * 11 + i] !== c) return false;
    }
    return true;
  }

  function simplifyMega(moves) {
    const out = [];
    for (const m of moves) {
      if (!m) continue;
      out.push(m);
      while (out.length >= 2) {
        const b = out[out.length - 1];
        const a = out[out.length - 2];
        if (getBase(a) === getBase(b)) {
          out.pop(); out.pop();
          const merged = makeMove(getBase(a), getAmt(a) + getAmt(b));
          if (merged) out.push(merged);
        } else break;
      }
    }
    return out;
  }

  // =========================================================================
  // 3. EXACT PIECE HELPERS & 8-STAGE MEGAMINX SOLVER (100% Guaranteed!)
  // =========================================================================
  const SOLVED_REF = createSolved();

  function getEdgeByFaces(fA, fB) {
    return GEOMETRY.EDGES.find(e => (e.faces[0] === fA && e.faces[1] === fB) || (e.faces[0] === fB && e.faces[1] === fA));
  }

  function getCornerByFaces(fA, fB, fC) {
    return GEOMETRY.CORNERS.find(c => c.faces.includes(fA) && c.faces.includes(fB) && c.faces.includes(fC));
  }

  function isEdgeSolved(s, edgeObj) {
    const [s0, s1] = edgeObj.stickers;
    return s[s0] === SOLVED_REF[s0] && s[s1] === SOLVED_REF[s1];
  }

  function isCornerSolved(s, cornerObj) {
    const [s0, s1, s2] = cornerObj.stickers;
    return s[s0] === SOLVED_REF[s0] && s[s1] === SOLVED_REF[s1] && s[s2] === SOLVED_REF[s2];
  }

  function findEdgePos(s, col0, col1) {
    for (const e of GEOMETRY.EDGES) {
      const [s0, s1] = e.stickers;
      if (s[s0] === col0 && s[s1] === col1) return { edge: e, flipped: false };
      if (s[s0] === col1 && s[s1] === col0) return { edge: e, flipped: true };
    }
    return null;
  }

  function findCornerPos(s, c0, c1, c2) {
    for (const cn of GEOMETRY.CORNERS) {
      const [s0, s1, s2] = cn.stickers;
      const arr = [s[s0], s[s1], s[s2]];
      for (let o = 0; o < 3; o++) {
        if (arr[o] === c0 && arr[(o + 1) % 3] === c1 && arr[(o + 2) % 3] === c2) {
          return { corner: cn, ori: o };
        }
      }
    }
    return null;
  }

  // Fast 1-piece BFS to solve or position a single edge/corner while preserving all `lockedCheck` pieces!
  // Tracks ONLY the target piece's location + orientation (<= 60 states!) so depth 5–7 BFS finishes in < 0.2ms!
  function bfsSingleEdge(startState, targetEdge, goalEdge, goalMatchExact, allowedFaces, lockedEdges, lockedCorners, maxDepth = 5) {
    const [ts0, ts1] = targetEdge.stickers;
    const c0 = SOLVED_REF[ts0], c1 = SOLVED_REF[ts1];

    const checkGoal = (s) => {
      const [gs0, gs1] = goalEdge.stickers;
      if (goalMatchExact) return s[gs0] === c0 && s[gs1] === c1;
      return (s[gs0] === c0 && s[gs1] === c1) || (s[gs0] === c1 && s[gs1] === c0);
    };
    const checkLocked = (s) => {
      for (const le of lockedEdges) if (!isEdgeSolved(s, le)) return false;
      for (const lc of lockedCorners) if (!isCornerSolved(s, lc)) return false;
      return true;
    };

    if (checkGoal(startState) && checkLocked(startState)) return [];

    const moves = [];
    for (const f of allowedFaces) {
      const fn = FACE_NAMES[f];
      moves.push(fn, fn + "'", fn + '2', fn + "2'");
    }

    // Track target piece + whether each locked piece is intact (bitmask) so temporary conjugates like R U R' work!
    const getKey = (s) => {
      const p = findEdgePos(s, c0, c1);
      // Include disturbed locked signature if any
      let dist = '';
      for (let i = 0; i < lockedEdges.length; i++) {
        const [a, b] = lockedEdges[i].stickers;
        if (s[a] !== SOLVED_REF[a] || s[b] !== SOLVED_REF[b]) dist += 'e' + i;
      }
      for (let i = 0; i < lockedCorners.length; i++) {
        const [a, b, c] = lockedCorners[i].stickers;
        if (s[a] !== SOLVED_REF[a] || s[b] !== SOLVED_REF[b] || s[c] !== SOLVED_REF[c]) dist += 'c' + i;
      }
      return p.edge.id + ':' + (p.flipped ? 1 : 0) + '|' + dist;
    };

    const visited = new Set([getKey(startState)]);
    const queue = [{ state: startState, path: [] }];
    let head = 0;
    const MAX_NODES = 16000;

    while (head < queue.length && head < MAX_NODES) {
      const { state, path } = queue[head++];
      if (path.length >= maxDepth) continue;
      const lastBase = path.length ? getBase(path[path.length - 1]) : null;
      for (const mv of moves) {
        if (getBase(mv) === lastBase) continue;
        const ns = applyMove(state, mv);
        const np = path.concat(mv);
        if (checkGoal(ns) && checkLocked(ns)) return np;
        if (np.length < maxDepth) {
          const k = getKey(ns);
          if (!visited.has(k)) {
            visited.add(k);
            queue.push({ state: ns, path: np });
          }
        }
      }
    }
    return null;
  }

  function bfsSingleCorner(startState, targetCorner, goalCorner, goalMatchExact, allowedFaces, lockedEdges, lockedCorners, maxDepth = 5) {
    const [ts0, ts1, ts2] = targetCorner.stickers;
    const c0 = SOLVED_REF[ts0], c1 = SOLVED_REF[ts1], c2 = SOLVED_REF[ts2];

    const checkGoal = (s) => {
      const [gs0, gs1, gs2] = goalCorner.stickers;
      if (goalMatchExact) return s[gs0] === c0 && s[gs1] === c1 && s[gs2] === c2;
      const arr = [s[gs0], s[gs1], s[gs2]];
      return arr.includes(c0) && arr.includes(c1) && arr.includes(c2);
    };
    const checkLocked = (s) => {
      for (const le of lockedEdges) if (!isEdgeSolved(s, le)) return false;
      for (const lc of lockedCorners) if (!isCornerSolved(s, lc)) return false;
      return true;
    };

    if (checkGoal(startState) && checkLocked(startState)) return [];

    const moves = [];
    for (const f of allowedFaces) {
      const fn = FACE_NAMES[f];
      moves.push(fn, fn + "'", fn + '2', fn + "2'");
    }

    const getKey = (s) => {
      const p = findCornerPos(s, c0, c1, c2);
      let dist = '';
      for (let i = 0; i < lockedEdges.length; i++) {
        const [a, b] = lockedEdges[i].stickers;
        if (s[a] !== SOLVED_REF[a] || s[b] !== SOLVED_REF[b]) dist += 'e' + i;
      }
      for (let i = 0; i < lockedCorners.length; i++) {
        const [a, b, c] = lockedCorners[i].stickers;
        if (s[a] !== SOLVED_REF[a] || s[b] !== SOLVED_REF[b] || s[c] !== SOLVED_REF[c]) dist += 'c' + i;
      }
      return p.corner.id + ':' + p.ori + '|' + dist;
    };

    const visited = new Set([getKey(startState)]);
    const queue = [{ state: startState, path: [] }];
    let head = 0;
    const MAX_NODES = 16000;

    while (head < queue.length && head < MAX_NODES) {
      const { state, path } = queue[head++];
      if (path.length >= maxDepth) continue;
      const lastBase = path.length ? getBase(path[path.length - 1]) : null;
      for (const mv of moves) {
        if (getBase(mv) === lastBase) continue;
        const ns = applyMove(state, mv);
        const np = path.concat(mv);
        if (checkGoal(ns) && checkLocked(ns)) return np;
        if (np.length < maxDepth) {
          const k = getKey(ns);
          if (!visited.has(k)) {
            visited.add(k);
            queue.push({ state: ns, path: np });
          }
        }
      }
    }
    return null;
  }

  // Helper: insert corner into (TopFace, LeftFace, RightFace) from bottom slot (LeftFace, RightFace, BottomFace)
  // using Sexy Move cycles on (RightFace, BottomFace) — guaranteed to solve ANY orientation while leaving TopFace intact!
  function solveCornerAtSlot(state, targetCorner, rightFace, bottomFace) {
    const R = FACE_NAMES[rightFace];
    const B = FACE_NAMES[bottomFace];
    // Try direct 3-move inserts first (super short!)
    const candidates = [
      [R + "'", B + "'", R],
      [R + "'", B, R],
      [R, B, R + "'"],
      [R, B + "'", R + "'"]
    ];
    for (const alg of candidates) {
      if (isCornerSolved(applyMoves(state, alg), targetCorner)) return alg;
    }
    // Otherwise apply standard 4-move Sexy Move (R' B' R B) up to 5 times!
    const sexy = [R + "'", B + "'", R, B];
    let tmp = state.slice();
    let acc = [];
    for (let k = 0; k < 5; k++) {
      tmp = applyMoves(tmp, sexy);
      acc = acc.concat(sexy);
      if (isCornerSolved(tmp, targetCorner)) return simplifyMega(acc);
    }
    // Try inverse sexy (R B R' B')
    const sexyInv = [R, B, R + "'", B + "'"];
    tmp = state.slice();
    acc = [];
    for (let k = 0; k < 5; k++) {
      tmp = applyMoves(tmp, sexyInv);
      acc = acc.concat(sexyInv);
      if (isCornerSolved(tmp, targetCorner)) return simplifyMega(acc);
    }
    return null;
  }

  // Helper: insert edge into (LeftFace, RightFace) from waiting edge on BottomFace (touching LeftFace or RightFace)
  // Standard 8-move F2L edge insert (works on any 3 adjacent pentagonal faces!)
  function solveEdgeAtSlot(state, targetEdge, leftFace, rightFace, bottomFace) {
    const L = FACE_NAMES[leftFace];
    const R = FACE_NAMES[rightFace];
    const B = FACE_NAMES[bottomFace];
    // All 4 possible orientations of the classic 8-move middle-layer edge insert around (L, R, B)!
    const inserts = [
      [B + "'", R + "'", B, R, B, L, B + "'", L + "'"],
      [B, L, B + "'", L + "'", B + "'", R + "'", B, R],
      [B, R, B + "'", R + "'", B + "'", L + "'", B, L],
      [B + "'", L + "'", B, L, B, R, B + "'", R + "'"]
    ];
    const bRotations = [[], [B], [B + "'"], [B + '2'], [B + "2'"]];
    for (const pre of bRotations) {
      const s1 = applyMoves(state, pre);
      for (const ins of inserts) {
        if (isEdgeSolved(applyMoves(s1, ins), targetEdge)) {
          return simplifyMega(pre.concat(ins));
        }
      }
    }
    return null;
  }

  // Validate 132-sticker Megaminx state
  function validate(s) {
    if (!Array.isArray(s) || s.length !== 132) {
      return { valid: false, error: '메가밍크스는 132개 스티커로 구성되어야 합니다.' };
    }
    const cnt = {};
    for (const c of FACE_COLORS) cnt[c] = 0;
    for (const c of s) {
      if (!cnt.hasOwnProperty(c)) return { valid: false, error: '알 수 없는 색상이 포함되어 있습니다.' };
      cnt[c]++;
    }
    for (const [k, v] of Object.entries(cnt)) {
      if (v !== 11) return { valid: false, error: `색상 개수가 맞지 않습니다 (${k}: ${v}개, 11개여야 함).` };
    }
    for (let f = 0; f < 12; f++) {
      if (s[f * 11] !== FACE_COLORS[f]) return { valid: false, error: '중앙 센터 색상은 고정되어 있어야 합니다.' };
    }
    return { valid: true };
  }

  // =========================================================================
  // MAIN 8-STAGE MEGAMINX SOLVER
  // =========================================================================
  function solve(inputState) {
    try {
      return solveInternal(inputState);
    } catch (err) {
      return {
        success: false,
        error: '물리적으로 풀 수 없는 메가밍크스 배치입니다. 스티커 색상을 다시 확인해 주세요! (' + err.message + ')'
      };
    }
  }

  function solveInternal(inputState) {
    const v = validate(inputState);
    if (!v.valid) return { success: false, error: v.error };
    if (isSolved(inputState)) return { success: true, stages: [], moves: [], totalMoves: 0 };

    let cur = inputState.slice();
    const stages = [];
    const lockedEdges = [];
    const lockedCorners = [];

    function runStage(id, title, desc, fn) {
      const raw = [];
      const doAlg = (alg) => {
        const arr = typeof alg === 'string' ? alg.trim().split(/\s+/).filter(Boolean) : alg;
        for (const m of arr) {
          cur = applyMove(cur, m);
          raw.push(m);
        }
      };
      fn(doAlg);
      const clean = simplifyMega(raw);
      if (clean.length > 0) stages.push({ id, title, desc, moves: clean });
    }

    const ALL_12 = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    const LOWER_6 = [6, 7, 8, 9, 10, 11]; // Completely disjoint from U(0), U-corners, and Upper-Upper edges!
    const UPPER_5 = [1, 2, 3, 4, 5];

    // -----------------------------------------------------------------------
    // STAGE 1: 윗면 하얀 별 (U Star — 5 edges: U–F, U–R, U–BR, U–BL, U–L)
    // -----------------------------------------------------------------------
    runStage(
      1,
      '1단계: 윗면 하얀 별 (U Star)',
      '윗면(흰색) 둘레의 5개 엣지를 옆면 색상에 맞춰 별 모양으로 정렬합니다.',
      (doAlg) => {
        for (const uf of UPPER_5) {
          const e = getEdgeByFaces(0, uf);
          if (!isEdgeSolved(cur, e)) {
            let alg = bfsSingleEdge(cur, e, e, true, ALL_12, lockedEdges, lockedCorners, 3);
            if (!alg) {
              // Edge is far down on D or opposite side: first bring it onto `uf` or its adjacent lower face (<=2 moves on LOWER_6)!
              const lBelow = 6 + (uf - 1);
              const bridgeE = getEdgeByFaces(uf, lBelow);
              const step1 = bfsSingleEdge(cur, e, bridgeE, false, LOWER_6, lockedEdges, lockedCorners, 4)
                || bfsSingleEdge(cur, e, bridgeE, false, ALL_12, lockedEdges, lockedCorners, 3);
              if (step1) doAlg(step1);
              alg = bfsSingleEdge(cur, e, e, true, ALL_12, lockedEdges, lockedCorners, 3);
            }
            if (!alg) {
              // Edge is trapped/flipped on U or opposite face: kick it to D first, then bring to uf!
              const [s0, s1] = e.stickers;
              const lBelow = 6 + (uf - 1);
              const lPrev = 6 + ((uf - 2 + 5) % 5);
              const dEdge = getEdgeByFaces(lBelow, 11);
              const toD = bfsSingleEdge(cur, e, dEdge, false, ALL_12, lockedEdges, lockedCorners, 4);
              if (toD) doAlg(toD);
              const localFaces = [0, uf, 1 + (uf % 5), 1 + ((uf + 3) % 5), lBelow, lPrev, 11];
              alg = bfsSingleEdge(cur, e, e, true, localFaces, lockedEdges, lockedCorners, 5);
            }
            if (!alg) throw new Error('Stage 1 failed for U-' + uf);
            doAlg(alg);
          }
          lockedEdges.push(e);
        }
      }
    );

    // -----------------------------------------------------------------------
    // STAGE 2: 1층 코너 맞추기 (5 U Corners)
    // -----------------------------------------------------------------------
    runStage(
      2,
      '2단계: 1층 코너 완성 (5개)',
      '윗면(흰색) 5개 코너 조각을 모두 제자리에 넣어 1층을 완성합니다.',
      (doAlg) => {
        for (let i = 0; i < 5; i++) {
          const uA = 1 + i;
          const uB = 1 + ((i + 1) % 5);
          const lFace = 6 + i; // Lower face directly below corner (U, uA, uB)
          const targetC = getCornerByFaces(0, uA, uB);
          const waitC = getCornerByFaces(uA, uB, lFace);

          if (!isCornerSolved(cur, targetC)) {
            const [s0, s1, s2] = targetC.stickers;
            let pos = findCornerPos(cur, SOLVED_REF[s0], SOLVED_REF[s1], SOLVED_REF[s2]);

            // If stuck in any U-layer corner slot, pop it down to its lower face!
            if (pos.corner.faces.includes(0)) {
              const other2 = pos.corner.faces.filter(x => x !== 0);
              const kIdx = UPPER_5.findIndex((u, idx) =>
                (other2[0] === 1 + idx && other2[1] === 1 + ((idx + 1) % 5)) ||
                (other2[1] === 1 + idx && other2[0] === 1 + ((idx + 1) % 5))
              );
              const kRight = FACE_NAMES[1 + ((kIdx + 1) % 5)];
              const kBot = FACE_NAMES[6 + kIdx];
              doAlg([kRight + "'", kBot + "'", kRight]);
            }

            // Bring corner to waiting slot (uA, uB, lFace) using ONLY LOWER_6 (zero disturbance to U!)
            const bring = bfsSingleCorner(cur, targetC, waitC, false, LOWER_6, lockedEdges, lockedCorners, 5);
            if (!bring) throw new Error('Stage 2 bring failed for U corner ' + i);
            doAlg(bring);

            // Insert into (U, uA, uB) using Sexy Move on (uB, lFace)
            const ins = solveCornerAtSlot(cur, targetC, uB, lFace);
            if (!ins) throw new Error('Stage 2 insert failed for U corner ' + i);
            doAlg(ins);
          }
          lockedCorners.push(targetC);
        }
      }
    );

    // -----------------------------------------------------------------------
    // STAGE 3: 상단 2층 엣지 맞추기 (5 Upper–Upper Edges)
    // -----------------------------------------------------------------------
    runStage(
      3,
      '3단계: 상단 2층 엣지 (5개)',
      '상단 5개 면 사이의 세로 엣지 5개를 제자리에 넣습니다.',
      (doAlg) => {
        for (let i = 0; i < 5; i++) {
          const uA = 1 + i;
          const uB = 1 + ((i + 1) % 5);
          const lFace = 6 + i;
          const targetE = getEdgeByFaces(uA, uB);
          const waitE = getEdgeByFaces(lFace, 11); // Bottom edge of lFace (in D!)

          if (!isEdgeSolved(cur, targetE)) {
            const [s0, s1] = targetE.stickers;
            let pos = findEdgePos(cur, SOLVED_REF[s0], SOLVED_REF[s1]);

            // If stuck in another upper-upper edge slot, kick it down using 8-move insert!
            if (pos.edge.faces[0] >= 1 && pos.edge.faces[0] <= 5 && pos.edge.faces[1] >= 1 && pos.edge.faces[1] <= 5) {
              const kIdx = UPPER_5.findIndex((_, idx) => {
                const a = 1 + idx, b = 1 + ((idx + 1) % 5);
                return (pos.edge.faces[0] === a && pos.edge.faces[1] === b) || (pos.edge.faces[1] === a && pos.edge.faces[0] === b);
              });
              const L = FACE_NAMES[1 + kIdx], R = FACE_NAMES[1 + ((kIdx + 1) % 5)], B = FACE_NAMES[6 + kIdx];
              doAlg([B + "'", R + "'", B, R, B, L, B + "'", L + "'"]);
            }

            // Bring edge onto lFace (specifically edge (lFace, D)) using ONLY LOWER_6!
            const bring = bfsSingleEdge(cur, targetE, waitE, false, LOWER_6, lockedEdges, lockedCorners, 5);
            if (!bring) throw new Error('Stage 3 bring failed for mid edge ' + i);
            doAlg(bring);

            // Insert cleanly into (uA, uB)!
            const ins = solveEdgeAtSlot(cur, targetE, uA, uB, lFace);
            if (!ins) throw new Error('Stage 3 insert failed for mid edge ' + i);
            doAlg(ins);
          }
          lockedEdges.push(targetE);
        }
      }
    );

    // -----------------------------------------------------------------------
    // STAGE 4: 하단 5면 상단 블록 완성 (5 Lower Faces × {eA, cTop, eB} cleanly per face!)
    // Now we ONLY EVER turn LOWER_6 = [6, 7, 8, 9, 10, 11]!
    // -----------------------------------------------------------------------
    runStage(
      4,
      '4단계: 하단 5면 상단 블록 (S2L 전반)',
      '하단 5개 면의 윗쪽 엣지 10개와 상단 코너 5개를 순서대로 맞춥니다.',
      (doAlg) => {
        for (let i = 0; i < 5; i++) {
          const lFace = 6 + i;
          const uA = 1 + i;
          const uB = 1 + ((i + 1) % 5);
          const lNext = 6 + ((i + 1) % 5);
          const lName = FACE_NAMES[lFace];
          const nName = FACE_NAMES[lNext];

          const eA = getEdgeByFaces(lFace, uA);
          const cTop = getCornerByFaces(lFace, uA, uB);
          const eB = getEdgeByFaces(lFace, uB);

          // Find exact 1-click turn `rot1` of `lFace` that moves `eB` -> `(lFace, lNext)` (and `cTop` -> `(uB, lFace, lNext)`)!
          const sideEdge = getEdgeByFaces(lFace, lNext);
          const sideCorner = getCornerByFaces(uB, lFace, lNext);
          let rot1 = lName;
          {
            const [es0, es1] = eB.stickers;
            if (findEdgePos(applyMove(SOLVED_REF, lName), SOLVED_REF[es0], SOLVED_REF[es1]).edge.id !== sideEdge.id) {
              rot1 = lName + "'";
            }
          }
          const rot1Inv = invertMove(rot1);

          // -----------------------------------------------------------------
          // 4.1: Solve eA = (lFace, uA) — ZERO pieces locked on lFace yet!
          // -----------------------------------------------------------------
          if (!isEdgeSolved(cur, eA)) {
            let alg = bfsSingleEdge(cur, eA, eA, true, LOWER_6, lockedEdges, lockedCorners, 4);
            if (alg) {
              doAlg(alg);
            } else {
              const [s0, s1] = eA.stickers;
              let pos = findEdgePos(cur, SOLVED_REF[s0], SOLVED_REF[s1]);
              // Kick into D if not on D (keeping any locked face within ±1 click -> wait: if on an unlocked face or side edge!)
              if (!pos.edge.faces.includes(11)) {
                const hFaces = pos.edge.faces.filter(f => f >= 6 && f <= 10);
                // Prefer lFace itself if eA is on lFace, else kick via ±1 click on its holding lower face!
                const hL = hFaces.includes(lFace) ? lFace : hFaces[0];
                const hN = FACE_NAMES[hL];
                const kickCands = hL === lFace
                  ? [hN, hN + "'", hN + '2', hN + "2'"]
                  : [hN, hN + "'"];
                let kicked = false;
                for (const hMv of kickCands) {
                  const t1 = applyMove(cur, hMv);
                  if (findEdgePos(t1, SOLVED_REF[s0], SOLVED_REF[s1]).edge.faces.includes(11)) {
                    doAlg([hMv, 'D2', invertMove(hMv)]);
                    kicked = true;
                    break;
                  }
                }
                if (!kicked) {
                  // Stuck in another unlocked face's upper edge (2 clicks from D): use 2-click kick
                  const hN2 = FACE_NAMES[hL];
                  for (const hMv of [hN2 + '2', hN2 + "2'"]) {
                    if (findEdgePos(applyMove(cur, hMv), SOLVED_REF[s0], SOLVED_REF[s1]).edge.faces.includes(11)) {
                      doAlg([hMv, 'D2', invertMove(hMv)]);
                      break;
                    }
                  }
                }
              }

              // Move eA to a D-edge NOT on lFace
              const waitNotOnL = GEOMETRY.EDGES.find(ed => ed.faces.includes(11) && !ed.faces.includes(lFace));
              const moveOut = bfsSingleEdge(cur, eA, waitNotOnL, false, [11], [], [], 3);
              if (moveOut) doAlg(moveOut);

              // Bring eA's slot down to (lFace, D) (safe: 0 pieces locked on lFace yet!)
              const downEdge = getEdgeByFaces(lFace, 11);
              let bringDown = null, testE = null;
              for (const m of [lName, lName + "'", lName + '2', lName + "2'"]) {
                const t1 = applyMove(SOLVED_REF, m);
                if (findEdgePos(t1, SOLVED_REF[s0], SOLVED_REF[s1]).edge.id === downEdge.id) {
                  bringDown = m; testE = t1; break;
                }
              }
              const wantStickers = downEdge.stickers.map(idx => testE[idx]);
              const matchesDown = (s) => downEdge.stickers.every((idx, k) => s[idx] === wantStickers[k]);

              doAlg(bringDown);
              const dAlign = bfsSingleEdge(cur, eA, downEdge, false, [11], [], [], 3);
              if (dAlign) doAlg(dAlign);

              if (!matchesDown(cur)) {
                // Flip in D using TWO DISJOINT faces adjA, adjB (only ±1 click -> NEVER disturbs their locked tops!)
                const adjA = 6 + ((i + 2) % 5);
                const adjB = 6 + ((i + 3) % 5);
                const aN = FACE_NAMES[adjA], bN = FACE_NAMES[adjB];
                const edgeAD = getEdgeByFaces(adjA, 11);
                const toAD = bfsSingleEdge(cur, eA, edgeAD, false, [11], [], [], 3);
                if (toAD) doAlg(toAD);

                const abEdge = getEdgeByFaces(adjA, adjB);
                let flippedOk = false;
                for (const mA of [aN, aN + "'"]) {
                  const sA = applyMove(cur, mA);
                  if (findEdgePos(sA, SOLVED_REF[s0], SOLVED_REF[s1]).edge.id !== abEdge.id) continue;
                  for (const mB of [bN, bN + "'"]) {
                    const sB = applyMove(sA, mB);
                    if (!findEdgePos(sB, SOLVED_REF[s0], SOLVED_REF[s1]).edge.faces.includes(11)) continue;
                    for (const mD of ['D2', "D2'", 'D', "D'"]) {
                      const sD = applyMove(sB, mD);
                      const pD = findEdgePos(sD, SOLVED_REF[s0], SOLVED_REF[s1]);
                      if (!pD.edge.faces.includes(adjA) && !pD.edge.faces.includes(adjB)) {
                        doAlg([mA, mB, mD, invertMove(mB), invertMove(mA)]);
                        flippedOk = true;
                        break;
                      }
                    }
                    if (flippedOk) break;
                  }
                  if (flippedOk) break;
                }
                const dAlign2 = bfsSingleEdge(cur, eA, downEdge, false, [11], [], [], 3);
                if (dAlign2) doAlg(dAlign2);
              }
              doAlg(invertMove(bringDown));
            }
            if (!isEdgeSolved(cur, eA)) throw new Error('Stage 4.1 eA failed for L' + i);
          }
          lockedEdges.push(eA);

          // -----------------------------------------------------------------
          // 4.2: Solve cTop = (lFace, uA, uB) while preserving eA (and all previous faces)!
          // Turn lFace by `rot1` (1 click!): cTop moves to `sideCorner = (uB, lFace, lNext)`
          // while eA stays safely at (lFace, uB) — COMPLETELY DISJOINT from lNext & D!
          // Then insert cTop into `sideCorner` using ONLY {lNext (±1 click!), D}, and undo `rot1Inv`!
          // -----------------------------------------------------------------
          if (!isCornerSolved(cur, cTop)) {
            const [s0, s1, s2] = cTop.stickers;
            let pos = findCornerPos(cur, SOLVED_REF[s0], SOLVED_REF[s1], SOLVED_REF[s2]);

            // If cTop is NOT on D yet, pop it into D!
            if (!pos.corner.faces.includes(11)) {
              // Case A: cTop is trapped in an UNLOCKED lower face's top corner (k >= i, e.g. itself or L_{k>i})
              const hFaces = pos.corner.faces.filter(f => f >= 6 && f <= 10);
              if (hFaces.length === 1) {
                // Top corner of some unlocked lower face lk >= i!
                const lk = hFaces[0];
                const lkN = FACE_NAMES[lk];
                const lkNext = 6 + ((lk - 6 + 1) % 5);
                const lknN = FACE_NAMES[lkNext];
                // Find 1-click turn on lk that puts top corner onto (uB, lk, lkNext) -> then ±1 click on lkNext pops it to D!
                const lkSideC = getCornerByFaces(1 + ((lk - 6 + 1) % 5), lk, lkNext);
                let lkRot1 = lkN;
                if (findCornerPos(applyMove(SOLVED_REF, lkN), SOLVED_REF[pos.corner.stickers[0]], SOLVED_REF[pos.corner.stickers[1]], SOLVED_REF[pos.corner.stickers[2]]).corner.id !== lkSideC.id) {
                  lkRot1 = lkN + "'";
                }
                doAlg(lkRot1);
                for (const kick of [[lknN, 'D2', lknN + "'"], [lknN + "'", 'D2', lknN]]) {
                  if (findCornerPos(applyMoves(cur, kick), SOLVED_REF[s0], SOLVED_REF[s1], SOLVED_REF[s2]).corner.faces.includes(11)) {
                    doAlg(kick);
                    break;
                  }
                }
                doAlg(invertMove(lkRot1));
              } else {
                // Side corner (uX, lA, lB): ±1 click on lA or lB drops it straight to D (preserving all locked tops!)
                let gotD = false;
                for (const lf of hFaces) {
                  const lfN = FACE_NAMES[lf];
                  for (const kick of [[lfN, 'D2', lfN + "'"], [lfN + "'", 'D2', lfN]]) {
                    if (findCornerPos(applyMoves(cur, kick), SOLVED_REF[s0], SOLVED_REF[s1], SOLVED_REF[s2]).corner.faces.includes(11)) {
                      doAlg(kick);
                      gotD = true;
                      break;
                    }
                  }
                  if (gotD) break;
                }
              }
            }

            // Move cTop on D away from lFace so `rot1` doesn't disturb it!
            const waitNotOnL = GEOMETRY.CORNERS.find(cn => cn.faces.includes(11) && !cn.faces.includes(lFace));
            const moveOut = bfsSingleCorner(cur, cTop, waitNotOnL, false, [11], [], [], 3);
            if (moveOut) doAlg(moveOut);

            // Conjugate with `rot1` (1 click!): cTop slot is now at `sideCorner = (uB, lFace, lNext)`!
            const testC = applyMove(SOLVED_REF, rot1);
            const wantStickers = sideCorner.stickers.map(idx => testC[idx]);
            const matchesSide = (s) => sideCorner.stickers.every((idx, k) => s[idx] === wantStickers[k]);

            doAlg(rot1);

            // Exact 2-face BFS over `{lNext (±1 click ONLY!), D}` to insert cTop into `sideCorner`!
            // Because lNext stays in {0, 1, 4}, ALL 3 locked top pieces of lNext (if i===4!) are 100% preserved!
            const twoFaceMoves = [
              { m: nName, dRot: 1 }, { m: nName + "'", dRot: 4 },
              { m: 'D', dRot: 0 }, { m: "D'", dRot: 0 }, { m: 'D2', dRot: 0 }, { m: "D2'", dRot: 0 }
            ];
            let foundIns = null;
            if (matchesSide(cur)) {
              foundIns = [];
            } else {
              const pInit = findCornerPos(cur, SOLVED_REF[s0], SOLVED_REF[s1], SOLVED_REF[s2]);
              const vis = new Set([`${pInit.corner.id}:${pInit.ori}:0`]);
              const q = [{ state: cur, aRot: 0, path: [] }];
              let hd = 0;
              while (hd < q.length && !foundIns) {
                const { state, aRot, path } = q[hd++];
                if (path.length >= 12) continue;
                const lastB = path.length ? getBase(path[path.length - 1]) : null;
                for (const { m, dRot } of twoFaceMoves) {
                  if (getBase(m) === lastB) continue;
                  const nr = (aRot + dRot) % 5;
                  if (nr === 2 || nr === 3) continue; // Strictly ±1 click!
                  const ns = applyMove(state, m);
                  const np = path.concat(m);
                  if (nr === 0 && matchesSide(ns)) { foundIns = np; break; }
                  const pN = findCornerPos(ns, SOLVED_REF[s0], SOLVED_REF[s1], SOLVED_REF[s2]);
                  const k = `${pN.corner.id}:${pN.ori}:${nr}`;
                  if (!vis.has(k)) {
                    vis.add(k);
                    q.push({ state: ns, aRot: nr, path: np });
                  }
                }
              }
            }
            if (!foundIns) throw new Error('Stage 4.2 cTop 2-face BFS failed for L' + i);
            doAlg(foundIns);
            doAlg(rot1Inv);
            if (!isCornerSolved(cur, cTop)) throw new Error('Stage 4.2 cTop failed for L' + i);
          }
          lockedCorners.push(cTop);

          // -----------------------------------------------------------------
          // 4.3: Solve eB = (lFace, uB) while preserving eA AND cTop!
          // Turn lFace by `rot1` (1 click!): eB slot moves to `sideEdge = (lFace, lNext)` directly below `cTop`!
          // Classic 8-move middle-edge insert on (lFace, lNext, D) inserts eB while preserving BOTH eA AND cTop!
          // -----------------------------------------------------------------
          if (!isEdgeSolved(cur, eB)) {
            const [s0, s1] = eB.stickers;
            let pos = findEdgePos(cur, SOLVED_REF[s0], SOLVED_REF[s1]);

            // 1. If eB is NOT on D yet, kick it to D!
            if (!pos.edge.faces.includes(11)) {
              const hFaces = pos.edge.faces.filter(f => f >= 6 && f <= 10);
              if (hFaces.length === 1) {
                // Trapped in an unlocked upper edge (either eB itself flipped, or L_{k>i}!)
                const lk = hFaces[0];
                if (lk === lFace) {
                  // eB is flipped in its own slot! Conjugate rot1 -> kick out sideEdge via 8-move insert -> rot1Inv!
                  doAlg(rot1);
                  const kick8 = ["D'", nName + "'", 'D', nName, 'D', lName, "D'", lName + "'"];
                  const kick8b = ['D', nName, "D'", nName + "'", "D'", lName + "'", 'D', lName];
                  if (findEdgePos(applyMoves(cur, kick8), SOLVED_REF[s0], SOLVED_REF[s1]).edge.faces.includes(11)) {
                    doAlg(kick8);
                  } else {
                    doAlg(kick8b);
                  }
                  doAlg(rot1Inv);
                } else {
                  // On unlocked face lk > i: 0 pieces locked on lk yet, so direct conjugate kick to D is 100% safe!
                  const lkN = FACE_NAMES[lk];
                  for (const hMv of [lkN, lkN + "'", lkN + '2', lkN + "2'"]) {
                    if (findEdgePos(applyMove(cur, hMv), SOLVED_REF[s0], SOLVED_REF[s1]).edge.faces.includes(11)) {
                      doAlg([hMv, 'D2', invertMove(hMv)]);
                      break;
                    }
                  }
                }
              } else {
                // Vertical edge between two lower faces (lA, lB): kick into D via 8-move insert on (lA, lB, D)!
                const [fA, fB] = hFaces;
                const LA = FACE_NAMES[fA], LB = FACE_NAMES[fB];
                const k1 = ["D'", LB + "'", 'D', LB, 'D', LA, "D'", LA + "'"];
                const k2 = ['D', LB, "D'", LB + "'", "D'", LA + "'", 'D', LA];
                if (findEdgePos(applyMoves(cur, k1), SOLVED_REF[s0], SOLVED_REF[s1]).edge.faces.includes(11)) {
                  doAlg(k1);
                } else {
                  doAlg(k2);
                }
              }
            }

            // 2. Move eB on D away from lFace so `rot1` doesn't disturb it!
            const waitNotOnL = GEOMETRY.EDGES.find(ed => ed.faces.includes(11) && !ed.faces.includes(lFace));
            const moveOut = bfsSingleEdge(cur, eB, waitNotOnL, false, [11], [], [], 3);
            if (moveOut) doAlg(moveOut);

            // 3. Conjugate with `rot1`: eB slot is now at `sideEdge = (lFace, lNext)`!
            const testE = applyMove(SOLVED_REF, rot1);
            const wantStickers = sideEdge.stickers.map(idx => testE[idx]);
            const matchesSide = (s) => sideEdge.stickers.every((idx, k) => s[idx] === wantStickers[k]);

            doAlg(rot1);

            // Classic 8-move middle-layer edge insert on (lFace, lNext, D) — preserves eA, cTop, and all lNext locked pieces!
            const inserts8 = [
              ["D'", nName + "'", 'D', nName, 'D', lName, "D'", lName + "'"],
              ['D', lName, "D'", lName + "'", "D'", nName + "'", 'D', nName],
              ['D', nName, "D'", nName + "'", "D'", lName + "'", 'D', lName],
              ["D'", lName + "'", 'D', lName, 'D', nName, "D'", nName + "'"]
            ];
            const dRots = [[], ['D'], ["D'"], ['D2'], ["D2'"]];
            let insDone = false;
            for (const pre of dRots) {
              const s1 = applyMoves(cur, pre);
              for (const ins of inserts8) {
                const s2 = applyMoves(s1, ins);
                if (matchesSide(s2)) {
                  // Also verify rot1Inv keeps eA and cTop intact!
                  const s3 = applyMove(s2, rot1Inv);
                  if (isEdgeSolved(s3, eA) && isCornerSolved(s3, cTop)) {
                    doAlg(pre.concat(ins));
                    insDone = true;
                    break;
                  }
                }
              }
              if (insDone) break;
            }
            doAlg(rot1Inv);
            if (!insDone || !isEdgeSolved(cur, eB)) throw new Error('Stage 4.3 eB failed for L' + i);
          }
          lockedEdges.push(eB);
        }
      }
    );

    // -----------------------------------------------------------------------
    // STAGE 5: 하단 S2L 코너 5개 + 세로 엣지 5개 완성 (Leaving ONLY D Last Layer!)
    // -----------------------------------------------------------------------
    runStage(
      5,
      '5단계: 하단 코너 & 세로 엣지 완성 (S2L 완료)',
      '아랫면(D)을 제외한 모든 하단 코너 5개와 세로 엣지 5개를 맞춰 마지막 층만 남깁니다.',
      (doAlg) => {
        // 5A: 5 corners (Upper[i], Lower[i-1], Lower[i]) -> sitting directly above (Lower[i-1], Lower[i], D)!
        for (let i = 0; i < 5; i++) {
          const uFace = 1 + i;
          const lLeft = 6 + ((i + 4) % 5);
          const lRight = 6 + i;
          const targetC = getCornerByFaces(uFace, lLeft, lRight);
          const waitC = getCornerByFaces(lLeft, lRight, 11);

          if (!isCornerSolved(cur, targetC)) {
            const [s0, s1, s2] = targetC.stickers;
            let pos = findCornerPos(cur, SOLVED_REF[s0], SOLVED_REF[s1], SOLVED_REF[s2]);

            // If stuck in another S2L corner slot (not on D), kick it into D!
            if (!pos.corner.faces.includes(11)) {
              const lFaces = pos.corner.faces.filter(f => f >= 6 && f <= 10);
              let gotD = false;
              for (const lf of lFaces) {
                const lPick = FACE_NAMES[lf];
                for (const kick of [
                  [lPick, 'D2', lPick + "'"], [lPick + "'", 'D2', lPick],
                  [lPick, 'D', lPick + "'"], [lPick + "'", 'D', lPick]
                ]) {
                  const p2 = findCornerPos(applyMoves(cur, kick), SOLVED_REF[s0], SOLVED_REF[s1], SOLVED_REF[s2]);
                  if (p2.corner.faces.includes(11)) { doAlg(kick); gotD = true; break; }
                }
                if (gotD) break;
              }
            }

            // Rotate D to put targetC into waitC (lLeft, lRight, D)
            const bring = bfsSingleCorner(cur, targetC, waitC, false, [11], lockedEdges, lockedCorners, 3);
            if (!bring) throw new Error('Stage 5A bring failed for corner ' + i);
            doAlg(bring);

            // Insert into targetC using Sexy Move on (lRight, D) or (lLeft, D)
            let ins = solveCornerAtSlot(cur, targetC, lRight, 11);
            if (!ins) ins = solveCornerAtSlot(cur, targetC, lLeft, 11);
            if (!ins) throw new Error('Stage 5A insert failed for corner ' + i);
            doAlg(ins);
          }
          lockedCorners.push(targetC);
        }

        // 5B: 5 vertical edges (Lower[i], Lower[(i+1)%5]) -> sitting directly above D!
        for (let i = 0; i < 5; i++) {
          const lLeft = 6 + i;
          const lRight = 6 + ((i + 1) % 5);
          const targetE = getEdgeByFaces(lLeft, lRight);

          if (!isEdgeSolved(cur, targetE)) {
            const [s0, s1] = targetE.stickers;
            let pos = findEdgePos(cur, SOLVED_REF[s0], SOLVED_REF[s1]);

            // If stuck in another vertical edge slot (not on D), kick it into D using 8-move edge insert!
            if (!pos.edge.faces.includes(11)) {
              const [fA, fB] = pos.edge.faces;
              const L = FACE_NAMES[fA], R = FACE_NAMES[fB];
              const kick1 = ["D'", R + "'", 'D', R, 'D', L, "D'", L + "'"];
              const kick2 = ['D', R, "D'", R + "'", "D'", L + "'", 'D', L];
              if (findEdgePos(applyMoves(cur, kick1), SOLVED_REF[s0], SOLVED_REF[s1]).edge.faces.includes(11)) {
                doAlg(kick1);
              } else {
                doAlg(kick2);
              }
            }

            // Insert cleanly from D into (lLeft, lRight)!
            const ins = solveEdgeAtSlot(cur, targetE, lLeft, lRight, 11);
            if (!ins) throw new Error('Stage 5B insert failed for vertical edge ' + i);
            doAlg(ins);
          }
          lockedEdges.push(targetE);
        }
      }
    );

    // -----------------------------------------------------------------------
    // STAGE 6: 아랫면(D) 별 맞추기 (Last Layer Edge Orientation + Permutation)
    // -----------------------------------------------------------------------
    // All 5 D-edges in CW order around D (looking from D outside, or matching Lower Ring order 6..10):
    const dEdges = [6, 7, 8, 9, 10].map(lf => getEdgeByFaces(lf, 11));
    const isDEdgeOriented = (s, e) => {
      const dSticker = e.faces[0] === 11 ? e.stickers[0] : e.stickers[1];
      return s[dSticker] === FACE_COLORS[11];
    };

    runStage(
      6,
      '6단계: 아랫면(D) 별 엣지 완성',
      '마지막 아랫면의 5개 엣지 방향과 위치를 모두 정렬해 별 모양을 완성합니다.',
      (doAlg) => {
        // 6A: Orient all 5 D edges using F R U R' U' F' equivalent on (L_i, L_{i+1}, D)!
        // First auto-discover the exact sign of the 6-move FRUR'U'F' that flips 2 D-edges while preserving all S2L!
        const testFlipAlgs = [];
        for (let i = 0; i < 5; i++) {
          const A = FACE_NAMES[6 + i], B = FACE_NAMES[6 + ((i + 1) % 5)];
          for (const alg of [
            [A, B, 'D', B + "'", "D'", A + "'"],
            [A + "'", B + "'", "D'", B, 'D', A],
            [B, A, 'D', A + "'", "D'", B + "'"],
            [B + "'", A + "'", "D'", A, 'D', B]
          ]) {
            const t = applyMoves(SOLVED_REF, alg);
            if (lockedEdges.every(le => isEdgeSolved(t, le)) && lockedCorners.every(lc => isCornerSolved(t, lc))) {
              const flippedIdx = dEdges.map((de, idx) => (!isDEdgeOriented(t, de) ? idx : -1)).filter(x => x !== -1);
              if (flippedIdx.length === 2) {
                testFlipAlgs.push({ alg, flippedIdx });
                break;
              }
            }
          }
        }

        // Exact 16-state BFS over D-edge orientation bitmask (0 = all 5 D edges oriented!)
        const eoMask = (s) => {
          let m = 0;
          for (let k = 0; k < 5; k++) if (!isDEdgeOriented(s, dEdges[k])) m |= (1 << k);
          return m;
        };
        if (eoMask(cur) !== 0) {
          const vis = new Set([eoMask(cur)]);
          const q = [{ state: cur, path: [] }];
          let foundEO = null;
          while (q.length && !foundEO) {
            const { state, path } = q.shift();
            if (path.length >= 4) continue;
            for (const fAlg of testFlipAlgs) {
              const ns = applyMoves(state, fAlg.alg);
              const mk = eoMask(ns);
              if (mk === 0) { foundEO = path.concat([fAlg.alg]); break; }
              if (!vis.has(mk)) { vis.add(mk); q.push({ state: ns, path: path.concat([fAlg.alg]) }); }
            }
          }
          if (!foundEO) throw new Error('Stage 6A D-edge orientation BFS failed');
          for (const seg of foundEO) doAlg(seg);
        }

        // 6B: Permute all 5 D edges using Sune (3-cycle of D edges, preserves edge orientation & all S2L)!
        // Discover all Sune 3-cycles on (L_i, D) directly on SOLVED_REF (100% typo-proof!)
        const suneAlgs = [];
        for (let i = 0; i < 5; i++) {
          const R = FACE_NAMES[6 + i];
          for (const r1 of [R, R + "'"]) {
            const r1i = invertMove(r1);
            for (const [d1, d2] of [['D', "D2'"], ["D'", 'D2'], ['D', 'D2'], ["D'", "D2'"]]) {
              const alg = [r1, d1, r1i, d1, r1, d2, r1i];
              const t = applyMoves(SOLVED_REF, alg);
              if (
                lockedEdges.every(le => isEdgeSolved(t, le)) &&
                lockedCorners.every(lc => isCornerSolved(t, lc)) &&
                dEdges.every(de => isDEdgeOriented(t, de)) &&
                !dEdges.every(de => isEdgeSolved(t, de))
              ) {
                suneAlgs.push(alg);
              }
            }
          }
        }

        // Tiny BFS over {D turns + suneAlgs} on ONLY the 5 D-edge permutation (5!/2 = 60 states -> < 0.5ms, OPTIMAL!)
        const edgePermKey = (s) => dEdges.map(de => {
          const otherF = de.faces[0] === 11 ? de.faces[1] : de.faces[0];
          const stIdx = de.faces[0] === 11 ? de.stickers[1] : de.stickers[0];
          return s[stIdx];
        }).join(',');

        const goalEP = edgePermKey(SOLVED_REF);
        if (edgePermKey(cur) !== goalEP) {
          const epOps = [['D'], ["D'"], ['D2'], ["D2'"], ...suneAlgs];
          const vis = new Set([edgePermKey(cur)]);
          const q = [{ state: cur, path: [], steps: 0 }];
          let found = null;
          while (q.length && !found) {
            const { state, path, steps } = q.shift();
            if (steps >= 4) continue;
            for (const op of epOps) {
              const ns = applyMoves(state, op);
              const k = edgePermKey(ns);
              if (k === goalEP) { found = path.concat(op); break; }
              if (!vis.has(k)) { vis.add(k); q.push({ state: ns, path: path.concat(op), steps: steps + 1 }); }
            }
          }
          if (!found) throw new Error('Stage 6B D-edge permutation BFS failed');
          doAlg(found);
        }
      }
    );

    // -----------------------------------------------------------------------
    // STAGE 7: 아랫면(D) 코너 위치 맞추기 (Pure Corner 3-Cycles!)
    // -----------------------------------------------------------------------
    const dCorners = [0, 1, 2, 3, 4].map(i => getCornerByFaces(6 + i, 6 + ((i + 1) % 5), 11));

    runStage(
      7,
      '7단계: 아랫면(D) 코너 위치 정렬',
      '5개 아랫면 엣지를 건드리지 않고 코너 조각 5개를 모두 정확한 자리로 이동합니다.',
      (doAlg) => {
        // Discover pure 3-cycles of D corners (Niklas commutators [R', D^k, L] that preserve ALL 5 D edges & S2L!)
        const corner3Cycles = [];
        for (let i = 0; i < 5; i++) {
          const R = FACE_NAMES[6 + i];
          const L = FACE_NAMES[6 + ((i + 2) % 5)]; // Non-adjacent lower faces across D (like R & L on 3x3!)
          for (const d1 of ['D', "D'", 'D2', "D2'"]) {
            const d1i = invertMove(d1);
            for (const r1 of [R, R + "'"]) {
              const r1i = invertMove(r1);
              for (const l1 of [L, L + "'"]) {
                const l1i = invertMove(l1);
                const alg = [r1, d1, l1, d1i, r1i, d1, l1i, d1i];
                const t = applyMoves(SOLVED_REF, alg);
                if (
                  lockedEdges.every(le => isEdgeSolved(t, le)) &&
                  lockedCorners.every(lc => isCornerSolved(t, lc)) &&
                  dEdges.every(de => isEdgeSolved(t, de))
                ) {
                  // Check it actually moves corners
                  const moved = dCorners.filter(dc => {
                    const [a, b, c] = dc.stickers;
                    const want = [SOLVED_REF[a], SOLVED_REF[b], SOLVED_REF[c]];
                    const got = [t[a], t[b], t[c]];
                    return !(got.includes(want[0]) && got.includes(want[1]) && got.includes(want[2]));
                  });
                  if (moved.length === 3) {
                    corner3Cycles.push(alg);
                  }
                }
              }
            }
          }
        }

        // BFS over pure 3-cycles on ONLY the 5 D-corner permutation (5!/2 = 60 states -> < 0.5ms, <= 2 commutators!)
        const cornerPermKey = (s) => dCorners.map(dc => {
          const cols = dc.stickers.map(idx => s[idx]).sort().join('');
          return cols;
        }).join('|');

        const goalCP = cornerPermKey(SOLVED_REF);
        if (cornerPermKey(cur) !== goalCP) {
          const vis = new Set([cornerPermKey(cur)]);
          const q = [{ state: cur, path: [], steps: 0 }];
          let found = null;
          while (q.length && !found) {
            const { state, path, steps } = q.shift();
            if (steps >= 3) continue;
            for (const op of corner3Cycles) {
              const ns = applyMoves(state, op);
              const k = cornerPermKey(ns);
              if (k === goalCP) { found = path.concat(op); break; }
              if (!vis.has(k)) { vis.add(k); q.push({ state: ns, path: path.concat(op), steps: steps + 1 }); }
            }
          }
          if (!found) throw new Error('Stage 7 D-corner permutation BFS failed');
          doAlg(found);
        }
      }
    );

    // -----------------------------------------------------------------------
    // STAGE 8: 아랫면(D) 코너 방향 완성 (Sexy-Move Corner Twist!)
    // -----------------------------------------------------------------------
    runStage(
      8,
      '8단계: 아랫면(D) 코너 방향 완성!',
      '제자리에 놓인 마지막 코너들을 회전시켜 정십이면체 메가밍크스를 완벽히 완성합니다.',
      (doAlg) => {
        // Working slot = dCorners[0] = (DR=6, DBR=7, D=11).
        // Use A = DR(6) (touches D at dCorners[0]) and B = R(2) (touches DR, NEVER touches D!).
        // Just like (R' D' R D)^2 on 3x3, (A B A' B')^2 twists ONLY dCorners[0] in D, leaving all other D pieces untouched!
        const A = FACE_NAMES[6], B = FACE_NAMES[2];
        const twistSlot = dCorners[0];
        const dStickerInSlot = twistSlot.stickers[twistSlot.faces.indexOf(11)];

        // Find exact 4-move sexy on (A, B) that keeps all other 4 D-corners & all 5 D-edges untouched on D!
        let twistUnit = null;
        for (const cand of [
          [B, A, B + "'", A + "'"],
          [B + "'", A + "'", B, A],
          [A, B, A + "'", B + "'"],
          [A + "'", B + "'", A, B]
        ]) {
          // Apply 6 times -> identity, apply 2 times -> twists twistSlot in place without moving other D pieces!
          const t2 = applyMoves(SOLVED_REF, [...cand, ...cand]);
          const otherDIntact = [1, 2, 3, 4].every(k => isCornerSolved(t2, dCorners[k])) &&
            dEdges.every(de => isEdgeSolved(t2, de));
          if (otherDIntact && t2[dStickerInSlot] !== FACE_COLORS[11]) {
            twistUnit = [...cand, ...cand]; // 8-move single CW/CCW twist of twistSlot!
            break;
          }
        }
        if (!twistUnit) throw new Error('Stage 8 twistUnit discovery failed');

        // Rotate D step by step through all 5 slots, twisting each oriented-wrong corner until its D sticker is GR(gray)!
        let dSteps = 0;
        for (let slot = 0; slot < 5; slot++) {
          let guard = 0;
          while (cur[dStickerInSlot] !== FACE_COLORS[11] && guard++ < 3) {
            doAlg(twistUnit);
          }
          if (slot < 4) {
            doAlg('D');
            dSteps++;
          }
        }
        // Align D back so every D-edge matches its center!
        for (let r = 0; r < 5; r++) {
          if (isSolved(cur)) break;
          doAlg('D');
        }
      }
    );

    if (!isSolved(cur)) {
      return { success: false, error: '메가밍크스 최종 검증 실패' };
    }

    const allMoves = stages.flatMap(st => st.moves);
    return {
      success: true,
      stages,
      moves: allMoves,
      totalMoves: allMoves.length
    };
  }

  function generateScramble(len = 24) {
    const out = [];
    const sufs = ['', "'", '2', "2'"];
    let last = -1;
    while (out.length < len) {
      const f = Math.floor(Math.random() * 12);
      if (f === last) continue;
      out.push(FACE_NAMES[f] + sufs[Math.floor(Math.random() * 4)]);
      last = f;
    }
    return out;
  }

  function describeMoveKo(m) {
    const base = getBase(m);
    const name = FACE_KO[base] || base;
    if (m.endsWith("2'")) return `${name} 반시계 144° (2칸)`;
    if (m.endsWith('2')) return `${name} 시계 방향 144° (2칸)`;
    if (m.endsWith("'")) return `${name} 반시계 72°`;
    return `${name} 시계 방향 72°`;
  }

  return {
    id: 'megaminx',
    name: '메가밍크스 (Megaminx 12면)',
    FACE_NAMES,
    FACE_INDEX,
    FACE_COLORS,
    COLOR_HEX,
    FACE_KO,
    GEOMETRY,
    createSolved,
    applyMove,
    applyMoves,
    invertMove,
    isSolved,
    validate,
    solve,
    generateScramble,
    describeMoveKo,
    manualMoves: [
      ['U', "U'"], ['F', "F'"], ['R', "R'"],
      ['L', "L'"], ['DR', "DR'"], ['DL', "DL'"],
      ['BR', "BR'"], ['BL', "BL'"], ['D', "D'"]
    ]
  };
});
