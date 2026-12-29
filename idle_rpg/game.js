/**
 * ⚔️ 쌈뽕 용사 키우기 (SsamPong Idle RPG) - 핵심 게임 엔진 & 60fps 캔버스 배틀 렌더러
 */
(function () {
  'use strict';

  const D = window.IdleRPGData;
  const SAVE_KEY = 'ssampong_idle_rpg_v1';

  // =========================================================================
  // 1. WEB AUDIO SYNTH SOUND FX
  // =========================================================================
  class SoundFX {
    constructor() {
      this.ctx = null;
      this.enabled = true;
    }
    init() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) this.ctx = new AC();
      }
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    }
    beep(freq, endFreq, dur, type = 'triangle', vol = 0.14) {
      if (!this.enabled) return;
      this.init();
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), t + dur);
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    }
    hit(isCrit) {
      if (isCrit) {
        this.beep(680, 220, 0.1, 'sawtooth', 0.14);
        this.beep(1100, 1480, 0.09, 'sine', 0.1);
      } else {
        this.beep(320 + Math.random() * 80, 110, 0.06, 'triangle', 0.1);
      }
    }
    skill(id) {
      if (id === 'flame') this.beep(260, 80, 0.24, 'sawtooth', 0.16);
      else if (id === 'thunder') { this.beep(1400, 180, 0.18, 'square', 0.13); }
      else if (id === 'blessing') { this.beep(523, 1046, 0.28, 'sine', 0.16); }
      else if (id === 'meteor') { this.beep(180, 42, 0.42, 'sawtooth', 0.2); }
    }
    coin() { this.beep(1320, 1760, 0.08, 'sine', 0.08); }
    levelUp() {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
        setTimeout(() => this.beep(f, f * 1.02, 0.2, 'sine', 0.14), i * 70);
      });
    }
    gacha(maxRarity) {
      if (maxRarity >= 3) this.levelUp();
      else this.beep(600, 960, 0.14, 'triangle', 0.14);
    }
  }

  // =========================================================================
  // 2. MAIN IDLE RPG ENGINE
  // =========================================================================
  class IdleRPG {
    constructor() {
      this.sfx = new SoundFX();
      this.canvas = document.getElementById('battleCanvas');
      this.ctx = this.canvas.getContext('2d');

      this.state = this.createDefaultState();
      this.buyMultiplier = 1; // 1 | 10 | 'max'
      this.activeTab = 'stats';

      // Runtime Battle Entities
      this.hero = {
        x: 0.24, y: 0, hp: 100, maxHp: 100,
        atkTimer: 0, petTimer: 0, lunge: 0, hurtFlash: 0,
        buffTimer: 0, buffAtkPct: 0, walkPhase: 0
      };
      this.enemy = null;
      this.isRunningToNext = false;
      this.runTimer = 0;
      this.bgScroll = 0;
      this.bossTimer = 25;
      this.screenShake = 0;
      this.skillCooldowns = { flame: 0, thunder: 0, blessing: 0, meteor: 0 };

      // Visual FX pools
      this.fx = [];
      this.floatTexts = [];
      this.particles = [];
      this.coins = [];

      this.lastTime = performance.now();
      this.saveTimer = 0;
      this.uiTickTimer = 0;

      this.loadGame();
      this.resizeCanvas();
      this.bindEvents();
      this.recalcHeroMaxHp(true);
      this.spawnEnemy();
      this.renderAllUI();
      this.startLoop();
    }

    createDefaultState() {
      return {
        gold: 50,
        gems: 350, // Starter gems so player can try gacha right away!
        soulStones: 0,
        rebirthCount: 0,
        level: 1,
        exp: 0,
        stage: 1,
        maxStage: 1,
        wave: 1, // 1..5 (5 = Boss!)
        farmingMode: false,
        autoSkill: true,
        stats: { atk: 1, hp: 1, spd: 1, crit: 1, critDmg: 1, gold: 1 },
        skillLvs: { flame: 1, thunder: 1, blessing: 1, meteor: 1 },
        inventory: { w0: 1, a0: 1, p0: 1 }, // itemId -> count (count >= 1 owned, count-1 = +level)
        equipped: { weapon: 'w0', armor: 'a0', pet: 'p0' },
        questIdx: 0,
        questProgress: { kills: 0, gacha: 0 },
        totalKills: 0,
        totalGacha: 0,
        lastSaveTime: Date.now()
      };
    }

    // =========================================================================
    // SAVE / LOAD & OFFLINE IDLE REWARD (초고속 즉시 저장 + 백업 키 이중화)
    // =========================================================================
    saveGame(showFlash = false) {
      if (this.isResetting) return;
      this.state.lastSaveTime = Date.now();
      try {
        const serialized = JSON.stringify(this.state);
        localStorage.setItem(SAVE_KEY, serialized);
        localStorage.setItem(SAVE_KEY + '_bak', serialized);
      } catch (_) {}

      const badge = document.getElementById('btn-save-now');
      if (badge && showFlash) {
        badge.innerText = '💾 저장 완료!';
        badge.classList.add('flash');
        clearTimeout(this.saveFlashTimer);
        this.saveFlashTimer = setTimeout(() => {
          badge.innerText = '💾 자동저장';
          badge.classList.remove('flash');
        }, 700);
      }
    }

    loadGame() {
      try {
        const raw = localStorage.getItem(SAVE_KEY) || localStorage.getItem(SAVE_KEY + '_bak');
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed.stage === 'number') {
          this.state = Object.assign(this.createDefaultState(), parsed);
          this.state.stats = Object.assign(this.createDefaultState().stats, parsed.stats || {});
          this.state.skillLvs = Object.assign(this.createDefaultState().skillLvs, parsed.skillLvs || {});
          this.state.equipped = Object.assign(this.createDefaultState().equipped, parsed.equipped || {});
          this.state.inventory = Object.assign({ w0: 1, a0: 1, p0: 1 }, parsed.inventory || {});

          // Calculate Offline Idle Rewards (if away >= 20 seconds, capped at 12 hours)
          const elapsedSec = Math.floor((Date.now() - (this.state.lastSaveTime || Date.now())) / 1000);
          if (elapsedSec >= 20) {
            const cappedSec = Math.min(elapsedSec, 12 * 3600);
            const killsPerMin = 12 * Math.min(3, this.getAtkSpeed());
            const estKills = Math.max(1, Math.floor((cappedSec / 60) * killsPerMin * 0.65));
            const goldReward = Math.floor(estKills * this.getMobGoldReward(this.state.stage, false));
            const expReward = Math.floor(estKills * this.getMobExpReward(this.state.stage, false));

            this.state.gold += goldReward;
            this.gainExp(expReward);
            this.saveGame(false);
            this.showOfflineModal(cappedSec, estKills, goldReward, expReward);
          }
        }
      } catch (e) {
        console.warn('Save load error:', e);
      }
    }

    showOfflineModal(sec, kills, gold, exp) {
      const modal = document.getElementById('offline-modal');
      const mins = Math.floor(sec / 60);
      const hrs = Math.floor(mins / 60);
      const timeStr = hrs > 0 ? `${hrs}시간 ${mins % 60}분` : mins > 0 ? `${mins}분 ${sec % 60}초` : `${sec}초`;
      document.getElementById('offline-time-txt').innerText = timeStr;
      document.getElementById('offline-kills-txt').innerText = `${D.formatNum(kills)}마리`;
      document.getElementById('offline-gold-txt').innerText = `+${D.formatNum(gold)} G`;
      document.getElementById('offline-exp-txt').innerText = `+${D.formatNum(exp)} EXP`;
      modal.classList.remove('hidden');
    }

    // =========================================================================
    // COMPUTED COMBAT STATS
    // =========================================================================
    getEquipPower(itemId) {
      const item = D.EQUIPMENT_POOL.find(x => x.id === itemId);
      if (!item) return 0;
      const count = this.state.inventory[itemId] || 0;
      if (count <= 0) return 0;
      const enhanceLv = count - 1;
      return item.baseVal * (1 + enhanceLv * 0.25);
    }

    getSoulMultiplier() {
      return 1 + this.state.soulStones * 0.5;
    }

    getATK() {
      const s = this.state;
      const base = 10 + (s.stats.atk - 1) * 6 + Math.pow(s.stats.atk, 1.42) * 2.2;
      const lvBonus = 1 + (s.level - 1) * 0.08;
      const wep = this.getEquipPower(s.equipped.weapon);
      const pet = this.getEquipPower(s.equipped.pet) * 0.65;
      const buffMult = this.hero.buffTimer > 0 ? (1 + this.hero.buffAtkPct / 100) : 1;
      return Math.floor((base + wep + pet) * lvBonus * this.getSoulMultiplier() * buffMult);
    }

    getMaxHP() {
      const s = this.state;
      const base = 90 + (s.stats.hp - 1) * 32 + Math.pow(s.stats.hp, 1.38) * 14;
      const arm = this.getEquipPower(s.equipped.armor);
      const lvBonus = 1 + (s.level - 1) * 0.1;
      return Math.floor((base + arm) * lvBonus * (1 + s.soulStones * 0.25));
    }

    getHpRegenPerSec() {
      return this.getMaxHP() * (0.025 + Math.min(0.06, this.state.stats.hp * 0.001));
    }

    getAtkSpeed() {
      const base = 1.05 + (this.state.stats.spd - 1) * 0.085;
      return base * (this.hero.buffTimer > 0 ? 1.85 : 1.0);
    }

    getCritChance() {
      return Math.min(80, 5 + (this.state.stats.crit - 1) * 1.5);
    }

    getCritMult() {
      return 1.6 + (this.state.stats.critDmg - 1) * 0.15;
    }

    getGoldMult() {
      const petGold = this.getEquipPower(this.state.equipped.pet) * 0.004;
      return (1 + (this.state.stats.gold - 1) * 0.12 + petGold) * this.getSoulMultiplier();
    }

    getCombatPower() {
      const dps = this.getATK() * this.getAtkSpeed() * (1 + (this.getCritChance() / 100) * (this.getCritMult() - 1));
      return Math.floor(dps * 2.5 + this.getMaxHP() * 0.25);
    }

    getExpNeeded(lv) {
      return Math.floor(40 * Math.pow(1.28, lv - 1));
    }

    getStatCost(statId, currentLv) {
      const def = D.STAT_UPGRADES.find(u => u.id === statId);
      return Math.floor(def.baseCost * Math.pow(def.growth, currentLv - 1));
    }

    getSkillCost(skillId) {
      const def = D.SKILLS.find(s => s.id === skillId);
      const lv = this.state.skillLvs[skillId] || 1;
      return Math.floor(def.baseCost * Math.pow(def.costGrowth, lv - 1));
    }

    getMobGoldReward(stage, isBoss) {
      const base = 14 * Math.pow(1.36, stage - 1);
      return Math.floor(base * (isBoss ? 6.5 : 1.0) * this.getGoldMult());
    }

    getMobExpReward(stage, isBoss) {
      return Math.floor(12 * Math.pow(1.26, stage - 1) * (isBoss ? 5 : 1));
    }

    getRebirthSoulGain() {
      if (this.state.maxStage < 6) return 0;
      return Math.floor(Math.pow(this.state.maxStage - 4, 1.38));
    }

    recalcHeroMaxHp(fullHeal = false) {
      const prevMax = this.hero.maxHp || 100;
      const nextMax = this.getMaxHP();
      this.hero.maxHp = nextMax;
      if (fullHeal) this.hero.hp = nextMax;
      else this.hero.hp = Math.min(nextMax, this.hero.hp + Math.max(0, nextMax - prevMax));
    }

    // =========================================================================
    // ENEMY SPAWNING & COMBAT
    // =========================================================================
    getCurrentChapter() {
      const idx = Math.floor((this.state.stage - 1) / 3) % D.CHAPTERS.length;
      return D.CHAPTERS[idx];
    }

    spawnEnemy() {
      const st = this.state.stage;
      const isBoss = this.state.wave === 5 && !this.state.farmingMode;
      const ch = this.getCurrentChapter();
      const tpl = isBoss ? ch.boss : ch.mobs[(this.state.wave + st) % ch.mobs.length];

      const hpScale = 48 * Math.pow(1.48, st - 1);
      const atkScale = 6 * Math.pow(1.36, st - 1);
      const maxHp = Math.floor(hpScale * (isBoss ? 5.8 : (0.9 + this.state.wave * 0.1)));
      const atk = Math.floor(atkScale * (isBoss ? 2.1 : 1.0));

      this.enemy = {
        name: isBoss ? `${tpl.name} (BOSS)` : `${tpl.name} Lv.${st}`,
        shape: tpl.shape,
        color: tpl.color,
        eye: tpl.eye,
        isBoss,
        maxHp,
        hp: maxHp,
        atk,
        x: 1.08, // enters from right
        targetX: isBoss ? 0.72 : 0.74,
        atkTimer: 0.7,
        hurtFlash: 0,
        knockback: 0,
        stunTimer: 0,
        hopPhase: Math.random() * 6
      };

      if (isBoss) {
        this.bossTimer = 25.0;
        this.addFloatText(0.5, 0.25, '⚠️ BOSS APPEAR!', '#f43f5e', 26);
      }
      this.updateTopHUD();
    }

    dealDamageToEnemy(amount, opts = {}) {
      if (!this.enemy || this.enemy.hp <= 0) return;
      const dmg = Math.max(1, Math.floor(amount));
      this.enemy.hp = Math.max(0, this.enemy.hp - dmg);
      this.enemy.hurtFlash = 0.14;
      this.enemy.knockback = opts.isSkill ? 14 : opts.isCrit ? 9 : 4;

      if (opts.stun) this.enemy.stunTimer = Math.max(this.enemy.stunTimer, opts.stun);

      const ex = this.enemy.x + (Math.random() - 0.5) * 0.06;
      const ey = (this.enemy.isBoss ? 0.42 : 0.5) + (Math.random() - 0.5) * 0.06;
      const color = opts.color || (opts.isCrit ? '#facc15' : '#f8fafc');
      const size = opts.isSkill ? 24 : opts.isCrit ? 22 : 16;
      const prefix = opts.isSkill ? '⚡ ' : opts.isCrit ? '💥 ' : '';
      this.addFloatText(ex, ey, prefix + D.formatNum(dmg), color, size);

      // Hit sparks
      const pCount = opts.isSkill ? 14 : opts.isCrit ? 9 : 4;
      for (let i = 0; i < pCount; i++) {
        this.particles.push({
          x: this.enemy.x * this.w,
          y: this.groundY - (this.enemy.isBoss ? 48 : 30),
          vx: (Math.random() - 0.3) * 260,
          vy: -Math.random() * 200 - 40,
          color,
          size: 2.5 + Math.random() * 3,
          life: 0.45 + Math.random() * 0.25
        });
      }

      if (opts.isCrit || opts.isSkill) {
        this.screenShake = Math.max(this.screenShake, opts.isSkill ? 10 : 5);
      }

      if (this.enemy.hp <= 0) {
        this.onEnemyDefeated();
      }
    }

    onEnemyDefeated() {
      const wasBoss = this.enemy.isBoss;
      const goldGain = this.getMobGoldReward(this.state.stage, wasBoss);
      const expGain = this.getMobExpReward(this.state.stage, wasBoss);
      const gemGain = wasBoss ? (40 + this.state.stage * 8) : (Math.random() < 0.16 ? 5 : 0);

      this.state.gold += goldGain;
      this.state.gems += gemGain;
      this.state.totalKills++;
      this.state.questProgress.kills++;
      this.gainExp(expGain);

      this.sfx.coin();
      this.addFloatText(this.enemy.x, 0.36, `+${D.formatNum(goldGain)} G`, '#fbbf24', 17);
      if (gemGain > 0) {
        this.addFloatText(this.enemy.x + 0.05, 0.28, `+${gemGain} 💎`, '#38bdf8', 18);
      }

      // Coin shower physics
      const coinCount = wasBoss ? 14 : 5;
      for (let i = 0; i < coinCount; i++) {
        this.coins.push({
          x: this.enemy.x * this.w,
          y: this.groundY - 26,
          vx: (Math.random() - 0.5) * 220,
          vy: -Math.random() * 260 - 100,
          life: 1.1 + Math.random() * 0.3
        });
      }

      // Death burst particles
      for (let i = 0; i < (wasBoss ? 28 : 14); i++) {
        this.particles.push({
          x: this.enemy.x * this.w,
          y: this.groundY - 32,
          vx: (Math.random() - 0.5) * 320,
          vy: -Math.random() * 280 - 30,
          color: this.enemy.color,
          size: 3 + Math.random() * 4,
          life: 0.6 + Math.random() * 0.35
        });
      }

      // Advance wave / stage
      if (this.state.farmingMode) {
        this.state.wave = (this.state.wave % 4) + 1;
      } else if (wasBoss) {
        this.state.stage++;
        this.state.maxStage = Math.max(this.state.maxStage, this.state.stage);
        this.state.wave = 1;
        this.hero.hp = this.hero.maxHp; // Full heal on stage clear!
        this.sfx.levelUp();
        this.addFloatText(0.5, 0.22, `🎉 STAGE ${this.state.stage} 돌입!`, '#34d399', 26);
        if (typeof confetti === 'function') {
          confetti({ particleCount: 55, spread: 65, origin: { y: 0.3 } });
        }
      } else {
        this.state.wave++;
      }

      this.enemy = null;
      this.isRunningToNext = true;
      this.runTimer = 0.42;

      this.saveGame(false);
      this.updateTopHUD();
      this.renderQuestBar();
      this.renderCurrentTab();
    }

    onHeroDefeated() {
      const wasBoss = this.enemy && this.enemy.isBoss;
      this.hero.hp = this.hero.maxHp;
      this.state.farmingMode = true;
      this.state.wave = 1;
      this.addFloatText(0.32, 0.3, wasBoss ? '💀 보스 패배! 안전 파밍 모드 전환' : '💀 후퇴 후 회복!', '#fb7185', 18);
      this.saveGame(false);
      this.spawnEnemy();
      this.updateTopHUD();
    }

    challengeBoss() {
      this.state.farmingMode = false;
      this.state.wave = 5;
      this.hero.hp = this.hero.maxHp;
      this.isRunningToNext = false;
      this.saveGame(false);
      this.spawnEnemy();
      this.updateTopHUD();
    }

    gainExp(amount) {
      this.state.exp += amount;
      let leveled = false;
      while (this.state.exp >= this.getExpNeeded(this.state.level)) {
        this.state.exp -= this.getExpNeeded(this.state.level);
        this.state.level++;
        this.state.gems += 25;
        leveled = true;
      }
      if (leveled) {
        this.recalcHeroMaxHp(true);
        this.sfx.levelUp();
        this.addFloatText(this.hero.x, 0.26, `⬆️ LEVEL UP! Lv.${this.state.level} (+25💎)`, '#34d399', 20);
      }
    }

    // =========================================================================
    // ACTIVE SKILLS & TAP ATTACK
    // =========================================================================
    castSkill(skillId) {
      const def = D.SKILLS.find(s => s.id === skillId);
      if (!def) return false;
      if (this.state.maxStage < def.unlockStage) return false;
      if (this.skillCooldowns[skillId] > 0) return false;
      if (skillId !== 'blessing' && (!this.enemy || this.enemy.hp <= 0 || this.enemy.x > 0.9)) return false;

      const lv = this.state.skillLvs[skillId] || 1;
      const pct = def.basePct + (lv - 1) * def.pctPerLv;
      this.skillCooldowns[skillId] = def.cooldown;
      this.sfx.skill(skillId);

      const atk = this.getATK();
      if (skillId === 'flame') {
        this.hero.lunge = 1;
        this.fx.push({ type: 'flame', t: 0, dur: 0.45, x: this.hero.x * this.w + 30 });
        this.dealDamageToEnemy(atk * (pct / 100), { isSkill: true, color: '#f97316' });
      } else if (skillId === 'thunder') {
        this.fx.push({ type: 'thunder', t: 0, dur: 0.42, tx: this.enemy.x * this.w });
        this.dealDamageToEnemy(atk * (pct / 100), { isSkill: true, color: '#38bdf8', stun: 1.5 });
      } else if (skillId === 'blessing') {
        const heal = Math.floor(this.hero.maxHp * 0.45);
        this.hero.hp = Math.min(this.hero.maxHp, this.hero.hp + heal);
        this.hero.buffTimer = 6.0;
        this.hero.buffAtkPct = pct;
        this.fx.push({ type: 'blessing', t: 0, dur: 0.7 });
        this.addFloatText(this.hero.x, 0.34, `+${D.formatNum(heal)} HP · 공속 2배!`, '#34d399', 18);
      } else if (skillId === 'meteor') {
        this.fx.push({ type: 'meteor', t: 0, dur: 0.65, tx: this.enemy.x * this.w });
        this.dealDamageToEnemy(atk * (pct / 100), { isSkill: true, color: '#f43f5e', stun: 0.8 });
      }
      this.updateSkillBarHUD();
      return true;
    }

    tapAttack(clientX, clientY) {
      if (!this.enemy || this.enemy.hp <= 0) return;
      this.hero.lunge = 0.7;
      const isCrit = Math.random() * 100 < this.getCritChance();
      const dmg = this.getATK() * 0.55 * (isCrit ? this.getCritMult() : 1);
      this.sfx.hit(isCrit);
      this.fx.push({ type: 'slash', t: 0, dur: 0.18, x: this.enemy.x * this.w, y: this.groundY - 34, color: '#38bdf8' });
      this.dealDamageToEnemy(dmg, { isCrit });
    }

    // =========================================================================
    // UPGRADES, GACHA, EQUIPMENT, QUESTS, PRESTIGE
    // =========================================================================
    buyStatUpgrade(statId) {
      const def = D.STAT_UPGRADES.find(u => u.id === statId);
      const maxLv = def.maxLv || 99999;
      let bought = 0;
      const limit = this.buyMultiplier === 'max' ? 200 : this.buyMultiplier;

      for (let i = 0; i < limit; i++) {
        const lv = this.state.stats[statId];
        if (lv >= maxLv) break;
        const cost = this.getStatCost(statId, lv);
        if (this.state.gold < cost) break;
        this.state.gold -= cost;
        this.state.stats[statId]++;
        bought++;
      }

      if (bought > 0) {
        if (statId === 'hp') this.recalcHeroMaxHp(false);
        this.sfx.beep(560, 820, 0.07, 'triangle', 0.1);
        this.saveGame(false);
        this.updateTopHUD();
        this.renderQuestBar();
        this.renderCurrentTab();
      }
    }

    upgradeSkill(skillId) {
      const def = D.SKILLS.find(s => s.id === skillId);
      if (this.state.maxStage < def.unlockStage) return;
      const cost = this.getSkillCost(skillId);
      if (this.state.gold < cost) return;
      this.state.gold -= cost;
      this.state.skillLvs[skillId] = (this.state.skillLvs[skillId] || 1) + 1;
      this.sfx.beep(660, 1020, 0.1, 'sine', 0.12);
      this.saveGame(false);
      this.updateTopHUD();
      this.renderCurrentTab();
    }

    rollSingleGacha(guaranteeRare = false) {
      const totalW = D.RARITIES.reduce((s, r) => s + (guaranteeRare && r.id < 2 ? 0 : r.weight), 0);
      let roll = Math.random() * totalW;
      let chosenRarity = 0;
      for (const r of D.RARITIES) {
        if (guaranteeRare && r.id < 2) continue;
        roll -= r.weight;
        if (roll <= 0) { chosenRarity = r.id; break; }
      }
      const candidates = D.EQUIPMENT_POOL.filter(it => it.rarity === chosenRarity);
      return candidates[Math.floor(Math.random() * candidates.length)];
    }

    pullGacha(count) {
      const cost = count === 10 ? 900 : 100;
      if (this.state.gems < cost) {
        alert(`💎 보석이 부족합니다! (필요: ${cost}💎 / 보유: ${this.state.gems}💎)\n보스 처치와 퀘스트 보상으로 보석을 모아보세요!`);
        return;
      }
      this.state.gems -= cost;
      this.state.totalGacha += count;
      this.state.questProgress.gacha += count;

      const pulls = [];
      let bestRarity = 0;
      for (let i = 0; i < count; i++) {
        const item = this.rollSingleGacha(count === 10 && i === 9);
        const isNew = !this.state.inventory[item.id];
        this.state.inventory[item.id] = (this.state.inventory[item.id] || 0) + 1;
        pulls.push({ item, isNew, count: this.state.inventory[item.id] });
        if (item.rarity > bestRarity) bestRarity = item.rarity;
      }

      this.sfx.gacha(bestRarity);
      if (bestRarity >= 3 && typeof confetti === 'function') {
        confetti({ particleCount: bestRarity >= 4 ? 110 : 50, spread: 80, origin: { y: 0.55 } });
      }

      this.autoEquipBest(true);
      this.saveGame(true);
      this.showGachaModal(pulls);
      this.updateTopHUD();
      this.renderQuestBar();
      this.renderCurrentTab();
    }

    showGachaModal(pulls) {
      const modal = document.getElementById('gacha-modal');
      const grid = document.getElementById('gacha-result-grid');
      grid.innerHTML = '';
      for (const { item, isNew, count } of pulls) {
        const r = D.RARITIES[item.rarity];
        const card = document.createElement('div');
        card.className = 'gacha-item-card';
        card.style.borderColor = r.color;
        card.style.background = r.bg;
        card.innerHTML = `
          <span class="g-rarity" style="color:${r.color}">${r.name}</span>
          <div class="g-icon">${item.icon}</div>
          <div class="g-name">${item.name}</div>
          <div class="g-sub">${isNew ? '✨ NEW!' : `강화 +${count - 1}`}</div>
        `;
        grid.appendChild(card);
      }
      modal.classList.remove('hidden');
    }

    autoEquipBest(silent = false) {
      for (const slot of ['weapon', 'armor', 'pet']) {
        let bestId = this.state.equipped[slot];
        let bestVal = this.getEquipPower(bestId);
        for (const item of D.EQUIPMENT_POOL) {
          if (item.slot !== slot) continue;
          if (!this.state.inventory[item.id]) continue;
          const val = this.getEquipPower(item.id);
          if (val > bestVal) { bestVal = val; bestId = item.id; }
        }
        this.state.equipped[slot] = bestId;
      }
      this.recalcHeroMaxHp(false);
      this.saveGame(false);
      if (!silent) {
        this.sfx.beep(720, 1080, 0.12, 'sine', 0.14);
        this.updateTopHUD();
        this.renderCurrentTab();
      }
    }

    equipItem(itemId) {
      const item = D.EQUIPMENT_POOL.find(x => x.id === itemId);
      if (!item || !this.state.inventory[itemId]) return;
      this.state.equipped[item.slot] = itemId;
      this.recalcHeroMaxHp(false);
      this.saveGame(false);
      this.sfx.beep(620, 900, 0.08, 'triangle', 0.1);
      this.updateTopHUD();
      this.renderCurrentTab();
    }

    getQuestCurrentVal(q) {
      if (q.type === 'kills') return this.state.questProgress.kills;
      if (q.type === 'atkLv') return this.state.stats.atk;
      if (q.type === 'stage') return this.state.maxStage;
      if (q.type === 'gacha') return this.state.totalGacha;
      return 0;
    }

    claimQuestReward() {
      const q = D.getQuestByIndex(this.state.questIdx);
      if (this.getQuestCurrentVal(q) < q.target) return;
      this.state.gems += q.gemReward;
      this.state.questIdx++;
      if (q.type === 'kills') this.state.questProgress.kills = 0;
      this.saveGame(true);
      this.sfx.levelUp();
      this.addFloatText(0.5, 0.2, `📜 퀘스트 완료! +${q.gemReward} 💎`, '#38bdf8', 22);
      this.updateTopHUD();
      this.renderQuestBar();
    }

    doRebirth() {
      const gain = this.getRebirthSoulGain();
      if (gain <= 0) return;
      if (!confirm(`✨ 환생하여 영혼석 +${gain}개를 획득하시겠습니까?\n\n• 유지됨: 보석, 모든 장비·펫, 영혼석, 퀘스트\n• 초기화됨: 스테이지(1로 복귀), 골드, 골드 스탯\n• 영구 효과: 모든 공격력 & 골드 획득 +${gain * 50}% 영구 증가!`)) {
        return;
      }
      this.state.soulStones += gain;
      this.state.rebirthCount++;
      this.state.stage = 1;
      this.state.wave = 1;
      this.state.farmingMode = false;
      this.state.gold = 100 * this.state.rebirthCount;
      this.state.stats = { atk: 1, hp: 1, spd: 1, crit: 1, critDmg: 1, gold: 1 };
      this.recalcHeroMaxHp(true);
      this.spawnEnemy();
      this.sfx.levelUp();
      if (typeof confetti === 'function') confetti({ particleCount: 120, spread: 85, origin: { y: 0.4 } });
      this.saveGame();
      this.renderAllUI();
    }

    // =========================================================================
    // MAIN 60FPS UPDATE & CANVAS RENDER LOOP
    // =========================================================================
    resizeCanvas() {
      const parent = this.canvas.parentElement;
      if (!parent) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.w = parent.clientWidth;
      this.h = parent.clientHeight;
      this.canvas.width = Math.max(1, Math.floor(this.w * dpr));
      this.canvas.height = Math.max(1, Math.floor(this.h * dpr));
      this.dpr = dpr;
      this.groundY = this.h * 0.77;
    }

    startLoop() {
      const loop = (now) => {
        const dt = Math.min(0.05, (now - this.lastTime) / 1000);
        this.lastTime = now;
        this.update(dt);
        this.renderCanvas();
        requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
    }

    update(dt) {
      // Fast 1-second background auto-save (in addition to instant save on every action & exit!)
      this.saveTimer += dt;
      if (this.saveTimer >= 1.0) {
        this.saveTimer = 0;
        this.saveGame(false);
      }

      // Passive HP regen
      if (this.hero.hp < this.hero.maxHp) {
        this.hero.hp = Math.min(this.hero.maxHp, this.hero.hp + this.getHpRegenPerSec() * dt);
      }
      if (this.hero.buffTimer > 0) this.hero.buffTimer = Math.max(0, this.hero.buffTimer - dt);
      if (this.hero.lunge > 0) this.hero.lunge = Math.max(0, this.hero.lunge - dt * 5.5);
      if (this.hero.hurtFlash > 0) this.hero.hurtFlash = Math.max(0, this.hero.hurtFlash - dt);
      if (this.screenShake > 0) this.screenShake = Math.max(0, this.screenShake - dt * 28);

      // Skill cooldowns & Auto-Skill
      for (const sk of D.SKILLS) {
        if (this.skillCooldowns[sk.id] > 0) {
          this.skillCooldowns[sk.id] = Math.max(0, this.skillCooldowns[sk.id] - dt);
        } else if (this.state.autoSkill && this.state.maxStage >= sk.unlockStage && this.enemy && this.enemy.x <= this.enemy.targetX + 0.04) {
          if (sk.id !== 'blessing' || this.hero.hp < this.hero.maxHp * 0.85 || this.enemy.isBoss) {
            this.castSkill(sk.id);
          }
        }
      }

      // Running between waves
      if (this.isRunningToNext) {
        this.bgScroll += dt * 210;
        this.hero.walkPhase += dt * 16;
        this.runTimer -= dt;
        if (this.runTimer <= 0) {
          this.isRunningToNext = false;
          this.spawnEnemy();
        }
      } else if (this.enemy) {
        this.hero.walkPhase += dt * 4;
        this.enemy.hopPhase += dt * 6;
        if (this.enemy.hurtFlash > 0) this.enemy.hurtFlash = Math.max(0, this.enemy.hurtFlash - dt);
        if (this.enemy.knockback > 0) this.enemy.knockback = Math.max(0, this.enemy.knockback - dt * 50);

        if (this.enemy.x > this.enemy.targetX) {
          this.enemy.x = Math.max(this.enemy.targetX, this.enemy.x - dt * 1.15);
          this.bgScroll += dt * 85;
        } else {
          // Combat engaged!
          if (this.enemy.isBoss) {
            this.bossTimer -= dt;
            if (this.bossTimer <= 0) {
              this.onHeroDefeated();
              return;
            }
          }

          // Hero Auto Attack
          this.hero.atkTimer -= dt;
          if (this.hero.atkTimer <= 0) {
            this.hero.atkTimer = 1 / this.getAtkSpeed();
            this.hero.lunge = 1.0;
            const isCrit = Math.random() * 100 < this.getCritChance();
            const dmg = this.getATK() * (isCrit ? this.getCritMult() : 1);
            this.sfx.hit(isCrit);
            const wep = D.EQUIPMENT_POOL.find(x => x.id === this.state.equipped.weapon);
            this.fx.push({
              type: 'slash', t: 0, dur: 0.2,
              x: this.enemy.x * this.w, y: this.groundY - 34,
              color: isCrit ? '#facc15' : (wep ? wep.bladeColor : '#fff')
            });
            this.dealDamageToEnemy(dmg, { isCrit });
            if (!this.enemy) return;
          }

          // Pet Auto Bolt
          this.hero.petTimer -= dt;
          if (this.hero.petTimer <= 0) {
            this.hero.petTimer = 1.45;
            const pet = D.EQUIPMENT_POOL.find(x => x.id === this.state.equipped.pet);
            const pDmg = Math.max(2, this.getATK() * 0.35);
            this.fx.push({
              type: 'bolt', t: 0, dur: 0.22,
              x0: this.hero.x * this.w - 36, y0: this.groundY - 72,
              x1: this.enemy.x * this.w, y1: this.groundY - 34,
              color: pet ? pet.color : '#facc15'
            });
            this.dealDamageToEnemy(pDmg, { color: pet ? pet.color : '#facc15' });
            if (!this.enemy) return;
          }

          // Enemy Attack (unless stunned)
          if (this.enemy.stunTimer > 0) {
            this.enemy.stunTimer = Math.max(0, this.enemy.stunTimer - dt);
          } else {
            this.enemy.atkTimer -= dt;
            if (this.enemy.atkTimer <= 0) {
              this.enemy.atkTimer = this.enemy.isBoss ? 1.25 : 1.5;
              this.hero.hp -= this.enemy.atk;
              this.hero.hurtFlash = 0.16;
              this.addFloatText(this.hero.x, 0.44, `-${D.formatNum(this.enemy.atk)}`, '#fb7185', 15);
              if (this.hero.hp <= 0) {
                this.onHeroDefeated();
                return;
              }
            }
          }
        }
      }

      // Update FX, particles, coins, floating text
      for (let i = this.fx.length - 1; i >= 0; i--) {
        this.fx[i].t += dt;
        if (this.fx[i].t >= this.fx[i].dur) this.fx.splice(i, 1);
      }
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 520 * dt;
        p.life -= dt;
        if (p.life <= 0) this.particles.splice(i, 1);
      }
      for (let i = this.coins.length - 1; i >= 0; i--) {
        const c = this.coins[i];
        c.x += c.vx * dt; c.y += c.vy * dt; c.vy += 680 * dt;
        if (c.y > this.groundY - 6) { c.y = this.groundY - 6; c.vy *= -0.45; c.vx *= 0.78; }
        c.life -= dt;
        if (c.life <= 0) this.coins.splice(i, 1);
      }
      for (let i = this.floatTexts.length - 1; i >= 0; i--) {
        const ft = this.floatTexts[i];
        ft.y -= dt * 0.14;
        ft.life -= dt;
        if (ft.life <= 0) this.floatTexts.splice(i, 1);
      }

      // Periodic lightweight HUD refresh (cooldown bars, hp bar)
      this.uiTickTimer += dt;
      if (this.uiTickTimer >= 0.1) {
        this.uiTickTimer = 0;
        this.updateSkillBarHUD();
      }
    }

    addFloatText(nx, ny, text, color, size = 16) {
      this.floatTexts.push({ x: nx, y: ny, text, color, size, life: 0.85, maxLife: 0.85 });
    }

    // =========================================================================
    // 60FPS BATTLE ARENA CANVAS RENDERER
    // =========================================================================
    renderCanvas() {
      const ctx = this.ctx;
      const w = this.w, h = this.h, gy = this.groundY;
      const ch = this.getCurrentChapter();

      ctx.save();
      ctx.scale(this.dpr, this.dpr);

      if (this.screenShake > 0.2) {
        ctx.translate((Math.random() - 0.5) * this.screenShake, (Math.random() - 0.5) * this.screenShake);
      }

      // 1. Sky Gradient
      const sky = ctx.createLinearGradient(0, 0, 0, gy);
      sky.addColorStop(0, ch.skyTop);
      sky.addColorStop(1, ch.skyBot);
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // Twinkling stars
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      for (let i = 0; i < 24; i++) {
        const sx = ((i * 137.5 - this.bgScroll * 0.08) % w + w) % w;
        const sy = (i * 41) % (gy * 0.55) + 12;
        ctx.fillRect(sx, sy, (i % 3 === 0) ? 2.5 : 1.5, (i % 3 === 0) ? 2.5 : 1.5);
      }

      // 2. Parallax Hills
      ctx.fillStyle = ch.hill;
      ctx.beginPath();
      ctx.moveTo(0, gy);
      for (let x = 0; x <= w + 60; x += 40) {
        const hx = x + (this.bgScroll * 0.35);
        const hy = gy - 42 - Math.sin(hx * 0.011) * 26 - Math.cos(hx * 0.006) * 18;
        ctx.lineTo(x, hy);
      }
      ctx.lineTo(w, gy);
      ctx.closePath();
      ctx.fill();

      // 3. Ground Layer
      ctx.fillStyle = ch.ground;
      ctx.fillRect(0, gy, w, h - gy);
      ctx.fillStyle = ch.groundTop;
      ctx.fillRect(0, gy, w, 9);

      // Scrolling ground pebbles
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      for (let i = 0; i < 14; i++) {
        const px = ((i * 95 - this.bgScroll) % (w + 40) + (w + 40)) % (w + 40) - 20;
        ctx.fillRect(px, gy + 18 + (i % 3) * 14, 18, 4);
      }

      // 4. Draw Companion Pet
      this.drawPet(ctx, this.hero.x * w - 42, gy - 72 + Math.sin(this.hero.walkPhase * 1.3) * 6);

      // 5. Draw Hero Knight
      const heroX = this.hero.x * w + this.hero.lunge * 26;
      const heroBob = Math.abs(Math.sin(this.hero.walkPhase)) * 5;
      this.drawHero(ctx, heroX, gy - heroBob);

      // 6. Draw Enemy / Giant Boss
      if (this.enemy) {
        const ex = this.enemy.x * w + this.enemy.knockback;
        const ebob = Math.abs(Math.sin(this.enemy.hopPhase)) * (this.enemy.isBoss ? 7 : 6);
        this.drawEnemy(ctx, ex, gy - ebob, this.enemy);
      }

      // 7. Draw Bouncing Coins
      for (const c of this.coins) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, c.life * 2);
        ctx.fillStyle = '#facc15';
        ctx.strokeStyle = '#b45309';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(c.x, c.y, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // 8. Draw Skill & Slash FX
      this.drawFX(ctx, w, gy);

      // 9. Draw Particles
      for (const p of this.particles) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life * 1.8);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 10. Draw Floating Damage & Reward Texts
      for (const ft of this.floatTexts) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, ft.life * 2.2);
        ctx.font = `900 ${ft.size}px Pretendard, sans-serif`;
        ctx.textAlign = 'center';
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = 'rgba(0,0,0,0.8)';
        ctx.strokeText(ft.text, ft.x * w, ft.y * h);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x * w, ft.y * h);
        ctx.restore();
      }

      // 11. Boss Timer Bar (top center inside canvas)
      if (this.enemy && this.enemy.isBoss) {
        const bw = Math.min(260, w * 0.45);
        const bx = (w - bw) * 0.5;
        const pct = Math.max(0, this.bossTimer / 25);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.fillRect(bx - 4, 12, bw + 8, 22);
        ctx.fillStyle = pct < 0.3 ? '#f43f5e' : '#f59e0b';
        ctx.fillRect(bx, 16, bw * pct, 14);
        ctx.fillStyle = '#fff';
        ctx.font = '800 11px Pretendard, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`👑 BOSS 제한시간 ${this.bossTimer.toFixed(1)}s`, w * 0.5, 27);
      }

      ctx.restore();
    }

    drawHero(ctx, x, y) {
      const wep = D.EQUIPMENT_POOL.find(it => it.id === this.state.equipped.weapon) || D.EQUIPMENT_POOL[0];
      const rar = D.RARITIES[wep.rarity];

      ctx.save();
      ctx.translate(x, y);

      // Ground shadow
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath();
      ctx.ellipse(0, 0, 22, 6, 0, 0, Math.PI * 2);
      ctx.fill();

      // Buff / Mythic Aura
      if (this.hero.buffTimer > 0 || wep.rarity >= 3) {
        const auraCol = this.hero.buffTimer > 0 ? 'rgba(16, 185, 129, 0.32)' : rar.bg;
        ctx.fillStyle = auraCol;
        ctx.beginPath();
        ctx.arc(0, -30, 34 + Math.sin(performance.now() * 0.01) * 4, 0, Math.PI * 2);
        ctx.fill();
      }

      // Cape
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.moveTo(-10, -40);
      ctx.lineTo(-28 - Math.sin(this.hero.walkPhase) * 4, -10);
      ctx.lineTo(-8, -12);
      ctx.closePath();
      ctx.fill();

      // Body armor
      ctx.fillStyle = this.hero.hurtFlash > 0 ? '#fecdd3' : '#334155';
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-14, -42, 28, 30, 7);
      ctx.fill();
      ctx.stroke();

      // Knight Helmet
      ctx.fillStyle = this.hero.hurtFlash > 0 ? '#fff' : '#e2e8f0';
      ctx.beginPath();
      ctx.arc(0, -52, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#475569';
      ctx.stroke();

      // Visor glow
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-4, -56, 16, 7);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(0, -54, 10, 3);

      // Helmet Plume
      ctx.fillStyle = rar.color;
      ctx.beginPath();
      ctx.ellipse(-4, -69, 9, 4, -0.3, 0, Math.PI * 2);
      ctx.fill();

      // Sword (swings forward during lunge!)
      ctx.save();
      ctx.translate(14, -30);
      ctx.rotate(-0.45 + this.hero.lunge * 1.45);
      ctx.fillStyle = '#78350f';
      ctx.fillRect(-3, -6, 6, 12);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(-9, -8, 18, 4);
      ctx.fillStyle = wep.bladeColor;
      ctx.shadowColor = rar.color;
      ctx.shadowBlur = wep.rarity >= 2 ? 14 : 0;
      ctx.beginPath();
      ctx.moveTo(-4, -8);
      ctx.lineTo(0, -48 - wep.rarity * 3);
      ctx.lineTo(4, -8);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Hero HP Bar
      const bw = 54;
      const pct = Math.max(0, this.hero.hp / this.hero.maxHp);
      ctx.fillStyle = 'rgba(0,0,0,0.65)';
      ctx.fillRect(-bw * 0.5, 9, bw, 7);
      ctx.fillStyle = pct > 0.35 ? '#22c55e' : '#f43f5e';
      ctx.fillRect(-bw * 0.5 + 1, 10, (bw - 2) * pct, 5);

      ctx.restore();
    }

    drawPet(ctx, x, y) {
      const pet = D.EQUIPMENT_POOL.find(it => it.id === this.state.equipped.pet);
      if (!pet) return;
      ctx.save();
      ctx.translate(x, y);
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.beginPath();
      ctx.arc(0, 0, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = '22px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(pet.icon, 0, 1);
      ctx.restore();
    }

    drawEnemy(ctx, x, y, e) {
      const scale = e.isBoss ? 1.55 : 1.0;
      ctx.save();
      ctx.translate(x, y);

      // Shadow
      ctx.fillStyle = 'rgba(0,0,0,0.38)';
      ctx.beginPath();
      ctx.ellipse(0, 0, 24 * scale, 7 * scale, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.scale(scale, scale);
      const fill = e.hurtFlash > 0 ? '#ffffff' : e.color;

      if (e.shape === 'slime' || e.shape === 'king_slime') {
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.arc(0, -18, 22, Math.PI, 0);
        ctx.lineTo(22, -2);
        ctx.quadraticCurveTo(0, 4, -22, -2);
        ctx.closePath();
        ctx.fill();
        if (e.shape === 'king_slime') {
          ctx.fillStyle = '#facc15';
          ctx.beginPath();
          ctx.moveTo(-12, -38); ctx.lineTo(-8, -50); ctx.lineTo(0, -42); ctx.lineTo(8, -50); ctx.lineTo(12, -38);
          ctx.closePath(); ctx.fill();
        }
      } else if (e.shape === 'mushroom') {
        ctx.fillStyle = '#fef3c7';
        ctx.fillRect(-10, -24, 20, 24);
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.arc(0, -24, 24, Math.PI, 0);
        ctx.closePath();
        ctx.fill();
      } else if (e.shape === 'golem' || e.shape === 'boss_golem' || e.shape === 'dragon' || e.shape === 'demon') {
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.roundRect(-22, -48, 44, 46, 10);
        ctx.fill();
        // Horns for boss/dragon/demon
        if (e.isBoss) {
          ctx.fillStyle = '#fde047';
          ctx.beginPath();
          ctx.moveTo(-16, -46); ctx.lineTo(-24, -64); ctx.lineTo(-8, -48);
          ctx.moveTo(16, -46); ctx.lineTo(24, -64); ctx.lineTo(8, -48);
          ctx.fill();
        }
      } else {
        // Goblin
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.roundRect(-16, -38, 32, 36, 9);
        ctx.fill();
        // Pointy ears
        ctx.beginPath();
        ctx.moveTo(-16, -30); ctx.lineTo(-28, -36); ctx.lineTo(-16, -22);
        ctx.moveTo(16, -30); ctx.lineTo(28, -36); ctx.lineTo(16, -22);
        ctx.fill();
      }

      // Eyes (facing left toward hero!)
      ctx.fillStyle = e.eye;
      ctx.beginPath();
      ctx.arc(-9, -24, 3.5, 0, Math.PI * 2);
      ctx.arc(1, -24, 3.5, 0, Math.PI * 2);
      ctx.fill();

      // Stun stars
      if (e.stunTimer > 0) {
        ctx.fillStyle = '#facc15';
        ctx.font = '14px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('💫', Math.sin(performance.now() * 0.015) * 10, -56);
      }
      ctx.restore();

      // Enemy Name & HP Bar
      const bw = e.isBoss ? 116 : 68;
      const topY = -(e.isBoss ? 105 : 62);
      ctx.fillStyle = '#f8fafc';
      ctx.font = `700 ${e.isBoss ? 12 : 11}px Pretendard, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(e.name, 0, topY - 6);

      const pct = Math.max(0, e.hp / e.maxHp);
      ctx.fillStyle = 'rgba(0,0,0,0.72)';
      ctx.fillRect(-bw * 0.5, topY, bw, 9);
      ctx.fillStyle = e.isBoss ? '#f43f5e' : '#ef4444';
      ctx.fillRect(-bw * 0.5 + 1, topY + 1, (bw - 2) * pct, 7);

      ctx.restore();
    }

    drawFX(ctx, w, gy) {
      for (const f of this.fx) {
        const p = f.t / f.dur;
        ctx.save();
        if (f.type === 'slash') {
          ctx.globalAlpha = 1 - p;
          ctx.strokeStyle = f.color;
          ctx.lineWidth = 4 + (1 - p) * 5;
          ctx.beginPath();
          ctx.arc(f.x - 12, f.y, 26 + p * 14, -1.1, 1.1);
          ctx.stroke();
        } else if (f.type === 'bolt') {
          const bx = f.x0 + (f.x1 - f.x0) * p;
          const by = f.y0 + (f.y1 - f.y0) * p;
          ctx.fillStyle = f.color;
          ctx.shadowColor = f.color;
          ctx.shadowBlur = 12;
          ctx.beginPath();
          ctx.arc(bx, by, 6, 0, Math.PI * 2);
          ctx.fill();
        } else if (f.type === 'flame') {
          const fx = f.x + p * (w * 0.55);
          ctx.globalAlpha = 1 - p * 0.8;
          ctx.strokeStyle = '#f97316';
          ctx.shadowColor = '#f43f5e';
          ctx.shadowBlur = 20;
          ctx.lineWidth = 14 * (1 - p * 0.4);
          ctx.beginPath();
          ctx.arc(fx, gy - 44, 48, -1.2, 1.2);
          ctx.stroke();
        } else if (f.type === 'thunder') {
          ctx.globalAlpha = 1 - p;
          ctx.strokeStyle = '#38bdf8';
          ctx.shadowColor = '#7dd3fc';
          ctx.shadowBlur = 22;
          ctx.lineWidth = 6 * (1 - p);
          ctx.beginPath();
          ctx.moveTo(f.tx, 0);
          ctx.lineTo(f.tx - 18, gy * 0.35);
          ctx.lineTo(f.tx + 16, gy * 0.65);
          ctx.lineTo(f.tx, gy - 12);
          ctx.stroke();
        } else if (f.type === 'blessing') {
          const hx = this.hero.x * w;
          ctx.globalAlpha = (1 - p) * 0.7;
          ctx.fillStyle = 'rgba(52, 211, 153, 0.35)';
          ctx.fillRect(hx - 28, 0, 56, gy);
        } else if (f.type === 'meteor') {
          const mx = f.tx - 240 * (1 - p);
          const my = -40 + (gy - 10) * p;
          ctx.fillStyle = '#f43f5e';
          ctx.shadowColor = '#f97316';
          ctx.shadowBlur = 32;
          ctx.beginPath();
          ctx.arc(mx, my, 26 + p * 16, 0, Math.PI * 2);
          ctx.fill();
          if (p > 0.75) {
            ctx.globalAlpha = (1 - p) * 4;
            ctx.strokeStyle = '#facc15';
            ctx.lineWidth = 8;
            ctx.beginPath();
            ctx.arc(f.tx, gy - 20, (p - 0.75) * 460, 0, Math.PI * 2);
            ctx.stroke();
          }
        }
        ctx.restore();
      }
    }

    // =========================================================================
    // UI RENDERING & EVENT BINDING
    // =========================================================================
    bindEvents() {
      window.addEventListener('resize', () => this.resizeCanvas());

      // Tap battle arena for bonus attack
      this.canvas.addEventListener('pointerdown', (e) => {
        this.sfx.init();
        this.tapAttack(e.clientX, e.clientY);
      });

      // Sound toggle
      const soundBtn = document.getElementById('btn-sound');
      soundBtn.addEventListener('click', () => {
        this.sfx.enabled = !this.sfx.enabled;
        soundBtn.innerText = this.sfx.enabled ? '🔊' : '🔇';
      });

      // Manual instant save button + guaranteed save on page exit / tab switch / hub click!
      const saveBtn = document.getElementById('btn-save-now');
      if (saveBtn) {
        saveBtn.addEventListener('click', () => {
          this.saveGame(true);
          this.sfx.beep(780, 1080, 0.08, 'sine', 0.1);
        });
      }
      const hubLink = document.querySelector('.btn-hub');
      if (hubLink) {
        hubLink.addEventListener('click', () => this.saveGame(false));
      }
      window.addEventListener('beforeunload', () => this.saveGame(false));
      window.addEventListener('pagehide', () => this.saveGame(false));
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) this.saveGame(false);
      });

      // Boss challenge button
      document.getElementById('btn-boss-challenge').addEventListener('click', () => this.challengeBoss());

      // Quest claim bar
      document.getElementById('quest-bar').addEventListener('click', () => this.claimQuestReward());

      // Auto Skill Toggle
      const autoBtn = document.getElementById('btn-auto-skill');
      autoBtn.addEventListener('click', () => {
        this.state.autoSkill = !this.state.autoSkill;
        autoBtn.classList.toggle('active', this.state.autoSkill);
        autoBtn.innerText = this.state.autoSkill ? '⚡ 자동 스킬 ON' : '⚡ 자동 스킬 OFF';
        this.saveGame(false);
      });

      // Active Skill Hotbar Buttons & Keyboard Q/W/E/R
      document.querySelectorAll('.skill-slot-btn').forEach(btn => {
        btn.addEventListener('click', () => this.castSkill(btn.dataset.skill));
      });
      window.addEventListener('keydown', (e) => {
        if (e.repeat) return;
        const map = { KeyQ: 'flame', KeyW: 'thunder', KeyE: 'blessing', KeyR: 'meteor' };
        if (map[e.code]) this.castSkill(map[e.code]);
      });

      // Bottom Growth Deck Tabs
      document.querySelectorAll('.deck-tab').forEach(btn => {
        btn.addEventListener('click', () => {
          this.activeTab = btn.dataset.tab;
          document.querySelectorAll('.deck-tab').forEach(b => b.classList.toggle('active', b === btn));
          this.renderCurrentTab();
        });
      });

      // Modals close
      document.getElementById('btn-close-gacha').addEventListener('click', () => {
        document.getElementById('gacha-modal').classList.add('hidden');
      });
      document.getElementById('btn-close-offline').addEventListener('click', () => {
        document.getElementById('offline-modal').classList.add('hidden');
      });
    }

    renderAllUI() {
      const autoBtn = document.getElementById('btn-auto-skill');
      autoBtn.classList.toggle('active', this.state.autoSkill);
      autoBtn.innerText = this.state.autoSkill ? '⚡ 자동 스킬 ON' : '⚡ 자동 스킬 OFF';
      this.updateTopHUD();
      this.updateSkillBarHUD();
      this.renderQuestBar();
      this.renderCurrentTab();
    }

    updateTopHUD() {
      const s = this.state;
      const ch = this.getCurrentChapter();
      document.getElementById('res-gold').innerText = D.formatNum(s.gold);
      document.getElementById('res-gems').innerText = D.formatNum(s.gems);
      document.getElementById('res-souls').innerText = D.formatNum(s.soulStones);
      document.getElementById('res-cp').innerText = D.formatNum(this.getCombatPower());
      document.getElementById('hero-lv-badge').innerText = `Lv.${s.level}`;

      const expPct = Math.min(100, (s.exp / this.getExpNeeded(s.level)) * 100);
      document.getElementById('exp-bar-fill').style.width = `${expPct}%`;

      document.getElementById('stage-title').innerText = `${ch.name} · STAGE ${s.stage}`;
      document.getElementById('wave-badge').innerText = s.farmingMode
        ? '🔁 안전 파밍 중'
        : (s.wave === 5 ? '👑 BOSS WAVE' : `WAVE ${s.wave} / 5`);

      const bossBtn = document.getElementById('btn-boss-challenge');
      bossBtn.classList.toggle('hidden', !s.farmingMode);
    }

    updateSkillBarHUD() {
      for (const sk of D.SKILLS) {
        const btn = document.querySelector(`.skill-slot-btn[data-skill="${sk.id}"]`);
        if (!btn) continue;
        const locked = this.state.maxStage < sk.unlockStage;
        const cd = this.skillCooldowns[sk.id];
        btn.classList.toggle('locked', locked);
        const cdEl = btn.querySelector('.sk-cd');
        if (locked) {
          cdEl.innerText = `St.${sk.unlockStage}`;
          cdEl.style.opacity = '1';
        } else if (cd > 0) {
          cdEl.innerText = cd.toFixed(1) + 's';
          cdEl.style.opacity = '1';
        } else {
          cdEl.innerText = '';
          cdEl.style.opacity = '0';
        }
      }
    }

    renderQuestBar() {
      const q = D.getQuestByIndex(this.state.questIdx);
      const val = this.getQuestCurrentVal(q);
      const done = val >= q.target;
      const bar = document.getElementById('quest-bar');
      bar.classList.toggle('ready', done);
      document.getElementById('quest-title').innerText = `📜 [퀘스트 #${q.idx + 1}] ${q.title} (${Math.min(val, q.target)} / ${q.target})`;
      document.getElementById('quest-reward').innerText = done ? `🎁 받기 (+${q.gemReward}💎)` : `💎 ${q.gemReward}`;
    }

    renderCurrentTab() {
      const container = document.getElementById('deck-content');
      container.innerHTML = '';

      if (this.activeTab === 'stats') {
        this.renderStatsTab(container);
      } else if (this.activeTab === 'skills') {
        this.renderSkillsTab(container);
      } else if (this.activeTab === 'gacha') {
        this.renderGachaTab(container);
      } else if (this.activeTab === 'inventory') {
        this.renderInventoryTab(container);
      } else if (this.activeTab === 'rebirth') {
        this.renderRebirthTab(container);
      }
    }

    renderStatsTab(root) {
      // Buy Multiplier Header
      const bar = document.createElement('div');
      bar.className = 'tab-subbar';
      bar.innerHTML = `
        <span class="sub-info">⚔️ ATK <strong>${D.formatNum(this.getATK())}</strong> · ❤️ HP <strong>${D.formatNum(this.getMaxHP())}</strong> · ⚡ 공속 <strong>${this.getAtkSpeed().toFixed(2)}/s</strong> · 💥 치명 <strong>${this.getCritChance().toFixed(1)}%</strong></span>
        <div class="mult-group">
          ${[1, 10, 'max'].map(m => `<button class="mult-btn ${this.buyMultiplier === m ? 'active' : ''}" data-m="${m}">${m === 'max' ? 'MAX' : '×' + m}</button>`).join('')}
        </div>
      `;
      bar.querySelectorAll('.mult-btn').forEach(b => {
        b.addEventListener('click', () => {
          this.buyMultiplier = b.dataset.m === 'max' ? 'max' : parseInt(b.dataset.m, 10);
          this.renderCurrentTab();
        });
      });
      root.appendChild(bar);

      const grid = document.createElement('div');
      grid.className = 'upgrade-grid';

      for (const u of D.STAT_UPGRADES) {
        const lv = this.state.stats[u.id];
        const isMax = u.maxLv && lv >= u.maxLv;
        const cost = this.getStatCost(u.id, lv);
        const canAfford = !isMax && this.state.gold >= cost;

        const row = document.createElement('div');
        row.className = 'upg-card';
        row.innerHTML = `
          <div class="upg-icon">${u.icon}</div>
          <div class="upg-info">
            <div class="upg-name">${u.name} <span class="lv-tag">Lv.${lv}</span></div>
            <div class="upg-desc">${u.desc}</div>
          </div>
          <button class="btn-buy ${canAfford ? 'can' : ''}" ${isMax || !canAfford ? 'disabled' : ''}>
            ${isMax ? 'MAX' : `🪙 ${D.formatNum(cost)}`}
          </button>
        `;
        row.querySelector('.btn-buy').addEventListener('click', () => this.buyStatUpgrade(u.id));
        grid.appendChild(row);
      }
      root.appendChild(grid);
    }

    renderSkillsTab(root) {
      const grid = document.createElement('div');
      grid.className = 'upgrade-grid';
      for (const sk of D.SKILLS) {
        const lv = this.state.skillLvs[sk.id] || 1;
        const unlocked = this.state.maxStage >= sk.unlockStage;
        const pct = sk.basePct + (lv - 1) * sk.pctPerLv;
        const cost = this.getSkillCost(sk.id);
        const can = unlocked && this.state.gold >= cost;

        const card = document.createElement('div');
        card.className = 'upg-card';
        card.innerHTML = `
          <div class="upg-icon" style="border-color:${sk.color}">${sk.icon}</div>
          <div class="upg-info">
            <div class="upg-name">[${sk.key}] ${sk.name} <span class="lv-tag">Lv.${lv}</span></div>
            <div class="upg-desc">${sk.desc.replace('{pct}', pct)} (쿨타임 ${sk.cooldown}초)</div>
          </div>
          <button class="btn-buy ${can ? 'can' : ''}" ${!can ? 'disabled' : ''}>
            ${!unlocked ? `🔒 St.${sk.unlockStage}` : `🪙 ${D.formatNum(cost)}`}
          </button>
        `;
        card.querySelector('.btn-buy').addEventListener('click', () => this.upgradeSkill(sk.id));
        grid.appendChild(card);
      }
      root.appendChild(grid);
    }

    renderGachaTab(root) {
      const box = document.createElement('div');
      box.className = 'gacha-panel';
      box.innerHTML = `
        <div class="gacha-hero">
          <div class="gacha-title">🎰 전설 & 신화 장비·펫 소환</div>
          <p class="gacha-sub">무기(공격력), 갑옷(체력), 동료 펫(추가 공격 + 골드%)을 뽑아 용사를 최강으로 진화시키세요!<br>중복 장비는 자동으로 <strong>+강화(+25%씩 영구 상승)</strong>됩니다.</p>
          <div class="rarity-rates">
            ${D.RARITIES.map(r => `<span style="color:${r.color}">${r.name} ${r.weight}%</span>`).join(' · ')}
          </div>
          <div class="gacha-btns">
            <button id="btn-pull-1" class="btn-gacha g1">🎲 1회 소환 (💎 100)</button>
            <button id="btn-pull-10" class="btn-gacha g10">🔥 10연차 소환 (💎 900 · 희귀 이상 확정!)</button>
          </div>
        </div>
      `;
      box.querySelector('#btn-pull-1').addEventListener('click', () => this.pullGacha(1));
      box.querySelector('#btn-pull-10').addEventListener('click', () => this.pullGacha(10));
      root.appendChild(box);
    }

    renderInventoryTab(root) {
      const bar = document.createElement('div');
      bar.className = 'tab-subbar';
      bar.innerHTML = `
        <span class="sub-info">🎒 보유 장비 및 펫 (클릭하여 즉시 장착)</span>
        <button id="btn-auto-equip" class="btn-mini-accent">⚡ 최강 자동 장착</button>
      `;
      bar.querySelector('#btn-auto-equip').addEventListener('click', () => this.autoEquipBest(false));
      root.appendChild(bar);

      const grid = document.createElement('div');
      grid.className = 'inv-grid';

      const owned = D.EQUIPMENT_POOL.filter(it => (this.state.inventory[it.id] || 0) > 0)
        .sort((a, b) => b.rarity - a.rarity || b.baseVal - a.baseVal);

      for (const item of owned) {
        const cnt = this.state.inventory[item.id];
        const r = D.RARITIES[item.rarity];
        const isEq = this.state.equipped[item.slot] === item.id;
        const pwr = this.getEquipPower(item.id);
        const statTxt = item.slot === 'weapon' ? `ATK +${D.formatNum(pwr)}` : item.slot === 'armor' ? `HP +${D.formatNum(pwr)}` : `펫 ATK +${D.formatNum(pwr * 0.65)}`;

        const card = document.createElement('div');
        card.className = 'inv-card' + (isEq ? ' equipped' : '');
        card.style.borderColor = isEq ? '#38bdf8' : r.color;
        card.style.background = r.bg;
        card.innerHTML = `
          <div class="inv-top"><span style="color:${r.color}">${r.name}</span><span>${cnt > 1 ? '+' + (cnt - 1) : ''}</span></div>
          <div class="inv-icon">${item.icon}</div>
          <div class="inv-name">${item.name}</div>
          <div class="inv-stat">${statTxt}</div>
          <div class="inv-eq-badge">${isEq ? '✅ 장착 중' : '장착하기'}</div>
        `;
        card.addEventListener('click', () => this.equipItem(item.id));
        grid.appendChild(card);
      }
      root.appendChild(grid);
    }

    renderRebirthTab(root) {
      const gain = this.getRebirthSoulGain();
      const box = document.createElement('div');
      box.className = 'rebirth-panel';
      box.innerHTML = `
        <div class="rebirth-icon">🌟</div>
        <h3>초월 환생 (Prestige Awakening)</h3>
        <p>현재 보유 영혼석: <strong style="color:#c084fc">${D.formatNum(this.state.soulStones)}개</strong> (영구 공격력 & 골드 <strong>+${this.state.soulStones * 50}%</strong> 적용 중)</p>
        <p class="rebirth-desc">스테이지 6 이상에 도달하면 환생하여 영혼석을 얻을 수 있습니다.<br>환생 시 <strong>보석, 장비, 펫, 영혼석은 모두 유지</strong>되며 더 강해진 상태로 1스테이지부터 고속 돌파합니다!</p>
        <div class="rebirth-preview">
          지금 환생 시 획득 영혼석: <strong>+${D.formatNum(gain)} 🌟</strong>
        </div>
        <button id="btn-do-rebirth" class="btn-gacha g10" ${gain <= 0 ? 'disabled' : ''}>
          ${gain > 0 ? `✨ 지금 환생하기 (+${D.formatNum(gain)} 영혼석)` : '🔒 스테이지 6 도달 시 해금'}
        </button>
        <button id="btn-hard-reset" class="btn-danger-link">🗑️ 전체 세이브 초기화</button>
      `;
      box.querySelector('#btn-do-rebirth').addEventListener('click', () => this.doRebirth());
      box.querySelector('#btn-hard-reset').addEventListener('click', () => {
        if (confirm('정말로 모든 데이터를 처음부터 초기화하시겠습니까?')) {
          this.isResetting = true;
          localStorage.removeItem(SAVE_KEY);
          localStorage.removeItem(SAVE_KEY + '_bak');
          location.reload();
        }
      });
      root.appendChild(box);
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    window.idleRPG = new IdleRPG();
  });
})();
