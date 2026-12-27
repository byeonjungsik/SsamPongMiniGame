/**
 * 🧊 쌈뽕 3×3 루빅스 큐브 3D 렌더러 & 인터랙티브 솔버 컨트롤러
 * - 순수 HTML5 Canvas 3D 엔진 (외부 라이브러리 불필요, 오프라인 100% 작동)
 * - 쿼터니언 기반 360° 자유 시점 회전 (짐벌락 없음)
 * - 슬라이스 분리형 정밀 Z-정렬 (면 회전 중 겹침/깨짐 제로)
 * - Web Audio API 스피드큐브 타격음 & 완성 팡파레
 * - 7단계 해법 플레이어 & 실제 큐브 색칠 입력(전개도) 모드
 */

(function () {
  'use strict';

  const E = window.RubiksEngine;

  // =========================================================================
  // 1. WEB AUDIO MECHANICAL SPEEDCUBE SOUND FX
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

    playTurn(isDouble = false) {
      if (!this.enabled) return;
      this.init();
      if (!this.ctx) return;

      const fireClick = (offset) => {
        const t = this.ctx.currentTime + offset;
        // Plastic click transient
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(520 + Math.random() * 110, t);
        osc.frequency.exponentialRampToValueAtTime(160, t + 0.045);

        gain.gain.setValueAtTime(0.22, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);

        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(t);
        osc.stop(t + 0.055);
      };

      fireClick(0);
      if (isDouble) fireClick(0.085);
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
  // 2. 3D MATH HELPERS (Quaternions & Vector Ops)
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
    if (dot < 0) {
      dot = -dot;
      b2 = [-b[0], -b[1], -b[2], -b[3]];
    }
    if (dot > 0.9995) {
      return quatNorm([
        a[0] + t * (b2[0] - a[0]),
        a[1] + t * (b2[1] - a[1]),
        a[2] + t * (b2[2] - a[2]),
        a[3] + t * (b2[3] - a[3])
      ]);
    }
    const theta0 = Math.acos(Math.min(1, Math.max(-1, dot)));
    const theta = theta0 * t;
    const sinTheta = Math.sin(theta);
    const sinTheta0 = Math.sin(theta0);
    const s0 = Math.cos(theta) - dot * sinTheta / sinTheta0;
    const s1 = sinTheta / sinTheta0;
    return [
      s0 * a[0] + s1 * b2[0],
      s0 * a[1] + s1 * b2[1],
      s0 * a[2] + s1 * b2[2],
      s0 * a[3] + s1 * b2[3]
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
    const c = Math.cos(rad);
    const s = Math.sin(rad);
    const [x, y, z] = v;
    if (axis === 'x') return [x, y * c - z * s, y * s + z * c];
    if (axis === 'y') return [x * c + z * s, y, -x * s + z * c];
    return [x * c - y * s, x * s + y * c, z];
  }

  // =========================================================================
  // 3. 3D CUBE RENDERER (HTML5 Canvas)
  // =========================================================================
  const STICKER_HEX = {
    W: '#f8fafc',
    Y: '#facc15',
    G: '#22c55e',
    B: '#2563eb',
    R: '#ef4444',
    O: '#f97316'
  };

  // Map 3D cubie (x,y,z in -1..1) & face normal to 54-sticker index
  function getFaceletIndex(x, y, z, face) {
    if (face === 'U' && y === 1)  return 0  + (z + 1) * 3 + (x + 1);
    if (face === 'D' && y === -1) return 27 + (1 - z) * 3 + (x + 1);
    if (face === 'F' && z === 1)  return 18 + (1 - y) * 3 + (x + 1);
    if (face === 'B' && z === -1) return 45 + (1 - y) * 3 + (1 - x);
    if (face === 'R' && x === 1)  return 9  + (1 - y) * 3 + (1 - z);
    if (face === 'L' && x === -1) return 36 + (1 - y) * 3 + (z + 1);
    return -1;
  }

  // Move rotation axis, layer filter, and base CW sign (verified by right-hand rule!)
  const MOVE_AXIS_INFO = {
    U: { axis: 'y', layer: 1,  cwSign: -1 },
    D: { axis: 'y', layer: -1, cwSign: 1  },
    R: { axis: 'x', layer: 1,  cwSign: -1 },
    L: { axis: 'x', layer: -1, cwSign: 1  },
    F: { axis: 'z', layer: 1,  cwSign: -1 },
    B: { axis: 'z', layer: -1, cwSign: 1  }
  };

  // 6 local face definitions of a unit cubie (CCW vertex order when viewed from outside)
  const CUBIE_FACES = [
    { name: 'U', normal: [0, 1, 0],  verts: [[-1, 1, -1], [-1, 1, 1], [1, 1, 1], [1, 1, -1]] },
    { name: 'D', normal: [0, -1, 0], verts: [[-1, -1, 1], [-1, -1, -1], [1, -1, -1], [1, -1, 1]] },
    { name: 'F', normal: [0, 0, 1],  verts: [[-1, 1, 1], [-1, -1, 1], [1, -1, 1], [1, 1, 1]] },
    { name: 'B', normal: [0, 0, -1], verts: [[1, 1, -1], [1, -1, -1], [-1, -1, -1], [-1, 1, -1]] },
    { name: 'R', normal: [1, 0, 0],  verts: [[1, 1, 1], [1, -1, 1], [1, -1, -1], [1, 1, -1]] },
    { name: 'L', normal: [-1, 0, 0], verts: [[-1, 1, -1], [-1, -1, -1], [-1, -1, 1], [-1, 1, 1]] }
  ];

  // Camera presets (quaternions)
  function makeCameraPreset(yawDeg, pitchDeg) {
    const qY = quatFromAxisAngle(0, 1, 0, (yawDeg * Math.PI) / 180);
    const qX = quatFromAxisAngle(1, 0, 0, (pitchDeg * Math.PI) / 180);
    return quatNorm(quatMul(qX, qY));
  }

  const CAM_PRESETS = {
    front:  makeCameraPreset(-34, 26),
    back:   makeCameraPreset(146, 26),
    bottom: makeCameraPreset(-34, -46)
  };

  function shadeHex(hex, factor) {
    const n = parseInt(hex.slice(1), 16);
    const r = Math.min(255, Math.max(0, Math.round(((n >> 16) & 255) * factor)));
    const g = Math.min(255, Math.max(0, Math.round(((n >> 8) & 255) * factor)));
    const b = Math.min(255, Math.max(0, Math.round((n & 255) * factor)));
    return `rgb(${r},${g},${b})`;
  }

  class CubeRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.camQuat = CAM_PRESETS.front.slice();
      this.targetCamQuat = null;
      this.isDragging = false;
      this.lastX = 0;
      this.lastY = 0;

      // Active turn animation state
      this.anim = null; // { face, axis, layer, targetRad, currentRad }
      this.state = E.createSolvedState();

      this.resize();
      window.addEventListener('resize', () => this.resize());
      this.initPointerControls();
    }

    resize() {
      const parent = this.canvas.parentElement;
      if (!parent) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = parent.clientWidth;
      const h = parent.clientHeight;
      this.canvas.width = Math.max(1, Math.floor(w * dpr));
      this.canvas.height = Math.max(1, Math.floor(h * dpr));
      this.dpr = dpr;
      this.width = w;
      this.height = h;
    }

    initPointerControls() {
      const onDown = (e) => {
        this.isDragging = true;
        this.targetCamQuat = null;
        this.lastX = e.clientX;
        this.lastY = e.clientY;
        this.canvas.setPointerCapture && this.canvas.setPointerCapture(e.pointerId);
      };

      const onMove = (e) => {
        if (!this.isDragging) return;
        const dx = e.clientX - this.lastX;
        const dy = e.clientY - this.lastY;
        this.lastX = e.clientX;
        this.lastY = e.clientY;

        const sens = 0.0085;
        const qYaw = quatFromAxisAngle(0, 1, 0, dx * sens);
        const qPitch = quatFromAxisAngle(1, 0, 0, dy * sens);
        this.camQuat = quatNorm(quatMul(qPitch, quatMul(qYaw, this.camQuat)));
      };

      const onUp = () => {
        this.isDragging = false;
      };

      this.canvas.addEventListener('pointerdown', onDown);
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    }

    setCameraPreset(name) {
      if (CAM_PRESETS[name]) {
        this.targetCamQuat = CAM_PRESETS[name].slice();
      }
    }

    render() {
      // Smoothly interpolate camera if preset clicked
      if (this.targetCamQuat) {
        this.camQuat = quatSlerp(this.camQuat, this.targetCamQuat, 0.14);
        const dot = Math.abs(
          this.camQuat[0] * this.targetCamQuat[0] +
          this.camQuat[1] * this.targetCamQuat[1] +
          this.camQuat[2] * this.targetCamQuat[2] +
          this.camQuat[3] * this.targetCamQuat[3]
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

      // Subtle ambient floor glow
      const cx = this.width * 0.5;
      const cy = this.height * 0.52;
      const scale = Math.min(this.width, this.height) * 0.92;
      const camDist = 7.4;

      const glow = ctx.createRadialGradient(cx, cy + scale * 0.34, 10, cx, cy + scale * 0.34, scale * 0.42);
      glow.addColorStop(0, 'rgba(56, 189, 248, 0.16)');
      glow.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, this.width, this.height);

      const project = (pt) => {
        const z = camDist - pt[2];
        const f = scale / z;
        return [cx + pt[0] * f, cy - pt[1] * f, pt[2]];
      };

      // Build 27 cubies grouped into 3 slabs if animating, otherwise 1 group
      const cubies = [];
      for (let x = -1; x <= 1; x++) {
        for (let y = -1; y <= 1; y++) {
          for (let z = -1; z <= 1; z++) {
            const isRotating = this.anim && (
              (this.anim.axis === 'x' && x === this.anim.layer) ||
              (this.anim.axis === 'y' && y === this.anim.layer) ||
              (this.anim.axis === 'z' && z === this.anim.layer)
            );
            let center = [x, y, z];
            if (isRotating) {
              center = rotateVecAxis(center, this.anim.axis, this.anim.currentRad);
            }
            const viewCenter = rotateVecByQuat(center, this.camQuat);

            // Slab key for exact non-overlapping depth ordering during rotation
            let slabOrder = 0;
            if (this.anim) {
              const axisVec = this.anim.axis === 'x' ? [1, 0, 0] : this.anim.axis === 'y' ? [0, 1, 0] : [0, 0, 1];
              const viewAxis = rotateVecByQuat(axisVec, this.camQuat);
              const coord = this.anim.axis === 'x' ? x : this.anim.axis === 'y' ? y : z;
              // Higher viewAxis[2] means +coord is closer to camera (larger z)
              slabOrder = coord * (viewAxis[2] >= 0 ? 1 : -1);
            }

            cubies.push({ x, y, z, isRotating, viewZ: viewCenter[2], slabOrder });
          }
        }
      }

      // Sort back-to-front: slabOrder ascending first (when animating), then viewZ ascending
      cubies.sort((a, b) => {
        if (this.anim && a.slabOrder !== b.slabOrder) return a.slabOrder - b.slabOrder;
        return a.viewZ - b.viewZ;
      });

      const halfSize = 0.472;   // Black cubie plastic body half-size
      const stickerPad = 0.395; // Colored sticker inset half-size
      const lightDir = [0.35, 0.55, 0.76]; // Normalized-ish front-top-right light

      for (const cubie of cubies) {
        const { x, y, z, isRotating } = cubie;

        for (const fDef of CUBIE_FACES) {
          // Rotate normal
          let n = fDef.normal;
          if (isRotating) n = rotateVecAxis(n, this.anim.axis, this.anim.currentRad);
          const vn = rotateVecByQuat(n, this.camQuat);

          // Perspective backface culling: vector from face center to camera [0, 0, camDist]
          let fc = [x + fDef.normal[0] * halfSize, y + fDef.normal[1] * halfSize, z + fDef.normal[2] * halfSize];
          if (isRotating) fc = rotateVecAxis(fc, this.anim.axis, this.anim.currentRad);
          const vfc = rotateVecByQuat(fc, this.camQuat);
          const toCam = [-vfc[0], -vfc[1], camDist - vfc[2]];
          if (vn[0] * toCam[0] + vn[1] * toCam[1] + vn[2] * toCam[2] <= 0) continue;

          // Compute lighting brightness
          const diffuse = Math.max(0, vn[0] * lightDir[0] + vn[1] * lightDir[1] + vn[2] * lightDir[2]);
          const lightFactor = 0.68 + diffuse * 0.38;

          // 1. Draw Black Cubie Base Face
          const bodyPts = fDef.verts.map(v => {
            let p = [x + v[0] * halfSize, y + v[1] * halfSize, z + v[2] * halfSize];
            if (isRotating) p = rotateVecAxis(p, this.anim.axis, this.anim.currentRad);
            return project(rotateVecByQuat(p, this.camQuat));
          });

          ctx.beginPath();
          ctx.moveTo(bodyPts[0][0], bodyPts[0][1]);
          for (let i = 1; i < 4; i++) ctx.lineTo(bodyPts[i][0], bodyPts[i][1]);
          ctx.closePath();

          // Highlight active turning face rim softly
          ctx.fillStyle = isRotating ? '#182234' : '#0f141e';
          ctx.fill();
          ctx.strokeStyle = isRotating ? 'rgba(56, 189, 248, 0.45)' : 'rgba(0, 0, 0, 0.85)';
          ctx.lineWidth = isRotating ? 1.5 : 1.1;
          ctx.stroke();

          // 2. Draw Colored Sticker if exterior face
          const idx = getFaceletIndex(x, y, z, fDef.name);
          if (idx !== -1) {
            const colCode = this.state[idx];
            const hex = STICKER_HEX[colCode] || '#999999';
            const stickerPts = fDef.verts.map(v => {
              // Inset along the two tangential axes, keep normal axis slightly raised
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

            // Subtle glossy rim
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
            ctx.lineWidth = 0.8;
            ctx.stroke();

            // Center dot hint on center cubies (optional nice touch for orientation)
            if ((Math.abs(x) + Math.abs(y) + Math.abs(z)) === 1) {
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

      ctx.restore();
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
  // 4. APPLICATION CONTROLLER (State, Queue, Solver Player, Paint Mode)
  // =========================================================================
  class RubiksApp {
    constructor() {
      this.audio = new CubeAudio();
      this.renderer = new CubeRenderer(document.getElementById('cubeCanvas'));

      this.state = E.createSolvedState();
      this.renderer.state = this.state;
      this.history = [];
      this.moveCount = 0;

      // Animation queue
      this.queue = [];
      this.isAnimating = false;
      this.speed = 1.1;

      // Active Solution Playback State
      this.solution = null;      // { stages, moves, totalMoves, startState }
      this.solutionStep = 0;     // how many moves of solution have been applied (0..totalMoves)
      this.isAutoPlaying = false;
      this.autoPlayTimer = null;

      // Paint Mode State
      this.currentTab = 'play';  // 'play' | 'paint'
      this.selectedColor = 'W';
      this.paintState = E.createSolvedState();
      this.isMousePainting = false;

      this.cacheDOM();
      this.buildPaintNet();
      this.bindEvents();
      this.updateStatusUI();
      this.startRenderLoop();
    }

    cacheDOM() {
      this.elStatusPill = document.getElementById('cube-status-pill');
      this.elMoveCount = document.getElementById('move-count-val');
      this.elStepBanner = document.getElementById('step-banner');
      this.elBannerStage = document.getElementById('banner-stage');
      this.elBannerNotation = document.getElementById('banner-notation');
      this.elBannerDesc = document.getElementById('banner-desc');
      this.elBannerProgress = document.getElementById('banner-progress-fill');

      this.elTabPlay = document.getElementById('tab-play');
      this.elTabPaint = document.getElementById('tab-paint');
      this.elPanelPlay = document.getElementById('panel-play');
      this.elPanelPaint = document.getElementById('panel-paint');

      this.elSolutionSummary = document.getElementById('solution-summary');
      this.elStagesList = document.getElementById('stages-list');
      this.btnStepStart = document.getElementById('btn-step-start');
      this.btnStepPrev = document.getElementById('btn-step-prev');
      this.btnStepPlay = document.getElementById('btn-step-play');
      this.btnStepNext = document.getElementById('btn-step-next');
      this.elSpeedSlider = document.getElementById('speed-slider');
      this.elSpeedLabel = document.getElementById('speed-label');

      this.elCubeNet = document.getElementById('cube-net');
      this.elPaintMsg = document.getElementById('paint-validation-msg');
    }

    bindEvents() {
      // Tabs
      this.elTabPlay.addEventListener('click', () => this.switchTab('play'));
      this.elTabPaint.addEventListener('click', () => this.switchTab('paint'));

      // Sound Toggle
      const soundBtn = document.getElementById('sound-toggle-btn');
      soundBtn.addEventListener('click', () => {
        this.audio.enabled = !this.audio.enabled;
        soundBtn.innerText = this.audio.enabled ? '🔊' : '🔇';
      });

      // Camera Presets
      document.querySelectorAll('.cam-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          this.renderer.setCameraPreset(btn.dataset.cam);
        });
      });

      // Quick Actions
      document.getElementById('btn-scramble').addEventListener('click', () => this.scrambleCube());
      document.getElementById('btn-solve').addEventListener('click', () => this.computeAndLoadSolution());
      document.getElementById('btn-undo').addEventListener('click', () => this.undoMove());
      document.getElementById('btn-reset').addEventListener('click', () => this.resetCube());

      // Manual Move Buttons
      document.querySelectorAll('.mv-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          this.stopAutoPlay();
          this.clearSolutionUI();
          this.enqueueMove(btn.dataset.move, { recordHistory: true });
        });
      });

      // Keyboard Shortcuts (U, D, L, R, F, B + Shift for prime)
      window.addEventListener('keydown', (e) => {
        if (this.currentTab !== 'play') return;
        if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
        const key = e.key.toUpperCase();
        if (['U', 'D', 'L', 'R', 'F', 'B'].includes(key)) {
          e.preventDefault();
          this.stopAutoPlay();
          this.clearSolutionUI();
          const move = e.shiftKey ? key + "'" : key;
          this.enqueueMove(move, { recordHistory: true });
        } else if (e.code === 'Space' && this.solution) {
          e.preventDefault();
          this.toggleAutoPlay();
        } else if (e.code === 'ArrowRight' && this.solution) {
          e.preventDefault();
          this.stepForward();
        } else if (e.code === 'ArrowLeft' && this.solution) {
          e.preventDefault();
          this.stepBackward();
        }
      });

      // Solution Player Controls
      this.btnStepStart.addEventListener('click', () => this.jumpToSolutionStep(0));
      this.btnStepPrev.addEventListener('click', () => this.stepBackward());
      this.btnStepNext.addEventListener('click', () => this.stepForward());
      this.btnStepPlay.addEventListener('click', () => this.toggleAutoPlay());

      this.elSpeedSlider.addEventListener('input', (e) => {
        this.speed = parseFloat(e.target.value);
        this.elSpeedLabel.innerText = `${this.speed.toFixed(1)}x`;
      });

      // Paint Palette
      document.querySelectorAll('.pal-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          document.querySelectorAll('.pal-btn').forEach(b => b.classList.remove('active'));
          btn.classList.add('active');
          this.selectedColor = btn.dataset.color;
        });
      });

      window.addEventListener('pointerup', () => {
        this.isMousePainting = false;
      });

      document.getElementById('btn-paint-solve').addEventListener('click', () => this.solvePaintedCube());
      document.getElementById('btn-paint-from-3d').addEventListener('click', () => {
        this.paintState = this.state.slice();
        this.refreshPaintNet();
        this.setPaintMsg('info', '📥 현재 3D 큐브 상태를 전개도로 가져왔습니다.');
      });
      document.getElementById('btn-paint-reset').addEventListener('click', () => {
        this.paintState = E.createSolvedState();
        this.refreshPaintNet();
        this.renderer.state = this.paintState.slice();
        this.setPaintMsg('info', '🔄 완성된 큐브 상태로 초기화되었습니다.');
      });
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
        this.refreshPaintNet();
        this.renderer.state = this.paintState;
        this.elStepBanner.classList.add('hidden');
      } else {
        this.renderer.state = this.state;
        this.updateStatusUI();
      }
    }

    // =========================================================================
    // ANIMATED MOVE EXECUTION ENGINE
    // =========================================================================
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

      const face = move[0];
      const info = MOVE_AXIS_INFO[face];
      const isDouble = move.endsWith('2');
      const isPrime = move.endsWith("'");
      const angleFactor = isDouble ? 2 : isPrime ? -1 : 1;
      const targetRad = info.cwSign * angleFactor * (Math.PI * 0.5);

      const baseMs = durationMs || Math.round((isDouble ? 300 : 210) / this.speed);
      const startTime = performance.now();

      if (!silent) this.audio.playTurn(isDouble);

      this.renderer.anim = {
        face,
        axis: info.axis,
        layer: info.layer,
        targetRad,
        currentRad: 0
      };

      const stepAnim = (now) => {
        if (!this.renderer.anim) return; // cancelled
        const rawT = Math.min(1, (now - startTime) / Math.max(40, baseMs));
        // Cubic ease-in-out
        const eased = rawT < 0.5 ? 4 * rawT * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 3) / 2;
        this.renderer.anim.currentRad = targetRad * eased;

        if (rawT < 1) {
          requestAnimationFrame(stepAnim);
        } else {
          // Commit logical state
          this.renderer.anim = null;
          this.state = E.applyMove(this.state, move);
          this.renderer.state = this.state;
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

      const scramble = E.generateScramble(20);
      this.history = [];
      this.moveCount = 0;

      // Animate rapid scramble!
      for (const m of scramble) {
        this.enqueueMove(m, { durationMs: 65, recordHistory: true, silent: false });
      }
    }

    undoMove() {
      if (this.isAnimating || this.history.length === 0) return;
      this.stopAutoPlay();
      this.clearSolutionUI();
      const last = this.history.pop();
      this.moveCount = Math.max(0, this.moveCount - 1);
      this.enqueueMove(E.invertMove(last), { recordHistory: false });
    }

    resetCube() {
      this.stopAutoPlay();
      this.clearSolutionUI();
      this.queue = [];
      this.renderer.anim = null;
      this.isAnimating = false;
      this.state = E.createSolvedState();
      this.renderer.state = this.state;
      this.history = [];
      this.moveCount = 0;
      this.updateStatusUI();
    }

    // =========================================================================
    // SOLUTION COMPUTATION & 7-STAGE PLAYER
    // =========================================================================
    computeAndLoadSolution(autoStart = true) {
      if (this.isAnimating) return;
      this.stopAutoPlay();

      if (E.isSolved(this.state)) {
        this.elSolutionSummary.innerText = '이미 완성됨!';
        this.elStagesList.innerHTML = `<div class="empty-guide">🎉 큐브가 이미 완벽하게 맞춰져 있습니다! <strong>🎲 랜덤 섞기</strong>를 눌러보세요.</div>`;
        this.celebrate();
        return;
      }

      const res = E.solve(this.state);
      if (!res.success) {
        alert('❌ 해법 계산 오류: ' + res.error);
        return;
      }

      // Build flat step metadata with stage reference
      const flatSteps = [];
      for (const st of res.stages) {
        for (const m of st.moves) {
          flatSteps.push({
            move: m,
            stageId: st.id,
            stageTitle: st.title,
            descKo: E.describeMoveKo(m)
          });
        }
      }

      this.solution = {
        startState: this.state.slice(),
        stages: res.stages,
        steps: flatSteps,
        totalMoves: flatSteps.length
      };
      this.solutionStep = 0;

      this.renderSolutionStages();
      this.updateSolutionPlayerUI();

      if (autoStart) {
        this.startAutoPlay();
      }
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
          <p>상단 <strong>🎨 내 큐브 색칠 입력</strong>에서 실제 큐브 색상을 입력해 보세요!</p>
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
          chip.title = `${stepNum + 1}번째: ${E.describeMoveKo(m)}`;
          chip.addEventListener('click', () => {
            this.jumpToSolutionStep(stepNum + 1);
          });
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

      // Highlight chips & active stage
      const activeIdx = Math.min(cur, total - 1);
      const activeStageId = this.solution.steps[activeIdx]?.stageId;

      this.elStagesList.querySelectorAll('.stage-block').forEach(b => {
        b.classList.toggle('active-stage', parseInt(b.dataset.stageId, 10) === activeStageId && cur < total);
      });

      this.elStagesList.querySelectorAll('.move-chip').forEach(ch => {
        const idx = parseInt(ch.dataset.step, 10);
        ch.classList.toggle('done', idx < cur);
        ch.classList.toggle('current', idx === cur && cur < total);
        if (idx === cur && cur < total) {
          ch.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        }
      });

      // Top 3D Viewport Step Banner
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
        this.elBannerDesc.innerText = `총 ${total}회 회전으로 큐브를 완벽히 맞췄습니다!`;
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
            const delay = Math.round(90 / this.speed);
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
      this.enqueueMove(E.invertMove(stepInfo.move), { recordHistory: false });
    }

    jumpToSolutionStep(targetStep) {
      if (!this.solution) return;
      this.stopAutoPlay();
      this.queue = [];
      this.renderer.anim = null;
      this.isAnimating = false;

      const clamped = Math.max(0, Math.min(this.solution.totalMoves, targetStep));
      let st = this.solution.startState.slice();
      for (let i = 0; i < clamped; i++) {
        st = E.applyMove(st, this.solution.steps[i].move);
      }
      this.state = st;
      this.renderer.state = st;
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
      const solved = E.isSolved(this.state);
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
        confetti({
          particleCount: 100,
          spread: 75,
          origin: { x: 0.35, y: 0.6 }
        });
      }
    }

    // =========================================================================
    // REAL CUBE COLOR PAINT INPUT MODE
    // =========================================================================
    buildPaintNet() {
      const faceOrder = [
        { code: 'U', offset: 0,  label: '위(흰)' },
        { code: 'L', offset: 36, label: '왼(주)' },
        { code: 'F', offset: 18, label: '앞(초)' },
        { code: 'R', offset: 9,  label: '오(빨)' },
        { code: 'B', offset: 45, label: '뒤(파)' },
        { code: 'D', offset: 27, label: '아(노)' }
      ];

      this.elCubeNet.innerHTML = '';
      for (const f of faceOrder) {
        const faceEl = document.createElement('div');
        faceEl.className = 'net-face';
        faceEl.dataset.face = f.code;

        for (let i = 0; i < 9; i++) {
          const idx = f.offset + i;
          const cell = document.createElement('div');
          cell.className = 'net-cell';
          cell.dataset.idx = idx;

          if (i === 4) {
            cell.classList.add('center-fixed');
            cell.innerText = f.code;
            cell.title = `${f.label} 중앙 (고정)`;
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
      this.refreshPaintNet();
    }

    paintSticker(idx) {
      if (this.paintState[idx] === this.selectedColor) return;
      this.paintState[idx] = this.selectedColor;
      this.renderer.state = this.paintState;
      this.refreshPaintNet();
      this.audio.playTurn(false);
    }

    refreshPaintNet() {
      const counts = { W: 0, Y: 0, G: 0, B: 0, R: 0, O: 0 };
      this.elCubeNet.querySelectorAll('.net-cell').forEach(cell => {
        const idx = parseInt(cell.dataset.idx, 10);
        const col = this.paintState[idx];
        counts[col]++;
        cell.classList.remove('c-W', 'c-Y', 'c-G', 'c-B', 'c-R', 'c-O');
        cell.classList.add('c-' + col);
      });

      for (const [col, cnt] of Object.entries(counts)) {
        const el = document.getElementById('cnt-' + col);
        if (el) {
          el.innerText = cnt;
          el.className = cnt === 9 ? 'ok' : 'bad';
        }
      }
    }

    setPaintMsg(type, text) {
      this.elPaintMsg.className = `validation-msg ${type}`;
      this.elPaintMsg.innerText = text;
    }

    solvePaintedCube() {
      const check = E.validateState(this.paintState);
      if (!check.valid) {
        this.setPaintMsg('error', '⚠️ ' + check.error);
        return;
      }

      this.setPaintMsg('success', '✅ 완벽한 유효 큐브입니다! 3D 해법 화면으로 전환합니다...');
      this.state = this.paintState.slice();
      this.renderer.state = this.state;
      this.history = [];
      this.moveCount = 0;

      // Switch to play tab & launch solver!
      this.switchTab('play');
      this.computeAndLoadSolution(true);
    }

    // =========================================================================
    // MAIN 60FPS RENDER LOOP
    // =========================================================================
    startRenderLoop() {
      const loop = () => {
        this.renderer.render();
        requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    window.rubiksApp = new RubiksApp();
  });
})();
