(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.LaserLogic = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Directions: 0=Right, 1=Down, 2=Left, 3=Up
  const DR = [0, 1, 0, -1];
  const DC = [1, 0, -1, 0];

  const DIFF_META = {
    easy:   { label: '쉬움',   size: 6, color: '#34d399' },
    normal: { label: '보통',   size: 7, color: '#38bdf8' },
    hard:   { label: '어려움', size: 8, color: '#a855f7' },
    master: { label: '마스터', size: 9, color: '#fb7185' }
  };

  function reflectDir(dir, ori) {
    // '/' : R(0)<->U(3), D(1)<->L(2)
    // '\\': R(0)<->D(1), L(2)<->U(3)
    if (ori === '/') return [3, 2, 1, 0][dir];
    return [1, 0, 3, 2][dir];
  }

  // 24 Handcrafted, Mathematically Verified Optics Logic Stages
  // 6 Easy (6x6) · 6 Normal (7x7) · 6 Hard (8x8) · 6 Master (9x9)
  const LEVELS = [
    // ==================== EASY (6x6) ====================
    {
      id: 1, diff: 'easy', size: 6,
      title: '첫 번째 반사',
      desc: '거울 1개를 배치해 레이저를 90° 꺾어 수정 타겟을 밝히세요. 조각을 다시 클릭하면 각도가 회전합니다.',
      inventory: { mirror: 1, splitter: 0 },
      emitters: [{ r: 1, c: 0, dir: 0 }],
      targets: [{ r: 4, c: 4 }],
      walls: [{ r: 2, c: 2 }, { r: 3, c: 2 }, { r: 1, c: 5 }],
      portals: [], fixedMirrors: [],
      solution: [{ r: 1, c: 4, type: 'mirror', ori: '\\' }]
    },
    {
      id: 2, diff: 'easy', size: 6,
      title: '지그재그 광선',
      desc: '장애물 벽을 피해 거울 2개로 S자 경로를 만들어 보세요.',
      inventory: { mirror: 2, splitter: 0 },
      emitters: [{ r: 1, c: 0, dir: 0 }],
      targets: [{ r: 4, c: 5 }],
      walls: [{ r: 1, c: 3 }, { r: 3, c: 3 }, { r: 2, c: 4 }, { r: 3, c: 4 }],
      portals: [], fixedMirrors: [],
      solution: [
        { r: 1, c: 2, type: 'mirror', ori: '\\' },
        { r: 4, c: 2, type: 'mirror', ori: '\\' }
      ]
    },
    {
      id: 3, diff: 'easy', size: 6,
      title: '좁은 통로',
      desc: '레이저는 수정 타겟을 통과합니다! 한 줄기 빛으로 두 개의 타겟을 모두 관통해 보세요.',
      inventory: { mirror: 3, splitter: 0 },
      emitters: [{ r: 5, c: 0, dir: 0 }],
      targets: [{ r: 2, c: 1 }, { r: 3, c: 4 }],
      walls: [{ r: 5, c: 2 }, { r: 2, c: 2 }, { r: 2, c: 3 }, { r: 1, c: 3 }],
      portals: [], fixedMirrors: [],
      solution: [
        { r: 5, c: 1, type: 'mirror', ori: '/' },
        { r: 0, c: 1, type: 'mirror', ori: '/' },
        { r: 0, c: 4, type: 'mirror', ori: '\\' }
      ]
    },
    {
      id: 4, diff: 'easy', size: 6,
      title: '빛의 갈림길',
      desc: '신규 도구 [분광기 ◈] 등장! 빛을 직진시키는 동시에 90°로 분기해 두 방향을 모두 비춥니다.',
      inventory: { mirror: 1, splitter: 1 },
      emitters: [{ r: 2, c: 0, dir: 0 }],
      targets: [{ r: 2, c: 5 }, { r: 5, c: 4 }],
      walls: [{ r: 0, c: 3 }, { r: 1, c: 3 }, { r: 3, c: 2 }, { r: 4, c: 2 }],
      portals: [], fixedMirrors: [],
      solution: [
        { r: 2, c: 3, type: 'splitter', ori: '\\' },
        { r: 5, c: 3, type: 'mirror', ori: '\\' }
      ]
    },
    {
      id: 5, diff: 'easy', size: 6,
      title: '쌍둥이 수정',
      desc: '분광기로 위쪽과 오른쪽으로 빛을 가른 뒤 거울로 각 코너의 타겟에 도달시키세요.',
      inventory: { mirror: 2, splitter: 1 },
      emitters: [{ r: 3, c: 0, dir: 0 }],
      targets: [{ r: 0, c: 5 }, { r: 5, c: 3 }],
      walls: [{ r: 3, c: 4 }, { r: 1, c: 2 }, { r: 2, c: 2 }, { r: 4, c: 2 }, { r: 4, c: 4 }],
      portals: [], fixedMirrors: [],
      solution: [
        { r: 3, c: 1, type: 'splitter', ori: '/' },
        { r: 0, c: 1, type: 'mirror', ori: '/' },
        { r: 3, c: 3, type: 'mirror', ori: '\\' }
      ]
    },
    {
      id: 6, diff: 'easy', size: 6,
      title: 'ㄷ자 회랑',
      desc: '고정 거울(🔒)에서 반사된 빛을 3개의 거울로 돌려 안쪽의 두 수정에 차례로 연결하세요.',
      inventory: { mirror: 3, splitter: 0 },
      emitters: [{ r: 0, c: 0, dir: 1 }],
      targets: [{ r: 3, c: 4 }, { r: 3, c: 2 }],
      walls: [{ r: 2, c: 1 }, { r: 3, c: 1 }, { r: 4, c: 2 }, { r: 2, c: 3 }, { r: 4, c: 3 }, { r: 0, c: 4 }],
      portals: [],
      fixedMirrors: [{ r: 5, c: 0, ori: '\\' }],
      solution: [
        { r: 5, c: 4, type: 'mirror', ori: '/' },
        { r: 1, c: 4, type: 'mirror', ori: '\\' },
        { r: 1, c: 2, type: 'mirror', ori: '/' }
      ]
    },

    // ==================== NORMAL (7x7) ====================
    {
      id: 7, diff: 'normal', size: 7,
      title: '차원의 문',
      desc: '신규 기믹 [포탈 🌀]! 같은 색 포탈로 들어간 레이저는 진행 방향을 유지한 채 반대편 포탈에서 튀어나옵니다.',
      inventory: { mirror: 2, splitter: 0 },
      emitters: [{ r: 1, c: 0, dir: 0 }],
      targets: [{ r: 3, c: 2 }, { r: 5, c: 6 }],
      walls: [
        { r: 0, c: 3 }, { r: 1, c: 3 }, { r: 2, c: 3 }, { r: 3, c: 3 },
        { r: 4, c: 3 }, { r: 5, c: 3 }, { r: 6, c: 3 },
        { r: 2, c: 5 }, { r: 3, c: 5 }
      ],
      portals: [{ r: 5, c: 2, pair: 'A' }, { r: 1, c: 4, pair: 'A' }],
      fixedMirrors: [],
      solution: [
        { r: 1, c: 2, type: 'mirror', ori: '\\' },
        { r: 5, c: 4, type: 'mirror', ori: '\\' }
      ]
    },
    {
      id: 8, diff: 'normal', size: 7,
      title: '삼중 굴절',
      desc: '분광기 2개를 연쇄적으로 배치해 빛을 세 갈래로 나누세요.',
      inventory: { mirror: 2, splitter: 2 },
      emitters: [{ r: 3, c: 0, dir: 0 }],
      targets: [{ r: 0, c: 4 }, { r: 3, c: 6 }, { r: 6, c: 5 }],
      walls: [
        { r: 1, c: 2 }, { r: 2, c: 2 }, { r: 4, c: 2 }, { r: 5, c: 2 },
        { r: 1, c: 5 }, { r: 4, c: 4 }
      ],
      portals: [], fixedMirrors: [],
      solution: [
        { r: 3, c: 1, type: 'splitter', ori: '/' },
        { r: 0, c: 1, type: 'mirror', ori: '/' },
        { r: 3, c: 3, type: 'splitter', ori: '\\' },
        { r: 6, c: 3, type: 'mirror', ori: '\\' }
      ]
    },
    {
      id: 9, diff: 'normal', size: 7,
      title: '포탈 미로',
      desc: '완전히 막힌 4개의 방! 보라색(A)과 주황색(B) 포탈을 차례로 통과해 두 방의 타겟을 밝히세요.',
      inventory: { mirror: 3, splitter: 0 },
      emitters: [{ r: 0, c: 0, dir: 0 }],
      targets: [{ r: 6, c: 5 }, { r: 0, c: 6 }],
      walls: [
        { r: 3, c: 0 }, { r: 3, c: 1 }, { r: 3, c: 2 }, { r: 3, c: 3 },
        { r: 3, c: 4 }, { r: 3, c: 5 }, { r: 3, c: 6 },
        { r: 0, c: 3 }, { r: 1, c: 3 }, { r: 2, c: 3 },
        { r: 4, c: 3 }, { r: 5, c: 3 }, { r: 6, c: 3 }
      ],
      portals: [
        { r: 2, c: 2, pair: 'A' }, { r: 4, c: 4, pair: 'A' },
        { r: 6, c: 6, pair: 'B' }, { r: 2, c: 4, pair: 'B' }
      ],
      fixedMirrors: [],
      solution: [
        { r: 0, c: 2, type: 'mirror', ori: '\\' },
        { r: 6, c: 4, type: 'mirror', ori: '\\' },
        { r: 2, c: 6, type: 'mirror', ori: '/' }
      ]
    },
    {
      id: 10, diff: 'normal', size: 7,
      title: '사방 광학',
      desc: '광선 하나를 4방향으로 정밀하게 분배해 4개의 타겟을 동시에 점등하세요.',
      inventory: { mirror: 3, splitter: 2 },
      emitters: [{ r: 3, c: 0, dir: 0 }],
      targets: [{ r: 0, c: 3 }, { r: 1, c: 6 }, { r: 4, c: 3 }, { r: 5, c: 6 }],
      walls: [{ r: 2, c: 2 }, { r: 4, c: 2 }, { r: 2, c: 4 }, { r: 4, c: 4 }, { r: 3, c: 6 }],
      portals: [], fixedMirrors: [],
      solution: [
        { r: 3, c: 3, type: 'splitter', ori: '\\' },
        { r: 5, c: 3, type: 'mirror', ori: '\\' },
        { r: 3, c: 5, type: 'mirror', ori: '/' },
        { r: 1, c: 5, type: 'splitter', ori: '/' },
        { r: 0, c: 5, type: 'mirror', ori: '\\' }
      ]
    },
    {
      id: 11, diff: 'normal', size: 7,
      title: '교차 프리즘',
      desc: '위에서 내려오는 레이저를 좌우로 갈라 고정 거울과 함께 3개의 타겟을 연결하세요.',
      inventory: { mirror: 3, splitter: 1 },
      emitters: [{ r: 0, c: 3, dir: 1 }],
      targets: [{ r: 5, c: 4 }, { r: 2, c: 6 }, { r: 6, c: 5 }],
      walls: [
        { r: 1, c: 2 }, { r: 3, c: 2 }, { r: 4, c: 2 },
        { r: 1, c: 4 }, { r: 3, c: 4 }, { r: 4, c: 4 }, { r: 2, c: 5 }
      ],
      portals: [],
      fixedMirrors: [{ r: 2, c: 1, ori: '/' }],
      solution: [
        { r: 2, c: 3, type: 'splitter', ori: '/' },
        { r: 5, c: 3, type: 'mirror', ori: '\\' },
        { r: 5, c: 6, type: 'mirror', ori: '/' },
        { r: 6, c: 1, type: 'mirror', ori: '\\' }
      ]
    },
    {
      id: 12, diff: 'normal', size: 7,
      title: '포탈 분기점',
      desc: '포탈 A를 넘어간 뒤 분광기를 활용해 오른쪽 구역의 타겟 3개를 모두 밝혀 보세요.',
      inventory: { mirror: 3, splitter: 1 },
      emitters: [{ r: 6, c: 0, dir: 3 }],
      targets: [{ r: 3, c: 6 }, { r: 3, c: 5 }, { r: 5, c: 4 }],
      walls: [
        { r: 0, c: 3 }, { r: 1, c: 3 }, { r: 2, c: 3 }, { r: 3, c: 3 },
        { r: 4, c: 3 }, { r: 5, c: 3 }, { r: 6, c: 3 },
        { r: 4, c: 6 }, { r: 2, c: 1 }, { r: 3, c: 1 }, { r: 4, c: 1 }, { r: 0, c: 5 }
      ],
      portals: [{ r: 1, c: 2, pair: 'A' }, { r: 1, c: 4, pair: 'A' }],
      fixedMirrors: [],
      solution: [
        { r: 1, c: 0, type: 'mirror', ori: '/' },
        { r: 1, c: 5, type: 'splitter', ori: '\\' },
        { r: 1, c: 6, type: 'mirror', ori: '\\' },
        { r: 5, c: 5, type: 'mirror', ori: '/' }
      ]
    },

    // ==================== HARD (8x8) ====================
    {
      id: 13, diff: 'hard', size: 8,
      title: '쌍발 레이저',
      desc: '두 개의 발사기와 고정 거울(🔒)이 등장합니다. 두 광선은 빈 칸에서 서로 방해 없이 교차할 수 있습니다.',
      inventory: { mirror: 3, splitter: 1 },
      emitters: [{ r: 1, c: 0, dir: 0 }, { r: 7, c: 2, dir: 3 }],
      targets: [{ r: 6, c: 6 }, { r: 5, c: 4 }, { r: 3, c: 7 }, { r: 0, c: 4 }],
      walls: [
        { r: 4, c: 2 }, { r: 5, c: 5 }, { r: 2, c: 4 },
        { r: 1, c: 7 }, { r: 6, c: 5 }, { r: 2, c: 1 }
      ],
      portals: [],
      fixedMirrors: [{ r: 1, c: 6, ori: '\\' }],
      solution: [
        { r: 1, c: 4, type: 'splitter', ori: '/' },
        { r: 6, c: 2, type: 'mirror', ori: '/' },
        { r: 6, c: 4, type: 'mirror', ori: '/' },
        { r: 3, c: 4, type: 'mirror', ori: '/' }
      ]
    },
    {
      id: 14, diff: 'hard', size: 8,
      title: '차원 분광기',
      desc: '위쪽과 아래쪽 구역을 오가는 포탈과 분광기를 조합해 4개의 타겟을 모두 연결하세요.',
      inventory: { mirror: 3, splitter: 2 },
      emitters: [{ r: 0, c: 0, dir: 1 }],
      targets: [{ r: 0, c: 2 }, { r: 6, c: 7 }, { r: 1, c: 5 }, { r: 3, c: 7 }],
      walls: [
        { r: 4, c: 0 }, { r: 4, c: 1 }, { r: 4, c: 2 }, { r: 4, c: 3 },
        { r: 4, c: 4 }, { r: 4, c: 5 }, { r: 4, c: 6 }, { r: 4, c: 7 },
        { r: 0, c: 1 }, { r: 1, c: 3 }, { r: 3, c: 2 }, { r: 6, c: 2 }, { r: 7, c: 2 }
      ],
      portals: [
        { r: 2, c: 6, pair: 'A' }, { r: 5, c: 1, pair: 'A' },
        { r: 7, c: 5, pair: 'B' }, { r: 0, c: 5, pair: 'B' }
      ],
      fixedMirrors: [],
      solution: [
        { r: 2, c: 0, type: 'mirror', ori: '\\' },
        { r: 2, c: 2, type: 'splitter', ori: '/' },
        { r: 5, c: 5, type: 'mirror', ori: '\\' },
        { r: 6, c: 5, type: 'splitter', ori: '\\' },
        { r: 3, c: 5, type: 'mirror', ori: '\\' }
      ]
    },
    {
      id: 15, diff: 'hard', size: 8,
      title: '광학 교차로',
      desc: '쌍발 레이저, 고정 거울, 이중 포탈, 분광기를 조합해 6개의 수정을 모두 밝히세요.',
      inventory: { mirror: 4, splitter: 2 },
      emitters: [{ r: 0, c: 0, dir: 0 }, { r: 7, c: 7, dir: 2 }],
      targets: [
        { r: 2, c: 2 }, { r: 3, c: 4 }, { r: 1, c: 5 },
        { r: 6, c: 2 }, { r: 5, c: 6 }, { r: 1, c: 1 }
      ],
      walls: [
        { r: 1, c: 0 }, { r: 2, c: 0 }, { r: 2, c: 4 },
        { r: 4, c: 3 }, { r: 4, c: 5 }, { r: 6, c: 5 },
        { r: 7, c: 0 }, { r: 4, c: 2 }
      ],
      portals: [
        { r: 4, c: 7, pair: 'A' }, { r: 4, c: 0, pair: 'A' },
        { r: 7, c: 2, pair: 'B' }, { r: 1, c: 4, pair: 'B' }
      ],
      fixedMirrors: [{ r: 0, c: 7, ori: '\\' }],
      solution: [
        { r: 0, c: 2, type: 'splitter', ori: '\\' },
        { r: 3, c: 2, type: 'mirror', ori: '\\' },
        { r: 3, c: 5, type: 'mirror', ori: '/' },
        { r: 6, c: 0, type: 'mirror', ori: '\\' },
        { r: 7, c: 4, type: 'splitter', ori: '\\' },
        { r: 5, c: 4, type: 'mirror', ori: '/' }
      ]
    },
    {
      id: 16, diff: 'hard', size: 8,
      title: '거울의 성채',
      desc: '단 하나의 레이저에서 시작해 2개의 고정 거울과 2개의 분광기로 5개의 타겟에 빛을 보내세요.',
      inventory: { mirror: 4, splitter: 2 },
      emitters: [{ r: 4, c: 0, dir: 0 }],
      targets: [
        { r: 1, c: 4 }, { r: 3, c: 7 }, { r: 3, c: 5 },
        { r: 6, c: 1 }, { r: 5, c: 7 }
      ],
      walls: [
        { r: 4, c: 6 }, { r: 2, c: 3 }, { r: 3, c: 3 },
        { r: 5, c: 2 }, { r: 6, c: 3 }, { r: 0, c: 5 }, { r: 4, c: 7 }
      ],
      portals: [],
      fixedMirrors: [{ r: 1, c: 2, ori: '/' }, { r: 7, c: 4, ori: '/' }],
      solution: [
        { r: 4, c: 2, type: 'splitter', ori: '/' },
        { r: 1, c: 5, type: 'splitter', ori: '\\' },
        { r: 1, c: 7, type: 'mirror', ori: '\\' },
        { r: 5, c: 5, type: 'mirror', ori: '\\' },
        { r: 4, c: 4, type: 'mirror', ori: '\\' },
        { r: 7, c: 1, type: 'mirror', ori: '\\' }
      ]
    },
    {
      id: 17, diff: 'hard', size: 8,
      title: '삼중 포탈 지대',
      desc: '신규 분홍색 포탈(C) 등장! 3개의 층을 A → C / B 포탈로 자유롭게 넘나드세요.',
      inventory: { mirror: 4, splitter: 1 },
      emitters: [{ r: 0, c: 0, dir: 0 }],
      targets: [{ r: 1, c: 4 }, { r: 3, c: 5 }, { r: 0, c: 6 }, { r: 7, c: 5 }],
      walls: [
        { r: 2, c: 0 }, { r: 2, c: 1 }, { r: 2, c: 2 }, { r: 2, c: 3 },
        { r: 2, c: 4 }, { r: 2, c: 5 }, { r: 2, c: 6 }, { r: 2, c: 7 },
        { r: 5, c: 0 }, { r: 5, c: 1 }, { r: 5, c: 2 }, { r: 5, c: 3 },
        { r: 5, c: 4 }, { r: 5, c: 5 }, { r: 5, c: 6 }, { r: 5, c: 7 },
        { r: 0, c: 3 }, { r: 6, c: 6 }, { r: 4, c: 1 }, { r: 7, c: 2 }
      ],
      portals: [
        { r: 1, c: 6, pair: 'A' }, { r: 3, c: 1, pair: 'A' },
        { r: 4, c: 6, pair: 'B' }, { r: 6, c: 1, pair: 'B' },
        { r: 3, c: 7, pair: 'C' }, { r: 0, c: 4, pair: 'C' }
      ],
      fixedMirrors: [],
      solution: [
        { r: 0, c: 2, type: 'mirror', ori: '\\' },
        { r: 1, c: 2, type: 'mirror', ori: '\\' },
        { r: 3, c: 3, type: 'splitter', ori: '\\' },
        { r: 4, c: 3, type: 'mirror', ori: '\\' },
        { r: 6, c: 5, type: 'mirror', ori: '\\' }
      ]
    },
    {
      id: 18, diff: 'hard', size: 8,
      title: '쌍둥이 회절관',
      desc: '위와 아래에서 마주 쏘는 두 레이저를 이중 포탈과 분광기로 엮어 6개의 수정을 동시에 밝히세요.',
      inventory: { mirror: 4, splitter: 2 },
      emitters: [{ r: 0, c: 1, dir: 1 }, { r: 7, c: 6, dir: 3 }],
      targets: [
        { r: 6, c: 3 }, { r: 1, c: 6 }, { r: 3, c: 7 },
        { r: 3, c: 2 }, { r: 2, c: 5 }, { r: 2, c: 3 }
      ],
      walls: [
        { r: 3, c: 3 }, { r: 2, c: 4 }, { r: 4, c: 4 },
        { r: 4, c: 7 }, { r: 7, c: 2 }, { r: 0, c: 7 }
      ],
      portals: [
        { r: 6, c: 4, pair: 'A' }, { r: 1, c: 4, pair: 'A' },
        { r: 5, c: 3, pair: 'B' }, { r: 0, c: 5, pair: 'B' }
      ],
      fixedMirrors: [],
      solution: [
        { r: 3, c: 1, type: 'splitter', ori: '\\' },
        { r: 6, c: 1, type: 'mirror', ori: '\\' },
        { r: 1, c: 7, type: 'mirror', ori: '\\' },
        { r: 5, c: 6, type: 'splitter', ori: '\\' },
        { r: 2, c: 6, type: 'mirror', ori: '\\' },
        { r: 0, c: 3, type: 'mirror', ori: '/' }
      ]
    },

    // ==================== MASTER (9x9) ====================
    {
      id: 19, diff: 'master', size: 9,
      title: '네온 미궁',
      desc: '9×9 마스터 보드 개방! 하나의 레이저를 두 번 분기하고 5개의 거울로 돌려 6개의 타겟을 정복하세요.',
      inventory: { mirror: 5, splitter: 2 },
      emitters: [{ r: 0, c: 0, dir: 0 }],
      targets: [
        { r: 8, c: 5 }, { r: 6, c: 4 }, { r: 4, c: 7 },
        { r: 6, c: 5 }, { r: 5, c: 1 }, { r: 7, c: 3 }
      ],
      walls: [
        { r: 5, c: 4 }, { r: 3, c: 4 }, { r: 7, c: 5 },
        { r: 1, c: 2 }, { r: 3, c: 6 }, { r: 6, c: 2 },
        { r: 1, c: 6 }, { r: 8, c: 2 }
      ],
      portals: [],
      fixedMirrors: [{ r: 0, c: 8, ori: '\\' }, { r: 2, c: 1, ori: '/' }],
      solution: [
        { r: 0, c: 4, type: 'splitter', ori: '\\' },
        { r: 4, c: 8, type: 'splitter', ori: '/' },
        { r: 8, c: 8, type: 'mirror', ori: '/' },
        { r: 8, c: 4, type: 'mirror', ori: '\\' },
        { r: 4, c: 5, type: 'mirror', ori: '/' },
        { r: 2, c: 4, type: 'mirror', ori: '/' },
        { r: 7, c: 1, type: 'mirror', ori: '\\' }
      ]
    },
    {
      id: 20, diff: 'master', size: 9,
      title: '차원 순환로',
      desc: '십자 벽으로 완전히 분리된 4개의 대형 방! 포탈 A → B → C를 연쇄 돌파하며 6개의 수정을 밝히세요.',
      inventory: { mirror: 5, splitter: 2 },
      emitters: [{ r: 0, c: 0, dir: 0 }],
      targets: [
        { r: 2, c: 3 }, { r: 3, c: 5 }, { r: 2, c: 7 },
        { r: 5, c: 3 }, { r: 7, c: 7 }, { r: 5, c: 8 }
      ],
      walls: [
        { r: 4, c: 0 }, { r: 4, c: 1 }, { r: 4, c: 2 }, { r: 4, c: 3 }, { r: 4, c: 4 },
        { r: 4, c: 5 }, { r: 4, c: 6 }, { r: 4, c: 7 }, { r: 4, c: 8 },
        { r: 0, c: 4 }, { r: 1, c: 4 }, { r: 2, c: 4 }, { r: 3, c: 4 },
        { r: 5, c: 4 }, { r: 6, c: 4 }, { r: 7, c: 4 }, { r: 8, c: 4 },
        { r: 1, c: 1 }, { r: 1, c: 7 }, { r: 7, c: 1 }, { r: 6, c: 7 }
      ],
      portals: [
        { r: 3, c: 3, pair: 'A' }, { r: 0, c: 5, pair: 'A' },
        { r: 2, c: 8, pair: 'B' }, { r: 6, c: 0, pair: 'B' },
        { r: 8, c: 3, pair: 'C' }, { r: 5, c: 6, pair: 'C' }
      ],
      fixedMirrors: [],
      solution: [
        { r: 0, c: 3, type: 'mirror', ori: '\\' },
        { r: 2, c: 5, type: 'splitter', ori: '\\' },
        { r: 6, c: 2, type: 'splitter', ori: '/' },
        { r: 5, c: 2, type: 'mirror', ori: '/' },
        { r: 6, c: 3, type: 'mirror', ori: '\\' },
        { r: 7, c: 6, type: 'mirror', ori: '\\' },
        { r: 7, c: 8, type: 'mirror', ori: '/' }
      ]
    },
    {
      id: 21, diff: 'master', size: 9,
      title: '트라이던트',
      desc: '3개의 발사기에서 쏟아지는 삼지창 레이저! 서로 교차하는 빛줄기를 설계해 7개의 타겟을 연결하세요.',
      inventory: { mirror: 4, splitter: 2 },
      emitters: [
        { r: 0, c: 1, dir: 1 },
        { r: 0, c: 4, dir: 1 },
        { r: 0, c: 7, dir: 1 }
      ],
      targets: [
        { r: 3, c: 2 }, { r: 6, c: 3 }, { r: 7, c: 1 },
        { r: 2, c: 0 }, { r: 4, c: 6 }, { r: 3, c: 5 }, { r: 8, c: 5 }
      ],
      walls: [
        { r: 5, c: 4 }, { r: 1, c: 2 },
        { r: 1, c: 6 }, { r: 8, c: 2 }, { r: 5, c: 1 }, { r: 8, c: 7 }
      ],
      portals: [],
      fixedMirrors: [{ r: 3, c: 3, ori: '\\' }, { r: 6, c: 7, ori: '/' }],
      solution: [
        { r: 3, c: 1, type: 'mirror', ori: '\\' },
        { r: 7, c: 3, type: 'mirror', ori: '/' },
        { r: 2, c: 4, type: 'splitter', ori: '/' },
        { r: 4, c: 4, type: 'mirror', ori: '\\' },
        { r: 3, c: 7, type: 'splitter', ori: '/' },
        { r: 6, c: 5, type: 'mirror', ori: '/' }
      ]
    },
    {
      id: 22, diff: 'master', size: 9,
      title: '프리즘 만화경',
      desc: '분광기 4개 연쇄 폭발! 단 하나의 광선에서 5갈래 네온 빛의 나무를 펼쳐 7개의 수정을 밝히세요.',
      inventory: { mirror: 4, splitter: 4 },
      emitters: [{ r: 4, c: 0, dir: 0 }],
      targets: [
        { r: 0, c: 2 }, { r: 1, c: 5 }, { r: 3, c: 7 },
        { r: 2, c: 6 }, { r: 8, c: 4 }, { r: 7, c: 6 }, { r: 5, c: 7 }
      ],
      walls: [
        { r: 4, c: 7 }, { r: 5, c: 6 }, { r: 2, c: 3 },
        { r: 6, c: 2 }, { r: 6, c: 3 }, { r: 0, c: 5 }, { r: 8, c: 1 }
      ],
      portals: [], fixedMirrors: [],
      solution: [
        { r: 4, c: 2, type: 'splitter', ori: '/' },
        { r: 1, c: 2, type: 'splitter', ori: '/' },
        { r: 1, c: 7, type: 'mirror', ori: '\\' },
        { r: 4, c: 4, type: 'splitter', ori: '\\' },
        { r: 4, c: 6, type: 'mirror', ori: '/' },
        { r: 7, c: 4, type: 'splitter', ori: '\\' },
        { r: 7, c: 8, type: 'mirror', ori: '/' },
        { r: 5, c: 8, type: 'mirror', ori: '\\' }
      ]
    },
    {
      id: 23, diff: 'master', size: 9,
      title: '시공간 교차',
      desc: '대각선 구석의 두 발사기와 3쌍의 포탈(A/B/C)을 완벽하게 연결해 8개의 크리스탈을 점등하세요.',
      inventory: { mirror: 5, splitter: 2 },
      emitters: [{ r: 8, c: 0, dir: 3 }, { r: 0, c: 8, dir: 2 }],
      targets: [
        { r: 5, c: 2 }, { r: 7, c: 4 }, { r: 1, c: 3 }, { r: 3, c: 4 },
        { r: 8, c: 5 }, { r: 6, c: 7 }, { r: 6, c: 1 }, { r: 5, c: 8 }
      ],
      walls: [
        { r: 4, c: 4 }, { r: 5, c: 7 }, { r: 3, c: 3 },
        { r: 4, c: 3 }, { r: 1, c: 7 }, { r: 6, c: 5 }, { r: 0, c: 3 }, { r: 8, c: 1 }
      ],
      portals: [
        { r: 7, c: 6, pair: 'A' }, { r: 1, c: 1, pair: 'A' },
        { r: 2, c: 5, pair: 'B' }, { r: 8, c: 3, pair: 'B' },
        { r: 5, c: 6, pair: 'C' }, { r: 4, c: 1, pair: 'C' }
      ],
      fixedMirrors: [{ r: 7, c: 2, ori: '\\' }],
      solution: [
        { r: 2, c: 0, type: 'mirror', ori: '/' },
        { r: 2, c: 2, type: 'splitter', ori: '\\' },
        { r: 1, c: 4, type: 'mirror', ori: '\\' },
        { r: 8, c: 7, type: 'mirror', ori: '/' },
        { r: 0, c: 6, type: 'mirror', ori: '/' },
        { r: 3, c: 6, type: 'splitter', ori: '\\' },
        { r: 3, c: 8, type: 'mirror', ori: '\\' }
      ]
    },
    {
      id: 24, diff: 'master', size: 9,
      title: '그랜드 마스터 오메가',
      desc: '최종 보스 스테이지! 3발사기 · 3포탈(A/B/C) · 2고정거울 · 3분광기 · 5거울로 9개의 수정을 모두 밝히세요!',
      inventory: { mirror: 5, splitter: 3 },
      emitters: [
        { r: 0, c: 0, dir: 0 },
        { r: 8, c: 8, dir: 2 },
        { r: 4, c: 0, dir: 0 }
      ],
      targets: [
        { r: 0, c: 6 }, { r: 2, c: 8 }, { r: 2, c: 2 },
        { r: 6, c: 6 }, { r: 6, c: 2 }, { r: 5, c: 7 },
        { r: 2, c: 5 }, { r: 5, c: 1 }, { r: 7, c: 7 }
      ],
      walls: [
        { r: 2, c: 4 }, { r: 6, c: 5 }, { r: 5, c: 8 },
        { r: 1, c: 5 }, { r: 3, c: 7 }, { r: 1, c: 2 }
      ],
      portals: [
        { r: 3, c: 8, pair: 'A' }, { r: 1, c: 1, pair: 'A' },
        { r: 3, c: 1, pair: 'B' }, { r: 6, c: 8, pair: 'B' },
        { r: 7, c: 3, pair: 'C' }, { r: 5, c: 5, pair: 'C' }
      ],
      fixedMirrors: [{ r: 0, c: 8, ori: '\\' }, { r: 8, c: 1, ori: '\\' }],
      solution: [
        { r: 0, c: 3, type: 'splitter', ori: '\\' },
        { r: 2, c: 1, type: 'mirror', ori: '\\' },
        { r: 3, c: 3, type: 'mirror', ori: '/' },
        { r: 4, c: 2, type: 'splitter', ori: '\\' },
        { r: 7, c: 2, type: 'mirror', ori: '\\' },
        { r: 4, c: 5, type: 'mirror', ori: '/' },
        { r: 8, c: 5, type: 'splitter', ori: '\\' },
        { r: 7, c: 5, type: 'mirror', ori: '/' }
      ]
    }
  ];

  // Pure Ray-Tracing Engine (Deterministic, Infinite-Loop Safe)
  function traceLasers(level, playerPiecesMap) {
    const N = level.size;
    const staticGrid = Array.from({ length: N }, () => Array(N).fill(null));
    const portalPairs = {};

    level.walls.forEach(w => { staticGrid[w.r][w.c] = { type: 'wall' }; });
    level.emitters.forEach((e, idx) => { staticGrid[e.r][e.c] = { type: 'emitter', dir: e.dir, idx }; });
    level.targets.forEach((t, idx) => { staticGrid[t.r][t.c] = { type: 'target', idx }; });
    level.fixedMirrors.forEach(m => { staticGrid[m.r][m.c] = { type: 'fixed_mirror', ori: m.ori }; });
    level.portals.forEach(p => {
      staticGrid[p.r][p.c] = { type: 'portal', pair: p.pair };
      if (!portalPairs[p.pair]) portalPairs[p.pair] = [];
      portalPairs[p.pair].push({ r: p.r, c: p.c });
    });

    const segments = [];
    const impacts = [];
    const litTargets = new Set();
    const visitedCells = new Set();
    const visited = new Set(); // "r,c,dir"
    const queue = [];

    level.emitters.forEach(e => {
      queue.push({ r: e.r, c: e.c, dir: e.dir });
    });

    let safety = 0;
    while (queue.length > 0 && safety < 2500) {
      safety++;
      const cur = queue.shift();
      const { r, c, dir } = cur;

      const stepKey = `${r},${c},${dir}`;
      if (visited.has(stepKey)) continue;
      visited.add(stepKey);

      const nr = r + DR[dir];
      const nc = c + DC[dir];

      if (nr < 0 || nr >= N || nc < 0 || nc >= N) {
        const er = r + DR[dir] * 0.5;
        const ec = c + DC[dir] * 0.5;
        segments.push({ r1: r, c1: c, r2: er, c2: ec, dir });
        impacts.push({ r: er, c: ec });
        continue;
      }

      const staticCell = staticGrid[nr][nc];
      const playerPiece = playerPiecesMap[`${nr},${nc}`];

      if (staticCell && (staticCell.type === 'wall' || staticCell.type === 'emitter')) {
        const er = r + DR[dir] * 0.5;
        const ec = c + DC[dir] * 0.5;
        segments.push({ r1: r, c1: c, r2: er, c2: ec, dir });
        impacts.push({ r: er, c: ec });
        continue;
      }

      segments.push({ r1: r, c1: c, r2: nr, c2: nc, dir });
      visitedCells.add(`${nr},${nc}`);

      if (staticCell && staticCell.type === 'portal') {
        const mates = portalPairs[staticCell.pair] || [];
        const exit = mates.find(m => m.r !== nr || m.c !== nc);
        if (exit) {
          queue.push({ r: exit.r, c: exit.c, dir });
        }
        continue;
      }

      if (staticCell && staticCell.type === 'target') {
        litTargets.add(`${nr},${nc}`);
        queue.push({ r: nr, c: nc, dir });
        continue;
      }

      if (staticCell && staticCell.type === 'fixed_mirror') {
        queue.push({ r: nr, c: nc, dir: reflectDir(dir, staticCell.ori) });
        continue;
      }

      if (playerPiece) {
        if (playerPiece.type === 'mirror') {
          queue.push({ r: nr, c: nc, dir: reflectDir(dir, playerPiece.ori) });
        } else if (playerPiece.type === 'splitter') {
          queue.push({ r: nr, c: nc, dir });
          queue.push({ r: nr, c: nc, dir: reflectDir(dir, playerPiece.ori) });
        }
        continue;
      }

      queue.push({ r: nr, c: nc, dir });
    }

    const allLit = level.targets.length > 0 && litTargets.size === level.targets.length;
    return { segments, impacts, litTargets, visitedCells, allLit };
  }

  // Guaranteed-Solvable Procedural Random Puzzle Generator by Difficulty
  function generateRandomLevel(diff) {
    const cfgMap = {
      easy:   { size: 6, emitters: 1, mirrors: 2, splitters: 1, minPieces: 2, minTargets: 2, maxTargets: 2, portals: 0, walls: 5 },
      normal: { size: 7, emitters: 1, mirrors: 3, splitters: 1, minPieces: 3, minTargets: 3, maxTargets: 3, portals: 1, walls: 7 },
      hard:   { size: 8, emitters: 2, mirrors: 4, splitters: 2, minPieces: 4, minTargets: 4, maxTargets: 5, portals: 1, walls: 10 },
      master: { size: 9, emitters: 2, mirrors: 5, splitters: 2, minPieces: 5, minTargets: 5, maxTargets: 6, portals: 2, walls: 13 }
    };
    const cfg = cfgMap[diff] || cfgMap.normal;
    const N = cfg.size;
    const randInt = n => Math.floor(Math.random() * n);
    const shuffle = arr => {
      const a = arr.slice();
      for (let i = a.length - 1; i > 0; i--) {
        const j = randInt(i + 1);
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    };

    for (let attempt = 0; attempt < 260; attempt++) {
      const occupied = new Set();
      const emitters = [];
      const portals = [];
      const solution = [];
      const solMap = {};

      // Place emitters on distinct borders pointing inward
      const borderSlots = [];
      for (let i = 1; i < N - 1; i++) {
        borderSlots.push({ r: i, c: 0, dir: 0 });
        borderSlots.push({ r: i, c: N - 1, dir: 2 });
        borderSlots.push({ r: 0, c: i, dir: 1 });
        borderSlots.push({ r: N - 1, c: i, dir: 3 });
      }
      const pickedBorders = shuffle(borderSlots);
      for (const b of pickedBorders) {
        if (emitters.length >= cfg.emitters) break;
        const k = `${b.r},${b.c}`;
        // Keep emitters spaced apart
        if (emitters.some(e => Math.abs(e.r - b.r) + Math.abs(e.c - b.c) < 3)) continue;
        occupied.add(k);
        emitters.push(b);
      }

      // Guided ray walk to place mirrors, splitters, and optional portals
      let remM = cfg.mirrors;
      let remS = cfg.splitters;
      let remP = cfg.portals;
      const portalNames = ['A', 'B', 'C'];
      let nextPortalIdx = 0;

      const activeRays = emitters.map(e => ({ r: e.r, c: e.c, dir: e.dir, steps: 0 }));
      let guard = 0;

      while (activeRays.length > 0 && (remM + remS > 0) && guard < 40) {
        guard++;
        const ray = activeRays.shift();
        // Walk 1..(N-2) empty cells along ray.dir
        const candidates = [];
        let cr = ray.r, cc = ray.c;
        for (let step = 1; step <= N - 2; step++) {
          cr += DR[ray.dir];
          cc += DC[ray.dir];
          if (cr < 0 || cr >= N || cc < 0 || cc >= N) break;
          const key = `${cr},${cc}`;
          if (occupied.has(key)) break;
          candidates.push({ r: cr, c: cc, step });
        }
        if (candidates.length === 0) continue;

        const pick = candidates[randInt(candidates.length)];
        const key = `${pick.r},${pick.c}`;

        // Occasionally insert a portal hop first
        if (remP > 0 && Math.random() < 0.38) {
          // Pick a distant empty interior exit cell
          const exitChoices = [];
          for (let er = 1; er < N - 1; er++) {
            for (let ec = 1; ec < N - 1; ec++) {
              const ek = `${er},${ec}`;
              if (!occupied.has(ek) && ek !== key && Math.abs(er - pick.r) + Math.abs(ec - pick.c) >= 3) {
                exitChoices.push({ r: er, c: ec });
              }
            }
          }
          if (exitChoices.length > 0) {
            const ex = exitChoices[randInt(exitChoices.length)];
            const pair = portalNames[nextPortalIdx++];
            occupied.add(key);
            occupied.add(`${ex.r},${ex.c}`);
            portals.push({ r: pick.r, c: pick.c, pair }, { r: ex.r, c: ex.c, pair });
            remP--;
            activeRays.push({ r: ex.r, c: ex.c, dir: ray.dir, steps: ray.steps + 1 });
            continue;
          }
        }

        // Decide mirror or splitter
        let type = 'mirror';
        if (remS > 0 && (remM === 0 || Math.random() < 0.42)) {
          type = 'splitter';
          remS--;
        } else if (remM > 0) {
          type = 'mirror';
          remM--;
        } else {
          continue;
        }

        // Pick orientation that stays in bounds at least 1 step
        const oris = shuffle(['/', '\\']);
        let chosenOri = null;
        for (const ori of oris) {
          const nd = reflectDir(ray.dir, ori);
          const nr = pick.r + DR[nd];
          const nc = pick.c + DC[nd];
          if (nr >= 0 && nr < N && nc >= 0 && nc < N && !occupied.has(`${nr},${nc}`)) {
            chosenOri = ori;
            break;
          }
        }
        if (!chosenOri) continue;

        occupied.add(key);
        const piece = { r: pick.r, c: pick.c, type, ori: chosenOri };
        solution.push(piece);
        solMap[key] = { type, ori: chosenOri };

        const nd = reflectDir(ray.dir, chosenOri);
        activeRays.push({ r: pick.r, c: pick.c, dir: nd, steps: ray.steps + 1 });
        if (type === 'splitter') {
          activeRays.push({ r: pick.r, c: pick.c, dir: ray.dir, steps: ray.steps + 1 });
        }
      }

      if (solution.length < cfg.minPieces) continue;

      // Trace with full solution vs empty board
      const baseLvl = {
        id: 'rand_' + Date.now() + '_' + randInt(9999),
        diff,
        size: N,
        isRandom: true,
        title: `🎲 랜덤 ${DIFF_META[diff].label} 도전`,
        desc: `실시간 자동 생성된 검증 완료 ${DIFF_META[diff].label} (${N}×${N}) 광학 퍼즐입니다!`,
        inventory: { mirror: 0, splitter: 0 },
        emitters,
        targets: [],
        walls: [],
        portals,
        fixedMirrors: [],
        solution: []
      };

      const emptyTrace = traceLasers(baseLvl, {});
      const fullTrace = traceLasers(baseLvl, solMap);

      // Candidate target cells: hit with solution, NOT hit on empty board, NOT occupied
      const targetPool = [];
      for (const cellKey of fullTrace.visitedCells) {
        if (!occupied.has(cellKey) && !emptyTrace.visitedCells.has(cellKey)) {
          const [r, c] = cellKey.split(',').map(Number);
          targetPool.push({ r, c });
        }
      }
      if (targetPool.length < cfg.minTargets) continue;

      // Pick targets that make as many solution pieces as possible strictly necessary
      const shuffledPool = shuffle(targetPool);
      const chosenTargets = [];
      const coveredPieces = new Set();

      // Score each candidate target by how many solution pieces break it when removed
      const pieceBreakCache = solution.map((p, idx) => {
        const subMap = { ...solMap };
        delete subMap[`${p.r},${p.c}`];
        return traceLasers(baseLvl, subMap).visitedCells;
      });

      for (const cand of shuffledPool) {
        if (chosenTargets.length >= cfg.maxTargets) break;
        const ck = `${cand.r},${cand.c}`;
        const newNeeded = [];
        for (let i = 0; i < solution.length; i++) {
          if (!pieceBreakCache[i].has(ck) && !coveredPieces.has(i)) {
            newNeeded.push(i);
          }
        }
        if (newNeeded.length > 0 || chosenTargets.length < cfg.minTargets) {
          chosenTargets.push(cand);
          newNeeded.forEach(i => coveredPieces.add(i));
        }
      }

      if (chosenTargets.length < cfg.minTargets) continue;

      // Keep ONLY strictly necessary pieces (prune any redundant ones)
      const finalSolution = [];
      const finalSolMap = {};
      for (let i = 0; i < solution.length; i++) {
        const needed = chosenTargets.some(t => !pieceBreakCache[i].has(`${t.r},${t.c}`));
        if (needed) {
          finalSolution.push(solution[i]);
          finalSolMap[`${solution[i].r},${solution[i].c}`] = { type: solution[i].type, ori: solution[i].ori };
        }
      }
      if (finalSolution.length < cfg.minPieces) continue;

      baseLvl.targets = chosenTargets;
      baseLvl.solution = finalSolution;
      baseLvl.inventory = {
        mirror: finalSolution.filter(p => p.type === 'mirror').length,
        splitter: finalSolution.filter(p => p.type === 'splitter').length
      };

      // Re-verify full & empty traces with pruned solution
      const verifyFull = traceLasers(baseLvl, finalSolMap);
      const verifyEmpty = traceLasers(baseLvl, {});
      if (!verifyFull.allLit || verifyEmpty.allLit) continue;

      // Verify every single piece in finalSolution is strictly necessary
      let allNecessary = true;
      for (const p of finalSolution) {
        const sub = { ...finalSolMap };
        delete sub[`${p.r},${p.c}`];
        if (traceLasers(baseLvl, sub).allLit) {
          allNecessary = false;
          break;
        }
      }
      if (!allNecessary) continue;

      // Add aesthetic walls strictly outside the solution's beam path & occupied cells
      const blockedForWalls = new Set([...occupied, ...verifyFull.visitedCells]);
      chosenTargets.forEach(t => blockedForWalls.add(`${t.r},${t.c}`));
      const wallCandidates = [];
      for (let r = 0; r < N; r++) {
        for (let c = 0; c < N; c++) {
          if (!blockedForWalls.has(`${r},${c}`)) wallCandidates.push({ r, c });
        }
      }
      baseLvl.walls = shuffle(wallCandidates).slice(0, Math.min(cfg.walls, wallCandidates.length));

      // Final check with walls included
      if (traceLasers(baseLvl, finalSolMap).allLit && !traceLasers(baseLvl, {}).allLit) {
        return baseLvl;
      }
    }

    // Ultra-safe fallback (should almost never trigger)
    const fallbackPool = LEVELS.filter(l => l.diff === diff);
    const pick = fallbackPool[Math.floor(Math.random() * fallbackPool.length)] || LEVELS[0];
    return { ...pick, id: 'rand_fb_' + Date.now(), isRandom: true, title: `🎲 랜덤 ${DIFF_META[diff].label} 도전` };
  }

  // Only initialize browser UI if running in DOM
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return { LEVELS, DIFF_META, traceLasers, reflectDir, generateRandomLevel };
  }

  const SAVE_KEY = 'ssampong_laser_logic_cleared_v2';

  class SoundFX {
    constructor() { this.ctx = null; }
    init() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) this.ctx = new AudioCtx();
      }
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    }
    tone(freq, dur, type = 'sine', vol = 0.08, delay = 0) {
      this.init();
      if (!this.ctx) return;
      const t = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.exponentialRampToValueAtTime(vol, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    }
    place() { this.tone(520, 0.09, 'triangle', 0.09); this.tone(780, 0.08, 'sine', 0.06, 0.03); }
    rotate() { this.tone(660, 0.07, 'sine', 0.08); }
    remove() { this.tone(360, 0.08, 'triangle', 0.07); }
    hint() { this.tone(880, 0.12, 'sine', 0.07); this.tone(1174, 0.14, 'sine', 0.06, 0.06); }
    error() { this.tone(190, 0.14, 'sawtooth', 0.06); }
    win() {
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
        this.tone(f, 0.22, 'triangle', 0.09, i * 0.07);
      });
    }
  }

  class LaserGame {
    constructor() {
      this.canvas = document.getElementById('optics-canvas');
      this.ctx = this.canvas.getContext('2d');
      this.audio = new SoundFX();

      this.clearedMap = this.loadCleared();
      this.selectedDiff = 'easy';
      this.stageIdx = 0;
      this.currentLevel = LEVELS[0];

      // Start at first uncleared stage if any
      const firstUncleared = LEVELS.findIndex(l => !this.clearedMap[l.id]);
      if (firstUncleared !== -1) this.stageIdx = firstUncleared;

      this.selectedTool = 'mirror';
      this.playerPieces = {};
      this.hintGhost = null;
      this.hoverCell = null;
      this.traceResult = null;
      this.stageSolved = false;
      this.animTime = 0;

      this.bindEvents();
      this.resizeCanvas();
      this.loadStageByIndex(this.stageIdx);
      this.loop(0);
    }

    loadCleared() {
      try {
        const v2 = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}');
        // Migrate any v1 clears cleanly for stages 1..5
        const v1Raw = localStorage.getItem('ssampong_laser_logic_cleared_v1');
        if (v1Raw && Object.keys(v2).length === 0) {
          const v1 = JSON.parse(v1Raw);
          [1, 2, 3, 4, 5].forEach(id => { if (v1[id]) v2[id] = true; });
        }
        return v2;
      } catch {
        return {};
      }
    }

    saveCleared() {
      try {
        localStorage.setItem(SAVE_KEY, JSON.stringify(this.clearedMap));
      } catch { /* ignore */ }
    }

    resizeCanvas() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = this.canvas.getBoundingClientRect();
      const size = Math.max(300, Math.floor(rect.width));
      this.canvas.width = size * dpr;
      this.canvas.height = size * dpr;
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.boardPx = size;
    }

    bindEvents() {
      window.addEventListener('resize', () => this.resizeCanvas());

      this.canvas.addEventListener('contextmenu', e => e.preventDefault());
      this.canvas.addEventListener('mousemove', e => {
        this.hoverCell = this.getCellFromEvent(e);
      });
      this.canvas.addEventListener('mouseleave', () => {
        this.hoverCell = null;
      });
      this.canvas.addEventListener('mousedown', e => {
        e.preventDefault();
        const cell = this.getCellFromEvent(e);
        if (!cell) return;
        if (e.button === 2) {
          this.handleCellRemove(cell.r, cell.c);
        } else if (e.button === 0) {
          this.handleCellPrimary(cell.r, cell.c);
        }
      });

      this.canvas.addEventListener('touchstart', e => {
        if (e.touches.length !== 1) return;
        e.preventDefault();
        const cell = this.getCellFromEvent(e.touches[0]);
        if (cell) this.handleCellPrimary(cell.r, cell.c);
      }, { passive: false });

      document.querySelectorAll('.tool-btn').forEach(btn => {
        btn.addEventListener('click', () => this.setTool(btn.dataset.tool));
      });

      // Difficulty tabs
      document.querySelectorAll('.diff-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          const diff = btn.dataset.diff;
          this.selectDifficulty(diff);
        });
      });

      // Random puzzle generator button
      document.getElementById('btn-random').addEventListener('click', () => {
        this.startRandomPuzzle(this.selectedDiff);
      });

      document.getElementById('btn-prev').addEventListener('click', () => {
        this.loadStageByIndex((this.stageIdx - 1 + LEVELS.length) % LEVELS.length);
      });
      document.getElementById('btn-next').addEventListener('click', () => {
        this.loadStageByIndex((this.stageIdx + 1) % LEVELS.length);
      });
      document.getElementById('btn-clear').addEventListener('click', () => {
        this.playerPieces = {};
        this.hintGhost = null;
        this.stageSolved = false;
        document.getElementById('win-overlay').classList.add('hidden');
        this.audio.remove();
        this.recalculate();
      });
      document.getElementById('btn-hint').addEventListener('click', () => this.showHint());

      document.getElementById('btn-win-replay').addEventListener('click', () => {
        document.getElementById('win-overlay').classList.add('hidden');
      });
      document.getElementById('btn-win-next').addEventListener('click', () => {
        document.getElementById('win-overlay').classList.add('hidden');
        if (this.currentLevel.isRandom) {
          this.startRandomPuzzle(this.selectedDiff);
        } else {
          this.loadStageByIndex((this.stageIdx + 1) % LEVELS.length);
        }
      });

      document.getElementById('btn-stage-modal').addEventListener('click', () => this.openStageModal());
      document.getElementById('btn-close-modal').addEventListener('click', () => this.closeStageModal());
      document.getElementById('stage-modal').addEventListener('click', e => {
        if (e.target.id === 'stage-modal') this.closeStageModal();
      });

      window.addEventListener('keydown', e => {
        if (e.key === '1') this.setTool('mirror');
        else if (e.key === '2') this.setTool('splitter');
        else if (e.key === '3') this.setTool('erase');
        else if (e.key === 'h' || e.key === 'H') this.showHint();
        else if (e.key === 'n' || e.key === 'N') this.startRandomPuzzle(this.selectedDiff);
        else if (e.key === 'r' || e.key === 'R') {
          this.playerPieces = {};
          this.hintGhost = null;
          this.stageSolved = false;
          document.getElementById('win-overlay').classList.add('hidden');
          this.recalculate();
        }
      });
    }

    selectDifficulty(diff) {
      this.selectedDiff = diff;
      this.syncDiffButtons();
      // Jump to first uncleared stage in this difficulty, or first stage of this difficulty
      const inDiff = LEVELS.map((l, i) => ({ l, i })).filter(x => x.l.diff === diff);
      const nextTarget = inDiff.find(x => !this.clearedMap[x.l.id]) || inDiff[0];
      if (nextTarget) this.loadStageByIndex(nextTarget.i);
    }

    startRandomPuzzle(diff) {
      this.selectedDiff = diff;
      this.syncDiffButtons();
      const randLvl = generateRandomLevel(diff);
      this.loadLevelObject(randLvl);
      this.audio.hint();
    }

    syncDiffButtons() {
      document.querySelectorAll('.diff-btn').forEach(b => {
        b.classList.toggle('active', b.dataset.diff === this.selectedDiff);
      });
    }

    getCellFromEvent(e) {
      const rect = this.canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const lvl = this.currentLevel;
      const cellPx = rect.width / lvl.size;
      const c = Math.floor(x / cellPx);
      const r = Math.floor(y / cellPx);
      if (r < 0 || r >= lvl.size || c < 0 || c >= lvl.size) return null;
      return { r, c };
    }

    isCellStatic(r, c) {
      const lvl = this.currentLevel;
      return (
        lvl.walls.some(x => x.r === r && x.c === c) ||
        lvl.emitters.some(x => x.r === r && x.c === c) ||
        lvl.targets.some(x => x.r === r && x.c === c) ||
        lvl.portals.some(x => x.r === r && x.c === c) ||
        lvl.fixedMirrors.some(x => x.r === r && x.c === c)
      );
    }

    getRemaining(type) {
      const lvl = this.currentLevel;
      const used = Object.values(this.playerPieces).filter(p => p.type === type).length;
      return Math.max(0, (lvl.inventory[type] || 0) - used);
    }

    setTool(tool) {
      this.selectedTool = tool;
      document.querySelectorAll('.tool-btn').forEach(b => {
        b.classList.toggle('active', b.dataset.tool === tool);
      });
    }

    handleCellRemove(r, c) {
      const key = `${r},${c}`;
      if (this.playerPieces[key]) {
        delete this.playerPieces[key];
        this.audio.remove();
        this.recalculate();
      }
    }

    handleCellPrimary(r, c) {
      if (this.isCellStatic(r, c)) {
        this.audio.error();
        return;
      }
      const key = `${r},${c}`;
      const existing = this.playerPieces[key];

      if (this.selectedTool === 'erase') {
        if (existing) {
          delete this.playerPieces[key];
          this.audio.remove();
          this.recalculate();
        }
        return;
      }

      if (existing) {
        existing.ori = existing.ori === '/' ? '\\' : '/';
        this.audio.rotate();
        if (this.hintGhost && this.hintGhost.r === r && this.hintGhost.c === c &&
            existing.type === this.hintGhost.type && existing.ori === this.hintGhost.ori) {
          this.hintGhost = null;
        }
        this.recalculate();
        return;
      }

      let toolToPlace = this.selectedTool;
      if (this.getRemaining(toolToPlace) <= 0) {
        const other = toolToPlace === 'mirror' ? 'splitter' : 'mirror';
        if (this.getRemaining(other) > 0) {
          toolToPlace = other;
          this.setTool(other);
        } else {
          this.audio.error();
          return;
        }
      }

      let ori = '/';
      if (this.hintGhost && this.hintGhost.r === r && this.hintGhost.c === c && this.hintGhost.type === toolToPlace) {
        ori = this.hintGhost.ori;
        this.hintGhost = null;
      }

      this.playerPieces[key] = { type: toolToPlace, ori };
      this.audio.place();
      this.recalculate();
    }

    showHint() {
      const lvl = this.currentLevel;
      for (const s of lvl.solution) {
        const cur = this.playerPieces[`${s.r},${s.c}`];
        if (!cur || cur.type !== s.type || cur.ori !== s.ori) {
          this.hintGhost = { ...s };
          this.setTool(s.type);
          this.audio.hint();
          return;
        }
      }
    }

    loadStageByIndex(idx) {
      this.stageIdx = idx;
      const lvl = LEVELS[idx];
      this.selectedDiff = lvl.diff;
      this.syncDiffButtons();
      this.loadLevelObject(lvl);
    }

    loadLevelObject(lvl) {
      this.currentLevel = lvl;
      this.playerPieces = {};
      this.hintGhost = null;
      this.stageSolved = false;
      document.getElementById('win-overlay').classList.add('hidden');

      const badge = document.getElementById('stage-diff-badge');
      badge.className = `diff-dot ${lvl.diff}`;
      badge.innerText = DIFF_META[lvl.diff].label;

      document.getElementById('stage-num').innerText = lvl.isRandom ? 'RANDOM' : `STAGE ${lvl.id}`;
      document.getElementById('stage-title').innerText = lvl.title;
      document.getElementById('stage-desc').innerText = lvl.desc;

      if (lvl.inventory.mirror > 0) this.setTool('mirror');
      else if (lvl.inventory.splitter > 0) this.setTool('splitter');

      this.recalculate();
      this.updateClearedCounts();
    }

    recalculate() {
      const lvl = this.currentLevel;
      this.traceResult = traceLasers(lvl, this.playerPieces);

      const remM = this.getRemaining('mirror');
      const remS = this.getRemaining('splitter');
      document.getElementById('count-mirror').innerText = remM;
      document.getElementById('count-splitter').innerText = remS;
      document.getElementById('tool-mirror').classList.toggle('empty', remM === 0);
      document.getElementById('tool-splitter').classList.toggle('empty', remS === 0);

      document.getElementById('target-progress').innerText =
        `${this.traceResult.litTargets.size} / ${lvl.targets.length}`;

      if (this.traceResult.allLit && !this.stageSolved) {
        this.stageSolved = true;
        this.hintGhost = null;
        if (!lvl.isRandom) {
          this.clearedMap[lvl.id] = true;
          this.saveCleared();
          this.updateClearedCounts();
        }
        this.audio.win();

        if (lvl.isRandom) {
          document.getElementById('win-title').innerText = `🎲 랜덤 ${DIFF_META[lvl.diff].label} 클리어!`;
          document.getElementById('win-sub').innerText = '완벽한 광학 설계였습니다! 새 랜덤 퍼즐에 도전해 보세요.';
          document.getElementById('btn-win-next').innerText = '새 랜덤 퍼즐 ▶';
        } else if (lvl.id === LEVELS.length) {
          document.getElementById('win-title').innerText = '🏆 24스테이지 그랜드 마스터!';
          document.getElementById('win-sub').innerText = '모든 수제 광학 퍼즐을 정복했습니다! 이제 랜덤 모드에서 무한 도전해 보세요.';
          document.getElementById('btn-win-next').innerText = 'STAGE 1부터 다시 ▶';
        } else {
          document.getElementById('win-title').innerText = `STAGE ${lvl.id} 클리어!`;
          document.getElementById('win-sub').innerText = `"${lvl.title}" (${DIFF_META[lvl.diff].label}) — 모든 수정 타겟이 연결되었습니다.`;
          document.getElementById('btn-win-next').innerText = '다음 스테이지 ▶';
        }

        setTimeout(() => {
          if (this.stageSolved) {
            document.getElementById('win-overlay').classList.remove('hidden');
            if (typeof confetti === 'function') {
              confetti({ particleCount: 95, spread: 75, origin: { y: 0.55 } });
            }
          }
        }, 300);
      }
    }

    updateClearedCounts() {
      const total = LEVELS.filter(l => this.clearedMap[l.id]).length;
      document.getElementById('total-cleared').innerText = `${total} / ${LEVELS.length}`;

      ['easy', 'normal', 'hard', 'master'].forEach(d => {
        const subset = LEVELS.filter(l => l.diff === d);
        const clr = subset.filter(l => this.clearedMap[l.id]).length;
        const el = document.getElementById(`diff-cnt-${d}`);
        if (el) el.innerText = `${clr}/${subset.length}`;
      });
    }

    openStageModal() {
      const body = document.getElementById('stage-modal-body');
      body.innerHTML = '';

      ['easy', 'normal', 'hard', 'master'].forEach(diff => {
        const group = document.createElement('div');
        const subset = LEVELS.map((lvl, idx) => ({ lvl, idx })).filter(x => x.lvl.diff === diff);
        const clrCount = subset.filter(x => this.clearedMap[x.lvl.id]).length;

        const heading = document.createElement('div');
        heading.className = 'modal-group-title';
        heading.innerHTML = `
          <span class="diff-dot ${diff}">${DIFF_META[diff].label}</span>
          <span>${DIFF_META[diff].size}×${DIFF_META[diff].size} 보드</span>
          <span style="color:#94a3b8;font-weight:600;">(${clrCount} / ${subset.length} 클리어)</span>
        `;
        group.appendChild(heading);

        const grid = document.createElement('div');
        grid.className = 'stage-grid';

        subset.forEach(({ lvl, idx }) => {
          const isClr = !!this.clearedMap[lvl.id];
          const isCur = !this.currentLevel.isRandom && this.currentLevel.id === lvl.id;
          const card = document.createElement('button');
          card.className = 'stage-card' + (isClr ? ' cleared' : '') + (isCur ? ' active' : '');
          card.innerHTML = `
            <div class="stage-card-top">
              <span>STAGE ${lvl.id}</span>
              <span>${isClr ? '✅ 클리어' : `타겟 ${lvl.targets.length}`}</span>
            </div>
            <div class="stage-card-name">${lvl.title}</div>
            <div class="stage-card-meta">거울 ${lvl.inventory.mirror}${lvl.inventory.splitter ? ` · 분광 ${lvl.inventory.splitter}` : ''}${lvl.portals.length ? ` · 포탈 ${lvl.portals.length / 2}쌍` : ''}</div>
          `;
          card.addEventListener('click', () => {
            this.closeStageModal();
            this.loadStageByIndex(idx);
          });
          grid.appendChild(card);
        });

        group.appendChild(grid);
        body.appendChild(group);
      });

      document.getElementById('stage-modal').classList.remove('hidden');
    }

    closeStageModal() {
      document.getElementById('stage-modal').classList.add('hidden');
    }

    loop(ts) {
      this.animTime = ts * 0.001;
      this.render();
      requestAnimationFrame(t => this.loop(t));
    }

    render() {
      const ctx = this.ctx;
      const lvl = this.currentLevel;
      const N = lvl.size;
      const S = this.boardPx || 540;
      const cell = S / N;
      const t = this.animTime;

      ctx.fillStyle = '#090f1d';
      ctx.fillRect(0, 0, S, S);

      // Grid tiles
      for (let r = 0; r < N; r++) {
        for (let c = 0; c < N; c++) {
          const x = c * cell;
          const y = r * cell;
          ctx.fillStyle = (r + c) % 2 === 0 ? 'rgba(15, 23, 42, 0.72)' : 'rgba(12, 19, 36, 0.72)';
          ctx.fillRect(x + 1, y + 1, cell - 2, cell - 2);

          ctx.fillStyle = 'rgba(148, 163, 184, 0.14)';
          ctx.beginPath();
          ctx.arc(x + cell / 2, y + cell / 2, 1.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Hover cell
      if (this.hoverCell && !this.isCellStatic(this.hoverCell.r, this.hoverCell.c)) {
        const { r, c } = this.hoverCell;
        ctx.fillStyle = this.selectedTool === 'erase'
          ? 'rgba(251, 113, 133, 0.13)'
          : 'rgba(56, 189, 248, 0.11)';
        ctx.fillRect(c * cell + 2, r * cell + 2, cell - 4, cell - 4);
        ctx.strokeStyle = this.selectedTool === 'erase'
          ? 'rgba(251, 113, 133, 0.5)'
          : 'rgba(56, 189, 248, 0.45)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(c * cell + 2.5, r * cell + 2.5, cell - 5, cell - 5);
      }

      // Hint Ghost
      if (this.hintGhost) {
        const h = this.hintGhost;
        const cx = (h.c + 0.5) * cell;
        const cy = (h.r + 0.5) * cell;
        const pulse = 0.55 + 0.45 * Math.sin(t * 6);
        ctx.save();
        ctx.fillStyle = `rgba(251, 191, 36, ${0.12 * pulse})`;
        ctx.strokeStyle = `rgba(251, 191, 36, ${0.85 * pulse})`;
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 4]);
        ctx.strokeRect(h.c * cell + 4, h.r * cell + 4, cell - 8, cell - 8);
        ctx.setLineDash([]);
        this.drawOpticBlade(ctx, cx, cy, cell * 0.34, h.ori, h.type, true);
        ctx.restore();
      }

      // Walls
      lvl.walls.forEach(w => {
        const pad = Math.max(3, cell * 0.06);
        const x = w.c * cell + pad;
        const y = w.r * cell + pad;
        const sz = cell - pad * 2;
        const grad = ctx.createLinearGradient(x, y, x + sz, y + sz);
        grad.addColorStop(0, '#334155');
        grad.addColorStop(1, '#1e293b');
        ctx.fillStyle = grad;
        this.roundRect(ctx, x, y, sz, sz, 6);
        ctx.fill();
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.24)';
        ctx.lineWidth = 1.4;
        ctx.stroke();

        ctx.strokeStyle = 'rgba(15, 23, 42, 0.45)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x + 6, y + sz - 6);
        ctx.lineTo(x + sz - 6, y + 6);
        ctx.stroke();
      });

      // Portals (A: Violet, B: Amber, C: Rose-Pink)
      const portalPalette = {
        A: { col: '#a855f7', glow: 'rgba(168, 85, 247, 0.45)', spin: 2.4 },
        B: { col: '#f59e0b', glow: 'rgba(245, 158, 11, 0.45)', spin: -2.4 },
        C: { col: '#f43f5e', glow: 'rgba(244, 63, 94, 0.45)',  spin: 3.0 }
      };
      lvl.portals.forEach(p => {
        const cx = (p.c + 0.5) * cell;
        const cy = (p.r + 0.5) * cell;
        const pal = portalPalette[p.pair] || portalPalette.A;
        const rad = cell * 0.33;

        ctx.save();
        ctx.translate(cx, cy);
        ctx.shadowColor = pal.col;
        ctx.shadowBlur = 15;
        ctx.strokeStyle = pal.col;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.arc(0, 0, rad, 0, Math.PI * 2);
        ctx.stroke();

        ctx.rotate(t * pal.spin);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(0, 0, rad * 0.62, 0, Math.PI * 1.25);
        ctx.stroke();

        ctx.fillStyle = pal.glow;
        ctx.beginPath();
        ctx.arc(0, 0, rad * 0.42, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        ctx.fillStyle = '#ffffff';
        ctx.font = `800 ${Math.max(10, Math.floor(cell * 0.21))}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(p.pair, cx, cy);
      });

      // Laser beams
      if (this.traceResult) {
        const segs = this.traceResult.segments;
        ctx.save();
        ctx.lineCap = 'round';

        ctx.strokeStyle = this.stageSolved ? 'rgba(52, 211, 153, 0.32)' : 'rgba(56, 189, 248, 0.3)';
        ctx.lineWidth = Math.max(8, cell * 0.16);
        ctx.beginPath();
        segs.forEach(s => {
          ctx.moveTo((s.c1 + 0.5) * cell, (s.r1 + 0.5) * cell);
          ctx.lineTo((s.c2 + 0.5) * cell, (s.r2 + 0.5) * cell);
        });
        ctx.stroke();

        ctx.strokeStyle = this.stageSolved ? '#34d399' : '#22d3ee';
        ctx.lineWidth = Math.max(3, cell * 0.065);
        ctx.shadowColor = this.stageSolved ? '#34d399' : '#38bdf8';
        ctx.shadowBlur = 11;
        ctx.beginPath();
        segs.forEach(s => {
          ctx.moveTo((s.c1 + 0.5) * cell, (s.r1 + 0.5) * cell);
          ctx.lineTo((s.c2 + 0.5) * cell, (s.r2 + 0.5) * cell);
        });
        ctx.stroke();

        ctx.shadowBlur = 0;
        ctx.strokeStyle = '#f0f9ff';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        segs.forEach(s => {
          ctx.moveTo((s.c1 + 0.5) * cell, (s.r1 + 0.5) * cell);
          ctx.lineTo((s.c2 + 0.5) * cell, (s.r2 + 0.5) * cell);
        });
        ctx.stroke();

        const phase = (t * 2.2) % 1;
        ctx.fillStyle = '#ffffff';
        segs.forEach(s => {
          const x = ((s.c1 + (s.c2 - s.c1) * phase) + 0.5) * cell;
          const y = ((s.r1 + (s.r2 - s.r1) * phase) + 0.5) * cell;
          ctx.beginPath();
          ctx.arc(x, y, 2.2, 0, Math.PI * 2);
          ctx.fill();
        });

        this.traceResult.impacts.forEach(imp => {
          const ix = (imp.c + 0.5) * cell;
          const iy = (imp.r + 0.5) * cell;
          ctx.fillStyle = 'rgba(224, 242, 254, 0.9)';
          ctx.beginPath();
          ctx.arc(ix, iy, 2.8 + Math.sin(t * 14) * 0.9, 0, Math.PI * 2);
          ctx.fill();
        });

        ctx.restore();
      }

      // Targets
      lvl.targets.forEach(tg => {
        const cx = (tg.c + 0.5) * cell;
        const cy = (tg.r + 0.5) * cell;
        const isLit = this.traceResult && this.traceResult.litTargets.has(`${tg.r},${tg.c}`);
        const rad = cell * 0.28;

        ctx.save();
        ctx.translate(cx, cy);
        if (isLit) {
          ctx.shadowColor = '#34d399';
          ctx.shadowBlur = 20;
        }
        ctx.beginPath();
        ctx.moveTo(0, -rad);
        ctx.lineTo(rad, 0);
        ctx.lineTo(0, rad);
        ctx.lineTo(-rad, 0);
        ctx.closePath();

        ctx.fillStyle = isLit ? '#34d399' : 'rgba(30, 41, 59, 0.9)';
        ctx.fill();
        ctx.strokeStyle = isLit ? '#ecfdf5' : '#64748b';
        ctx.lineWidth = isLit ? 2.4 : 1.8;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(0, 0, rad * 0.32, 0, Math.PI * 2);
        ctx.fillStyle = isLit ? '#ffffff' : 'rgba(148, 163, 184, 0.35)';
        ctx.fill();
        ctx.restore();
      });

      // Emitters
      lvl.emitters.forEach(em => {
        const cx = (em.c + 0.5) * cell;
        const cy = (em.r + 0.5) * cell;
        const angle = em.dir * (Math.PI / 2);

        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(angle);

        const r = cell * 0.32;
        ctx.fillStyle = '#1e293b';
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2;
        this.roundRect(ctx, -r, -r * 0.85, r * 1.75, r * 1.7, 6);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#0ea5e9';
        ctx.fillRect(r * 0.55, -r * 0.32, r * 0.55, r * 0.64);

        ctx.shadowColor = '#38bdf8';
        ctx.shadowBlur = 11;
        ctx.fillStyle = '#e0f2fe';
        ctx.beginPath();
        ctx.arc(-r * 0.12, 0, r * 0.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });

      // Fixed Mirrors
      lvl.fixedMirrors.forEach(fm => {
        const cx = (fm.c + 0.5) * cell;
        const cy = (fm.r + 0.5) * cell;
        this.drawOpticBlade(ctx, cx, cy, cell * 0.36, fm.ori, 'fixed_mirror', false);
      });

      // Player Pieces
      Object.entries(this.playerPieces).forEach(([key, piece]) => {
        const [r, c] = key.split(',').map(Number);
        const cx = (c + 0.5) * cell;
        const cy = (r + 0.5) * cell;
        this.drawOpticBlade(ctx, cx, cy, cell * 0.36, piece.ori, piece.type, false);
      });
    }

    drawOpticBlade(ctx, cx, cy, halfLen, ori, type, isGhost) {
      ctx.save();
      ctx.translate(cx, cy);
      const dx = halfLen;
      const dy = ori === '/' ? -halfLen : halfLen;

      if (type === 'splitter') {
        ctx.strokeStyle = isGhost ? 'rgba(251, 191, 36, 0.85)' : '#22d3ee';
        ctx.lineWidth = isGhost ? 4 : 5.5;
        ctx.lineCap = 'round';
        ctx.shadowColor = '#22d3ee';
        ctx.shadowBlur = isGhost ? 4 : 11;
        ctx.beginPath();
        ctx.moveTo(-dx, -dy);
        ctx.lineTo(dx, dy);
        ctx.stroke();

        ctx.shadowBlur = 0;
        ctx.strokeStyle = '#ecfeff';
        ctx.lineWidth = 1.9;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(-dx, -dy);
        ctx.lineTo(dx, dy);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = '#0891b2';
        ctx.strokeStyle = '#cffafe';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(4, halfLen * 0.24), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        const isFixed = type === 'fixed_mirror';
        ctx.lineCap = 'round';
        ctx.strokeStyle = isGhost
          ? 'rgba(251, 191, 36, 0.85)'
          : isFixed ? '#94a3b8' : '#fbbf24';
        ctx.lineWidth = isGhost ? 4.5 : 6.5;
        ctx.shadowColor = isFixed ? '#94a3b8' : '#fbbf24';
        ctx.shadowBlur = isGhost ? 4 : 10;
        ctx.beginPath();
        ctx.moveTo(-dx, -dy);
        ctx.lineTo(dx, dy);
        ctx.stroke();

        ctx.shadowBlur = 0;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(-dx * 0.9, -dy * 0.9);
        ctx.lineTo(dx * 0.9, dy * 0.9);
        ctx.stroke();

        if (isFixed) {
          ctx.fillStyle = '#0f172a';
          ctx.strokeStyle = '#cbd5e1';
          ctx.lineWidth = 1.7;
          ctx.beginPath();
          ctx.arc(0, 0, Math.max(4, halfLen * 0.24), 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    roundRect(ctx, x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    window.laserGame = new LaserGame();
  });

  return { LEVELS, DIFF_META, traceLasers, reflectDir, generateRandomLevel };
});
