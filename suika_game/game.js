/**
 * 🍉 쌈뽕 수박 게임 (Suika Fruit Merge) - 2D Sub-Stepped Circle Physics Engine
 * - 8 sub-step 정밀 원형 충돌 물리 (구름 회전 + 마찰 + 탄성)
 * - 11단계 귀염 과일 커스텀 렌더링 (체리 → 딸기 → ... → 멜론 → 전설의 수박!)
 * - 콤보 체인 배율, 위험선 3초 카운트다운, 특수 아이템(흔들기·꼬마과일 제거), Web Audio 효과음
 */
(function () {
  'use strict';

  const WORLD_W = 460;
  const WORLD_H = 610;
  const WALL_PAD = 14;
  const FLOOR_Y = WORLD_H - 14;
  const DROP_Y = 64;
  const DANGER_Y = 122;

  const FRUITS = [
    { tier: 0,  name: '체리',     r: 15,  score: 2,    color: '#e11d48', rim: '#9f1239', hi: '#fda4af', stem: '#4d7c0f' },
    { tier: 1,  name: '딸기',     r: 21,  score: 4,    color: '#f43f5e', rim: '#be123c', hi: '#fecdd3', stem: '#16a34a' },
    { tier: 2,  name: '포도',     r: 28,  score: 8,    color: '#9333ea', rim: '#6b21a8', hi: '#d8b4fe', stem: '#4d7c0f' },
    { tier: 3,  name: '한라봉',   r: 34,  score: 16,   color: '#f59e0b', rim: '#b45309', hi: '#fde68a', stem: '#15803d' },
    { tier: 4,  name: '감',       r: 42,  score: 32,   color: '#f97316', rim: '#c2410c', hi: '#fed7aa', stem: '#166534' },
    { tier: 5,  name: '사과',     r: 50,  score: 64,   color: '#dc2626', rim: '#991b1b', hi: '#fca5a5', stem: '#78350f' },
    { tier: 6,  name: '배',       r: 59,  score: 128,  color: '#eab308', rim: '#a16207', hi: '#fef08a', stem: '#713f12' },
    { tier: 7,  name: '복숭아',   r: 68,  score: 256,  color: '#fb7185', rim: '#e11d48', hi: '#ffe4e6', stem: '#16a34a' },
    { tier: 8,  name: '파인애플', r: 78,  score: 512,  color: '#facc15', rim: '#ca8a04', hi: '#fef9c3', stem: '#15803d' },
    { tier: 9,  name: '멜론',     r: 90,  score: 1024, color: '#84cc16', rim: '#4d7c0f', hi: '#d9f99d', stem: '#3f6212' },
    { tier: 10, name: '수박',     r: 104, score: 2048, color: '#16a34a', rim: '#14532d', hi: '#86efac', stem: '#14532d', striped: true }
  ];

  // =========================================================================
  // WEB AUDIO MARIMBA / POP SOUND FX
  // =========================================================================
  class SuikaAudio {
    constructor() { this.ctx = null; this.enabled = true; }
    init() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) this.ctx = new AC();
      }
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    }
    drop() {
      if (!this.enabled) return;
      this.init();
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(380, t);
      osc.frequency.exponentialRampToValueAtTime(220, t + 0.08);
      g.gain.setValueAtTime(0.14, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
      osc.connect(g); g.connect(this.ctx.destination);
      osc.start(t); osc.stop(t + 0.1);
    }
    merge(tier, combo) {
      if (!this.enabled) return;
      this.init();
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      const baseFreq = 320 * Math.pow(1.09, tier + Math.min(combo, 6));
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(baseFreq, t);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.45, t + 0.12);
      g.gain.setValueAtTime(0.2, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(g); g.connect(this.ctx.destination);
      osc.start(t); osc.stop(t + 0.18);
    }
    fanfare() {
      if (!this.enabled) return;
      this.init();
      if (!this.ctx) return;
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
        const t = this.ctx.currentTime + i * 0.09;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, t);
        g.gain.setValueAtTime(0.2, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
        osc.connect(g); g.connect(this.ctx.destination);
        osc.start(t); osc.stop(t + 0.38);
      });
    }
  }

  // =========================================================================
  // FRUIT DRAWING HELPER (Shared by Main Canvas & Next Preview Canvas)
  // =========================================================================
  function drawFruitGraphic(ctx, tier, r, scale = 1) {
    const def = FRUITS[tier];
    ctx.save();
    ctx.scale(scale, scale);

    // Base sphere gradient
    const grad = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
    grad.addColorStop(0, def.hi);
    grad.addColorStop(0.35, def.color);
    grad.addColorStop(1, def.rim);

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    // Watermelon stripes
    if (def.striped) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.clip();
      ctx.strokeStyle = 'rgba(15, 65, 25, 0.65)';
      ctx.lineWidth = r * 0.12;
      for (let i = -3; i <= 3; i++) {
        ctx.beginPath();
        ctx.arc(i * r * 0.42, 0, r * 1.05, -1.2, 1.2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Pineapple crosshatch
    if (tier === 8) {
      ctx.save();
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.clip();
      ctx.strokeStyle = 'rgba(180, 83, 9, 0.25)';
      ctx.lineWidth = 2;
      for (let k = -r; k <= r; k += 16) {
        ctx.beginPath(); ctx.moveTo(k, -r); ctx.lineTo(k + r, r); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(k + r, -r); ctx.lineTo(k, r); ctx.stroke();
      }
      ctx.restore();
    }

    // Melon netting
    if (tier === 9) {
      ctx.save();
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.clip();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.26)';
      ctx.lineWidth = 2;
      for (let k = -r; k <= r; k += 20) {
        ctx.beginPath(); ctx.moveTo(k, -r); ctx.lineTo(k, r); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(-r, k); ctx.lineTo(r, k); ctx.stroke();
      }
      ctx.restore();
    }

    // Crisp rim
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.16)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, r - 1, 0, Math.PI * 2);
    ctx.stroke();

    // Cute tiny leaf/stem at top
    ctx.fillStyle = def.stem;
    ctx.beginPath();
    ctx.ellipse(r * 0.15, -r * 0.88, r * 0.22, r * 0.1, -0.35, 0, Math.PI * 2);
    ctx.fill();

    // Glossy highlight dot
    ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
    ctx.beginPath();
    ctx.ellipse(-r * 0.34, -r * 0.34, r * 0.22, r * 0.12, -0.6, 0, Math.PI * 2);
    ctx.fill();

    // Kawaii Face (eyes, blush, happy smile!)
    const eyeY = -r * 0.05;
    const eyeX = r * 0.24;
    const eyeR = Math.max(2, r * 0.08);
    ctx.fillStyle = '#1c1917';
    ctx.beginPath();
    ctx.arc(-eyeX, eyeY, eyeR, 0, Math.PI * 2);
    ctx.arc(eyeX, eyeY, eyeR, 0, Math.PI * 2);
    ctx.fill();

    // Eye sparkles
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(-eyeX - eyeR * 0.3, eyeY - eyeR * 0.3, eyeR * 0.38, 0, Math.PI * 2);
    ctx.arc(eyeX - eyeR * 0.3, eyeY - eyeR * 0.3, eyeR * 0.38, 0, Math.PI * 2);
    ctx.fill();

    // Rosy cheeks
    ctx.fillStyle = 'rgba(244, 63, 94, 0.32)';
    ctx.beginPath();
    ctx.ellipse(-eyeX * 1.45, eyeY + r * 0.14, r * 0.13, r * 0.075, 0, 0, Math.PI * 2);
    ctx.ellipse(eyeX * 1.45, eyeY + r * 0.14, r * 0.13, r * 0.075, 0, 0, Math.PI * 2);
    ctx.fill();

    // Cute smile
    ctx.strokeStyle = '#1c1917';
    ctx.lineWidth = Math.max(1.5, r * 0.05);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, eyeY + r * 0.1, r * 0.15, 0.2, Math.PI - 0.2);
    ctx.stroke();

    ctx.restore();
  }

  // =========================================================================
  // MAIN SUIKA GAME ENGINE
  // =========================================================================
  class SuikaGame {
    constructor() {
      this.canvas = document.getElementById('suikaCanvas');
      this.ctx = this.canvas.getContext('2d');
      this.nextCanvas = document.getElementById('nextCanvas');
      this.nextCtx = this.nextCanvas.getContext('2d');
      this.audio = new SuikaAudio();

      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.canvas.width = WORLD_W * this.dpr;
      this.canvas.height = WORLD_H * this.dpr;

      this.bestScore = parseInt(localStorage.getItem('ssampong_suika_best') || '0', 10);
      this.buildEvolutionList();
      this.bindEvents();
      this.reset();
      this.lastTime = performance.now();
      this.loop(this.lastTime);
    }

    buildEvolutionList() {
      const list = document.getElementById('evo-list');
      list.innerHTML = '';
      for (const f of FRUITS) {
        const el = document.createElement('div');
        el.className = 'evo-chip';
        el.innerHTML = `<span class="evo-dot" style="background:${f.color}"></span><span>${f.tier + 1}. ${f.name}</span>`;
        list.appendChild(el);
      }
    }

    reset() {
      this.bodies = [];
      this.particles = [];
      this.floatTexts = [];
      this.score = 0;
      this.melonsMade = 0;
      this.combo = 0;
      this.comboTimer = 0;
      this.dangerTimer = 0;
      this.isGameOver = false;
      this.dropCooldown = 0;
      this.aimX = WORLD_W * 0.5;
      this.boxShake = 0;
      this.itemsLeft = { shake: 1, pop: 1 };

      this.currentTier = this.randomDropTier();
      this.nextTier = this.randomDropTier();

      document.getElementById('gameover-overlay').classList.add('hidden');
      document.getElementById('danger-banner').classList.add('hidden');
      this.updateUI();
      this.renderNextPreview();
    }

    randomDropTier() {
      // Standard Suika drop pool: tiers 0..4 (Cherry, Strawberry, Grape, Hallabong, Persimmon)
      const weights = [26, 26, 22, 16, 10];
      let r = Math.random() * 100;
      for (let i = 0; i < weights.length; i++) {
        r -= weights[i];
        if (r <= 0) return i;
      }
      return 0;
    }

    bindEvents() {
      const updateAimFromClientX = (clientX) => {
        const rect = this.canvas.getBoundingClientRect();
        const x = ((clientX - rect.left) / rect.width) * WORLD_W;
        const r = FRUITS[this.currentTier].r;
        this.aimX = Math.max(WALL_PAD + r + 2, Math.min(WORLD_W - WALL_PAD - r - 2, x));
      };

      this.canvas.addEventListener('pointermove', (e) => {
        if (!this.isGameOver) updateAimFromClientX(e.clientX);
      });

      this.canvas.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.audio.init();
        if (this.isGameOver) return;
        updateAimFromClientX(e.clientX);
        this.dropCurrentFruit();
      });

      window.addEventListener('keydown', (e) => {
        if (this.isGameOver) return;
        if (e.code === 'ArrowLeft') this.aimX = Math.max(WALL_PAD + 30, this.aimX - 24);
        else if (e.code === 'ArrowRight') this.aimX = Math.min(WORLD_W - WALL_PAD - 30, this.aimX + 24);
        else if (e.code === 'Space') { e.preventDefault(); this.dropCurrentFruit(); }
      });

      document.getElementById('btn-restart').addEventListener('click', () => this.reset());
      document.getElementById('btn-retry').addEventListener('click', () => this.reset());
      document.getElementById('btn-sound').addEventListener('click', (e) => {
        this.audio.enabled = !this.audio.enabled;
        e.target.innerText = this.audio.enabled ? '🔊' : '🔇';
      });
      document.getElementById('btn-shake').addEventListener('click', () => this.useShakeItem());
      document.getElementById('btn-pop').addEventListener('click', () => this.usePopItem());
    }

    dropCurrentFruit() {
      if (this.isGameOver || this.dropCooldown > 0) return;
      const tier = this.currentTier;
      const r = FRUITS[tier].r;
      const clampedX = Math.max(WALL_PAD + r + 1, Math.min(WORLD_W - WALL_PAD - r - 1, this.aimX));

      this.bodies.push({
        id: Math.random(),
        tier,
        r,
        mass: r * r,
        x: clampedX,
        y: DROP_Y,
        vx: (Math.random() - 0.5) * 10,
        vy: 30,
        angle: 0,
        angVel: 0,
        age: 0,
        scaleAnim: 1.0,
        merged: false
      });

      this.audio.drop();
      this.dropCooldown = 0.42;
      this.currentTier = this.nextTier;
      this.nextTier = this.randomDropTier();
      this.renderNextPreview();
    }

    useShakeItem() {
      if (this.isGameOver || this.itemsLeft.shake <= 0 || this.bodies.length === 0) return;
      this.itemsLeft.shake--;
      this.boxShake = 14;
      for (const b of this.bodies) {
        b.vx += (Math.random() - 0.5) * 340;
        b.vy -= 180 + Math.random() * 140;
      }
      this.audio.merge(4, 1);
      this.updateUI();
    }

    usePopItem() {
      if (this.isGameOver || this.itemsLeft.pop <= 0 || this.bodies.length === 0) return;
      // Remove up to 2 smallest fruits (tiers 0..2)
      const smalls = this.bodies.filter(b => b.tier <= 2).sort((a, b) => a.tier - b.tier);
      if (smalls.length === 0) {
        alert('제거할 작은 과일(체리·딸기·포도)이 없습니다!');
        return;
      }
      this.itemsLeft.pop--;
      const toRemove = smalls.slice(0, 2);
      for (const target of toRemove) {
        this.spawnBurst(target.x, target.y, FRUITS[target.tier].color, 14);
        this.floatTexts.push({ x: target.x, y: target.y, text: '🔨 팡!', color: '#f59e0b', life: 0.8 });
        this.bodies = this.bodies.filter(b => b !== target);
      }
      this.audio.merge(2, 0);
      this.updateUI();
    }

    spawnBurst(x, y, color, count = 12) {
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 60 + Math.random() * 180;
        this.particles.push({
          x, y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 40,
          color,
          size: 3 + Math.random() * 4,
          life: 0.45 + Math.random() * 0.25
        });
      }
    }

    // =========================================================================
    // SUB-STEPPED 2D PHYSICS LOOP (8 substeps/frame -> rock-solid stacking!)
    // =========================================================================
    stepPhysics(dt) {
      const subSteps = 8;
      const sdt = dt / subSteps;
      const GRAVITY = 1280;
      const RESTITUTION = 0.16;

      for (let s = 0; s < subSteps; s++) {
        const mergePairs = [];

        // 1. Integrate gravity & velocities
        for (const b of this.bodies) {
          b.vy += GRAVITY * sdt;
          b.x += b.vx * sdt;
          b.y += b.vy * sdt;
          b.angle += b.angVel * sdt;
          b.vx *= Math.pow(0.992, sdt * 60);
          b.angVel *= Math.pow(0.96, sdt * 60);

          // Left / Right walls
          const minX = WALL_PAD + b.r;
          const maxX = WORLD_W - WALL_PAD - b.r;
          if (b.x < minX) {
            b.x = minX;
            b.vx = Math.abs(b.vx) * RESTITUTION;
          } else if (b.x > maxX) {
            b.x = maxX;
            b.vx = -Math.abs(b.vx) * RESTITUTION;
          }

          // Floor
          const maxY = FLOOR_Y - b.r;
          if (b.y > maxY) {
            b.y = maxY;
            if (b.vy > 0) b.vy = -b.vy * RESTITUTION;
            if (Math.abs(b.vy) < 12) b.vy = 0;
            // Rolling friction on floor
            b.vx *= 0.985;
            b.angVel = b.vx / b.r;
          }
        }

        // 2. Circle-circle collision detection & impulse + positional separation
        const n = this.bodies.length;
        for (let i = 0; i < n; i++) {
          const a = this.bodies[i];
          if (a.merged) continue;
          for (let j = i + 1; j < n; j++) {
            const b = this.bodies[j];
            if (b.merged) continue;

            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const minDist = a.r + b.r;
            const distSq = dx * dx + dy * dy;

            if (distSq < minDist * minDist) {
              // SAME TIER MERGE!
              if (a.tier === b.tier) {
                a.merged = true;
                b.merged = true;
                mergePairs.push([a, b]);
                continue;
              }

              const dist = Math.sqrt(distSq) || 0.001;
              const nx = dx / dist;
              const ny = dy / dist;
              const overlap = minDist - dist;

              // Mass-weighted positional separation (prevents sinking/jitter!)
              const totalMass = a.mass + b.mass;
              const corrA = overlap * (b.mass / totalMass) * 0.86;
              const corrB = overlap * (a.mass / totalMass) * 0.86;
              a.x -= nx * corrA;
              a.y -= ny * corrA;
              b.x += nx * corrB;
              b.y += ny * corrB;

              // Normal & tangential velocity impulse
              const rvx = b.vx - a.vx;
              const rvy = b.vy - a.vy;
              const velAlongNormal = rvx * nx + rvy * ny;
              if (velAlongNormal < 0) {
                const jImp = -(1 + RESTITUTION) * velAlongNormal / (1 / a.mass + 1 / b.mass);
                const ix = jImp * nx;
                const iy = jImp * ny;
                a.vx -= ix / a.mass;
                a.vy -= iy / a.mass;
                b.vx += ix / b.mass;
                b.vy += iy / b.mass;

                // Tangential rolling torque
                const tx = -ny, ty = nx;
                const vt = rvx * tx + rvy * ty;
                const jt = -vt * 0.08 / (1 / a.mass + 1 / b.mass);
                a.vx -= (jt * tx) / a.mass;
                a.vy -= (jt * ty) / a.mass;
                b.vx += (jt * tx) / b.mass;
                b.vy += (jt * ty) / b.mass;
                a.angVel -= (jt / a.mass) / a.r * 0.35;
                b.angVel += (jt / b.mass) / b.r * 0.35;
              }
            }
          }
        }

        // 3. Process Merges!
        if (mergePairs.length > 0) {
          this.bodies = this.bodies.filter(b => !b.merged);
          for (const [a, b] of mergePairs) {
            const mx = (a.x + b.x) * 0.5;
            const my = (a.y + b.y) * 0.5;
            this.combo = this.comboTimer > 0 ? this.combo + 1 : 1;
            this.comboTimer = 1.25;

            if (a.tier === FRUITS.length - 1) {
              // TWO WATERMELONS MERGE -> BIG BANG +5000 BONUS!
              const pts = 5000 * this.combo;
              this.addScore(pts);
              this.melonsMade++;
              this.audio.fanfare();
              this.spawnBurst(mx, my, '#22c55e', 34);
              this.floatTexts.push({ x: mx, y: my, text: `🍉 BIG BANG! +${pts}`, color: '#16a34a', life: 1.4 });
              if (typeof confetti === 'function') confetti({ particleCount: 110, spread: 80, origin: { y: 0.45 } });
            } else {
              const nextT = a.tier + 1;
              const def = FRUITS[nextT];
              const pts = def.score * (this.combo > 1 ? this.combo : 1);
              this.addScore(pts);
              this.audio.merge(nextT, this.combo);
              this.spawnBurst(mx, my, def.color, 10 + nextT * 2);

              const label = this.combo >= 2 ? `${this.combo} COMBO! +${pts}` : `+${pts}`;
              this.floatTexts.push({ x: mx, y: my - 8, text: label, color: this.combo >= 2 ? '#e11d48' : '#b45309', life: 0.85 });

              if (nextT === FRUITS.length - 1) {
                this.melonsMade++;
                this.audio.fanfare();
                if (typeof confetti === 'function') confetti({ particleCount: 80, spread: 70, origin: { y: 0.5 } });
              }

              const clampedX = Math.max(WALL_PAD + def.r, Math.min(WORLD_W - WALL_PAD - def.r, mx));
              const clampedY = Math.min(FLOOR_Y - def.r, my);
              this.bodies.push({
                id: Math.random(),
                tier: nextT,
                r: def.r,
                mass: def.r * def.r,
                x: clampedX,
                y: clampedY,
                vx: (a.vx + b.vx) * 0.35,
                vy: Math.min(0, (a.vy + b.vy) * 0.25) - 65,
                angle: 0,
                angVel: 0,
                age: 0.5,
                scaleAnim: 1.26, // pop-in elastic bounce!
                merged: false
              });
            }
          }
          this.updateUI();
        }
      }
    }

    addScore(pts) {
      this.score += pts;
      if (this.score > this.bestScore) {
        this.bestScore = this.score;
        localStorage.setItem('ssampong_suika_best', String(this.bestScore));
      }
    }

    update(dt) {
      if (this.isGameOver) return;

      if (this.dropCooldown > 0) this.dropCooldown = Math.max(0, this.dropCooldown - dt);
      if (this.comboTimer > 0) this.comboTimer = Math.max(0, this.comboTimer - dt);
      if (this.boxShake > 0) this.boxShake = Math.max(0, this.boxShake - dt * 35);

      this.stepPhysics(dt);

      // Update fruit age & pop-in animation + Danger Line Check
      let inDanger = false;
      for (const b of this.bodies) {
        b.age += dt;
        if (b.scaleAnim > 1.0) b.scaleAnim = Math.max(1.0, b.scaleAnim - dt * 1.8);
        if (b.age > 1.2 && b.y - b.r < DANGER_Y) {
          inDanger = true;
        }
      }

      const banner = document.getElementById('danger-banner');
      if (inDanger) {
        this.dangerTimer += dt;
        banner.classList.remove('hidden');
        document.getElementById('danger-sec').innerText = Math.max(0, 3.0 - this.dangerTimer).toFixed(1);
        if (this.dangerTimer >= 3.0) {
          this.triggerGameOver();
        }
      } else {
        this.dangerTimer = Math.max(0, this.dangerTimer - dt * 2);
        if (this.dangerTimer <= 0.05) banner.classList.add('hidden');
      }

      // Particles & Floating texts
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 420 * dt; p.life -= dt;
        if (p.life <= 0) this.particles.splice(i, 1);
      }
      for (let i = this.floatTexts.length - 1; i >= 0; i--) {
        const ft = this.floatTexts[i];
        ft.y -= dt * 48; ft.life -= dt;
        if (ft.life <= 0) this.floatTexts.splice(i, 1);
      }
    }

    triggerGameOver() {
      this.isGameOver = true;
      document.getElementById('danger-banner').classList.add('hidden');
      document.getElementById('final-score').innerText = this.score.toLocaleString();
      document.getElementById('final-best').innerText = this.bestScore.toLocaleString();
      document.getElementById('final-melons').innerText = this.melonsMade;
      document.getElementById('gameover-overlay').classList.remove('hidden');
    }

    renderNextPreview() {
      const ctx = this.nextCtx;
      ctx.clearRect(0, 0, 90, 90);
      const def = FRUITS[this.nextTier];
      const drawR = Math.min(34, def.r);
      ctx.save();
      ctx.translate(45, 48);
      drawFruitGraphic(ctx, this.nextTier, drawR, 1);
      ctx.restore();
      document.getElementById('next-name').innerText = def.name;
      document.getElementById('next-tier').innerText = `${this.nextTier + 1}단계 과일`;
    }

    updateUI() {
      document.getElementById('score-val').innerText = this.score.toLocaleString();
      document.getElementById('best-val').innerText = this.bestScore.toLocaleString();
      document.getElementById('melon-val').innerText = this.melonsMade;

      const sBtn = document.getElementById('btn-shake');
      const pBtn = document.getElementById('btn-pop');
      sBtn.disabled = this.itemsLeft.shake <= 0;
      pBtn.disabled = this.itemsLeft.pop <= 0;
      document.getElementById('cnt-shake').innerText = `남음 ${this.itemsLeft.shake}`;
      document.getElementById('cnt-pop').innerText = `남음 ${this.itemsLeft.pop}`;
    }

    render() {
      const ctx = this.ctx;
      ctx.save();
      ctx.scale(this.dpr, this.dpr);
      ctx.clearRect(0, 0, WORLD_W, WORLD_H);

      if (this.boxShake > 0.2) {
        ctx.translate((Math.random() - 0.5) * this.boxShake, (Math.random() - 0.5) * this.boxShake);
      }

      // Wooden container interior walls & floor
      ctx.fillStyle = '#fde68a';
      ctx.fillRect(0, 0, WALL_PAD, WORLD_H);
      ctx.fillRect(WORLD_W - WALL_PAD, 0, WALL_PAD, WORLD_H);
      ctx.fillRect(0, FLOOR_Y, WORLD_W, WORLD_H - FLOOR_Y);

      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(WALL_PAD, DANGER_Y);
      ctx.lineTo(WALL_PAD, FLOOR_Y);
      ctx.lineTo(WORLD_W - WALL_PAD, FLOOR_Y);
      ctx.lineTo(WORLD_W - WALL_PAD, DANGER_Y);
      ctx.stroke();

      // Danger Deadline (dashed red line)
      ctx.save();
      ctx.strokeStyle = this.dangerTimer > 0 ? 'rgba(225, 29, 72, 0.9)' : 'rgba(225, 29, 72, 0.35)';
      ctx.lineWidth = this.dangerTimer > 0 ? 3 : 2;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(WALL_PAD, DANGER_Y);
      ctx.lineTo(WORLD_W - WALL_PAD, DANGER_Y);
      ctx.stroke();
      ctx.restore();

      // Aiming Guide Line & Hanging Fruit
      if (!this.isGameOver && this.dropCooldown <= 0.12) {
        const curDef = FRUITS[this.currentTier];
        const ax = Math.max(WALL_PAD + curDef.r + 1, Math.min(WORLD_W - WALL_PAD - curDef.r - 1, this.aimX));

        ctx.save();
        ctx.strokeStyle = 'rgba(180, 83, 9, 0.32)';
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.moveTo(ax, DROP_Y + curDef.r);
        ctx.lineTo(ax, FLOOR_Y);
        ctx.stroke();
        ctx.restore();

        // Drop cloud indicator
        ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
        ctx.beginPath();
        ctx.arc(ax, 24, 16, 0, Math.PI * 2);
        ctx.arc(ax - 14, 28, 12, 0, Math.PI * 2);
        ctx.arc(ax + 14, 28, 12, 0, Math.PI * 2);
        ctx.fill();

        ctx.save();
        ctx.translate(ax, DROP_Y);
        drawFruitGraphic(ctx, this.currentTier, curDef.r, 1);
        ctx.restore();
      }

      // Render all physics fruits
      for (const b of this.bodies) {
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(b.angle);
        drawFruitGraphic(ctx, b.tier, b.r, b.scaleAnim);
        ctx.restore();
      }

      // Particles
      for (const p of this.particles) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life * 2);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Floating Score / Combo Texts
      for (const ft of this.floatTexts) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, ft.life * 2);
        ctx.font = '900 18px Pretendard, sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = '#fff';
        ctx.strokeText(ft.text, ft.x, ft.y);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x, ft.y);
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
    window.suikaGame = new SuikaGame();
  });
})();
