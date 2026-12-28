/**
 * 🧊 쌈뽕 멀티 루빅스 큐브 3D 렌더러 & 컨트롤러
 * 지원 퍼즐 (5종):
 *   1. 2×2×2 포켓 큐브 (양방향 BFS 최적 해법)
 *   2. 3×3×3 클래식 큐브 (7단계 CFOP/LBL 공식 해법)
 *   3. 4×4×4 리벤지 큐브 (센터→엣지→OLL/PLL 패리티→3×3 해법)
 *   4. 3×3×3 미러 큐브 (실제 비대칭 3D 블록 형상 변형 + 메탈릭 쉐이딩)
 *   5. 피라밍크스 (정사면체 3D + 팁 & 양방향 BFS 최적 해법)
 */

(function () {
  'use strict';

  const PUZZLES = window.MultiPuzzleEngine;

  // =========================================================================
  // 1. WEB AUDIO MECHANICAL SOUND FX
  // =========================================================================
  class CubeAudio {
    constructor() {
      this.ctx = null;
      this.enabled = true;
    }

    init() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) this.ctx = new AC();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
    }

    playTurn(isDouble = false, isPyra = false) {
      if (!this.enabled) return;
      this.init();
      if (!this.ctx) return;

      const fireClick = (offset) => {
        const t = this.ctx.currentTime + offset;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = isPyra ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime((isPyra ? 720 : 500) + Math.random() * 110, t);
        osc.frequency.exponentialRampToValueAtTime(isPyra ? 260 : 160, t + 0.045);

        gain.gain.setValueAtTime(0.2, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);

        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(t);
        osc.stop(t + 0.055);
      };

      fireClick(0);
      if (isDouble) fireClick(0.08);
    }

    playVictory() {
      if (!this.enabled) return;
      this.init();
      if (!this.ctx) return;
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, i) => {
        const t = this.ctx.currentTime + i * 0.1;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.22, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(t);
        osc.stop(t + 0.38);
      });
    }
  }

  // =========================================================================
  // 2. 3D VECTOR & QUATERNION MATH
  // =========================================================================
  function quatFromAxisAngle(ax, ay, az, rad) {
    const half = rad * 0.5;
    const s = Math.sin(half);
    return [Math.cos(half), ax * s, ay * s, az * s];
  }

  function quatMul(a, b) {
    return [
      a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3],
      a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2],
      a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1],
      a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0]
    ];
  }

  function quatNorm(q) {
    const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1;
    return [q[0] / l, q[1] / l, q[2] / l, q[3] / l];
  }

  function quatSlerp(a, b, t) {
    let dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
    let b2 = b;
    if (dot < 0) { dot = -dot; b2 = [-b[0], -b[1], -b[2], -b[3]]; }
    if (dot > 0.9995) {
      return quatNorm([
        a[0] + t * (b2[0] - a[0]), a[1] + t * (b2[1] - a[1]),
        a[2] + t * (b2[2] - a[2]), a[3] + t * (b2[3] - a[3])
      ]);
    }
    const theta0 = Math.acos(Math.min(1, Math.max(-1, dot)));
    const theta = theta0 * t;
    const s0 = Math.cos(theta) - dot * Math.sin(theta) / Math.sin(theta0);
    const s1 = Math.sin(theta) / Math.sin(theta0);
    return [
      s0 * a[0] + s1 * b2[0], s0 * a[1] + s1 * b2[1],
      s0 * a[2] + s1 * b2[2], s0 * a[3] + s1 * b2[3]
    ];
  }

  function rotateVecByQuat(v, q) {
    const [w, qx, qy, qz] = q;
    const [vx, vy, vz] = v;
    const tx = 2 * (qy * vz - qz * vy);
    const ty = 2 * (qz * vx - qx * vz);
    const tz = 2 * (qx * vy - qy * vx);
    return [
      vx + w * tx + (qy * tz - qz * ty),
      vy + w * ty + (qz * tx - qx * tz),
      vz + w * tz + (qx * ty - qy * tx)
    ];
  }

  function rotateVecAxis(v, axis, rad) {
    const c = Math.cos(rad), s = Math.sin(rad);
    const [x, y, z] = v;
    if (axis === 'x') return [x, y * c - z * s, y * s + z * c];
    if (axis === 'y') return [x * c + z * s, y, -x * s + z * c];
    return [x * c - y * s, x * s + y * c, z];
  }

  function rotateVecArbitraryAxis(v, k, rad) {
    const c = Math.cos(rad), s = Math.sin(rad);
    const dot = v[0] * k[0] + v[1] * k[1] + v[2] * k[2];
    const cx = k[1] * v[2] - k[2] * v[1];
    const cy = k[2] * v[0] - k[0] * v[2];
    const cz = k[0] * v[1] - k[1] * v[0];
    return [
      v[0] * c + cx * s + k[0] * dot * (1 - c),
      v[1] * c + cy * s + k[1] * dot * (1 - c),
      v[2] * c + cz * s + k[2] * dot * (1 - c)
    ];
  }

  function vecNorm(v) {
    const l = Math.hypot(v[0], v[1], v[2]) || 1;
    return [v[0] / l, v[1] / l, v[2] / l];
  }

  function vecCross(a, b) {
    return [
      a[1] * b[2] - a[2] * b[1],
      a[2] * b[0] - a[0] * b[2],
      a[0] * b[1] - a[1] * b[0]
    ];
  }

  function shadeHex(hex, factor) {
    const n = parseInt(hex.slice(1), 16);
    const r = Math.min(255, Math.max(0, Math.round(((n >> 16) & 255) * factor)));
    const g = Math.min(255, Math.max(0, Math.round(((n >> 8) & 255) * factor)));
    const b = Math.min(255, Math.max(0, Math.round((n & 255) * factor)));
    return `rgb(${r},${g},${b})`;
  }

  const STICKER_HEX = {
    W: '#f8fafc', Y: '#facc15', G: '#22c55e',
    B: '#2563eb', R: '#ef4444', O: '#f97316'
  };

  // =========================================================================
  // 3. MIRROR CUBE 3D PHYSICAL GEOMETRY TRACKER
  // =========================================================================
  // Symmetric core cuts at ±0.46 so rotating ANY layer around (0,0,0) works with zero overlap!
  // Asymmetric outer extents create dramatic real Mirror Cube shape-shifting!
  const MIRROR_BOUNDS = {
    x: [[-1.08, -0.46], [-0.46, 0.46], [0.46, 1.84]], // L thin (0.62), M (0.92), R thick (1.38)
    y: [[-1.78, -0.46], [-0.46, 0.46], [0.46, 1.12]], // D thick (1.32), E (0.92), U thin (0.66)
    z: [[-1.18, -0.46], [-0.46, 0.46], [0.46, 1.72]]  // B thin (0.72), S (0.92), F thick (1.26)
  };

  const BOX_FACE_VERTS = [
    { idx: [0, 1, 3, 2], n: [0, 0, -1] }, // -z
    { idx: [4, 6, 7, 5], n: [0, 0, 1]  }, // +z
    { idx: [0, 4, 5, 1], n: [0, -1, 0] }, // -y
    { idx: [2, 3, 7, 6], n: [0, 1, 0]  }, // +y
    { idx: [0, 2, 6, 4], n: [-1, 0, 0] }, // -x
    { idx: [1, 5, 7, 3], n: [1, 0, 0]  }  // +x
  ];

  function createMirrorBlocks() {
    const blocks = [];
    const pad = 0.032;
    for (let ix = 0; ix < 3; ix++) {
      for (let iy = 0; iy < 3; iy++) {
        for (let iz = 0; iz < 3; iz++) {
          const [x0, x1] = [MIRROR_BOUNDS.x[ix][0] + pad, MIRROR_BOUNDS.x[ix][1] - pad];
          const [y0, y1] = [MIRROR_BOUNDS.y[iy][0] + pad, MIRROR_BOUNDS.y[iy][1] - pad];
          const [z0, z1] = [MIRROR_BOUNDS.z[iz][0] + pad, MIRROR_BOUNDS.z[iz][1] - pad];
          // 8 corners of the asymmetric rectangular prism
          const verts = [
            [x0, y0, z0], [x1, y0, z0], [x0, y1, z0], [x1, y1, z0],
            [x0, y0, z1], [x1, y0, z1], [x0, y1, z1], [x1, y1, z1]
          ];
          const center = [(x0 + x1) * 0.5, (y0 + y1) * 0.5, (z0 + z1) * 0.5];
          // Which faces of this block are exterior (get metallic chrome plates)
          const ext = [iz === 0, iz === 2, iy === 0, iy === 2, ix === 0, ix === 2];
          blocks.push({
            gx: ix - 1, gy: iy - 1, gz: iz - 1,
            verts, center, ext
          });
        }
      }
    }
    return blocks;
  }

  function applyMirrorMove(blocks, move) {
    const face = move[0];
    const info = CUBE_AXIS_3[face];
    const isDouble = move.endsWith('2');
    const isPrime = move.endsWith("'");
    const steps = isDouble ? 2 : isPrime ? -1 : 1;
    const rad = info.cwSign * steps * (Math.PI * 0.5);

    for (const b of blocks) {
      const coord = info.axis === 'x' ? b.gx : info.axis === 'y' ? b.gy : b.gz;
      if (coord !== info.layer) continue;
      // Rotate exact grid coordinates
      const ng = rotateVecAxis([b.gx, b.gy, b.gz], info.axis, rad);
      b.gx = Math.round(ng[0]);
      b.gy = Math.round(ng[1]);
      b.gz = Math.round(ng[2]);
      // Rotate all 8 exact 3D vertices & center around core (0,0,0)!
      b.verts = b.verts.map(v => rotateVecAxis(v, info.axis, rad));
      b.center = rotateVecAxis(b.center, info.axis, rad);
    }
  }

  // =========================================================================
  // 4. PYRAMINX 3D TETRAHEDRON GEOMETRY
  // =========================================================================
  const PYRA_GEOM = (function () {
    const a = 3.5;
    const h = a * Math.sqrt(2 / 3);
    const rBase = a / Math.sqrt(3);
    const V = {
      U: [0, 0.75 * h, 0],
      B: [0, -0.25 * h, -rBase],
      L: [-a * 0.5, -0.25 * h, rBase * 0.5],
      R: [a * 0.5, -0.25 * h, rBase * 0.5]
    };
    const AXES = {
      U: vecNorm(V.U),
      L: vecNorm(V.L),
      R: vecNorm(V.R),
      B: vecNorm(V.B)
    };

    // 4 faces matching puzzles.js sticker indices: F(0..8), R(9..17), L(18..26), D(27..35)
    const FACES = [
      { name: 'F', verts: [V.U, V.L, V.R], vNames: ['U', 'L', 'R'], flipNormal: false },
      { name: 'R', verts: [V.U, V.R, V.B], vNames: ['U', 'R', 'B'], flipNormal: false },
      { name: 'L', verts: [V.U, V.B, V.L], vNames: ['U', 'B', 'L'], flipNormal: false },
      { name: 'D', verts: [V.B, V.L, V.R], vNames: ['B', 'L', 'R'], flipNormal: true  }
    ];

    // Subdivide triangle (A, B, C) into 9 sub-triangles (indices 0..8)
    // Barycentric point (i, j) where row r = 0..3 from A(top) to B-C(bottom), col c = 0..r from B to C:
    //   P(r, c) = ((3-r)*A + (r-c)*B + c*C) / 3
    function bPoint(A, B, C, r, c) {
      const wA = (3 - r) / 3, wB = (r - c) / 3, wC = c / 3;
      return [
        wA * A[0] + wB * B[0] + wC * C[0],
        wA * A[1] + wB * B[1] + wC * C[1],
        wA * A[2] + wB * B[2] + wC * C[2]
      ];
    }

    // 9 local sub-triangles on any face (A=top, B=bot-left, C=bot-right)
    // Index order:
    //   0: up (0,0)-(1,0)-(1,1)
    //   1: up (1,0)-(2,0)-(2,1)
    //   2: inv(1,0)-(2,1)-(1,1)
    //   3: up (1,1)-(2,1)-(2,2)
    //   4: up (2,0)-(3,0)-(3,1)
    //   5: inv(2,0)-(3,1)-(2,1)
    //   6: up (2,1)-(3,1)-(3,2)
    //   7: inv(2,1)-(3,2)-(2,2)
    //   8: up (2,2)-(3,2)-(3,3)
    const LOCAL_TRIS = [
      [[0, 0], [1, 0], [1, 1]], // 0 (A tip)
      [[1, 0], [2, 0], [2, 1]], // 1 (A-B edge)
      [[1, 0], [2, 1], [1, 1]], // 2 (A center)
      [[1, 1], [2, 1], [2, 2]], // 3 (A-C edge)
      [[2, 0], [3, 0], [3, 1]], // 4 (B tip)
      [[2, 0], [3, 1], [2, 1]], // 5 (B center)
      [[2, 1], [3, 1], [3, 2]], // 6 (B-C edge)
      [[2, 1], [3, 2], [2, 2]], // 7 (C center)
      [[2, 2], [3, 2], [3, 3]]  // 8 (C tip)
    ];

    const TRIANGLES = [];
    FACES.forEach((f, fi) => {
      const [A, B, C] = f.verts;
      let n = vecNorm(vecCross([B[0] - A[0], B[1] - A[1], B[2] - A[2]], [C[0] - A[0], C[1] - A[1], C[2] - A[2]]));
      if (f.flipNormal) n = [-n[0], -n[1], -n[2]];

      LOCAL_TRIS.forEach((triRC, ti) => {
        const pts = triRC.map(([r, c]) => bPoint(A, B, C, r, c));
        const center = [
          (pts[0][0] + pts[1][0] + pts[2][0]) / 3,
          (pts[0][1] + pts[1][1] + pts[2][1]) / 3,
          (pts[0][2] + pts[1][2] + pts[2][2]) / 3
        ];
        // Inset colored sticker slightly toward triangle center for crisp black seams
        const inset = 0.14;
        const stickerPts = pts.map(p => [
          p[0] + (center[0] - p[0]) * inset + n[0] * 0.008,
          p[1] + (center[1] - p[1]) * inset + n[1] * 0.008,
          p[2] + (center[2] - p[2]) * inset + n[2] * 0.008
        ]);

        // Determine which vertex tip / layer this triangle belongs to using dot product with AXES!
        const belongTip = {};
        const belongLayer = {};
        for (const vKey of ['U', 'L', 'R', 'B']) {
          // Project center onto vertex axis: max value at vertex is |V| = h*0.75, min at opposite face is -h*0.25
          // Cut plane 1 (tip): 2/3 of the way from opposite face to vertex -> dot > (1/3)*h*0.75
          // Cut plane 2 (layer): 1/3 of the way from opposite face to vertex -> dot > -(1/3)*h*0.25?
          // Even cleaner: exact barycentric check!
          const vPos = f.vNames.indexOf(vKey);
          if (vPos === 0) {
            belongTip[vKey] = ti === 0;
            belongLayer[vKey] = ti <= 3;
          } else if (vPos === 1) {
            belongTip[vKey] = ti === 4;
            belongLayer[vKey] = [1, 4, 5, 6].includes(ti);
          } else if (vPos === 2) {
            belongTip[vKey] = ti === 8;
            belongLayer[vKey] = [3, 6, 7, 8].includes(ti);
          } else {
            belongTip[vKey] = false;
            belongLayer[vKey] = false;
          }
        }

        TRIANGLES.push({
          idx: fi * 9 + ti,
          pts,
          stickerPts,
          center,
          normal: n,
          belongTip,
          belongLayer
        });
      });
    });

    return { V, AXES, TRIANGLES };
  })();

  // =========================================================================
  // 5. UNIFIED 3D RENDERER (Supports N×N×N Cubes, Mirror Cube, & Pyraminx)
  // =========================================================================
  const CUBE_AXIS_3 = {
    U: { axis: 'y', layer: 1,  cwSign: -1 },
    D: { axis: 'y', layer: -1, cwSign: 1  },
    R: { axis: 'x', layer: 1,  cwSign: -1 },
    L: { axis: 'x', layer: -1, cwSign: 1  },
    F: { axis: 'z', layer: 1,  cwSign: -1 },
    B: { axis: 'z', layer: -1, cwSign: 1  }
  };

  const CUBIE_FACES = [
    { name: 'U', normal: [0, 1, 0],  verts: [[-1, 1, -1], [-1, 1, 1], [1, 1, 1], [1, 1, -1]] },
    { name: 'D', normal: [0, -1, 0], verts: [[-1, -1, 1], [-1, -1, -1], [1, -1, -1], [1, -1, 1]] },
    { name: 'F', normal: [0, 0, 1],  verts: [[-1, 1, 1], [-1, -1, 1], [1, -1, 1], [1, 1, 1]] },
    { name: 'B', normal: [0, 0, -1], verts: [[1, 1, -1], [1, -1, -1], [-1, -1, -1], [-1, 1, -1]] },
    { name: 'R', normal: [1, 0, 0],  verts: [[1, 1, 1], [1, -1, 1], [1, -1, -1], [1, 1, -1]] },
    { name: 'L', normal: [-1, 0, 0], verts: [[-1, 1, -1], [-1, -1, -1], [-1, -1, 1], [-1, 1, 1]] }
  ];

  function getGenericFaceletIdx(ix, iy, iz, N, face) {
    const N2 = N * N;
    if (face === 'U' && iy === N - 1) return 0 * N2 + iz * N + ix;
    if (face === 'R' && ix === N - 1) return 1 * N2 + (N - 1 - iy) * N + (N - 1 - iz);
    if (face === 'F' && iz === N - 1) return 2 * N2 + (N - 1 - iy) * N + ix;
    if (face === 'D' && iy === 0)     return 3 * N2 + (N - 1 - iz) * N + ix;
    if (face === 'L' && ix === 0)     return 4 * N2 + (N - 1 - iy) * N + iz;
    if (face === 'B' && iz === 0)     return 5 * N2 + (N - 1 - iy) * N + (N - 1 - ix);
    return -1;
  }

  function makeCameraPreset(yawDeg, pitchDeg) {
    const qY = quatFromAxisAngle(0, 1, 0, (yawDeg * Math.PI) / 180);
    const qX = quatFromAxisAngle(1, 0, 0, (pitchDeg * Math.PI) / 180);
    return quatNorm(quatMul(qX, qY));
  }

  const CAM_PRESETS = {
    front:  makeCameraPreset(-34, 24),
    back:   makeCameraPreset(146, 24),
    bottom: makeCameraPreset(-34, -46)
  };

  class MultiPuzzleRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.camQuat = CAM_PRESETS.front.slice();
      this.targetCamQuat = null;
      this.isDragging = false;
      this.lastX = 0;
      this.lastY = 0;

      this.puzzleId = '3x3';
      this.state = PUZZLES['3x3'].createSolved();
      this.mirrorBlocks = createMirrorBlocks();
      this.anim = null;

      this.resize();
      window.addEventListener('resize', () => this.resize());
      this.initPointerControls();
    }

    resize() {
      const parent = this.canvas.parentElement;
      if (!parent) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.width = parent.clientWidth;
      this.height = parent.clientHeight;
      this.canvas.width = Math.max(1, Math.floor(this.width * dpr));
      this.canvas.height = Math.max(1, Math.floor(this.height * dpr));
      this.dpr = dpr;
    }

    initPointerControls() {
      this.canvas.addEventListener('pointerdown', (e) => {
        this.isDragging = true;
        this.targetCamQuat = null;
        this.lastX = e.clientX;
        this.lastY = e.clientY;
        this.canvas.setPointerCapture && this.canvas.setPointerCapture(e.pointerId);
      });
      window.addEventListener('pointermove', (e) => {
        if (!this.isDragging) return;
        const dx = e.clientX - this.lastX;
        const dy = e.clientY - this.lastY;
        this.lastX = e.clientX;
        this.lastY = e.clientY;
        const sens = 0.0085;
        const qYaw = quatFromAxisAngle(0, 1, 0, dx * sens);
        const qPitch = quatFromAxisAngle(1, 0, 0, dy * sens);
        this.camQuat = quatNorm(quatMul(qPitch, quatMul(qYaw, this.camQuat)));
      });
      window.addEventListener('pointerup', () => { this.isDragging = false; });
      window.addEventListener('pointercancel', () => { this.isDragging = false; });
    }

    setCameraPreset(name) {
      if (CAM_PRESETS[name]) this.targetCamQuat = CAM_PRESETS[name].slice();
    }

    render() {
      if (this.targetCamQuat) {
        this.camQuat = quatSlerp(this.camQuat, this.targetCamQuat, 0.14);
        const dot = Math.abs(
          this.camQuat[0] * this.targetCamQuat[0] + this.camQuat[1] * this.targetCamQuat[1] +
          this.camQuat[2] * this.targetCamQuat[2] + this.camQuat[3] * this.targetCamQuat[3]
        );
        if (dot > 0.9998) {
          this.camQuat = this.targetCamQuat.slice();
          this.targetCamQuat = null;
        }
      }

      const ctx = this.ctx;
      ctx.save();
      ctx.scale(this.dpr, this.dpr);
      ctx.clearRect(0, 0, this.width, this.height);

      // Floor ambient glow
      const cx = this.width * 0.5;
      const cy = this.height * 0.52;
      const baseScale = Math.min(this.width, this.height);
      const glowColor = this.puzzleId === 'mirror' ? 'rgba(250, 204, 21, 0.16)' : 'rgba(56, 189, 248, 0.16)';
      const glow = ctx.createRadialGradient(cx, cy + baseScale * 0.3, 10, cx, cy + baseScale * 0.3, baseScale * 0.42);
      glow.addColorStop(0, glowColor);
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, this.width, this.height);

      if (this.puzzleId === 'megaminx') {
        this.renderMegaminx(ctx, cx, cy, baseScale);
      } else if (this.puzzleId === 'pyraminx') {
        this.renderPyraminx(ctx, cx, cy, baseScale);
      } else if (this.puzzleId === 'mirror') {
        this.renderMirrorCube(ctx, cx, cy, baseScale);
      } else {
        const N = this.puzzleId === '2x2' ? 2 : this.puzzleId === '4x4' ? 4 : 3;
        this.renderNxNCube(ctx, cx, cy, baseScale, N);
      }

      ctx.restore();
    }

    // -----------------------------------------------------------------------
    // RENDERER A: Generic N×N×N Cube (2×2, 3×3, 4×4)
    // -----------------------------------------------------------------------
    renderNxNCube(ctx, cx, cy, baseScale, N) {
      const camDist = 4.6 + N * 1.05;
      const scale = baseScale * (N === 2 ? 0.92 : N === 4 ? 0.96 : 0.92);
      const halfN = (N - 1) * 0.5;
      const project = (pt) => {
        const z = camDist - pt[2];
        const f = scale / z;
        return [cx + pt[0] * f, cy - pt[1] * f, pt[2]];
      };

      const cubies = [];
      for (let ix = 0; ix < N; ix++) {
        for (let iy = 0; iy < N; iy++) {
          for (let iz = 0; iz < N; iz++) {
            // Skip completely hidden interior core cubies on 3x3 & 4x4 for max FPS!
            if (ix > 0 && ix < N - 1 && iy > 0 && iy < N - 1 && iz > 0 && iz < N - 1) continue;
            const x = ix - halfN, y = iy - halfN, z = iz - halfN;
            const isRotating = this.anim && this.anim.layers.includes(
              this.anim.axis === 'x' ? x : this.anim.axis === 'y' ? y : z
            );

            let center = [x, y, z];
            if (isRotating) center = rotateVecAxis(center, this.anim.axis, this.anim.currentRad);
            const vc = rotateVecByQuat(center, this.camQuat);

            let slabOrder = 0;
            if (this.anim) {
              const axisVec = this.anim.axis === 'x' ? [1, 0, 0] : this.anim.axis === 'y' ? [0, 1, 0] : [0, 0, 1];
              const va = rotateVecByQuat(axisVec, this.camQuat);
              const coord = this.anim.axis === 'x' ? x : this.anim.axis === 'y' ? y : z;
              slabOrder = coord * (va[2] >= 0 ? 1 : -1);
            }
            cubies.push({ ix, iy, iz, x, y, z, isRotating, viewZ: vc[2], slabOrder });
          }
        }
      }

      cubies.sort((a, b) => {
        if (this.anim && a.slabOrder !== b.slabOrder) return a.slabOrder - b.slabOrder;
        return a.viewZ - b.viewZ;
      });

      const halfSize = 0.474;
      const stickerPad = 0.398;
      const lightDir = [0.35, 0.55, 0.76];

      for (const cubie of cubies) {
        const { ix, iy, iz, x, y, z, isRotating } = cubie;
        for (const fDef of CUBIE_FACES) {
          let n = fDef.normal;
          if (isRotating) n = rotateVecAxis(n, this.anim.axis, this.anim.currentRad);
          const vn = rotateVecByQuat(n, this.camQuat);

          let fc = [x + fDef.normal[0] * halfSize, y + fDef.normal[1] * halfSize, z + fDef.normal[2] * halfSize];
          if (isRotating) fc = rotateVecAxis(fc, this.anim.axis, this.anim.currentRad);
          const vfc = rotateVecByQuat(fc, this.camQuat);
          if (vn[0] * (-vfc[0]) + vn[1] * (-vfc[1]) + vn[2] * (camDist - vfc[2]) <= 0) continue;

          const diffuse = Math.max(0, vn[0] * lightDir[0] + vn[1] * lightDir[1] + vn[2] * lightDir[2]);
          const lightFactor = 0.68 + diffuse * 0.38;

          const bodyPts = fDef.verts.map(v => {
            let p = [x + v[0] * halfSize, y + v[1] * halfSize, z + v[2] * halfSize];
            if (isRotating) p = rotateVecAxis(p, this.anim.axis, this.anim.currentRad);
            return project(rotateVecByQuat(p, this.camQuat));
          });

          ctx.beginPath();
          ctx.moveTo(bodyPts[0][0], bodyPts[0][1]);
          for (let i = 1; i < 4; i++) ctx.lineTo(bodyPts[i][0], bodyPts[i][1]);
          ctx.closePath();
          ctx.fillStyle = isRotating ? '#182234' : '#0f141e';
          ctx.fill();
          ctx.strokeStyle = isRotating ? 'rgba(56, 189, 248, 0.42)' : 'rgba(0, 0, 0, 0.85)';
          ctx.lineWidth = isRotating ? 1.4 : 1.0;
          ctx.stroke();

          const idx = getGenericFaceletIdx(ix, iy, iz, N, fDef.name);
          if (idx !== -1) {
            const colCode = this.state[idx];
            const hex = STICKER_HEX[colCode] || '#999999';
            const stickerPts = fDef.verts.map(v => {
              const sx = fDef.normal[0] !== 0 ? fDef.normal[0] * (halfSize + 0.005) : v[0] * stickerPad;
              const sy = fDef.normal[1] !== 0 ? fDef.normal[1] * (halfSize + 0.005) : v[1] * stickerPad;
              const sz = fDef.normal[2] !== 0 ? fDef.normal[2] * (halfSize + 0.005) : v[2] * stickerPad;
              let p = [x + sx, y + sy, z + sz];
              if (isRotating) p = rotateVecAxis(p, this.anim.axis, this.anim.currentRad);
              return project(rotateVecByQuat(p, this.camQuat));
            });

            this.drawRoundedQuad(ctx, stickerPts, 0.14);
            ctx.fillStyle = shadeHex(hex, lightFactor);
            ctx.fill();
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
            ctx.lineWidth = 0.7;
            ctx.stroke();

            // Center label on 3x3 only
            if (N === 3 && (Math.abs(x) + Math.abs(y) + Math.abs(z)) === 1) {
              const midX = (stickerPts[0][0] + stickerPts[2][0]) * 0.5;
              const midY = (stickerPts[0][1] + stickerPts[2][1]) * 0.5;
              ctx.fillStyle = colCode === 'W' || colCode === 'Y' ? 'rgba(15,23,42,0.22)' : 'rgba(255,255,255,0.24)';
              ctx.font = 'bold 11px Pretendard, sans-serif';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(fDef.name, midX, midY);
            }
          }
        }
      }
    }

    // -----------------------------------------------------------------------
    // RENDERER B: Asymmetric 3×3×3 Mirror Cube (Gold-Chrome Metallic Blocks!)
    // -----------------------------------------------------------------------
    renderMirrorCube(ctx, cx, cy, baseScale) {
      const camDist = 8.4;
      const scale = baseScale * 0.94;
      const project = (pt) => {
        const z = camDist - pt[2];
        const f = scale / z;
        return [cx + pt[0] * f, cy - pt[1] * f, pt[2]];
      };

      const items = this.mirrorBlocks.map(b => {
        const isRot = this.anim && this.anim.layers.includes(
          this.anim.axis === 'x' ? b.gx : this.anim.axis === 'y' ? b.gy : b.gz
        );
        let c = b.center;
        if (isRot) c = rotateVecAxis(c, this.anim.axis, this.anim.currentRad);
        const vc = rotateVecByQuat(c, this.camQuat);

        let slabOrder = 0;
        if (this.anim) {
          const axisVec = this.anim.axis === 'x' ? [1, 0, 0] : this.anim.axis === 'y' ? [0, 1, 0] : [0, 0, 1];
          const va = rotateVecByQuat(axisVec, this.camQuat);
          const coord = this.anim.axis === 'x' ? b.gx : this.anim.axis === 'y' ? b.gy : b.gz;
          slabOrder = coord * (va[2] >= 0 ? 1 : -1);
        }
        return { b, isRot, viewZ: vc[2], slabOrder };
      });

      items.sort((a, b) => {
        if (this.anim && a.slabOrder !== b.slabOrder) return a.slabOrder - b.slabOrder;
        return a.viewZ - b.viewZ;
      });

      const lightDir = vecNorm([0.4, 0.65, 0.7]);
      const halfVec = vecNorm([lightDir[0], lightDir[1], lightDir[2] + 1]);

      for (const { b, isRot } of items) {
        const worldVerts = b.verts.map(v => isRot ? rotateVecAxis(v, this.anim.axis, this.anim.currentRad) : v);
        const viewVerts = worldVerts.map(v => rotateVecByQuat(v, this.camQuat));

        for (let fi = 0; fi < 6; fi++) {
          const fIdx = BOX_FACE_VERTS[fi].idx;
          const v0 = viewVerts[fIdx[0]];
          const v1 = viewVerts[fIdx[1]];
          const v2 = viewVerts[fIdx[2]];
          const v3 = viewVerts[fIdx[3]];
          const n = vecNorm(vecCross([v1[0] - v0[0], v1[1] - v0[1], v1[2] - v0[2]], [v2[0] - v0[0], v2[1] - v0[1], v2[2] - v0[2]]));
          const fc = [(v0[0] + v2[0]) * 0.5, (v0[1] + v2[1]) * 0.5, (v0[2] + v2[2]) * 0.5];
          if (n[0] * (-fc[0]) + n[1] * (-fc[1]) + n[2] * (camDist - fc[2]) <= 0) continue;

          const pts = [project(v0), project(v1), project(v2), project(v3)];
          ctx.beginPath();
          ctx.moveTo(pts[0][0], pts[0][1]);
          ctx.lineTo(pts[1][0], pts[1][1]);
          ctx.lineTo(pts[2][0], pts[2][1]);
          ctx.lineTo(pts[3][0], pts[3][1]);
          ctx.closePath();

          ctx.fillStyle = '#0c1018';
          ctx.fill();
          ctx.strokeStyle = isRot ? 'rgba(250, 204, 21, 0.5)' : 'rgba(0,0,0,0.85)';
          ctx.lineWidth = 1.2;
          ctx.stroke();

          if (b.ext[fi]) {
            // Brushed Golden-Chrome Mirror Sticker Plate!
            const mid = [
              (pts[0][0] + pts[1][0] + pts[2][0] + pts[3][0]) * 0.25,
              (pts[0][1] + pts[1][1] + pts[2][1] + pts[3][1]) * 0.25
            ];
            const insetPts = pts.map(p => [p[0] + (mid[0] - p[0]) * 0.1, p[1] + (mid[1] - p[1]) * 0.1]);
            const diff = Math.max(0, n[0] * lightDir[0] + n[1] * lightDir[1] + n[2] * lightDir[2]);
            const spec = Math.pow(Math.max(0, n[0] * halfVec[0] + n[1] * halfVec[1] + n[2] * halfVec[2]), 18);

            // Metallic gold gradient across the quad
            const grad = ctx.createLinearGradient(insetPts[0][0], insetPts[0][1], insetPts[2][0], insetPts[2][1]);
            const baseF = 0.52 + diff * 0.52;
            const hiF = Math.min(1.5, baseF + 0.25 + spec * 0.7);
            grad.addColorStop(0, shadeHex('#e2b84b', baseF));
            grad.addColorStop(0.5, shadeHex('#fef08a', hiF));
            grad.addColorStop(1, shadeHex('#b47d1e', baseF * 0.92));

            this.drawRoundedQuad(ctx, insetPts, 0.1);
            ctx.fillStyle = grad;
            ctx.fill();
            ctx.strokeStyle = 'rgba(255, 251, 220, 0.4)';
            ctx.lineWidth = 0.9;
            ctx.stroke();
          }
        }
      }
    }

    // -----------------------------------------------------------------------
    // RENDERER C: 3D Regular Tetrahedron Pyraminx
    // -----------------------------------------------------------------------
    renderPyraminx(ctx, cx, cy, baseScale) {
      const camDist = 7.6;
      const scale = baseScale * 1.02;
      const project = (pt) => {
        const z = camDist - pt[2];
        const f = scale / z;
        return [cx + pt[0] * f, cy - pt[1] * f, pt[2]];
      };
      const lightDir = vecNorm([0.35, 0.55, 0.76]);

      // Build render list of 36 triangles
      const tris = PYRA_GEOM.TRIANGLES.map(t => {
        const isRot = this.anim && (
          this.anim.isTip ? t.belongTip[this.anim.vertex] : t.belongLayer[this.anim.vertex]
        );
        let c = t.center;
        if (isRot) c = rotateVecArbitraryAxis(c, this.anim.axisVec, this.anim.currentRad);
        const vc = rotateVecByQuat(c, this.camQuat);

        let partOrder = 0;
        if (this.anim) {
          const va = rotateVecByQuat(this.anim.axisVec, this.camQuat);
          // Rotating part is on the +axisVec side; if va[2] > 0 it is closer to camera!
          partOrder = (isRot ? 1 : -1) * (va[2] >= 0 ? 1 : -1);
        }
        return { t, isRot, viewZ: vc[2], partOrder };
      });

      tris.sort((a, b) => {
        if (this.anim && a.partOrder !== b.partOrder) return a.partOrder - b.partOrder;
        return a.viewZ - b.viewZ;
      });

      for (const { t, isRot } of tris) {
        let n = t.normal;
        let c = t.center;
        if (isRot) {
          n = rotateVecArbitraryAxis(n, this.anim.axisVec, this.anim.currentRad);
          c = rotateVecArbitraryAxis(c, this.anim.axisVec, this.anim.currentRad);
        }
        const vn = rotateVecByQuat(n, this.camQuat);
        const vc = rotateVecByQuat(c, this.camQuat);
        if (vn[0] * (-vc[0]) + vn[1] * (-vc[1]) + vn[2] * (camDist - vc[2]) <= 0) continue;

        const basePts = t.pts.map(p => {
          const wp = isRot ? rotateVecArbitraryAxis(p, this.anim.axisVec, this.anim.currentRad) : p;
          return project(rotateVecByQuat(wp, this.camQuat));
        });
        const stickPts = t.stickerPts.map(p => {
          const wp = isRot ? rotateVecArbitraryAxis(p, this.anim.axisVec, this.anim.currentRad) : p;
          return project(rotateVecByQuat(wp, this.camQuat));
        });

        // Black plastic base triangle
        ctx.beginPath();
        ctx.moveTo(basePts[0][0], basePts[0][1]);
        ctx.lineTo(basePts[1][0], basePts[1][1]);
        ctx.lineTo(basePts[2][0], basePts[2][1]);
        ctx.closePath();
        ctx.fillStyle = isRot ? '#1a253a' : '#0d1320';
        ctx.fill();
        ctx.strokeStyle = isRot ? 'rgba(56, 189, 248, 0.5)' : 'rgba(0, 0, 0, 0.85)';
        ctx.lineWidth = 1.4;
        ctx.stroke();

        // Colored sticker triangle
        const diffuse = Math.max(0, vn[0] * lightDir[0] + vn[1] * lightDir[1] + vn[2] * lightDir[2]);
        const lightFactor = 0.68 + diffuse * 0.38;
        const hex = STICKER_HEX[this.state[t.idx]] || '#999999';

        ctx.beginPath();
        ctx.moveTo(stickPts[0][0], stickPts[0][1]);
        ctx.lineTo(stickPts[1][0], stickPts[1][1]);
        ctx.lineTo(stickPts[2][0], stickPts[2][1]);
        ctx.closePath();
        ctx.fillStyle = shadeHex(hex, lightFactor);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }
    }

    // -----------------------------------------------------------------------
    // RENDERER D: 3D Regular Dodecahedron Megaminx (12 Faces × 11 Stickers = 132)
    // -----------------------------------------------------------------------
    renderMegaminx(ctx, cx, cy, baseScale) {
      const Mega = PUZZLES['megaminx'];
      const G = Mega.GEOMETRY;
      const camDist = 6.2;
      const scale = baseScale * 1.48;
      const project = (pt) => {
        const z = camDist - pt[2];
        const f = scale / z;
        return [cx + pt[0] * f, cy - pt[1] * f, pt[2]];
      };
      const lightDir = vecNorm([0.35, 0.55, 0.76]);

      const rotSet = this.anim ? G.ROT_LAYER_STICKERS[this.anim.faceIdx] : null;
      const axisVec = this.anim ? this.anim.axisVec : null;

      // Build sortable render list of all 132 stickers
      const items = G.stickers.map(st => {
        const isRot = rotSet ? rotSet.has(st.idx) : false;
        let c = st.center;
        if (isRot) c = rotateVecArbitraryAxis(c, axisVec, this.anim.currentRad);
        const vc = rotateVecByQuat(c, this.camQuat);

        let partOrder = 0;
        if (this.anim) {
          const va = rotateVecByQuat(axisVec, this.camQuat);
          partOrder = (isRot ? 1 : -1) * (va[2] >= 0 ? 1 : -1);
        }
        return { st, isRot, viewZ: vc[2], partOrder };
      });

      items.sort((a, b) => {
        if (this.anim && a.partOrder !== b.partOrder) return a.partOrder - b.partOrder;
        return a.viewZ - b.viewZ;
      });

      for (const { st, isRot } of items) {
        let n = st.normal;
        let c = st.center;
        if (isRot) {
          n = rotateVecArbitraryAxis(n, axisVec, this.anim.currentRad);
          c = rotateVecArbitraryAxis(c, axisVec, this.anim.currentRad);
        }
        const vn = rotateVecByQuat(n, this.camQuat);
        const vc = rotateVecByQuat(c, this.camQuat);
        if (vn[0] * (-vc[0]) + vn[1] * (-vc[1]) + vn[2] * (camDist - vc[2]) <= 0) continue;

        const basePts = st.basePoly.map(p => {
          const wp = isRot ? rotateVecArbitraryAxis(p, axisVec, this.anim.currentRad) : p;
          return project(rotateVecByQuat(wp, this.camQuat));
        });
        const stickPts = st.stickerPoly.map(p => {
          const wp = isRot ? rotateVecArbitraryAxis(p, axisVec, this.anim.currentRad) : p;
          return project(rotateVecByQuat(wp, this.camQuat));
        });

        // Black plastic base polygon
        ctx.beginPath();
        ctx.moveTo(basePts[0][0], basePts[0][1]);
        for (let i = 1; i < basePts.length; i++) ctx.lineTo(basePts[i][0], basePts[i][1]);
        ctx.closePath();
        ctx.fillStyle = isRot ? '#182235' : '#0b101b';
        ctx.fill();
        ctx.strokeStyle = isRot ? 'rgba(56, 189, 248, 0.48)' : 'rgba(0, 0, 0, 0.85)';
        ctx.lineWidth = 1.2;
        ctx.stroke();

        // Colored sticker polygon
        const diffuse = Math.max(0, vn[0] * lightDir[0] + vn[1] * lightDir[1] + vn[2] * lightDir[2]);
        const lightFactor = 0.68 + diffuse * 0.38;
        const colCode = this.state[st.idx];
        const hex = Mega.COLOR_HEX[colCode] || '#999999';

        ctx.beginPath();
        ctx.moveTo(stickPts[0][0], stickPts[0][1]);
        for (let i = 1; i < stickPts.length; i++) ctx.lineTo(stickPts[i][0], stickPts[i][1]);
        ctx.closePath();
        ctx.fillStyle = shadeHex(hex, lightFactor);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
        ctx.lineWidth = 0.7;
        ctx.stroke();

        // Subtle face label on each of the 12 center pentagons
        if (st.type === 'center') {
          const mid = project(vc);
          const isLight = colCode === 'W' || colCode === 'Y' || colCode === 'BE' || colCode === 'LG' || colCode === 'GR';
          ctx.fillStyle = isLight ? 'rgba(15, 23, 42, 0.35)' : 'rgba(255, 255, 255, 0.38)';
          ctx.font = 'bold 10px Pretendard, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(Mega.FACE_NAMES[st.face], mid[0], mid[1]);
        }
      }
    }

    drawRoundedQuad(ctx, pts, ratio) {
      ctx.beginPath();
      for (let i = 0; i < 4; i++) {
        const prev = pts[(i + 3) % 4];
        const curr = pts[i];
        const next = pts[(i + 1) % 4];
        const p1x = curr[0] + (prev[0] - curr[0]) * ratio;
        const p1y = curr[1] + (prev[1] - curr[1]) * ratio;
        const p2x = curr[0] + (next[0] - curr[0]) * ratio;
        const p2y = curr[1] + (next[1] - curr[1]) * ratio;
        if (i === 0) ctx.moveTo(p1x, p1y);
        else ctx.lineTo(p1x, p1y);
        ctx.quadraticCurveTo(curr[0], curr[1], p2x, p2y);
      }
      ctx.closePath();
    }
  }

  // =========================================================================
  // 6. MAIN MULTI-PUZZLE APP CONTROLLER
  // =========================================================================
  class MultiRubiksApp {
    constructor() {
      this.audio = new CubeAudio();
      this.renderer = new MultiPuzzleRenderer(document.getElementById('cubeCanvas'));

      this.puzzleId = '3x3';
      this.puzzle = PUZZLES['3x3'];
      this.state = this.puzzle.createSolved();
      this.renderer.state = this.state;

      this.history = [];
      this.moveCount = 0;
      this.queue = [];
      this.isAnimating = false;
      this.speed = 1.2;

      this.solution = null;
      this.solutionStep = 0;
      this.solverMode = 'optimal'; // 'optimal' (minimum moves) | 'guided'
      this.isAutoPlaying = false;
      this.autoPlayTimer = null;

      this.currentTab = 'play';
      this.selectedColor = 'W';
      this.paintState = this.puzzle.createSolved();
      this.isMousePainting = false;

      this.cacheDOM();
      this.bindEvents();
      this.selectPuzzle('3x3');
      this.startRenderLoop();
    }

    cacheDOM() {
      this.elStatusPill = document.getElementById('cube-status-pill');
      this.elPuzzleBadge = document.getElementById('puzzle-badge-label');
      this.elMoveCount = document.getElementById('move-count-val');
      this.elDragHint = document.getElementById('drag-hint');

      this.elStepBanner = document.getElementById('step-banner');
      this.elBannerStage = document.getElementById('banner-stage');
      this.elBannerNotation = document.getElementById('banner-notation');
      this.elBannerDesc = document.getElementById('banner-desc');
      this.elBannerProgress = document.getElementById('banner-progress-fill');

      this.elTabPlay = document.getElementById('tab-play');
      this.elTabPaint = document.getElementById('tab-paint');
      this.elPanelPlay = document.getElementById('panel-play');
      this.elPanelPaint = document.getElementById('panel-paint');

      this.elMovePad = document.getElementById('move-pad');
      this.elManualHint = document.getElementById('manual-pad-hint');
      this.elSolverModeBar = document.getElementById('solver-mode-bar');
      this.elSolutionSummary = document.getElementById('solution-summary');
      this.elStagesList = document.getElementById('stages-list');
      this.btnStepStart = document.getElementById('btn-step-start');
      this.btnStepPrev = document.getElementById('btn-step-prev');
      this.btnStepPlay = document.getElementById('btn-step-play');
      this.btnStepNext = document.getElementById('btn-step-next');
      this.elSpeedSlider = document.getElementById('speed-slider');
      this.elSpeedLabel = document.getElementById('speed-label');

      this.elPaletteBar = document.getElementById('palette-bar');
      this.elCubeNet = document.getElementById('cube-net');
      this.elPaintHelp = document.getElementById('paint-help-text');
      this.elPaintMsg = document.getElementById('paint-validation-msg');
    }

    bindEvents() {
      // Puzzle Type Selector
      document.querySelectorAll('.pz-btn').forEach(btn => {
        btn.addEventListener('click', () => this.selectPuzzle(btn.dataset.puzzle));
      });

      // Tabs
      this.elTabPlay.addEventListener('click', () => this.switchTab('play'));
      this.elTabPaint.addEventListener('click', () => {
        if (this.puzzleId === 'mirror') {
          alert('🪞 미러 큐브는 모든 면이 메탈 골드 색상인 형상 퍼즐입니다!\n3D 모드에서 랜덤 섞기와 자동 맞추기를 즐겨보세요.');
          return;
        }
        this.switchTab('paint');
      });

      // Sound
      const soundBtn = document.getElementById('sound-toggle-btn');
      soundBtn.addEventListener('click', () => {
        this.audio.enabled = !this.audio.enabled;
        soundBtn.innerText = this.audio.enabled ? '🔊' : '🔇';
      });

      // Camera Presets
      document.querySelectorAll('.cam-btn').forEach(btn => {
        btn.addEventListener('click', () => this.renderer.setCameraPreset(btn.dataset.cam));
      });

      // Quick Actions
      document.getElementById('btn-scramble').addEventListener('click', () => this.scrambleCube());
      document.getElementById('btn-solve').addEventListener('click', () => this.computeAndLoadSolution(true));
      document.getElementById('btn-undo').addEventListener('click', () => this.undoMove());
      document.getElementById('btn-reset').addEventListener('click', () => this.resetCube());

      // Solver Mode Toggle (Minimum Moves Optimal vs Guided)
      document.querySelectorAll('.smode-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          this.solverMode = btn.dataset.smode;
          document.querySelectorAll('.smode-btn').forEach(b => b.classList.toggle('active', b === btn));
          if (this.solution && !this.puzzle.isSolved(this.state)) {
            this.computeAndLoadSolution(false);
          }
        });
      });

      // Keyboard Shortcuts
      window.addEventListener('keydown', (e) => {
        if (this.currentTab !== 'play') return;
        if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
        const k = e.key;
        if (this.puzzleId === 'pyraminx') {
          if (['U', 'L', 'R', 'B', 'u', 'l', 'r', 'b'].includes(k)) {
            e.preventDefault();
            this.stopAutoPlay();
            this.clearSolutionUI();
            this.enqueueMove(e.altKey ? k + "'" : k, { recordHistory: true });
          }
        } else {
          const ku = k.toUpperCase();
          if (['U', 'D', 'L', 'R', 'F', 'B'].includes(ku)) {
            e.preventDefault();
            this.stopAutoPlay();
            this.clearSolutionUI();
            this.enqueueMove(e.shiftKey ? ku + "'" : ku, { recordHistory: true });
          }
        }
        if (e.code === 'Space' && this.solution) { e.preventDefault(); this.toggleAutoPlay(); }
        else if (e.code === 'ArrowRight' && this.solution) { e.preventDefault(); this.stepForward(); }
        else if (e.code === 'ArrowLeft' && this.solution) { e.preventDefault(); this.stepBackward(); }
      });

      // Player Controls
      this.btnStepStart.addEventListener('click', () => this.jumpToSolutionStep(0));
      this.btnStepPrev.addEventListener('click', () => this.stepBackward());
      this.btnStepNext.addEventListener('click', () => this.stepForward());
      this.btnStepPlay.addEventListener('click', () => this.toggleAutoPlay());

      this.elSpeedSlider.addEventListener('input', (e) => {
        this.speed = parseFloat(e.target.value);
        this.elSpeedLabel.innerText = `${this.speed.toFixed(1)}x`;
      });

      window.addEventListener('pointerup', () => { this.isMousePainting = false; });

      // Paint Actions
      document.getElementById('btn-paint-solve').addEventListener('click', () => this.solvePaintedCube());
      document.getElementById('btn-paint-from-3d').addEventListener('click', () => {
        this.paintState = this.state.slice();
        this.refreshPaintNet();
        this.setPaintMsg('info', '📥 현재 3D 큐브 상태를 전개도로 가져왔습니다.');
      });
      document.getElementById('btn-paint-reset').addEventListener('click', () => {
        this.paintState = this.puzzle.createSolved();
        this.refreshPaintNet();
        this.renderer.state = this.paintState.slice();
        this.setPaintMsg('info', '🔄 완성된 큐브 상태로 초기화되었습니다.');
      });
    }

    // =========================================================================
    // PUZZLE TYPE SWITCHING
    // =========================================================================
    selectPuzzle(id) {
      if (!PUZZLES[id]) return;
      this.stopAutoPlay();
      this.queue = [];
      this.renderer.anim = null;
      this.isAnimating = false;

      this.puzzleId = id;
      this.puzzle = PUZZLES[id];
      this.renderer.puzzleId = id;

      this.state = this.puzzle.createSolved();
      this.renderer.state = this.state;
      if (id === 'mirror') {
        this.renderer.mirrorBlocks = createMirrorBlocks();
      }

      this.history = [];
      this.moveCount = 0;

      // Update selector buttons
      document.querySelectorAll('.pz-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.puzzle === id);
      });

      // Disable paint tab visually for Mirror Cube
      this.elTabPaint.style.opacity = id === 'mirror' ? '0.45' : '1';
      if (id === 'mirror' && this.currentTab === 'paint') {
        this.switchTab('play');
      }

      // Update badges & hints
      this.elPuzzleBadge.innerText = this.puzzle.name;
      if (id === 'megaminx') {
        this.elDragHint.innerText = '🖱️ 드래그하여 360° 정십이면체 회전 · 키보드 U/F/R/L/B/D (+Shift 반시계 72°)';
        this.elManualHint.innerText = '12면 오각형 ±72° 회전';
      } else if (id === 'pyraminx') {
        this.elDragHint.innerText = '🖱️ 드래그하여 360° 회전 · 대문자 U/L/R/B(큰 층), 소문자 u/l/r/b(꼭짓점 팁)';
        this.elManualHint.innerText = '큰 층(U/L/R/B) · 팁(u/l/r/b) 120°';
      } else if (id === '4x4') {
        this.elDragHint.innerText = '🖱️ 드래그하여 360° 회전 · 키보드 U/D/L/R/F/B · Wide 2줄 회전 지원';
        this.elManualHint.innerText = '외곽 1줄 & 2줄(Uw/Rw/Fw)';
      } else {
        this.elDragHint.innerText = '🖱️ 드래그하여 360° 시점 회전 · 키보드 U/D/L/R/F/B (+Shift 반시계)';
        this.elManualHint.innerText = "시계(기본) / 반시계(')";
      }

      // Show Optimal vs Guided toggle only for puzzles that have a Guided mode (3x3, Mirror, 4x4)
      if (this.elSolverModeBar) {
        this.elSolverModeBar.classList.toggle('hidden', !this.puzzle.supportsGuidedMode);
      }

      // Auto-tune comfortable default playback speed
      if (id === 'megaminx') {
        this.speed = 4.2;
      } else if (id === '4x4') {
        this.speed = 2.4;
      } else {
        this.speed = 1.1;
      }
      this.elSpeedSlider.value = this.speed;
      this.elSpeedLabel.innerText = `${this.speed.toFixed(1)}x`;

      this.buildManualMovePad();
      this.clearSolutionUI();
      this.updateStatusUI();

      if (this.currentTab === 'paint') {
        this.paintState = this.state.slice();
        this.buildPaintUI();
      }
    }

    buildManualMovePad() {
      this.elMovePad.innerHTML = '';
      const clsMap = {
        U: 'mv-u', D: 'mv-d', F: 'mv-f', B: 'mv-b', R: 'mv-r', L: 'mv-l',
        Uw: 'mv-w', Rw: 'mv-w', Fw: 'mv-w'
      };
      const pyraMap = { U: 'mv-pyra-u', u: 'mv-pyra-u', L: 'mv-pyra-l', l: 'mv-pyra-l', R: 'mv-pyra-r', r: 'mv-pyra-r', B: 'mv-pyra-b', b: 'mv-pyra-b' };

      this.elMovePad.style.gridTemplateColumns = this.puzzleId === 'pyraminx' ? 'repeat(2, 1fr)' : 'repeat(3, 1fr)';

      for (const pair of this.puzzle.manualMoves) {
        const pairEl = document.createElement('div');
        pairEl.className = 'move-pair';
        for (const m of pair) {
          const btn = document.createElement('button');
          const base = m.replace(/['2]$/, '');
          const colorCls = this.puzzleId === 'pyraminx' ? (pyraMap[base] || 'mv-u') : (clsMap[base] || 'mv-w');
          btn.className = `mv-btn ${colorCls}`;
          btn.innerText = m;
          btn.title = this.puzzle.describeMoveKo(m);
          btn.addEventListener('click', () => {
            this.stopAutoPlay();
            this.clearSolutionUI();
            this.enqueueMove(m, { recordHistory: true });
          });
          pairEl.appendChild(btn);
        }
        this.elMovePad.appendChild(pairEl);
      }
    }

    switchTab(tab) {
      this.stopAutoPlay();
      this.currentTab = tab;
      this.elTabPlay.classList.toggle('active', tab === 'play');
      this.elTabPaint.classList.toggle('active', tab === 'paint');
      this.elPanelPlay.classList.toggle('hidden', tab !== 'play');
      this.elPanelPaint.classList.toggle('hidden', tab !== 'paint');

      if (tab === 'paint') {
        this.queue = [];
        this.renderer.anim = null;
        this.isAnimating = false;
        this.paintState = this.state.slice();
        this.buildPaintUI();
        this.renderer.state = this.paintState;
        this.elStepBanner.classList.add('hidden');
      } else {
        this.renderer.state = this.state;
        this.updateStatusUI();
      }
    }

    // =========================================================================
    // ANIMATED MOVE EXECUTION (Works for 2x2, 3x3, 4x4, Mirror, & Pyraminx!)
    // =========================================================================
    getAnimSpec(move) {
      if (this.puzzleId === 'megaminx') {
        const Mega = PUZZLES['megaminx'];
        const base = move.replace(/2?'?$/, '');
        const faceIdx = Mega.FACE_INDEX[base];
        const axisVec = Mega.GEOMETRY.normals[faceIdx];
        // CW looking from +normal toward origin is -72° (-2pi/5)
        let steps = 1;
        if (move.endsWith("2'")) steps = -2;
        else if (move.endsWith('2')) steps = 2;
        else if (move.endsWith("'")) steps = -1;
        return {
          isMega: true,
          faceIdx,
          axisVec,
          targetRad: -steps * (2 * Math.PI / 5),
          currentRad: 0,
          isDouble: Math.abs(steps) === 2
        };
      }

      if (this.puzzleId === 'pyraminx') {
        const base = move[0];
        const isTip = base === base.toLowerCase();
        const vertex = base.toUpperCase();
        const isPrime = move.endsWith("'");
        // CW looking from vertex toward center is -120° around +axisVec!
        const targetRad = (isPrime ? 1 : -1) * (2 * Math.PI / 3);
        return {
          isPyra: true,
          isTip,
          vertex,
          axisVec: PYRA_GEOM.AXES[vertex],
          targetRad,
          currentRad: 0,
          isDouble: false
        };
      }

      const isDouble = move.endsWith('2');
      const isPrime = move.endsWith("'");
      const base = move.replace(/['2]$/, '');
      const angleFactor = isDouble ? 2 : isPrime ? -1 : 1;

      if (this.puzzleId === '4x4') {
        const sp = PUZZLES['4x4'].MOVE_SPECS[base];
        return {
          axis: sp.axis,
          layers: sp.layers,
          targetRad: sp.cwSign * angleFactor * (Math.PI * 0.5),
          currentRad: 0,
          isDouble
        };
      }

      // 2x2, 3x3, Mirror
      const sp = CUBE_AXIS_3[base];
      const N = this.puzzleId === '2x2' ? 2 : 3;
      const layerVal = sp.layer * ((N - 1) * 0.5);
      return {
        axis: sp.axis,
        layers: [layerVal],
        targetRad: sp.cwSign * angleFactor * (Math.PI * 0.5),
        currentRad: 0,
        isDouble
      };
    }

    enqueueMove(move, opts = {}) {
      this.queue.push({ move, ...opts });
      if (!this.isAnimating) this.processQueue();
    }

    processQueue() {
      if (this.queue.length === 0) {
        this.isAnimating = false;
        return;
      }
      this.isAnimating = true;
      const item = this.queue.shift();
      const { move, durationMs, recordHistory, onComplete, silent } = item;

      const animSpec = this.getAnimSpec(move);
      const baseMs = durationMs || Math.round((animSpec.isDouble ? 280 : 200) / this.speed);
      const startTime = performance.now();

      if (!silent) this.audio.playTurn(animSpec.isDouble, !!animSpec.isPyra);
      this.renderer.anim = animSpec;

      const stepAnim = (now) => {
        if (!this.renderer.anim) return;
        const rawT = Math.min(1, (now - startTime) / Math.max(30, baseMs));
        const eased = rawT < 0.5 ? 4 * rawT * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 3) / 2;
        this.renderer.anim.currentRad = animSpec.targetRad * eased;

        if (rawT < 1) {
          requestAnimationFrame(stepAnim);
        } else {
          this.renderer.anim = null;
          this.state = this.puzzle.applyMove(this.state, move);
          this.renderer.state = this.state;
          if (this.puzzleId === 'mirror') {
            applyMirrorMove(this.renderer.mirrorBlocks, move);
          }
          if (recordHistory) {
            this.history.push(move);
            this.moveCount++;
          }
          this.updateStatusUI();
          if (onComplete) onComplete();
          this.processQueue();
        }
      };

      requestAnimationFrame(stepAnim);
    }

    scrambleCube() {
      this.stopAutoPlay();
      this.clearSolutionUI();
      this.queue = [];
      this.renderer.anim = null;
      this.isAnimating = false;

      const scramble = this.puzzle.generateScramble();
      this.history = [];
      this.moveCount = 0;

      const dur = this.puzzleId === 'megaminx' ? 40 : this.puzzleId === '4x4' ? 45 : 65;
      for (const m of scramble) {
        this.enqueueMove(m, { durationMs: dur, recordHistory: true, silent: false });
      }
    }

    undoMove() {
      if (this.isAnimating || this.history.length === 0) return;
      this.stopAutoPlay();
      this.clearSolutionUI();
      const last = this.history.pop();
      this.moveCount = Math.max(0, this.moveCount - 1);
      this.enqueueMove(this.puzzle.invertMove(last), { recordHistory: false });
    }

    resetCube() {
      this.stopAutoPlay();
      this.clearSolutionUI();
      this.queue = [];
      this.renderer.anim = null;
      this.isAnimating = false;
      this.state = this.puzzle.createSolved();
      this.renderer.state = this.state;
      if (this.puzzleId === 'mirror') {
        this.renderer.mirrorBlocks = createMirrorBlocks();
      }
      this.history = [];
      this.moveCount = 0;
      this.updateStatusUI();
    }

    // =========================================================================
    // SOLUTION PLAYER
    // =========================================================================
    computeAndLoadSolution(autoStart = true) {
      if (this.isAnimating) return;
      this.stopAutoPlay();

      if (this.puzzle.isSolved(this.state)) {
        this.elSolutionSummary.innerText = '이미 완성됨!';
        this.elStagesList.innerHTML = `<div class="empty-guide">🎉 큐브가 이미 완벽하게 맞춰져 있습니다! <strong>🎲 랜덤 섞기</strong>를 눌러보세요.</div>`;
        this.celebrate();
        return;
      }

      this.elSolutionSummary.innerText = '⚡ 최소 수 계산 중...';

      setTimeout(() => {
        const res = this.puzzle.solve(this.state, { mode: this.solverMode });
        if (!res.success) {
          this.elSolutionSummary.innerText = '오류';
          alert('❌ 해법 계산 오류: ' + res.error);
          return;
        }

        const flatSteps = [];
        for (const st of res.stages) {
          for (const m of st.moves) {
            flatSteps.push({
              move: m,
              stageId: st.id,
              stageTitle: st.title,
              descKo: this.puzzle.describeMoveKo(m)
            });
          }
        }

        this.solution = {
          startState: this.state.slice(),
          startMirrorBlocks: this.puzzleId === 'mirror'
            ? this.renderer.mirrorBlocks.map(b => ({
                gx: b.gx, gy: b.gy, gz: b.gz,
                verts: b.verts.map(v => v.slice()),
                center: b.center.slice(),
                ext: b.ext.slice()
              }))
            : null,
          stages: res.stages,
          steps: flatSteps,
          totalMoves: flatSteps.length
        };
        this.solutionStep = 0;

        this.renderSolutionStages();
        this.updateSolutionPlayerUI();
        if (autoStart) this.startAutoPlay();
      }, 15);
    }

    clearSolutionUI() {
      this.solution = null;
      this.solutionStep = 0;
      this.elStepBanner.classList.add('hidden');
      this.elSolutionSummary.innerText = '대기 중';
      this.btnStepStart.disabled = true;
      this.btnStepPrev.disabled = true;
      this.btnStepPlay.disabled = true;
      this.btnStepNext.disabled = true;
      this.btnStepPlay.classList.remove('playing');
      this.btnStepPlay.innerText = '▶ 자동 재생';
      this.elStagesList.innerHTML = `
        <div class="empty-guide">
          <p>🎲 <strong>랜덤 섞기</strong> 후 <strong>🧩 자동 맞추기</strong>를 누르거나,</p>
          <p>상단에서 <strong>2×2 · 3×3 · 4×4 · 미러 · 피라밍크스</strong>를 자유롭게 골라보세요!</p>
        </div>`;
    }

    renderSolutionStages() {
      if (!this.solution) return;
      this.elStagesList.innerHTML = '';
      let globalIdx = 0;

      for (const st of this.solution.stages) {
        const block = document.createElement('div');
        block.className = 'stage-block';
        block.dataset.stageId = st.id;

        const head = document.createElement('div');
        head.className = 'stage-block-head';
        head.innerHTML = `<span>${st.title}</span><span>${st.moves.length}회</span>`;
        block.appendChild(head);

        const chipsWrap = document.createElement('div');
        chipsWrap.className = 'move-chips';

        for (const m of st.moves) {
          const stepNum = globalIdx;
          const chip = document.createElement('button');
          chip.className = 'move-chip';
          chip.dataset.step = stepNum;
          chip.innerText = m;
          chip.title = `${stepNum + 1}번째: ${this.puzzle.describeMoveKo(m)}`;
          chip.addEventListener('click', () => this.jumpToSolutionStep(stepNum + 1));
          chipsWrap.appendChild(chip);
          globalIdx++;
        }

        block.appendChild(chipsWrap);
        this.elStagesList.appendChild(block);
      }
    }

    updateSolutionPlayerUI() {
      if (!this.solution) return;
      const total = this.solution.totalMoves;
      const cur = this.solutionStep;

      this.elSolutionSummary.innerText = `${cur} / ${total}회`;
      this.btnStepStart.disabled = cur === 0;
      this.btnStepPrev.disabled = cur === 0;
      this.btnStepNext.disabled = cur >= total;
      this.btnStepPlay.disabled = total === 0;

      const activeIdx = Math.min(cur, total - 1);
      const activeStageId = this.solution.steps[activeIdx]?.stageId;

      this.elStagesList.querySelectorAll('.stage-block').forEach(b => {
        b.classList.toggle('active-stage', parseInt(b.dataset.stageId, 10) === activeStageId && cur < total);
      });

      this.elStagesList.querySelectorAll('.move-chip').forEach(ch => {
        const idx = parseInt(ch.dataset.step, 10);
        ch.classList.toggle('done', idx < cur);
        ch.classList.toggle('current', idx === cur && cur < total);
        if (idx === cur && cur < total) ch.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      });

      if (cur < total) {
        const stepInfo = this.solution.steps[cur];
        this.elStepBanner.classList.remove('hidden');
        this.elBannerStage.innerText = `${stepInfo.stageTitle} (${cur + 1} / ${total})`;
        this.elBannerNotation.innerText = stepInfo.move;
        this.elBannerDesc.innerText = stepInfo.descKo;
        this.elBannerProgress.style.width = `${(cur / total) * 100}%`;
      } else {
        this.elStepBanner.classList.remove('hidden');
        this.elBannerStage.innerText = '🎉 모든 단계 완료!';
        this.elBannerNotation.innerText = 'OK';
        this.elBannerDesc.innerText = `총 ${total}회 회전으로 ${this.puzzle.name} 완성!`;
        this.elBannerProgress.style.width = '100%';
      }
    }

    stepForward() {
      if (!this.solution || this.isAnimating) return;
      if (this.solutionStep >= this.solution.totalMoves) {
        this.stopAutoPlay();
        return;
      }
      const stepInfo = this.solution.steps[this.solutionStep];
      this.solutionStep++;
      this.updateSolutionPlayerUI();

      this.enqueueMove(stepInfo.move, {
        recordHistory: false,
        onComplete: () => {
          this.moveCount++;
          this.elMoveCount.innerText = this.moveCount;
          if (this.solutionStep >= this.solution.totalMoves) {
            this.stopAutoPlay();
            this.updateSolutionPlayerUI();
            this.celebrate();
          } else if (this.isAutoPlaying) {
            const delay = Math.round(75 / this.speed);
            this.autoPlayTimer = setTimeout(() => this.stepForward(), delay);
          }
        }
      });
    }

    stepBackward() {
      if (!this.solution || this.isAnimating || this.solutionStep <= 0) return;
      this.stopAutoPlay();
      this.solutionStep--;
      const stepInfo = this.solution.steps[this.solutionStep];
      this.updateSolutionPlayerUI();
      this.enqueueMove(this.puzzle.invertMove(stepInfo.move), { recordHistory: false });
    }

    jumpToSolutionStep(targetStep) {
      if (!this.solution) return;
      this.stopAutoPlay();
      this.queue = [];
      this.renderer.anim = null;
      this.isAnimating = false;

      const clamped = Math.max(0, Math.min(this.solution.totalMoves, targetStep));
      let st = this.solution.startState.slice();
      let mb = this.solution.startMirrorBlocks
        ? this.solution.startMirrorBlocks.map(b => ({
            gx: b.gx, gy: b.gy, gz: b.gz,
            verts: b.verts.map(v => v.slice()),
            center: b.center.slice(),
            ext: b.ext.slice()
          }))
        : null;

      for (let i = 0; i < clamped; i++) {
        const mv = this.solution.steps[i].move;
        st = this.puzzle.applyMove(st, mv);
        if (mb) applyMirrorMove(mb, mv);
      }

      this.state = st;
      this.renderer.state = st;
      if (mb) this.renderer.mirrorBlocks = mb;
      this.solutionStep = clamped;
      this.updateStatusUI();
      this.updateSolutionPlayerUI();
    }

    toggleAutoPlay() {
      if (this.isAutoPlaying) {
        this.stopAutoPlay();
      } else {
        if (this.solution && this.solutionStep >= this.solution.totalMoves) {
          this.jumpToSolutionStep(0);
        }
        this.startAutoPlay();
      }
    }

    startAutoPlay() {
      if (!this.solution || this.solutionStep >= this.solution.totalMoves) return;
      this.isAutoPlaying = true;
      this.btnStepPlay.classList.add('playing');
      this.btnStepPlay.innerText = '⏸ 일시정지';
      this.updateStatusUI();
      this.stepForward();
    }

    stopAutoPlay() {
      this.isAutoPlaying = false;
      if (this.autoPlayTimer) {
        clearTimeout(this.autoPlayTimer);
        this.autoPlayTimer = null;
      }
      if (this.btnStepPlay) {
        this.btnStepPlay.classList.remove('playing');
        this.btnStepPlay.innerText = '▶ 자동 재생';
      }
      this.updateStatusUI();
    }

    updateStatusUI() {
      this.elMoveCount.innerText = this.moveCount;
      const solved = this.puzzle.isSolved(this.state);
      this.elStatusPill.classList.remove('solved', 'scrambled', 'solving');
      if (this.isAutoPlaying) {
        this.elStatusPill.classList.add('solving');
        this.elStatusPill.innerText = '🤖 자동 해법 실행 중...';
      } else if (solved) {
        this.elStatusPill.classList.add('solved');
        this.elStatusPill.innerText = '✨ 완성된 상태';
      } else {
        this.elStatusPill.classList.add('scrambled');
        this.elStatusPill.innerText = '🧩 섞인 상태 (맞추기 가능)';
      }
    }

    celebrate() {
      this.audio.playVictory();
      if (typeof confetti === 'function') {
        confetti({ particleCount: 100, spread: 75, origin: { x: 0.35, y: 0.6 } });
      }
    }

    // =========================================================================
    // MULTI-PUZZLE PAINT INPUT MODE (2×2, 3×3, 4×4, Pyraminx, & Megaminx!)
    // =========================================================================
    buildPaintUI() {
      const isPyra = this.puzzleId === 'pyraminx';
      const isMega = this.puzzleId === 'megaminx';
      const colors = isMega
        ? [
            { code: 'W', name: '흰' }, { code: 'G', name: '초록' }, { code: 'R', name: '빨강' },
            { code: 'B', name: '파랑' }, { code: 'Y', name: '노랑' }, { code: 'P', name: '보라' },
            { code: 'LG', name: '연두' }, { code: 'O', name: '주황' }, { code: 'LB', name: '하늘' },
            { code: 'BE', name: '베이지' }, { code: 'PK', name: '분홍' }, { code: 'GR', name: '회색' }
          ]
        : isPyra
          ? [
              { code: 'G', name: '초록' }, { code: 'B', name: '파랑' },
              { code: 'R', name: '빨강' }, { code: 'Y', name: '노랑' }
            ]
          : [
              { code: 'W', name: '흰색' }, { code: 'Y', name: '노랑' },
              { code: 'G', name: '초록' }, { code: 'B', name: '파랑' },
              { code: 'R', name: '빨강' }, { code: 'O', name: '주황' }
            ];

      if (!colors.some(c => c.code === this.selectedColor)) {
        this.selectedColor = colors[0].code;
      }

      // Build Palette
      this.elPaletteBar.innerHTML = '';
      this.elPaletteBar.style.gridTemplateColumns = isMega ? 'repeat(4, 1fr)' : isPyra ? 'repeat(2, 1fr)' : 'repeat(3, 1fr)';
      for (const c of colors) {
        const btn = document.createElement('button');
        btn.className = 'pal-btn' + (c.code === this.selectedColor ? ' active' : '');
        btn.dataset.color = c.code;
        btn.innerHTML = `<span class="swatch sw-${c.code}"></span>${c.name} <em id="cnt-${c.code}">0</em>`;
        btn.addEventListener('click', () => {
          this.elPaletteBar.querySelectorAll('.pal-btn').forEach(b => b.classList.remove('active'));
          btn.classList.add('active');
          this.selectedColor = c.code;
        });
        this.elPaletteBar.appendChild(btn);
      }

      // Build Net
      this.elCubeNet.innerHTML = '';
      this.elCubeNet.className = isMega ? 'cube-net megaminx-net' : isPyra ? 'cube-net pyraminx-net' : 'cube-net';

      if (isMega) {
        this.elPaintHelp.innerHTML = '메가밍크스 12면 오각형 전개도입니다. 중앙 색상은 고정되며 각 색상은 정확히 <strong>11개</strong>씩 있어야 합니다!';
        this.buildMegaminxPaintNet();
      } else if (isPyra) {
        this.elPaintHelp.innerHTML = '피라밍크스의 4개 삼각형 면(<strong>앞·오른·왼·아래</strong>)을 클릭해 실제 색상을 칠하세요. 각 색상은 정확히 9개씩이어야 합니다!';
        this.buildPyraminxPaintNet();
      } else {
        const N = this.puzzle.n;
        const perColor = N * N;
        this.elPaintHelp.innerHTML = N === 3
          ? '손에 든 3×3 큐브를 <strong>윗면=흰색, 앞면=초록색</strong>으로 잡고 칠하세요 (중앙 색상 고정).'
          : `손에 든 ${N}×${N} 큐브의 각 면을 클릭/드래그하여 칠하세요. 모든 색상은 각각 <strong>${perColor}개</strong>씩 있어야 합니다!`;
        this.buildNxNPaintNet(N);
      }

      this.refreshPaintNet();
      this.setPaintMsg('info', '✅ 색칠이 끝나면 아래 버튼을 눌러 즉시 해법을 계산하세요!');
    }

    buildNxNPaintNet(N) {
      const N2 = N * N;
      const faceOrder = [
        { code: 'U', offset: 0 * N2 },
        { code: 'L', offset: 4 * N2 },
        { code: 'F', offset: 2 * N2 },
        { code: 'R', offset: 1 * N2 },
        { code: 'B', offset: 5 * N2 },
        { code: 'D', offset: 3 * N2 }
      ];

      for (const f of faceOrder) {
        const faceEl = document.createElement('div');
        faceEl.className = `net-face grid-${N}`;
        faceEl.dataset.face = f.code;

        for (let i = 0; i < N2; i++) {
          const idx = f.offset + i;
          const cell = document.createElement('div');
          cell.className = 'net-cell';
          cell.dataset.idx = idx;

          // Only 3x3 has a single immovable center sticker (index 4)
          if (N === 3 && i === 4) {
            cell.classList.add('center-fixed');
            cell.innerText = f.code;
          } else {
            cell.addEventListener('pointerdown', (e) => {
              e.preventDefault();
              this.isMousePainting = true;
              this.paintSticker(idx);
            });
            cell.addEventListener('pointerenter', () => {
              if (this.isMousePainting) this.paintSticker(idx);
            });
          }
          faceEl.appendChild(cell);
        }
        this.elCubeNet.appendChild(faceEl);
      }
    }

    buildPyraminxPaintNet() {
      const faceMeta = [
        { label: '앞면 (F · 초록)', offset: 0 },
        { label: '오른면 (R · 파랑)', offset: 9 },
        { label: '왼면 (L · 빨강)', offset: 18 },
        { label: '아랫면 (D · 노랑)', offset: 27 }
      ];

      // 2D SVG equilateral triangle subdivision (width 120, height 104)
      const A = [60, 4], B = [4, 100], C = [116, 100];
      const bPt = (r, c) => {
        const wA = (3 - r) / 3, wB = (r - c) / 3, wC = c / 3;
        return `${(wA * A[0] + wB * B[0] + wC * C[0]).toFixed(1)},${(wA * A[1] + wB * B[1] + wC * C[1]).toFixed(1)}`;
      };
      const localTris = [
        [[0, 0], [1, 0], [1, 1]],
        [[1, 0], [2, 0], [2, 1]],
        [[1, 0], [2, 1], [1, 1]],
        [[1, 1], [2, 1], [2, 2]],
        [[2, 0], [3, 0], [3, 1]],
        [[2, 0], [3, 1], [2, 1]],
        [[2, 1], [3, 1], [3, 2]],
        [[2, 1], [3, 2], [2, 2]],
        [[2, 2], [3, 2], [3, 3]]
      ];

      const SVG_NS = 'http://www.w3.org/2000/svg';
      for (const fm of faceMeta) {
        const box = document.createElement('div');
        box.className = 'pyra-face-box';
        const lbl = document.createElement('div');
        lbl.className = 'pyra-face-label';
        lbl.innerText = fm.label;
        box.appendChild(lbl);

        const svg = document.createElementNS(SVG_NS, 'svg');
        svg.setAttribute('viewBox', '0 0 120 104');
        svg.setAttribute('class', 'pyra-face-svg');

        localTris.forEach((tri, ti) => {
          const idx = fm.offset + ti;
          const poly = document.createElementNS(SVG_NS, 'polygon');
          poly.setAttribute('points', tri.map(([r, c]) => bPt(r, c)).join(' '));
          poly.setAttribute('class', 'pyra-tri');
          poly.dataset.idx = idx;
          poly.addEventListener('pointerdown', (e) => {
            e.preventDefault();
            this.isMousePainting = true;
            this.paintSticker(idx);
          });
          poly.addEventListener('pointerenter', () => {
            if (this.isMousePainting) this.paintSticker(idx);
          });
          svg.appendChild(poly);
        });

        box.appendChild(svg);
        this.elCubeNet.appendChild(box);
      }
    }

    buildMegaminxPaintNet() {
      const Mega = PUZZLES['megaminx'];
      const SVG_NS = 'http://www.w3.org/2000/svg';
      const cx = 50, cy = 50, R = 44, rIn = R * 0.44;
      // 5 outer vertices CW starting from top (-90°)
      const V = [], inner = [], eA = [], eB = [];
      for (let k = 0; k < 5; k++) {
        const ang = -Math.PI * 0.5 + (k * 2 * Math.PI) / 5;
        V.push([cx + R * Math.cos(ang), cy + R * Math.sin(ang)]);
        inner.push([cx + rIn * Math.cos(ang), cy + rIn * Math.sin(ang)]);
      }
      for (let k = 0; k < 5; k++) {
        const a = V[k], b = V[(k + 1) % 5];
        eA.push([a[0] + (b[0] - a[0]) * 0.31, a[1] + (b[1] - a[1]) * 0.31]);
        eB.push([a[0] + (b[0] - a[0]) * 0.69, a[1] + (b[1] - a[1]) * 0.69]);
      }
      const ptsStr = (arr) => arr.map(p => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');

      const localPolys = [inner]; // 0: center
      for (let k = 0; k < 5; k++) localPolys.push([V[k], eA[k], inner[k], eB[(k + 4) % 5]]); // 1..5 corners
      for (let k = 0; k < 5; k++) localPolys.push([eA[k], eB[k], inner[(k + 1) % 5], inner[k]]); // 6..10 edges

      for (let f = 0; f < 12; f++) {
        const box = document.createElement('div');
        box.className = 'mega-face-box';
        const lbl = document.createElement('div');
        lbl.className = 'pyra-face-label';
        lbl.innerText = `${Mega.FACE_NAMES[f]} (${Mega.FACE_KO[Mega.FACE_NAMES[f]].match(/\(([^)]+)\)/)?.[1] || ''})`;
        box.appendChild(lbl);

        const svg = document.createElementNS(SVG_NS, 'svg');
        svg.setAttribute('viewBox', '0 0 100 100');
        svg.setAttribute('class', 'mega-face-svg');

        localPolys.forEach((pts, localIdx) => {
          const idx = f * 11 + localIdx;
          const poly = document.createElementNS(SVG_NS, 'polygon');
          poly.setAttribute('points', ptsStr(pts));
          poly.setAttribute('class', 'mega-poly' + (localIdx === 0 ? ' center-fixed' : ''));
          poly.dataset.idx = idx;
          if (localIdx !== 0) {
            poly.addEventListener('pointerdown', (e) => {
              e.preventDefault();
              this.isMousePainting = true;
              this.paintSticker(idx);
            });
            poly.addEventListener('pointerenter', () => {
              if (this.isMousePainting) this.paintSticker(idx);
            });
          }
          svg.appendChild(poly);
        });

        box.appendChild(svg);
        this.elCubeNet.appendChild(box);
      }
    }

    paintSticker(idx) {
      if (this.paintState[idx] === this.selectedColor) return;
      this.paintState[idx] = this.selectedColor;
      this.renderer.state = this.paintState;
      this.refreshPaintNet();
      this.audio.playTurn(false, this.puzzleId === 'pyraminx');
    }

    refreshPaintNet() {
      const isPyra = this.puzzleId === 'pyraminx';
      const isMega = this.puzzleId === 'megaminx';
      const Mega = PUZZLES['megaminx'];
      const targetPerColor = isMega ? 11 : isPyra ? 9 : this.puzzle.n * this.puzzle.n;
      const counts = isMega
        ? Object.fromEntries(Mega.FACE_COLORS.map(c => [c, 0]))
        : isPyra ? { G: 0, B: 0, R: 0, Y: 0 } : { W: 0, Y: 0, G: 0, B: 0, R: 0, O: 0 };

      if (isMega) {
        this.elCubeNet.querySelectorAll('.mega-poly').forEach(poly => {
          const idx = parseInt(poly.dataset.idx, 10);
          const col = this.paintState[idx];
          if (counts.hasOwnProperty(col)) counts[col]++;
          poly.setAttribute('fill', Mega.COLOR_HEX[col] || '#999');
        });
      } else if (isPyra) {
        this.elCubeNet.querySelectorAll('.pyra-tri').forEach(poly => {
          const idx = parseInt(poly.dataset.idx, 10);
          const col = this.paintState[idx];
          if (counts.hasOwnProperty(col)) counts[col]++;
          poly.setAttribute('fill', STICKER_HEX[col] || '#999');
        });
      } else {
        this.elCubeNet.querySelectorAll('.net-cell').forEach(cell => {
          const idx = parseInt(cell.dataset.idx, 10);
          const col = this.paintState[idx];
          if (counts.hasOwnProperty(col)) counts[col]++;
          cell.classList.remove('c-W', 'c-Y', 'c-G', 'c-B', 'c-R', 'c-O');
          cell.classList.add('c-' + col);
        });
      }

      for (const [col, cnt] of Object.entries(counts)) {
        const el = document.getElementById('cnt-' + col);
        if (el) {
          el.innerText = cnt;
          el.className = cnt === targetPerColor ? 'ok' : 'bad';
        }
      }
    }

    setPaintMsg(type, text) {
      this.elPaintMsg.className = `validation-msg ${type}`;
      this.elPaintMsg.innerText = text;
    }

    solvePaintedCube() {
      const check = this.puzzle.validate(this.paintState);
      if (!check.valid) {
        this.setPaintMsg('error', '⚠️ ' + check.error);
        return;
      }
      this.setPaintMsg('success', '✅ 유효한 큐브입니다! 3D 해법 화면으로 전환합니다...');
      this.state = this.paintState.slice();
      this.renderer.state = this.state;
      this.history = [];
      this.moveCount = 0;
      this.switchTab('play');
      this.computeAndLoadSolution(true);
    }

    startRenderLoop() {
      const loop = () => {
        this.renderer.render();
        requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    window.rubiksApp = new MultiRubiksApp();
    // Pre-warm Kociemba pruning tables silently in background so 1st optimal solve is instant!
    if (window.KociembaSolver && typeof window.KociembaSolver.initTables === 'function') {
      setTimeout(() => {
        try { window.KociembaSolver.initTables(); } catch (_) {}
      }, 500);
    }
  });
})();
