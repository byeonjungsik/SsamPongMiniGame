/**
 * ⚔️ 쌈뽕 용사 키우기 (SsamPong Idle RPG) - 게임 데이터 & 밸런스 테이블
 */
(function (root) {
  'use strict';

  function formatNum(n) {
    if (!isFinite(n)) return '∞';
    if (n < 1000) return Math.floor(n).toString();
    const units = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc'];
    let idx = 0;
    let val = n;
    while (val >= 1000 && idx < units.length - 1) {
      val /= 1000;
      idx++;
    }
    return (val >= 100 ? val.toFixed(0) : val >= 10 ? val.toFixed(1) : val.toFixed(2)) + units[idx];
  }

  const RARITIES = [
    { id: 0, key: 'common',    name: '일반', color: '#94a3b8', bg: 'rgba(148,163,184,0.16)', weight: 50,  mult: 1.0 },
    { id: 1, key: 'uncommon',  name: '고급', color: '#22c55e', bg: 'rgba(34,197,94,0.16)',   weight: 28,  mult: 2.2 },
    { id: 2, key: 'rare',      name: '희귀', color: '#38bdf8', bg: 'rgba(56,189,248,0.18)',  weight: 13,  mult: 5.0 },
    { id: 3, key: 'epic',      name: '영웅', color: '#a855f7', bg: 'rgba(168,85,247,0.2)',   weight: 6.2, mult: 12.5 },
    { id: 4, key: 'legendary', name: '전설', color: '#f59e0b', bg: 'rgba(245,158,11,0.22)',  weight: 2.3, mult: 32.0 },
    { id: 5, key: 'mythic',    name: '신화', color: '#f43f5e', bg: 'rgba(244,63,94,0.25)',   weight: 0.5, mult: 90.0 }
  ];

  const CHAPTERS = [
    {
      id: 0,
      name: '🌿 에메랄드 초원',
      skyTop: '#0c233a', skyBot: '#1b4965', ground: '#1d4d2c', groundTop: '#2f7a44', hill: '#14382a',
      mobs: [
        { name: '초록 슬라임', shape: 'slime', color: '#4ade80', eye: '#052e16' },
        { name: '장난꾸러기 고블린', shape: 'goblin', color: '#84cc16', eye: '#fef08a' },
        { name: '포자 버섯괴물', shape: 'mushroom', color: '#f43f5e', eye: '#fff' }
      ],
      boss: { name: '👑 킹 슬라임', shape: 'king_slime', color: '#22c55e', eye: '#facc15' }
    },
    {
      id: 1,
      name: '🏜️ 황금 사막 유적',
      skyTop: '#311a0c', skyBot: '#7c3f1d', ground: '#854d0e', groundTop: '#ca8a04', hill: '#5c2d0c',
      mobs: [
        { name: '사막 전갈', shape: 'slime', color: '#f59e0b', eye: '#450a0a' },
        { name: '붕대 미라', shape: 'goblin', color: '#fde68a', eye: '#ef4444' },
        { name: '모래 골렘', shape: 'golem', color: '#d97706', eye: '#38bdf8' }
      ],
      boss: { name: '🦂 파라오 수호자', shape: 'boss_golem', color: '#eab308', eye: '#ef4444' }
    },
    {
      id: 2,
      name: '❄️ 서리 설원 요새',
      skyTop: '#0b1830', skyBot: '#1e3a5f', ground: '#334155', groundTop: '#cbd5e1', hill: '#1e293b',
      mobs: [
        { name: '아이스 슬라임', shape: 'slime', color: '#38bdf8', eye: '#082f49' },
        { name: '설원 예티', shape: 'golem', color: '#e2e8f0', eye: '#0ea5e9' },
        { name: '서리 마법사', shape: 'mushroom', color: '#60a5fa', eye: '#fef08a' }
      ],
      boss: { name: '🐉 프로스트 드래곤', shape: 'dragon', color: '#0284c7', eye: '#fde047' }
    },
    {
      id: 3,
      name: '🌋 용암 마왕성',
      skyTop: '#24080c', skyBot: '#5c1414', ground: '#291515', groundTop: '#7f1d1d', hill: '#3f0e0e',
      mobs: [
        { name: '화염 임프', shape: 'goblin', color: '#f97316', eye: '#fef08a' },
        { name: '용암 골렘', shape: 'golem', color: '#dc2626', eye: '#facc15' },
        { name: '헬하운드', shape: 'slime', color: '#b91c1c', eye: '#fbbf24' }
      ],
      boss: { name: '😈 마왕 발록', shape: 'demon', color: '#991b1b', eye: '#facc15' }
    },
    {
      id: 4,
      name: '🌌 차원의 심연',
      skyTop: '#070618', skyBot: '#24144a', ground: '#1a1033', groundTop: '#4c1d95', hill: '#150b2e',
      mobs: [
        { name: '성운 슬라임', shape: 'slime', color: '#c084fc', eye: '#38bdf8' },
        { name: '공허의 기사', shape: 'golem', color: '#6366f1', eye: '#f43f5e' },
        { name: '차원 파괴자', shape: 'mushroom', color: '#ec4899', eye: '#fef08a' }
      ],
      boss: { name: '👁️ 혼돈의 군주', shape: 'demon', color: '#7e22ce', eye: '#38bdf8' }
    }
  ];

  // Equipment Catalog (Weapons -> ATK, Armors -> HP, Pets -> ATK + Gold%)
  const EQUIPMENT_POOL = [
    // Weapons (slot: 'weapon')
    { id: 'w0', slot: 'weapon', rarity: 0, name: '나무 목검', icon: '🗡️', baseVal: 8,   bladeColor: '#a16207' },
    { id: 'w1', slot: 'weapon', rarity: 0, name: '녹슨 철검', icon: '🗡️', baseVal: 12,  bladeColor: '#94a3b8' },
    { id: 'w2', slot: 'weapon', rarity: 1, name: '강철 롱소드', icon: '⚔️', baseVal: 26, bladeColor: '#cbd5e1' },
    { id: 'w3', slot: 'weapon', rarity: 1, name: '에메랄드 단검', icon: '⚔️', baseVal: 34, bladeColor: '#22c55e' },
    { id: 'w4', slot: 'weapon', rarity: 2, name: '서리빙결 대검', icon: '🗡️', baseVal: 78, bladeColor: '#38bdf8' },
    { id: 'w5', slot: 'weapon', rarity: 2, name: '태양의 성검', icon: '⚔️', baseVal: 96, bladeColor: '#facc15' },
    { id: 'w6', slot: 'weapon', rarity: 3, name: '아메시스트 마검', icon: '🔮', baseVal: 240, bladeColor: '#a855f7' },
    { id: 'w7', slot: 'weapon', rarity: 4, name: '드래곤 슬레이어', icon: '🔥', baseVal: 680, bladeColor: '#f97316' },
    { id: 'w8', slot: 'weapon', rarity: 5, name: '✨ 쌈뽕 천상신검', icon: '⚡', baseVal: 2200, bladeColor: '#f43f5e' },

    // Armors (slot: 'armor')
    { id: 'a0', slot: 'armor', rarity: 0, name: '천 튜닉', icon: '👕', baseVal: 45 },
    { id: 'a1', slot: 'armor', rarity: 1, name: '가죽 갑옷', icon: '🦺', baseVal: 120 },
    { id: 'a2', slot: 'armor', rarity: 2, name: '미스릴 흉갑', icon: '🛡️', baseVal: 320 },
    { id: 'a3', slot: 'armor', rarity: 3, name: '성기사의 판금', icon: '🛡️', baseVal: 920 },
    { id: 'a4', slot: 'armor', rarity: 4, name: '용비늘 황금갑옷', icon: '👑', baseVal: 2800 },
    { id: 'a5', slot: 'armor', rarity: 5, name: '✨ 차원수호 신갑', icon: '🌟', baseVal: 9500 },

    // Pets (slot: 'pet')
    { id: 'p0', slot: 'pet', rarity: 0, name: '아기 병아리', icon: '🐥', baseVal: 10, color: '#facc15' },
    { id: 'p1', slot: 'pet', rarity: 1, name: '숲속 요정', icon: '🧚', baseVal: 28, color: '#4ade80' },
    { id: 'p2', slot: 'pet', rarity: 2, name: '아이스 폭스', icon: '🦊', baseVal: 75, color: '#38bdf8' },
    { id: 'p3', slot: 'pet', rarity: 3, name: '보라빛 부엉이', icon: '🦉', baseVal: 210, color: '#a855f7' },
    { id: 'p4', slot: 'pet', rarity: 4, name: '황금 새끼용', icon: '🐲', baseVal: 620, color: '#f59e0b' },
    { id: 'p5', slot: 'pet', rarity: 5, name: '✨ 우주 불사조', icon: '🔥', baseVal: 2000, color: '#f43f5e' }
  ];

  // 4 Active Skills (Q, W, E, R)
  const SKILLS = [
    {
      id: 'flame', key: 'Q', name: '화염 검기', icon: '🔥',
      desc: '불타는 검기를 날려 공격력의 {pct}% 피해!',
      cooldown: 5.0, basePct: 320, pctPerLv: 45,
      unlockStage: 1, baseCost: 150, costGrowth: 1.65, color: '#f97316'
    },
    {
      id: 'thunder', key: 'W', name: '번개 낙뢰', icon: '⚡',
      desc: '하늘에서 벼락을 내려 {pct}% 피해 + 기절 1.5초!',
      cooldown: 9.0, basePct: 520, pctPerLv: 70,
      unlockStage: 2, baseCost: 450, costGrowth: 1.7, color: '#38bdf8'
    },
    {
      id: 'blessing', key: 'E', name: '성스러운 빛', icon: '🛡️',
      desc: '체력 45% 회복 + 6초간 공속 2배 & ATK +{pct}%!',
      cooldown: 14.0, basePct: 40, pctPerLv: 12,
      unlockStage: 4, baseCost: 1200, costGrowth: 1.75, color: '#10b981'
    },
    {
      id: 'meteor', key: 'R', name: '메테오 폭격', icon: '☄️',
      desc: '거대 운석을 소환해 공격력의 {pct}% 초필살 피해!',
      cooldown: 20.0, basePct: 950, pctPerLv: 140,
      unlockStage: 6, baseCost: 3500, costGrowth: 1.8, color: '#f43f5e'
    }
  ];

  // Stat Upgrades (Gold)
  const STAT_UPGRADES = [
    { id: 'atk',     name: '공격력 강화', icon: '⚔️', desc: '기본 공격력 증가', baseCost: 15, growth: 1.24 },
    { id: 'hp',      name: '체력 & 재생', icon: '❤️', desc: '최대 HP & 초당 회복 증가', baseCost: 15, growth: 1.24 },
    { id: 'spd',     name: '공격 속도',   icon: '⚡', desc: '초당 타격 속도 증가 (최대 Lv.60)', baseCost: 40, growth: 1.38, maxLv: 60 },
    { id: 'crit',    name: '치명타 확률', icon: '🎯', desc: '치명타 발동 확률 +1.5% (최대 80%)', baseCost: 35, growth: 1.35, maxLv: 50 },
    { id: 'critDmg', name: '치명타 피해', icon: '💥', desc: '치명타 배율 +15%', baseCost: 50, growth: 1.32 },
    { id: 'gold',    name: '골드 탐욕',   icon: '💰', desc: '모든 골드 획득량 +12%', baseCost: 60, growth: 1.34 }
  ];

  // Infinite Repeating Quest Chain Generator
  function getQuestByIndex(idx) {
    const cycle = idx % 4;
    const tier = Math.floor(idx / 4) + 1;
    if (cycle === 0) {
      return {
        idx, type: 'kills', target: 8 + tier * 5,
        title: `몬스터 ${8 + tier * 5}마리 처치`,
        gemReward: 120 + tier * 40
      };
    } else if (cycle === 1) {
      const lvGoal = tier * 5;
      return {
        idx, type: 'atkLv', target: lvGoal,
        title: `공격력 강화 Lv.${lvGoal} 달성`,
        gemReward: 150 + tier * 45
      };
    } else if (cycle === 2) {
      const stGoal = 1 + tier * 2;
      return {
        idx, type: 'stage', target: stGoal,
        title: `스테이지 ${stGoal} 도달`,
        gemReward: 220 + tier * 60
      };
    } else {
      return {
        idx, type: 'gacha', target: tier * 3,
        title: `장비 뽑기 누적 ${tier * 3}회`,
        gemReward: 180 + tier * 50
      };
    }
  }

  root.IdleRPGData = {
    formatNum,
    RARITIES,
    CHAPTERS,
    EQUIPMENT_POOL,
    SKILLS,
    STAT_UPGRADES,
    getQuestByIndex
  };
})(window);
