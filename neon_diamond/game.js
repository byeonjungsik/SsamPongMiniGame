(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.NeonDiamond = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Directions: 0=UP (-PI/2), 1=RIGHT (0), 2=DOWN (PI/2), 3=LEFT (PI)
  const DIR_ANGLES = [-Math.PI / 2, 0, Math.PI / 2, Math.PI];

  const ARROW_STYLE = {
    normal:  { color: '#38bdf8', glow: 'rgba(56, 189, 248, 0.65)',  label: '직진' },
    reverse: { color: '#facc15', glow: 'rgba(250, 204, 21, 0.7)',   label: '180° 반전' },
    curve:   { color: '#34d399', glow: 'rgba(52, 211, 153, 0.7)',   label: '90° 회전' },
    fast:    { color: '#fb923c', glow: 'rgba(251, 146, 60, 0.75)',  label: '고속 가속' }
  };

  // Seeded PRNG for deterministic, musical charts per track
  function makeRng(seed) {
    let s = seed >>> 0;
    return () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  // 5 Distinct Synth-EDM Tracks
  const TRACKS = [
    {
      id: 'neon_pulse',
      name: 'NEON PULSE',
      diff: '쉬움',
      diffColor: '#34d399',
      bpm: 116,
      totalBeats: 68,
      leadTime: 1.25,
      seed: 101,
      accent: '#38bdf8',
      accent2: '#34d399',
      allowedTypes: ['normal'],
      chordRoots: [45, 41, 48, 43], // Am - F - C - G
      leadScale: [69, 72, 74, 76, 79, 81, 84],
      density: 0.9,
      desc: '기본 직진 화살표로 비트를 익히는 입문 트랙'
    },
    {
      id: 'reverse_beat',
      name: 'REVERSE BEAT',
      diff: '보통',
      diffColor: '#38bdf8',
      bpm: 128,
      totalBeats: 76,
      leadTime: 1.15,
      seed: 202,
      accent: '#facc15',
      accent2: '#38bdf8',
      allowedTypes: ['normal', 'reverse'],
      chordRoots: [43, 39, 46, 41], // Gm - Eb - Bb - F
      leadScale: [67, 70, 72, 74, 77, 79, 82],
      density: 1.1,
      desc: '노란색 180° 반전 화살표 등장! 반대쪽을 막으세요'
    },
    {
      id: 'prism_orbit',
      name: 'PRISM ORBIT',
      diff: '어려움',
      diffColor: '#a855f7',
      bpm: 140,
      totalBeats: 84,
      leadTime: 1.06,
      seed: 303,
      accent: '#a855f7',
      accent2: '#34d399',
      allowedTypes: ['normal', 'reverse', 'curve'],
      chordRoots: [48, 44, 46, 43], // Cm - Ab - Bb - G
      leadScale: [72, 75, 77, 79, 82, 84, 87],
      density: 1.35,
      desc: '초록색 90° 회전 화살표와 시계방향 나선 패턴!'
    },
    {
      id: 'hyper_velocity',
      name: 'HYPER VELOCITY',
      diff: '극한',
      diffColor: '#fb923c',
      bpm: 154,
      totalBeats: 92,
      leadTime: 0.96,
      seed: 404,
      accent: '#fb923c',
      accent2: '#f43f5e',
      allowedTypes: ['normal', 'reverse', 'curve', 'fast'],
      chordRoots: [42, 38, 45, 40], // F#m - D - A - E
      leadScale: [66, 69, 71, 73, 76, 78, 81],
      density: 1.6,
      desc: '주황색 고속 가속 화살표와 빠른 1/2박 연타 폭풍!'
    },
    {
      id: 'omega_diamond',
      name: 'OMEGA DIAMOND',
      diff: '마스터',
      diffColor: '#fb7185',
      bpm: 166,
      totalBeats: 100,
      leadTime: 0.9,
      seed: 505,
      accent: '#fb7185',
      accent2: '#fde047',
      allowedTypes: ['normal', 'reverse', 'curve', 'fast'],
      chordRoots: [40, 43, 45, 47], // Em - G - A - B
      leadScale: [64, 67, 69, 71, 74, 76, 79],
      density: 1.85,
      desc: '모든 변칙 기믹 총동원! 마스터 리듬 방어 챌린지'
    }
  ];

  function computeHitDir(spawnDir, type) {
    if (type === 'reverse') return (spawnDir + 2) % 4;
    if (type === 'curve') return (spawnDir + 1) % 4;
    return spawnDir;
  }

  // Deterministic musical chart builder for a track
  function buildTrackChart(track, speedMult = 1) {
    const rng = makeRng(track.seed);
    const beatDur = 60 / (track.bpm * speedMult);
    const leadTime = track.leadTime / speedMult;
    const notes = [];
    const allowed = track.allowedTypes;

    const pickType = (biasNormal = 0.55) => {
      if (allowed.length === 1 || rng() < biasNormal) return 'normal';
      return allowed[1 + Math.floor(rng() * (allowed.length - 1))];
    };

    const addNote = (beat, spawnDir, type) => {
      const hitDir = computeHitDir(spawnDir, type);
      const hitTime = beat * beatDur;
      // Guarantee no two notes land within 0.08s with different directions
      if (notes.length > 0 && Math.abs(hitTime - notes[notes.length - 1].hitTime) < 0.08) {
        return;
      }
      notes.push({
        beat,
        hitTime,
        spawnTime: hitTime - leadTime,
        leadTime,
        spawnDir,
        hitDir,
        type,
        state: 'active' // 'active' | 'blocked' | 'missed'
      });
    };

    // Start arrows at beat 4 (1 full bar count-in so player feels the groove!)
    let beat = 4;
    const endBeat = track.totalBeats - 2;

    while (beat < endBeat) {
      const phase = beat / track.totalBeats; // 0..1 intensity curve
      const bar = Math.floor(beat / 4);
      const patternRoll = rng();

      // Chorus / high-energy sections: bars 4..7, 10..15, 18..23
      const isDrop = (bar >= 4 && bar <= 7) || (bar >= 10 && bar <= 15) || (bar >= 18);

      if (!isDrop && beat < 16) {
        // Intro: clean 1-beat or 1.5-beat rhythmic hits
        const d = Math.floor(rng() * 4);
        const tp = pickType(0.75);
        addNote(beat, d, tp);
        beat += (track.density >= 1.5 ? 1 : rng() < 0.35 ? 2 : 1);
      } else if (patternRoll < 0.24) {
        // Spiral pattern (clockwise or counter-clockwise 4-hit sweep!)
        const startDir = Math.floor(rng() * 4);
        const stepDir = rng() < 0.5 ? 1 : 3;
        const stepBeat = track.density >= 1.3 ? 0.5 : 1;
        const spiralType = (allowed.includes('curve') && rng() < 0.35) ? 'curve' : 'normal';
        for (let k = 0; k < 4 && beat < endBeat; k++) {
          addNote(beat, (startDir + k * stepDir) % 4, spiralType);
          beat += stepBeat;
        }
        beat += 0.5;
      } else if (patternRoll < 0.46) {
        // Ping-pong opposite volley (e.g. L - R - L - R or U - D - U - D)
        const d = Math.floor(rng() * 4);
        const stepBeat = track.density >= 1.25 ? 0.5 : 1;
        const count = track.density >= 1.6 ? 6 : 4;
        for (let k = 0; k < count && beat < endBeat; k++) {
          const curDir = k % 2 === 0 ? d : (d + 2) % 4;
          const useRev = allowed.includes('reverse') && k === count - 1 && rng() < 0.65;
          addNote(beat, curDir, useRev ? 'reverse' : 'normal');
          beat += stepBeat;
        }
        beat += 0.5;
      } else if (patternRoll < 0.68 && allowed.includes('reverse')) {
        // Fake-out Reverse Pair (normal from dir, then yellow reverse from SAME dir -> hits opposite!)
        const d = Math.floor(rng() * 4);
        const stepBeat = track.density >= 1.35 ? 0.75 : 1;
        addNote(beat, d, 'normal');
        beat += stepBeat;
        if (beat < endBeat) {
          addNote(beat, d, 'reverse');
          beat += stepBeat;
        }
        if (beat < endBeat && track.density >= 1.5) {
          addNote(beat, (d + 1) % 4, allowed.includes('fast') && rng() < 0.5 ? 'fast' : 'reverse');
          beat += 1;
        }
      } else if (patternRoll < 0.84 && track.density >= 1.3) {
        // Rapid burst triplet/quad (1/2 beat cadence)
        const dirs = [0, 1, 2, 3];
        let lastHit = -1;
        const count = track.density >= 1.7 ? 5 : 3;
        for (let k = 0; k < count && beat < endBeat; k++) {
          let d = dirs[Math.floor(rng() * 4)];
          const tp = pickType(0.5);
          if (computeHitDir(d, tp) === lastHit) d = (d + 1) % 4;
          lastHit = computeHitDir(d, tp);
          addNote(beat, d, tp);
          beat += 0.5;
        }
        beat += 0.5;
      } else {
        // Syncopated groovy single hits
        const d = Math.floor(rng() * 4);
        const tp = pickType(phase > 0.5 ? 0.42 : 0.65);
        addNote(beat, d, tp);
        beat += (rng() < 0.45 && track.density >= 1.1) ? 0.5 : 1;
      }
    }

    return {
      notes,
      totalDuration: track.totalBeats * beatDur,
      beatDur
    };
  }

  // Compute exact visual position (x, y, angle) of an arrow given normalized progress p in [0..1+]
  function computeArrowPos(arrow, p, cx, cy, spawnR, shieldR) {
    const startAngle = DIR_ANGLES[arrow.spawnDir];
    let angle = startAngle;
    let r = spawnR + (shieldR - spawnR) * p;
    let facingAngle = angle + Math.PI; // pointing inward toward center

    if (arrow.type === 'fast') {
      // Slow telegraph then high-speed surge!
      const eased = p <= 0 ? 0 : Math.pow(Math.min(p, 1.3), 1.6);
      r = spawnR + (shieldR - spawnR) * eased;
    } else if (arrow.type === 'reverse') {
      // Approach linearly until 0.54, orbit 180° clockwise during [0.54..0.86], then strike cleanly!
      if (p > 0.54) {
        const t = Math.min(1, (p - 0.54) / 0.32);
        const smooth = t * t * (3 - 2 * t);
        angle = startAngle + Math.PI * smooth;
        facingAngle = angle + Math.PI;
      }
    } else if (arrow.type === 'curve') {
      // Approach linearly until 0.54, orbit 90° clockwise during [0.54..0.84], then strike cleanly!
      if (p > 0.54) {
        const t = Math.min(1, (p - 0.54) / 0.30);
        const smooth = t * t * (3 - 2 * t);
        angle = startAngle + (Math.PI / 2) * smooth;
        facingAngle = angle + Math.PI;
      }
    }

    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    return { x, y, r, angle, facingAngle };
  }

  // Node.js export for automated verification
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return { TRACKS, buildTrackChart, computeArrowPos, computeHitDir };
  }

  const SAVE_KEY = 'ssampong_neon_diamond_v1';

  function midiToFreq(m) {
    return 440 * Math.pow(2, (m - 69) / 12);
  }

  // Web Audio Synth-EDM Sequencer & SFX Engine
  class SynthEngine {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.masterGain = null;
      this.noiseBuffer = null;
    }

    init() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : 0.45;
        this.masterGain.connect(this.ctx.destination);

        // Pre-bake white noise buffer for crisp hats & snares
        const len = this.ctx.sampleRate * 0.25;
        this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = this.noiseBuffer.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
    }

    setMuted(m) {
      this.muted = m;
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime(m ? 0 : 0.45, this.ctx.currentTime, 0.02);
      }
    }

    scheduleKick(t) {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(145, t);
      osc.frequency.exponentialRampToValueAtTime(38, t + 0.11);
      gain.gain.setValueAtTime(0.62, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.22);
    }

    scheduleSnare(t) {
      if (!this.ctx || !this.noiseBuffer) return;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'highpass';
      filt.frequency.value = 1100;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.24, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      src.connect(filt);
      filt.connect(gain);
      gain.connect(this.masterGain);
      src.start(t);
      src.stop(t + 0.14);
    }

    scheduleHat(t, accent = false) {
      if (!this.ctx || !this.noiseBuffer) return;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'highpass';
      filt.frequency.value = 6500;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(accent ? 0.11 : 0.055, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
      src.connect(filt);
      filt.connect(gain);
      gain.connect(this.masterGain);
      src.start(t);
      src.stop(t + 0.055);
    }

    scheduleBass(t, midi, dur) {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const filt = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(midiToFreq(midi), t);
      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(520, t);
      filt.frequency.exponentialRampToValueAtTime(160, t + dur);
      gain.gain.setValueAtTime(0.22, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(filt);
      filt.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    }

    scheduleLead(t, midi, dur) {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(midiToFreq(midi), t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.14, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    }

    playBlock(combo) {
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      const pitch = 740 + Math.min(combo, 30) * 14;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(pitch, t);
      osc.frequency.exponentialRampToValueAtTime(pitch * 1.35, t + 0.055);
      gain.gain.setValueAtTime(0.2, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.075);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.085);
    }

    playMiss() {
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(160, t);
      osc.frequency.exponentialRampToValueAtTime(62, t + 0.18);
      gain.gain.setValueAtTime(0.28, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.22);
    }

    playHeal() {
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      [660, 880, 1100].forEach((f, i) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, t + i * 0.045);
        gain.gain.setValueAtTime(0.14, t + i * 0.045);
        gain.gain.exponentialRampToValueAtTime(0.001, t + i * 0.045 + 0.14);
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(t + i * 0.045);
        osc.stop(t + i * 0.045 + 0.16);
      });
    }

    playVictory() {
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, t + i * 0.075);
        gain.gain.setValueAtTime(0.18, t + i * 0.075);
        gain.gain.exponentialRampToValueAtTime(0.001, t + i * 0.075 + 0.28);
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(t + i * 0.075);
        osc.stop(t + i * 0.075 + 0.3);
      });
    }
  }

  // Main Game Controller
  class RhombusGame {
    constructor() {
      this.canvas = document.getElementById('rhombus-canvas');
      this.ctx = this.canvas.getContext('2d');
      this.synth = new SynthEngine();
      this.records = this.loadRecords();

      this.speedMult = 1;
      this.mode = 'menu'; // 'menu' | 'playing' | 'paused' | 'result'
      this.isEndless = false;
      this.currentTrack = TRACKS[0];

      // Shield state
      this.shieldDir = 0; // 0=UP, 1=RIGHT, 2=DOWN, 3=LEFT
      this.shieldVisualAngle = DIR_ANGLES[0];
      this.shieldFlash = 0;
      this.coreHitFlash = 0;
      this.shakeX = 0;
      this.shakeY = 0;

      // Run state
      this.notes = [];
      this.totalDuration = 0;
      this.beatDur = 0.5;
      this.audioStartTime = 0;
      this.pausedAtSongTime = 0;
      this.nextStepIndex = 0; // 1/2-beat music sequencer cursor
      this.endlessNextBeat = 4;
      this.endlessBpm = 120;

      // Scoring
      this.score = 0;
      this.combo = 0;
      this.maxCombo = 0;
      this.blocked = 0;
      this.missed = 0;
      this.hp = 5;
      this.maxHp = 5;

      // Visual juice
      this.particles = [];
      this.rings = [];
      this.popups = [];
      this.bgSpin = 0;
      this.lastFrameTs = 0;

      this.bindEvents();
      this.resizeCanvas();
      this.renderMenu();
      requestAnimationFrame(ts => this.loop(ts));
    }

    loadRecords() {
      try {
        return JSON.parse(localStorage.getItem(SAVE_KEY) || '{}');
      } catch {
        return {};
      }
    }

    saveRecords() {
      try {
        localStorage.setItem(SAVE_KEY, JSON.stringify(this.records));
      } catch { /* ignore */ }
    }

    resizeCanvas() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = this.canvas.getBoundingClientRect();
      const size = Math.max(220, Math.floor(rect.width));
      if (!size) return;
      this.canvas.width = size * dpr;
      this.canvas.height = size * dpr;
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.size = size;
    }

    bindEvents() {
      window.addEventListener('resize', () => this.resizeCanvas());
      if (typeof ResizeObserver === 'function') {
        const ro = new ResizeObserver(() => this.resizeCanvas());
        ro.observe(this.canvas);
      }

      // Keyboard controls (WASD + Arrows + ESC pause)
      window.addEventListener('keydown', e => {
        if (this.mode === 'playing') {
          if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') { e.preventDefault(); this.setShieldDir(0); }
          else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') { e.preventDefault(); this.setShieldDir(1); }
          else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') { e.preventDefault(); this.setShieldDir(2); }
          else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') { e.preventDefault(); this.setShieldDir(3); }
          else if (e.key === 'Escape' || e.key === ' ') { e.preventDefault(); this.pauseGame(); }
        } else if (this.mode === 'paused') {
          if (e.key === 'Escape' || e.key === ' ') { e.preventDefault(); this.resumeGame(); }
        }
      });

      // Pointer drag/click on canvas quadrant
      let pointerDown = false;
      const aimFromEvent = e => {
        if (this.mode !== 'playing') return;
        const rect = this.canvas.getBoundingClientRect();
        const dx = (e.clientX - rect.left) - rect.width / 2;
        const dy = (e.clientY - rect.top) - rect.height / 2;
        if (Math.hypot(dx, dy) < 20) return;
        if (Math.abs(dx) > Math.abs(dy)) {
          this.setShieldDir(dx > 0 ? 1 : 3);
        } else {
          this.setShieldDir(dy > 0 ? 2 : 0);
        }
      };
      this.canvas.addEventListener('pointerdown', e => {
        pointerDown = true;
        aimFromEvent(e);
      });
      this.canvas.addEventListener('pointermove', e => {
        if (pointerDown) aimFromEvent(e);
      });
      window.addEventListener('pointerup', () => { pointerDown = false; });

      // Touch D-Pad buttons
      document.querySelectorAll('.pad-btn').forEach(btn => {
        const dir = Number(btn.dataset.dir);
        btn.addEventListener('pointerdown', e => {
          e.preventDefault();
          if (this.mode === 'playing') this.setShieldDir(dir);
        });
      });

      // Speed pills
      document.querySelectorAll('.speed-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          this.speedMult = parseFloat(btn.dataset.speed) || 1;
          document.querySelectorAll('.speed-btn').forEach(b => b.classList.toggle('active', b === btn));
        });
      });

      // Mute button
      document.getElementById('btn-mute').addEventListener('click', e => {
        this.synth.init();
        this.synth.setMuted(!this.synth.muted);
        e.currentTarget.textContent = this.synth.muted ? '🔇' : '🔊';
      });

      // Endless button
      document.getElementById('btn-endless').addEventListener('click', () => this.startEndless());

      // Pause / Result controls
      document.getElementById('btn-ingame-pause').addEventListener('click', () => this.pauseGame());
      document.getElementById('btn-resume').addEventListener('click', () => this.resumeGame());
      document.getElementById('btn-pause-retry').addEventListener('click', () => this.retryCurrent());
      document.getElementById('btn-pause-menu').addEventListener('click', () => this.showMenu());
      document.getElementById('btn-res-retry').addEventListener('click', () => this.retryCurrent());
      document.getElementById('btn-res-menu').addEventListener('click', () => this.showMenu());
    }

    setShieldDir(dir) {
      this.shieldDir = dir;
      document.querySelectorAll('.pad-btn').forEach(b => {
        b.classList.toggle('active', Number(b.dataset.dir) === dir);
      });
    }

    renderMenu() {
      const list = document.getElementById('track-list');
      list.innerHTML = '';
      TRACKS.forEach(tr => {
        const rec = this.records[tr.id] || {};
        const grade = rec.grade || '-';
        const rankCls = grade.startsWith('S') ? 'rank-S' : grade === 'A' ? 'rank-A' : grade === 'B' ? 'rank-B' : '';
        const btn = document.createElement('button');
        btn.className = 'track-btn';
        btn.style.setProperty('--track-col', tr.diffColor);
        btn.innerHTML = `
          <div class="track-left">
            <span class="track-diff" style="background:${tr.diffColor}26;color:${tr.diffColor}">${tr.diff}</span>
            <div class="track-info">
              <span class="track-name">${tr.name}</span>
              <span class="track-meta">${tr.bpm} BPM · ${tr.desc}</span>
            </div>
          </div>
          <div class="track-right">
            <span class="track-score">${rec.score ? rec.score.toLocaleString() : '---'}</span>
            <span class="track-grade ${rankCls}">${grade}</span>
          </div>
        `;
        btn.addEventListener('click', () => this.startTrack(tr));
        list.appendChild(btn);
      });

      const bestEndless = this.records.endless_best || 0;
      document.getElementById('endless-best').textContent = `BEST ${bestEndless.toLocaleString()}`;
    }

    showMenu() {
      this.mode = 'menu';
      this.renderMenu();
      document.getElementById('menu-overlay').classList.remove('hidden');
      document.getElementById('pause-overlay').classList.add('hidden');
      document.getElementById('result-overlay').classList.add('hidden');
      document.getElementById('btn-ingame-pause').classList.add('hidden');
      document.getElementById('song-progress-fill').style.width = '0%';
      document.getElementById('hud-track-name').textContent = '트랙을 선택해 시작하세요';
    }

    startTrack(track) {
      this.synth.init();
      this.isEndless = false;
      this.currentTrack = track;
      const chart = buildTrackChart(track, this.speedMult);
      this.notes = chart.notes;
      this.totalDuration = chart.totalDuration;
      this.beatDur = chart.beatDur;
      this.resetRunState();
      document.getElementById('hud-track-name').textContent = `${track.name} (${track.diff} · ${Math.round(track.bpm * this.speedMult)} BPM)`;
    }

    startEndless() {
      this.synth.init();
      this.isEndless = true;
      this.endlessBpm = Math.round(122 * this.speedMult);
      this.currentTrack = {
        id: 'endless',
        name: 'ENDLESS SURVIVAL',
        diff: '무한',
        diffColor: '#fb7185',
        bpm: this.endlessBpm,
        accent: '#fb7185',
        accent2: '#38bdf8',
        chordRoots: [45, 43, 41, 40],
        leadScale: [69, 72, 74, 76, 79, 81, 84]
      };
      this.beatDur = 60 / this.endlessBpm;
      this.notes = [];
      this.endlessNextBeat = 4;
      this.totalDuration = 99999;
      this.resetRunState();
      this.extendEndlessNotes(16);
      document.getElementById('hud-track-name').textContent = `♾️ ENDLESS SURVIVAL (${this.endlessBpm} BPM)`;
    }

    extendEndlessNotes(targetBeat) {
      while (this.endlessNextBeat < targetBeat) {
        const b = this.endlessNextBeat;
        const level = Math.floor(b / 16); // Difficulty tier increases every 16 beats
        const pool = ['normal'];
        if (level >= 1) pool.push('reverse');
        if (level >= 2) pool.push('curve');
        if (level >= 3) pool.push('fast');

        const leadTime = Math.max(0.78, 1.16 - level * 0.045) / this.speedMult;
        const step = level >= 4 ? 0.5 : (Math.random() < 0.35 + level * 0.1 ? 0.5 : 1);
        const dir = Math.floor(Math.random() * 4);
        const type = (pool.length === 1 || Math.random() < 0.52)
          ? 'normal'
          : pool[1 + Math.floor(Math.random() * (pool.length - 1))];

        const hitTime = b * this.beatDur;
        this.notes.push({
          beat: b,
          hitTime,
          spawnTime: hitTime - leadTime,
          leadTime,
          spawnDir: dir,
          hitDir: computeHitDir(dir, type),
          type,
          state: 'active'
        });
        this.endlessNextBeat += step;
      }
    }

    resetRunState() {
      this.score = 0;
      this.combo = 0;
      this.maxCombo = 0;
      this.blocked = 0;
      this.missed = 0;
      this.hp = this.maxHp;
      this.particles = [];
      this.rings = [];
      this.popups = [];
      this.nextStepIndex = 0;
      this.shieldFlash = 0;
      this.coreHitFlash = 0;
      this.audioStartTime = this.synth.ctx ? this.synth.ctx.currentTime + 0.08 : performance.now() / 1000;
      this.mode = 'playing';

      document.getElementById('menu-overlay').classList.add('hidden');
      document.getElementById('pause-overlay').classList.add('hidden');
      document.getElementById('result-overlay').classList.add('hidden');
      document.getElementById('btn-ingame-pause').classList.remove('hidden');
      this.updateHUD();
    }

    retryCurrent() {
      if (this.isEndless) this.startEndless();
      else this.startTrack(this.currentTrack);
    }

    getSongTime() {
      if (this.synth.ctx) {
        return this.synth.ctx.currentTime - this.audioStartTime;
      }
      return performance.now() / 1000 - this.audioStartTime;
    }

    pauseGame() {
      if (this.mode !== 'playing') return;
      this.pausedAtSongTime = this.getSongTime();
      this.mode = 'paused';
      document.getElementById('pause-overlay').classList.remove('hidden');
    }

    resumeGame() {
      if (this.mode !== 'paused') return;
      const now = this.synth.ctx ? this.synth.ctx.currentTime : performance.now() / 1000;
      this.audioStartTime = now - this.pausedAtSongTime;
      this.mode = 'playing';
      document.getElementById('pause-overlay').classList.add('hidden');
    }

    scheduleMusic(songTime) {
      if (!this.synth.ctx) return;
      const stepDur = this.beatDur / 2; // 8th-note grid
      const lookahead = 0.14;
      const tr = this.currentTrack;

      while (this.nextStepIndex * stepDur < songTime + lookahead) {
        const sIdx = this.nextStepIndex;
        const when = this.audioStartTime + sIdx * stepDur;
        if (when >= this.synth.ctx.currentTime - 0.03) {
          const beatInBar = Math.floor(sIdx / 2) % 4;
          const isDownbeat = sIdx % 2 === 0;
          const bar = Math.floor(sIdx / 8);

          // 4-on-the-floor kick
          if (isDownbeat) this.synth.scheduleKick(when);
          // Snare on beats 2 & 4
          if (isDownbeat && (beatInBar === 1 || beatInBar === 3)) this.synth.scheduleSnare(when);
          // Off-beat crisp hi-hat
          this.synth.scheduleHat(when, !isDownbeat);

          // Driving synth bass on every 8th note
          const root = tr.chordRoots[bar % tr.chordRoots.length];
          const bassNote = isDownbeat ? root : root + 12;
          this.synth.scheduleBass(when, bassNote, stepDur * 0.85);

          // Catchy arpeggio lead melody
          if (bar >= 1 && (isDownbeat || sIdx % 4 === 1 || sIdx % 8 === 7)) {
            const noteIdx = (sIdx * 3 + bar * 2) % tr.leadScale.length;
            this.synth.scheduleLead(when, tr.leadScale[noteIdx], stepDur * 0.9);
          }
        }
        this.nextStepIndex++;
      }
    }

    updateHUD() {
      document.getElementById('hud-score').textContent = this.score.toLocaleString();
      document.getElementById('hud-combo').textContent = this.combo;
      document.getElementById('hud-hp').textContent = '♥'.repeat(Math.max(0, this.hp)) + '♡'.repeat(Math.max(0, this.maxHp - this.hp));
      const totalJudged = this.blocked + this.missed;
      const acc = totalJudged === 0 ? 100 : (this.blocked / totalJudged) * 100;
      document.getElementById('hud-acc').textContent = `${acc.toFixed(1)}%`;
    }

    spawnBurst(x, y, color, count = 14) {
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 70 + Math.random() * 190;
        this.particles.push({
          x, y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          size: 3 + Math.random() * 4.5,
          color,
          life: 1,
          decay: 2.2 + Math.random() * 1.4
        });
      }
    }

    finishGame(cleared) {
      this.mode = 'result';
      document.getElementById('btn-ingame-pause').classList.add('hidden');
      const totalJudged = this.blocked + this.missed;
      const acc = totalJudged === 0 ? 0 : (this.blocked / totalJudged) * 100;

      let grade = 'C';
      if (!cleared && !this.isEndless) grade = 'F';
      else if (this.missed === 0 && this.blocked > 0) grade = 'S+';
      else if (acc >= 95) grade = 'S';
      else if (acc >= 88) grade = 'A';
      else if (acc >= 75) grade = 'B';

      // Save best records
      if (this.isEndless) {
        if (this.score > (this.records.endless_best || 0)) {
          this.records.endless_best = this.score;
          this.saveRecords();
        }
      } else if (cleared) {
        const prev = this.records[this.currentTrack.id] || {};
        if (this.score >= (prev.score || 0)) {
          this.records[this.currentTrack.id] = { score: this.score, grade, acc: Math.round(acc) };
          this.saveRecords();
        }
      }

      if (cleared) {
        this.synth.playVictory();
        if (typeof confetti === 'function') {
          confetti({ particleCount: 95, spread: 75, origin: { y: 0.55 } });
        }
      }

      document.getElementById('res-grade').innerHTML = `<span>${this.isEndless ? '♾️' : grade}</span>`;
      document.getElementById('res-title').textContent = this.isEndless
        ? 'SURVIVAL COMPLETE!'
        : cleared
          ? (this.missed === 0 ? '🏆 FULL COMBO CLEAR!' : '✨ STAGE CLEAR!')
          : '💥 SHIELD BROKEN';
      document.getElementById('res-track').textContent = `${this.currentTrack.name} · ${this.currentTrack.diff}`;
      document.getElementById('res-score').textContent = this.score.toLocaleString();
      document.getElementById('res-combo').textContent = this.maxCombo;
      document.getElementById('res-acc').textContent = `${acc.toFixed(1)}%`;
      document.getElementById('res-counts').textContent = `${this.blocked} / ${this.missed}`;
      document.getElementById('result-overlay').classList.remove('hidden');
    }

    loop(ts) {
      const dt = Math.min(0.05, (ts - (this.lastFrameTs || ts)) / 1000);
      this.lastFrameTs = ts;

      this.update(dt);
      this.render();
      requestAnimationFrame(t => this.loop(t));
    }

    update(dt) {
      this.bgSpin += dt * 0.28;
      this.shieldFlash = Math.max(0, this.shieldFlash - dt * 5);
      this.coreHitFlash = Math.max(0, this.coreHitFlash - dt * 3.5);
      this.shakeX *= Math.pow(0.001, dt);
      this.shakeY *= Math.pow(0.001, dt);

      // Smooth shortest-path angular spring for shield
      const targetAngle = DIR_ANGLES[this.shieldDir];
      let diff = targetAngle - this.shieldVisualAngle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.shieldVisualAngle += diff * Math.min(1, dt * 32);

      // Update particles / rings / popups
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.94;
        p.vy *= 0.94;
        p.life -= p.decay * dt;
        if (p.life <= 0) this.particles.splice(i, 1);
      }
      for (let i = this.rings.length - 1; i >= 0; i--) {
        const r = this.rings[i];
        r.r += r.speed * dt;
        r.life -= dt * 2.4;
        if (r.life <= 0) this.rings.splice(i, 1);
      }
      for (let i = this.popups.length - 1; i >= 0; i--) {
        const pop = this.popups[i];
        pop.y -= 38 * dt;
        pop.life -= dt * 1.9;
        if (pop.life <= 0) this.popups.splice(i, 1);
      }

      if (this.mode !== 'playing') return;

      const songTime = this.getSongTime();
      this.scheduleMusic(songTime);

      if (this.isEndless) {
        const curBeat = songTime / this.beatDur;
        this.extendEndlessNotes(curBeat + 14);
        document.getElementById('song-progress-fill').style.width = `${Math.min(100, (this.blocked % 50) * 2)}%`;
      } else {
        const pct = Math.max(0, Math.min(100, (songTime / this.totalDuration) * 100));
        document.getElementById('song-progress-fill').style.width = `${pct}%`;
      }

      const cx = this.size / 2;
      const cy = this.size / 2;
      const shieldR = this.size * 0.145;

      // Judge active arrows
      let anyRemaining = false;
      for (const note of this.notes) {
        if (note.state !== 'active') continue;
        anyRemaining = true;

        const timeToHit = note.hitTime - songTime;

        // Clean shield contact check: block slightly early (up to 35ms) or during grace window (up to 55ms)
        if (timeToHit <= 0.035 && timeToHit >= -0.055) {
          if (this.shieldDir === note.hitDir) {
            note.state = 'blocked';
            this.blocked++;
            this.combo++;
            if (this.combo > this.maxCombo) this.maxCombo = this.combo;
            const mult = 1 + Math.floor(this.combo / 10) * 0.25;
            this.score += Math.round(100 * mult);
            this.shieldFlash = 1;

            const hitAng = DIR_ANGLES[note.hitDir];
            const ix = cx + Math.cos(hitAng) * shieldR;
            const iy = cy + Math.sin(hitAng) * shieldR;
            const col = ARROW_STYLE[note.type].color;
            this.spawnBurst(ix, iy, col, 14);
            this.rings.push({ x: cx, y: cy, r: shieldR, speed: 240, color: col, life: 0.75 });
            this.popups.push({ x: ix, y: iy - 10, text: this.combo >= 10 ? `PERFECT ${this.combo}×` : 'PERFECT!', color: col, life: 1 });

            // Micro directional kickback
            this.shakeX -= Math.cos(hitAng) * 4;
            this.shakeY -= Math.sin(hitAng) * 4;
            this.synth.playBlock(this.combo);

            // Heal +1 HP every 25 combo!
            if (this.combo % 25 === 0 && this.hp < this.maxHp) {
              this.hp++;
              this.synth.playHeal();
              this.popups.push({ x: cx, y: cy - 34, text: '♥ +1 HP 회복!', color: '#34d399', life: 1.3 });
            }
            this.updateHUD();
          }
        } else if (timeToHit < -0.055) {
          // Missed! Arrow hits center core
          note.state = 'missed';
          this.missed++;
          this.combo = 0;
          this.hp--;
          this.coreHitFlash = 1;
          this.shakeX = (Math.random() - 0.5) * 18;
          this.shakeY = (Math.random() - 0.5) * 18;
          this.spawnBurst(cx, cy, '#fb7185', 22);
          this.popups.push({ x: cx, y: cy - 18, text: 'MISS!', color: '#fb7185', life: 1.1 });
          this.synth.playMiss();
          this.updateHUD();

          if (this.hp <= 0) {
            this.finishGame(false);
            return;
          }
        }
      }

      // Track clear check
      if (!this.isEndless && !anyRemaining && songTime >= this.totalDuration - 0.2) {
        this.finishGame(true);
      }
    }

    render() {
      const ctx = this.ctx;
      const S = this.size || 560;
      const cx = S / 2 + this.shakeX;
      const cy = S / 2 + this.shakeY;
      const shieldR = S * 0.145;
      const spawnR = S * 0.47;

      const songTime = this.mode === 'playing' ? this.getSongTime() : this.pausedAtSongTime;
      const beatFrac = this.mode === 'playing' ? ((songTime / this.beatDur) % 1 + 1) % 1 : 0.5;
      const beatPulse = Math.pow(Math.max(0, 1 - beatFrac * 2.4), 2);
      const accent = this.currentTrack.accent || '#38bdf8';

      // Clean flat-neon dark studio backdrop
      ctx.fillStyle = '#080d1a';
      ctx.fillRect(0, 0, S, S);

      // Subtle radial beat glow
      const bgGrad = ctx.createRadialGradient(cx, cy, shieldR * 0.4, cx, cy, S * 0.55);
      bgGrad.addColorStop(0, this.coreHitFlash > 0.1 ? `rgba(244, 63, 94, ${0.28 * this.coreHitFlash})` : `${accent}24`);
      bgGrad.addColorStop(1, 'rgba(8, 13, 26, 0)');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, S, S);

      // Rotating geometric background rhombuses (Project Rhombus signature flat style!)
      ctx.save();
      ctx.translate(cx, cy);
      for (let i = 1; i <= 3; i++) {
        ctx.save();
        ctx.rotate(this.bgSpin * (i % 2 === 0 ? -0.6 : 0.5) + i * 0.35);
        const rad = S * (0.19 + i * 0.11) + beatPulse * (4 * i);
        ctx.strokeStyle = `rgba(148, 163, 184, ${0.075 - i * 0.015})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(0, -rad);
        ctx.lineTo(rad, 0);
        ctx.lineTo(0, rad);
        ctx.lineTo(-rad, 0);
        ctx.closePath();
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();

      // 4 Approach Lane Guides
      ctx.save();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.1)';
      ctx.lineWidth = 2;
      DIR_ANGLES.forEach(ang => {
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(ang) * (shieldR + 8), cy + Math.sin(ang) * (shieldR + 8));
        ctx.lineTo(cx + Math.cos(ang) * (spawnR + 12), cy + Math.sin(ang) * (spawnR + 12));
        ctx.stroke();
      });

      // Turn-trigger reference ring (where yellow/green arrows curve!)
      const turnR = spawnR + (shieldR - spawnR) * 0.54;
      ctx.setLineDash([4, 7]);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(cx, cy, turnR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // Expanding beat / block shockwave rings
      this.rings.forEach(rg => {
        ctx.save();
        ctx.globalAlpha = Math.max(0, rg.life);
        ctx.strokeStyle = rg.color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(rg.x, rg.y, rg.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      });

      // Shield Orbit Ring
      ctx.save();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.24)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(cx, cy, shieldR, 0, Math.PI * 2);
      ctx.stroke();

      // Active Shield Arc (90° crisp glowing defensive arc)
      const arcSpan = Math.PI * 0.44;
      const shCol = this.shieldFlash > 0.1 ? '#ffffff' : accent;
      ctx.strokeStyle = shCol;
      ctx.lineWidth = 8 + this.shieldFlash * 4;
      ctx.lineCap = 'round';
      ctx.shadowColor = accent;
      ctx.shadowBlur = 16 + this.shieldFlash * 14;
      ctx.beginPath();
      ctx.arc(cx, cy, shieldR, this.shieldVisualAngle - arcSpan, this.shieldVisualAngle + arcSpan);
      ctx.stroke();

      // Shield directional chevron indicator
      const tipX = cx + Math.cos(this.shieldVisualAngle) * (shieldR + 10);
      const tipY = cy + Math.sin(this.shieldVisualAngle) * (shieldR + 10);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(tipX, tipY, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Center Rhombus Core (Beat-Reactive Diamond!)
      ctx.save();
      ctx.translate(cx, cy);
      const coreR = S * 0.068 + beatPulse * 5.5;
      ctx.shadowColor = this.coreHitFlash > 0.1 ? '#fb7185' : accent;
      ctx.shadowBlur = 22;
      ctx.fillStyle = this.coreHitFlash > 0.1 ? '#fb7185' : '#0f172a';
      ctx.strokeStyle = this.coreHitFlash > 0.1 ? '#fecdd3' : accent;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(0, -coreR);
      ctx.lineTo(coreR, 0);
      ctx.lineTo(0, coreR);
      ctx.lineTo(-coreR, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Inner nested diamond
      const innerR = coreR * 0.48;
      ctx.fillStyle = this.coreHitFlash > 0.1 ? '#ffffff' : accent;
      ctx.beginPath();
      ctx.moveTo(0, -innerR);
      ctx.lineTo(innerR, 0);
      ctx.lineTo(0, innerR);
      ctx.lineTo(-innerR, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Center Combo watermark when >= 5
      if (this.mode === 'playing' && this.combo >= 5) {
        ctx.save();
        ctx.fillStyle = 'rgba(248, 250, 252, 0.9)';
        ctx.font = `900 ${Math.floor(S * 0.036)}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${this.combo}`, cx, cy);
        ctx.restore();
      }

      // Draw Active Approaching Arrows
      if (this.mode === 'playing' || this.mode === 'paused') {
        // Identify the single closest upcoming arrow so it gets a crisp target highlight
        let closestNote = null;
        let minDt = Infinity;
        for (const n of this.notes) {
          if (n.state === 'active' && songTime >= n.spawnTime) {
            const rem = n.hitTime - songTime;
            if (rem < minDt) {
              minDt = rem;
              closestNote = n;
            }
          }
        }

        for (const note of this.notes) {
          if (note.state !== 'active') continue;
          if (songTime < note.spawnTime) continue;

          const p = (songTime - note.spawnTime) / note.leadTime;
          if (p < 0 || p > 1.25) continue;

          const pos = computeArrowPos(note, p, cx, cy, spawnR, shieldR);
          const style = ARROW_STYLE[note.type];
          const isClosest = note === closestNote;

          // Subtle curve preview arc for yellow/green trick arrows before they finish turning
          if ((note.type === 'reverse' || note.type === 'curve') && p < 0.78) {
            ctx.save();
            ctx.strokeStyle = style.color;
            ctx.globalAlpha = 0.25;
            ctx.lineWidth = 2;
            ctx.setLineDash([4, 5]);
            const sAng = DIR_ANGLES[note.spawnDir];
            const sweep = note.type === 'reverse' ? Math.PI : Math.PI / 2;
            ctx.beginPath();
            ctx.arc(cx, cy, Math.max(shieldR + 10, pos.r), sAng, sAng + sweep);
            ctx.stroke();
            ctx.restore();
          }

          // Arrow chevron body
          ctx.save();
          ctx.translate(pos.x, pos.y);
          ctx.rotate(pos.facingAngle);
          const sz = S * (isClosest ? 0.032 : 0.027);

          ctx.shadowColor = isClosest ? '#ffffff' : style.color;
          ctx.shadowBlur = isClosest ? 18 : 10;
          ctx.fillStyle = style.color;
          ctx.beginPath();
          ctx.moveTo(sz * 1.15, 0);
          ctx.lineTo(-sz * 0.8, -sz * 0.85);
          ctx.lineTo(-sz * 0.35, 0);
          ctx.lineTo(-sz * 0.8, sz * 0.85);
          ctx.closePath();
          ctx.fill();

          // Bright highlight outline on closest threat
          ctx.strokeStyle = isClosest ? '#ffffff' : 'rgba(255,255,255,0.55)';
          ctx.lineWidth = isClosest ? 2.4 : 1.2;
          ctx.stroke();
          ctx.restore();
        }
      }

      // Geometric diamond particles
      this.particles.forEach(p => {
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.translate(p.x, p.y);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
        ctx.restore();
      });

      // Floating Popups
      this.popups.forEach(pop => {
        ctx.save();
        ctx.globalAlpha = Math.max(0, pop.life);
        ctx.fillStyle = pop.color;
        ctx.font = `900 ${Math.floor(S * 0.027)}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(pop.text, pop.x, pop.y);
        ctx.restore();
      });
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    window.neonDiamondGame = new RhombusGame();
  });

  return { TRACKS, buildTrackChart, computeArrowPos, computeHitDir };
});
