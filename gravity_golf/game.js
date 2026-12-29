/**
 * 🕳️ 쌈뽕 블랙홀 우주 골프 (Black Hole Space Golf)
 * - 실제 뉴턴 만유인력 (F = G*M/r^2) + 반중력 화이트홀(-G*M/r^2) + 공전 행성 + 반사 방벽
 * - 실시간 곡선 중력 궤적 예측선 & 이전 샷 고스트 궤적 표시
 * - 12개 정교한 수제 우주 코스 + 무한 랜덤 코스 생성기
 */
(function () {
  'use strict';

  const W = 960;
  const H = 580;
  const G_CONST = 58000;
  const MAX_PULL = 175;
  const SPEED_SCALE = 3.55;
  const PROBE_R = 9;
  const SAVE_KEY = 'ssampong_gravity_golf_stars';

  // =========================================================================
  // 12 HANDCRAFTED GRAVITY ORBIT STAGES
  // =========================================================================
  const STAGES = [
    {
      name: '1. 첫 번째 중력 스윙바이',
      tip: '행성 위쪽이나 아래쪽으로 살짝 비켜 쏘면 중력이 우주선을 웜홀로 휘어줍니다!',
      par: 1,
      start: { x: 130, y: 310 },
      goal: { x: 820, y: 290, r: 26 },
      bodies: [
        { type: 'planet', x: 480, y: 290, r: 44, mass: 6.5, color: '#3b82f6', glow: '#60a5fa' }
      ],
      walls: [],
      stars: [{ x: 480, y: 175 }]
    },
    {
      name: '2. 쌍둥이 행성 S자 커브',
      tip: '두 행성 사이를 통과하며 S자 궤도로 휘어 들어가 보세요!',
      par: 1,
      start: { x: 115, y: 430 },
      goal: { x: 835, y: 155, r: 26 },
      bodies: [
        { type: 'planet', x: 370, y: 270, r: 38, mass: 5.5, color: '#10b981', glow: '#34d399' },
        { type: 'planet', x: 610, y: 330, r: 40, mass: 6.0, color: '#f59e0b', glow: '#fbbf24' }
      ],
      walls: [],
      stars: [{ x: 490, y: 290 }]
    },
    {
      name: '3. 블랙홀의 유혹',
      tip: '검은 블랙홀은 엄청난 인력으로 궤도를 120° 이상 꺾습니다! 빠지지 않게 가장자리를 스치세요!',
      par: 2,
      start: { x: 130, y: 455 },
      goal: { x: 800, y: 440, r: 26 },
      bodies: [
        { type: 'blackhole', x: 480, y: 260, r: 30, mass: 12.5, color: '#000', glow: '#a855f7' }
      ],
      walls: [{ x: 468, y: 390, w: 24, h: 190 }],
      stars: [{ x: 480, y: 120 }]
    },
    {
      name: '4. 소행성 방벽 우회 샷',
      tip: '중앙 벽을 넘어갈 수 없다면, 행성의 중력을 이용해 벽 뒤편으로 크게 돌아 들어가세요!',
      par: 2,
      start: { x: 130, y: 290 },
      goal: { x: 830, y: 290, r: 26 },
      bodies: [
        { type: 'planet', x: 480, y: 165, r: 36, mass: 7.2, color: '#ec4899', glow: '#f472b6' },
        { type: 'planet', x: 480, y: 420, r: 36, mass: 7.2, color: '#06b6d4', glow: '#22d3ee' }
      ],
      walls: [{ x: 468, y: 235, w: 24, h: 115 }],
      stars: [{ x: 480, y: 72 }]
    },
    {
      name: '5. 화이트홀 반중력 점프',
      tip: '하늘색 화이트홀(반중력 별)은 우주선을 바깥쪽으로 밀어냅니다! 척력을 이용해 꺾어 보세요!',
      par: 1,
      start: { x: 125, y: 390 },
      goal: { x: 825, y: 390, r: 26 },
      bodies: [
        { type: 'whitehole', x: 480, y: 420, r: 34, mass: -8.5, color: '#e0f2fe', glow: '#38bdf8' },
        { type: 'planet', x: 480, y: 145, r: 32, mass: 5.5, color: '#f97316', glow: '#fb923c' }
      ],
      walls: [{ x: 468, y: 480, w: 24, h: 100 }],
      stars: [{ x: 480, y: 275 }]
    },
    {
      name: '6. 쌍성계 블랙홀 게이트',
      tip: '두 블랙홀 사이의 중력 균형점을 고속으로 뚫고 지나가 보세요!',
      par: 2,
      start: { x: 110, y: 290 },
      goal: { x: 850, y: 290, r: 26 },
      bodies: [
        { type: 'blackhole', x: 480, y: 140, r: 28, mass: 11.0, color: '#000', glow: '#c084fc' },
        { type: 'blackhole', x: 480, y: 440, r: 28, mass: 11.0, color: '#000', glow: '#f43f5e' }
      ],
      walls: [],
      stars: [{ x: 480, y: 290 }]
    },
    {
      name: '7. 공전하는 위성 타이밍',
      tip: '가운데를 공전하는 행성의 움직임을 읽고 타이밍에 맞춰 발사하세요!',
      par: 2,
      start: { x: 120, y: 290 },
      goal: { x: 840, y: 290, r: 26 },
      bodies: [
        { type: 'planet', x: 480, y: 290, r: 32, mass: 6.0, color: '#eab308', glow: '#fde047', orbit: { cx: 480, cy: 290, rx: 0, ry: 130, speed: 1.4, phase: 0 } }
      ],
      walls: [
        { x: 300, y: 0, w: 22, h: 160 },
        { x: 640, y: 420, w: 22, h: 160 }
      ],
      stars: [{ x: 480, y: 120 }, { x: 480, y: 460 }]
    },
    {
      name: '8. 삼중 행성 슬라롬',
      tip: '3개 행성의 중력장을 지그재그로 빠져나가는 고급 코스!',
      par: 2,
      start: { x: 105, y: 140 },
      goal: { x: 850, y: 455, r: 26 },
      bodies: [
        { type: 'planet', x: 310, y: 210, r: 34, mass: 6.2, color: '#38bdf8', glow: '#7dd3fc' },
        { type: 'planet', x: 515, y: 385, r: 36, mass: 6.5, color: '#a855f7', glow: '#c084fc' },
        { type: 'planet', x: 700, y: 215, r: 34, mass: 6.2, color: '#f43f5e', glow: '#fb7185' }
      ],
      walls: [],
      stars: [{ x: 420, y: 280 }, { x: 620, y: 320 }]
    },
    {
      name: '9. 인력과 척력의 조화',
      tip: '화이트홀이 밀어 올리고, 블랙홀이 아래로 확 꺾어 웜홀에 꽂아줍니다!',
      par: 2,
      start: { x: 115, y: 450 },
      goal: { x: 830, y: 450, r: 26 },
      bodies: [
        { type: 'whitehole', x: 290, y: 440, r: 30, mass: -7.5, color: '#e0f2fe', glow: '#38bdf8' },
        { type: 'blackhole', x: 520, y: 220, r: 30, mass: 12.0, color: '#000', glow: '#a855f7' },
        { type: 'whitehole', x: 730, y: 170, r: 28, mass: -6.5, color: '#e0f2fe', glow: '#38bdf8' }
      ],
      walls: [{ x: 480, y: 340, w: 24, h: 240 }],
      stars: [{ x: 520, y: 95 }]
    },
    {
      name: '10. 바운스 방벽 리코셰',
      tip: '네온 방벽에 공을 튕긴 뒤 블랙홀 중력으로 꺾어 넣는 트릭 샷!',
      par: 2,
      start: { x: 130, y: 460 },
      goal: { x: 810, y: 135, r: 26 },
      bodies: [
        { type: 'blackhole', x: 590, y: 290, r: 28, mass: 10.5, color: '#000', glow: '#f43f5e' }
      ],
      walls: [
        { x: 350, y: 220, w: 24, h: 360 },
        { x: 350, y: 0, w: 24, h: 90 }
      ],
      stars: [{ x: 362, y: 155 }, { x: 640, y: 155 }]
    },
    {
      name: '11. 공전 블랙홀 관문',
      tip: '위아래로 천천히 움직이는 블랙홀의 궤도를 노려보세요!',
      par: 2,
      start: { x: 110, y: 290 },
      goal: { x: 850, y: 290, r: 26 },
      bodies: [
        { type: 'blackhole', x: 380, y: 290, r: 26, mass: 9.5, color: '#000', glow: '#a855f7', orbit: { cx: 380, cy: 290, rx: 0, ry: 120, speed: 1.15, phase: 0 } },
        { type: 'whitehole', x: 610, y: 290, r: 26, mass: -7.5, color: '#e0f2fe', glow: '#38bdf8', orbit: { cx: 610, cy: 290, rx: 0, ry: 120, speed: 1.15, phase: Math.PI } }
      ],
      walls: [],
      stars: [{ x: 495, y: 290 }]
    },
    {
      name: '12. 👑 은하수 최종 마스터',
      tip: '블랙홀·화이트홀·방벽이 모두 등장하는 최종 관문! 완벽한 스윙바이를 보여주세요!',
      par: 3,
      start: { x: 105, y: 480 },
      goal: { x: 855, y: 120, r: 26 },
      bodies: [
        { type: 'planet', x: 270, y: 280, r: 34, mass: 6.5, color: '#10b981', glow: '#34d399' },
        { type: 'blackhole', x: 500, y: 290, r: 30, mass: 12.5, color: '#000', glow: '#c084fc' },
        { type: 'whitehole', x: 720, y: 370, r: 30, mass: -8.5, color: '#e0f2fe', glow: '#38bdf8' }
      ],
      walls: [
        { x: 370, y: 390, w: 22, h: 190 },
        { x: 620, y: 0, w: 22, h: 170 }
      ],
      stars: [{ x: 500, y: 145 }, { x: 730, y: 245 }]
    }
  ];

  // =========================================================================
  // COSMIC WEB AUDIO SYNTH FX
  // =========================================================================
  class CosmicAudio {
    constructor() { this.ctx = null; this.enabled = true; }
    init() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) this.ctx = new AC();
      }
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    }
    tone(f0, f1, dur, type = 'sine', vol = 0.16) {
      if (!this.enabled) return;
      this.init();
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(f0, t);
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(g); g.connect(this.ctx.destination);
      osc.start(t); osc.stop(t + dur + 0.02);
    }
    launch(power) { this.tone(240 + power * 240, 680 + power * 300, 0.18, 'triangle', 0.16); }
    bounce() { this.tone(520, 320, 0.09, 'sine', 0.14); }
    star() { this.tone(880, 1480, 0.16, 'sine', 0.16); }
    crash() { this.tone(180, 42, 0.28, 'sawtooth', 0.18); }
    goal() {
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
        setTimeout(() => this.tone(f, f * 1.03, 0.28, 'sine', 0.18), i * 65);
      });
    }
  }

  // =========================================================================
  // MAIN GRAVITY GOLF ENGINE
  // =========================================================================
  class GravityGolf {
    constructor() {
      this.canvas = document.getElementById('golfCanvas');
      this.ctx = this.canvas.getContext('2d');
      this.audio = new CosmicAudio();

      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.canvas.width = W * this.dpr;
      this.canvas.height = H * this.dpr;

      // Ambient background starfield
      this.bgStars = Array.from({ length: 130 }, () => ({
        x: Math.random() * W,
        y: Math.random() * H,
        r: Math.random() * 1.7 + 0.4,
        tw: Math.random() * Math.PI * 2
      }));

      this.savedStars = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}');
      this.stageIdx = 0;
      this.isRandomStage = false;
      this.stage = null;
      this.simTime = 0;

      // Probe & Aiming State
      this.probe = null;
      this.isFlying = false;
      this.isCleared = false;
      this.isDragging = false;
      this.dragStart = null;
      this.dragCurr = null;
      this.shots = 0;
      this.trail = [];
      this.lastGhostTrail = [];
      this.particles = [];
      this.starsCollected = [];

      this.bindEvents();
      this.loadStage(0);
      this.lastTime = performance.now();
      this.loop(this.lastTime);
    }

    bindEvents() {
      const toWorld = (clientX, clientY) => {
        const rect = this.canvas.getBoundingClientRect();
        return {
          x: ((clientX - rect.left) / rect.width) * W,
          y: ((clientY - rect.top) / rect.height) * H
        };
      };

      this.canvas.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.audio.init();
        if (this.isCleared) return;
        if (this.isFlying) {
          // Clicking mid-flight quickly resets probe for next try!
          this.resetProbeToStart();
          return;
        }
        const pt = toWorld(e.clientX, e.clientY);
        this.isDragging = true;
        this.dragStart = pt;
        this.dragCurr = pt;
        this.canvas.setPointerCapture && this.canvas.setPointerCapture(e.pointerId);
      });

      window.addEventListener('pointermove', (e) => {
        if (!this.isDragging) return;
        this.dragCurr = toWorld(e.clientX, e.clientY);
      });

      window.addEventListener('pointerup', () => {
        if (!this.isDragging) return;
        this.isDragging = false;
        const vel = this.getLaunchVelocity();
        if (vel && Math.hypot(vel.vx, vel.vy) > 35) {
          this.launchProbe(vel.vx, vel.vy);
        }
      });

      window.addEventListener('keydown', (e) => {
        if (e.code === 'KeyR') this.resetProbeToStart();
      });

      document.getElementById('btn-retry').addEventListener('click', () => this.resetProbeToStart());
      document.getElementById('btn-sound').addEventListener('click', (e) => {
        this.audio.enabled = !this.audio.enabled;
        e.target.innerText = this.audio.enabled ? '🔊' : '🔇';
      });

      document.getElementById('btn-stages').addEventListener('click', () => this.openStageSelector());
      document.getElementById('btn-close-stages').addEventListener('click', () => {
        document.getElementById('stages-overlay').classList.add('hidden');
      });

      document.getElementById('btn-random').addEventListener('click', () => this.loadRandomStage());
      document.getElementById('btn-replay-stage').addEventListener('click', () => {
        document.getElementById('clear-overlay').classList.add('hidden');
        this.loadCurrentStageFresh();
      });
      document.getElementById('btn-next-stage').addEventListener('click', () => {
        document.getElementById('clear-overlay').classList.add('hidden');
        if (this.isRandomStage) this.loadRandomStage();
        else this.loadStage((this.stageIdx + 1) % STAGES.length);
      });
    }

    loadStage(idx) {
      this.stageIdx = idx;
      this.isRandomStage = false;
      this.stage = JSON.parse(JSON.stringify(STAGES[idx]));
      this.loadCurrentStageFresh();
    }

    loadRandomStage() {
      this.isRandomStage = true;
      const bodies = [];
      const count = 2 + Math.floor(Math.random() * 2);
      const colors = ['#3b82f6', '#10b981', '#f59e0b', '#ec4899', '#a855f7'];
      for (let i = 0; i < count; i++) {
        const roll = Math.random();
        const type = roll < 0.35 ? 'blackhole' : roll < 0.6 ? 'whitehole' : 'planet';
        const bx = 280 + i * (400 / count) + (Math.random() - 0.5) * 60;
        const by = 140 + Math.random() * 300;
        bodies.push({
          type,
          x: bx,
          y: by,
          r: type === 'blackhole' ? 28 : 34,
          mass: type === 'blackhole' ? 11.5 : type === 'whitehole' ? -8.0 : 6.8,
          color: type === 'blackhole' ? '#000' : type === 'whitehole' ? '#e0f2fe' : colors[i % colors.length],
          glow: type === 'blackhole' ? '#a855f7' : type === 'whitehole' ? '#38bdf8' : colors[i % colors.length]
        });
      }
      this.stage = {
        name: '🎲 무한 랜덤 우주 코스',
        tip: '매번 새롭게 생성되는 중력장! 스윙바이로 웜홀에 골인해 보세요!',
        par: 2,
        start: { x: 115, y: 160 + Math.random() * 260 },
        goal: { x: 845, y: 150 + Math.random() * 280, r: 27 },
        bodies,
        walls: [],
        stars: [{ x: 480, y: 120 + Math.random() * 340 }]
      };
      this.loadCurrentStageFresh();
    }

    loadCurrentStageFresh() {
      this.shots = 0;
      this.isCleared = false;
      this.lastGhostTrail = [];
      this.simTime = 0;
      this.resetProbeToStart();
      document.getElementById('clear-overlay').classList.add('hidden');
      document.getElementById('stages-overlay').classList.add('hidden');
      this.updateHUD();
    }

    resetProbeToStart() {
      if (this.trail.length > 6) this.lastGhostTrail = this.trail.slice();
      this.isFlying = false;
      this.trail = [];
      this.starsCollected = this.stage.stars.map(() => false);
      this.probe = {
        x: this.stage.start.x,
        y: this.stage.start.y,
        vx: 0,
        vy: 0,
        angle: 0,
        flightTime: 0
      };
    }

    getBodyPos(body, t) {
      if (!body.orbit) return { x: body.x, y: body.y };
      const o = body.orbit;
      const a = o.phase + t * o.speed;
      return {
        x: o.cx + Math.cos(a) * o.rx,
        y: o.cy + Math.sin(a) * o.ry
      };
    }

    getLaunchVelocity() {
      if (!this.dragStart || !this.dragCurr) return null;
      // Slingshot: pull back -> shoot opposite direction!
      let dx = this.dragStart.x - this.dragCurr.x;
      let dy = this.dragStart.y - this.dragCurr.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 6) return null;
      const clamped = Math.min(MAX_PULL, dist);
      dx = (dx / dist) * clamped;
      dy = (dy / dist) * clamped;
      return {
        vx: dx * SPEED_SCALE,
        vy: dy * SPEED_SCALE,
        power: clamped / MAX_PULL
      };
    }

    launchProbe(vx, vy) {
      this.shots++;
      this.isFlying = true;
      this.trail = [{ x: this.probe.x, y: this.probe.y }];
      this.probe.vx = vx;
      this.probe.vy = vy;
      this.probe.flightTime = 0;
      this.audio.launch(Math.hypot(vx, vy) / (MAX_PULL * SPEED_SCALE));
      this.updateHUD();
    }

    // Compute exact Newtonian gravitational acceleration at (px, py) at time t
    computeAccel(px, py, t) {
      let ax = 0, ay = 0;
      for (const b of this.stage.bodies) {
        const bp = this.getBodyPos(b, t);
        const dx = bp.x - px;
        const dy = bp.y - py;
        const distSq = Math.max(dx * dx + dy * dy, b.r * b.r * 0.85);
        const dist = Math.sqrt(distSq);
        const acc = (G_CONST * b.mass) / distSq;
        ax += (dx / dist) * acc;
        ay += (dy / dist) * acc;
      }
      // Subtle gentle pull inside wormhole capture radius
      const gdx = this.stage.goal.x - px;
      const gdy = this.stage.goal.y - py;
      const gDist = Math.hypot(gdx, gdy);
      if (gDist < this.stage.goal.r * 2.4 && gDist > 1) {
        ax += (gdx / gDist) * 260;
        ay += (gdy / gDist) * 260;
      }
      return { ax, ay };
    }

    stepProbe(p, dt, t, isPreview = false) {
      const { ax, ay } = this.computeAccel(p.x, p.y, t);
      p.vx += ax * dt;
      p.vy += ay * dt;
      // Soft speed cap to prevent numerical explosions near black hole core
      const spd = Math.hypot(p.vx, p.vy);
      if (spd > 920) {
        p.vx = (p.vx / spd) * 920;
        p.vy = (p.vy / spd) * 920;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      // Wall bounce (AABB circle collision)
      for (const wall of this.stage.walls) {
        const cx = Math.max(wall.x, Math.min(p.x, wall.x + wall.w));
        const cy = Math.max(wall.y, Math.min(p.y, wall.y + wall.h));
        const dx = p.x - cx;
        const dy = p.y - cy;
        if (dx * dx + dy * dy < PROBE_R * PROBE_R) {
          if (Math.abs(dx) > Math.abs(dy)) {
            p.vx = -p.vx * 0.88;
            p.x += dx > 0 ? 3 : -3;
          } else {
            p.vy = -p.vy * 0.88;
            p.y += dy > 0 ? 3 : -3;
          }
          if (!isPreview) this.audio.bounce();
        }
      }

      // Check collision with planets / black holes / white holes
      for (const b of this.stage.bodies) {
        const bp = this.getBodyPos(b, t);
        const d = Math.hypot(p.x - bp.x, p.y - bp.y);
        if (d < b.r + PROBE_R - 2) {
          return b.type === 'whitehole' ? 'repel' : 'crash';
        }
      }

      // Check goal wormhole!
      if (Math.hypot(p.x - this.stage.goal.x, p.y - this.stage.goal.y) < this.stage.goal.r + 3) {
        return 'goal';
      }

      // Out of deep space bounds
      if (p.x < -90 || p.x > W + 90 || p.y < -90 || p.y > H + 90) {
        return 'oob';
      }
      return 'ok';
    }

    predictTrajectory(vx, vy) {
      const pts = [];
      const sim = { x: this.probe.x, y: this.probe.y, vx, vy };
      let t = this.simTime;
      const dt = 0.018;
      for (let i = 0; i < 68; i++) {
        const res = this.stepProbe(sim, dt, t, true);
        t += dt;
        if (i % 2 === 0) pts.push({ x: sim.x, y: sim.y });
        if (res === 'crash' || res === 'goal' || res === 'oob') break;
      }
      return pts;
    }

    spawnParticles(x, y, color, count = 18) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 40 + Math.random() * 200;
        this.particles.push({
          x, y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd,
          color, r: 2 + Math.random() * 3, life: 0.55 + Math.random() * 0.35
        });
      }
    }

    onStageCleared() {
      this.isFlying = false;
      this.isCleared = true;
      this.audio.goal();
      this.spawnParticles(this.stage.goal.x, this.stage.goal.y, '#34d399', 40);

      const allStars = this.starsCollected.every(Boolean);
      let starsEarned = 1;
      if (this.shots <= this.stage.par && allStars) starsEarned = 3;
      else if (this.shots <= this.stage.par + 1 || allStars) starsEarned = 2;

      if (!this.isRandomStage) {
        const prev = this.savedStars[this.stageIdx] || 0;
        if (starsEarned > prev) {
          this.savedStars[this.stageIdx] = starsEarned;
          localStorage.setItem(SAVE_KEY, JSON.stringify(this.savedStars));
        }
      }

      if (typeof confetti === 'function') {
        confetti({ particleCount: starsEarned === 3 ? 110 : 60, spread: 75, origin: { y: 0.45 } });
      }

      document.getElementById('clear-stars').innerText = '⭐'.repeat(starsEarned) + '☆'.repeat(3 - starsEarned);
      document.getElementById('clear-title').innerText = this.shots === 1 ? '🌟 HOLE IN ONE!' : '🌀 WORMHOLE CLEAR!';
      document.getElementById('clear-sub').innerText = `${this.shots}번 시도 (PAR ${this.stage.par})${allStars ? ' · 보너스 별 올클리어!' : ''}`;
      document.getElementById('clear-overlay').classList.remove('hidden');
      this.updateHUD();
    }

    update(dt) {
      this.simTime += dt;

      if (this.isFlying && this.probe) {
        this.probe.flightTime += dt;
        const sub = 4;
        const sdt = dt / sub;
        for (let i = 0; i < sub; i++) {
          const res = this.stepProbe(this.probe, sdt, this.simTime + i * sdt, false);
          this.probe.angle = Math.atan2(this.probe.vy, this.probe.vx);

          // Star collection check
          this.stage.stars.forEach((st, idx) => {
            if (!this.starsCollected[idx] && Math.hypot(this.probe.x - st.x, this.probe.y - st.y) < 24) {
              this.starsCollected[idx] = true;
              this.audio.star();
              this.spawnParticles(st.x, st.y, '#facc15', 16);
            }
          });

          if (res === 'goal') {
            this.onStageCleared();
            break;
          } else if (res === 'crash' || res === 'oob' || this.probe.flightTime > 12) {
            this.audio.crash();
            this.spawnParticles(this.probe.x, this.probe.y, '#f43f5e', 24);
            this.resetProbeToStart();
            break;
          }
        }

        if (this.isFlying) {
          this.trail.push({ x: this.probe.x, y: this.probe.y });
          if (this.trail.length > 260) this.trail.shift();
        }
      }

      for (let i = this.particles.length - 1; i >= 0; i--) {
        const pt = this.particles[i];
        pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.life -= dt;
        if (pt.life <= 0) this.particles.splice(i, 1);
      }
    }

    openStageSelector() {
      const grid = document.getElementById('stages-grid');
      grid.innerHTML = '';
      STAGES.forEach((st, idx) => {
        const stars = this.savedStars[idx] || 0;
        const btn = document.createElement('button');
        btn.className = 'st-tile' + (!this.isRandomStage && idx === this.stageIdx ? ' current' : '');
        btn.innerHTML = `<span>STAGE ${idx + 1}</span><span class="st-stars">${'⭐'.repeat(stars)}${'☆'.repeat(3 - stars)}</span>`;
        btn.addEventListener('click', () => this.loadStage(idx));
        grid.appendChild(btn);
      });
      document.getElementById('stages-overlay').classList.remove('hidden');
    }

    updateHUD() {
      document.getElementById('stage-label').innerText = this.isRandomStage ? 'RANDOM COURSE' : `STAGE ${this.stageIdx + 1} / ${STAGES.length}`;
      document.getElementById('shots-val').innerText = this.shots;
      document.getElementById('par-val').innerText = this.stage.par;
      document.getElementById('stage-name').innerText = this.stage.name;
      document.getElementById('stage-tip').innerText = this.stage.tip;

      const total = Object.values(this.savedStars).reduce((a, b) => a + b, 0);
      document.getElementById('total-stars').innerText = `${total} / ${STAGES.length * 3}`;
    }

    render() {
      const ctx = this.ctx;
      ctx.save();
      ctx.scale(this.dpr, this.dpr);

      // Deep space gradient
      const bg = ctx.createRadialGradient(W * 0.5, H * 0.5, 40, W * 0.5, H * 0.5, W * 0.72);
      bg.addColorStop(0, '#0b1026');
      bg.addColorStop(1, '#02040d');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // Twinkling background stars
      for (const s of this.bgStars) {
        const a = 0.35 + 0.5 * Math.sin(this.simTime * 2 + s.tw);
        ctx.fillStyle = `rgba(226, 232, 240, ${a.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // 1. Draw Gravity Bodies (Planets, Black Holes, White Holes)
      for (const b of this.stage.bodies) {
        const pos = this.getBodyPos(b, this.simTime);

        // Orbit guide track if moving planet
        if (b.orbit) {
          ctx.save();
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
          ctx.setLineDash([4, 6]);
          ctx.beginPath();
          ctx.ellipse(b.orbit.cx, b.orbit.cy, Math.max(1, b.orbit.rx), Math.max(1, b.orbit.ry), 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        // Gravity well field rings
        const ringCount = b.type === 'blackhole' ? 4 : 3;
        for (let k = 1; k <= ringCount; k++) {
          const phase = b.type === 'whitehole'
            ? ((this.simTime * 0.6 + k / ringCount) % 1)
            : (1 - ((this.simTime * 0.55 + k / ringCount) % 1));
          const rr = b.r + 14 + phase * (b.type === 'blackhole' ? 120 : 85);
          ctx.strokeStyle = b.glow;
          ctx.globalAlpha = (1 - phase) * 0.25;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, rr, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;

        if (b.type === 'blackhole') {
          // Swirling accretion halo + pure black event horizon
          const g = ctx.createRadialGradient(pos.x, pos.y, b.r * 0.7, pos.x, pos.y, b.r * 2.2);
          g.addColorStop(0, '#000');
          g.addColorStop(0.45, b.glow);
          g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, b.r * 2.2, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#000';
          ctx.strokeStyle = '#fde047';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, b.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else if (b.type === 'whitehole') {
          const g = ctx.createRadialGradient(pos.x, pos.y, 4, pos.x, pos.y, b.r * 1.8);
          g.addColorStop(0, '#ffffff');
          g.addColorStop(0.5, '#38bdf8');
          g.addColorStop(1, 'rgba(56,189,248,0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, b.r * 1.8, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Stylized Planet
          const g = ctx.createRadialGradient(pos.x - b.r * 0.3, pos.y - b.r * 0.3, 4, pos.x, pos.y, b.r);
          g.addColorStop(0, b.glow);
          g.addColorStop(1, b.color);
          ctx.fillStyle = g;
          ctx.shadowColor = b.glow;
          ctx.shadowBlur = 18;
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, b.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.shadowBlur = 0;
        }
      }

      // 2. Energy Walls
      for (const wall of this.stage.walls) {
        ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(wall.x, wall.y, wall.w, wall.h, 8);
        ctx.fill();
        ctx.stroke();
      }

      // 3. Collectible Bonus Stars
      this.stage.stars.forEach((st, idx) => {
        if (this.starsCollected[idx]) return;
        const pulse = 1 + Math.sin(this.simTime * 5 + idx) * 0.14;
        ctx.save();
        ctx.translate(st.x, st.y);
        ctx.scale(pulse, pulse);
        ctx.font = '24px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('⭐', 0, 0);
        ctx.restore();
      });

      // 4. Wormhole Goal
      const g = this.stage.goal;
      ctx.save();
      ctx.translate(g.x, g.y);
      ctx.rotate(this.simTime * 2.5);
      const wg = ctx.createRadialGradient(0, 0, 3, 0, 0, g.r * 1.6);
      wg.addColorStop(0, '#ecfdf5');
      wg.addColorStop(0.45, '#10b981');
      wg.addColorStop(1, 'rgba(16, 185, 129, 0)');
      ctx.fillStyle = wg;
      ctx.beginPath();
      ctx.arc(0, 0, g.r * 1.6, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#6ee7b7';
      ctx.lineWidth = 3;
      ctx.setLineDash([10, 8]);
      ctx.beginPath();
      ctx.arc(0, 0, g.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // 5. Previous Shot Ghost Trail
      if (this.lastGhostTrail.length > 2) {
        ctx.save();
        ctx.strokeStyle = 'rgba(192, 132, 252, 0.28)';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 6]);
        ctx.beginPath();
        ctx.moveTo(this.lastGhostTrail[0].x, this.lastGhostTrail[0].y);
        for (let i = 1; i < this.lastGhostTrail.length; i++) {
          ctx.lineTo(this.lastGhostTrail[i].x, this.lastGhostTrail[i].y);
        }
        ctx.stroke();
        ctx.restore();
      }

      // 6. Live Curved Gravity Trajectory Preview while Dragging!
      if (this.isDragging && !this.isFlying) {
        const vel = this.getLaunchVelocity();
        if (vel) {
          const pts = this.predictTrajectory(vel.vx, vel.vy);
          for (let i = 0; i < pts.length; i++) {
            const alpha = (1 - i / pts.length) * 0.9;
            ctx.fillStyle = `rgba(56, 189, 248, ${alpha.toFixed(2)})`;
            ctx.beginPath();
            ctx.arc(pts[i].x, pts[i].y, 3.6 - (i / pts.length) * 2.0, 0, Math.PI * 2);
            ctx.fill();
          }

          // Slingshot pullback rubber line & Power %
          ctx.strokeStyle = '#facc15';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(this.probe.x, this.probe.y);
          ctx.lineTo(this.probe.x - vel.vx / SPEED_SCALE, this.probe.y - vel.vy / SPEED_SCALE);
          ctx.stroke();

          ctx.fillStyle = '#fde047';
          ctx.font = '800 13px Pretendard, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(`POWER ${Math.round(vel.power * 100)}%`, this.probe.x, this.probe.y - 22);
        }
      }

      // 7. Active Spaceship Exhaust Trail
      if (this.trail.length > 1) {
        for (let i = 1; i < this.trail.length; i++) {
          const alpha = i / this.trail.length;
          ctx.strokeStyle = `rgba(56, 189, 248, ${(alpha * 0.85).toFixed(2)})`;
          ctx.lineWidth = 1.5 + alpha * 3;
          ctx.beginPath();
          ctx.moveTo(this.trail[i - 1].x, this.trail[i - 1].y);
          ctx.lineTo(this.trail[i].x, this.trail[i].y);
          ctx.stroke();
        }
      }

      // 8. Spaceship Probe
      if (this.probe) {
        ctx.save();
        ctx.translate(this.probe.x, this.probe.y);
        ctx.rotate(this.probe.angle);
        ctx.fillStyle = '#f8fafc';
        ctx.shadowColor = '#38bdf8';
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.moveTo(13, 0);
        ctx.lineTo(-9, -8);
        ctx.lineTo(-5, 0);
        ctx.lineTo(-9, 8);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // 9. Particles
      for (const pt of this.particles) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, pt.life * 1.8);
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      ctx.restore();
    }

    loop(now) {
      const dt = Math.min(0.033, (now - this.lastTime) / 1000);
      this.lastTime = now;
      this.update(dt);
      this.render();
      requestAnimationFrame((t) => this.loop(t));
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    window.gravityGolf = new GravityGolf();
  });
})();
