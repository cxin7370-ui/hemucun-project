export type Lang = 'zh' | 'en' | 'ru';

export type GameMode = 'endless' | 'race_ai' | 'versus_2p' | 'solo_time';
export type CostumeId = 'tuva' | 'kazakh' | 'jike' | 'aurora';
export type BoardId = 'snowboard' | 'ski' | 'fur_ski';

export interface I18nDict {
  brandTitle: string;
  brandSub: string;
  modeLabel: string;
  costumeLabel: string;
  boardLabel: string;
  startBtn: string;
  backMenu: string;
  replayBtn: string;
  postcardBtn: string;
  pauseTitle: string;
  resumeBtn: string;
  soundOn: string;
  soundOff: string;
  modes: Record<GameMode, { name: string; tag: string; desc: string }>;
  costumes: Record<CostumeId, { name: string; sub: string }>;
  boards: Record<BoardId, { name: string; perk: string }>;
  hud: {
    speed: string;
    score: string;
    dist: string;
    rank: string;
    combo: string;
    time: string;
    best: string;
    p1: string;
    p2: string;
    finish: string;
    go: string;
    jump: string;
    duck: string;
    boost: string;
    controlsEndless: string;
    controlsRace: string;
    controls2P: string;
    mobileHint: string;
  };
  results: {
    finishTitle: string;
    runOverTitle: string;
    p1Wins: string;
    p2Wins: string;
    tie: string;
    newBest: string;
    rankLabel: string;
    timeLabel: string;
    scoreLabel: string;
    distLabel: string;
    titles: [string, string, string];
    postcardSaved: string;
  };
}

export const I18N: Record<Lang, I18nDict> = {
  zh: {
    brandTitle: '吉克普林 · 滑雪漫游',
    brandSub: '阿勒泰人类滑雪起源地 3D 小游戏',
    modeLabel: '选择玩法',
    costumeLabel: '民族与雪场服装',
    boardLabel: '滑雪装备',
    startBtn: '▶ 开始滑行',
    backMenu: '返回菜单',
    replayBtn: '再来一局',
    postcardBtn: '📷 保存成绩明信片',
    pauseTitle: '已暂停',
    resumeBtn: '继续滑行',
    soundOn: '🔊 音效开',
    soundOff: '🔇 静音',
    modes: {
      endless: {
        name: '无尽障碍跑酷',
        tag: '手机推荐',
        desc: '3 轨道躲避雪松/巨石，跳跃栅栏、俯身钻彩旗拱门，无尽刷高分',
      },
      race_ai: {
        name: '竞速 vs 人机',
        tag: '4人同场',
        desc: '与 3 名 AI 选手从吉克普林山顶冲向禾木村篝火终点，穿旗门加速',
      },
      versus_2p: {
        name: '双人同屏 PK',
        tag: '分屏对战',
        desc: 'P1 (WASD) 对战 P2 (方向键)，同屏分视口速度对决',
      },
      solo_time: {
        name: '单人计时 Solo',
        tag: '极限速降',
        desc: '无干扰极速冲坡与跳台飞跃，刷新个人最快赛道纪录',
      },
    },
    costumes: {
      tuva: { name: '图瓦冬袍', sub: '传统毛皮帽与暖褐冬袍' },
      kazakh: { name: '阿勒泰红金', sub: '茜草红民族装与金纹围巾' },
      jike: { name: '吉克普林橙', sub: '潮流亮橙雪服与护目镜' },
      aurora: { name: '喀纳斯冰蓝', sub: '极光蓝白雪服与暖黄围巾' },
    },
    boards: {
      snowboard: { name: '单板 Snowboard', perk: '变道敏捷 · 空中转体酷炫' },
      ski: { name: '双板 Ski', perk: '极速稳定 · 双杖加速' },
      fur_ski: { name: '古老毛皮板', perk: '非遗彩蛋 · 积分 +15%' },
    },
    hud: {
      speed: '时速',
      score: '积分',
      dist: '滑行',
      rank: '排名',
      combo: '连击',
      time: '用时',
      best: '最佳',
      p1: '玩家1 (WASD)',
      p2: '玩家2 (方向键)',
      finish: '冲过禾木村终点！',
      go: '出发！',
      jump: '跳跃',
      duck: '俯冲',
      boost: '加速',
      controlsEndless: 'A/D 或 ←/→ 变道 · W/Space 跳跃 · S/↓ 俯身钻门',
      controlsRace: 'A/D 或 ←/→ 刻滑转向 · Space 跳跃 · Shift 俯冲加速',
      controls2P: 'P1：A/D 转向 W 跳 S 加速  ｜  P2：←/→ 转向 ↑ 跳 ↓ 加速',
      mobileHint: '左右滑动变道 · 上滑跳跃 · 下滑俯冲',
    },
    results: {
      finishTitle: '冲线抵达禾木村！',
      runOverTitle: '滑行结束',
      p1Wins: '🏆 玩家 1 夺冠！',
      p2Wins: '🏆 玩家 2 夺冠！',
      tie: '平分秋色！',
      newBest: '✨ 新纪录！',
      rankLabel: '名次',
      timeLabel: '完赛用时',
      scoreLabel: '最终积分',
      distLabel: '滑行距离',
      titles: ['阿勒泰粉雪传说', '吉克普林雪道飞燕', '禾木冰雪新星'],
      postcardSaved: '已保存滑雪成绩明信片 📸',
    },
  },
  en: {
    brandTitle: 'Jikepulin · Altay Ski',
    brandSub: '3D Alpine Ski Mini-Game · Birthplace of Skiing',
    modeLabel: 'Game Mode',
    costumeLabel: 'Ethnic & Alpine Outfits',
    boardLabel: 'Ski Gear',
    startBtn: '▶ START RUN',
    backMenu: 'Menu',
    replayBtn: 'Play Again',
    postcardBtn: '📷 Save Postcard',
    pauseTitle: 'Paused',
    resumeBtn: 'Resume',
    soundOn: '🔊 Sound',
    soundOff: '🔇 Muted',
    modes: {
      endless: {
        name: 'Obstacle Runner',
        tag: 'Mobile Pick',
        desc: '3-lane endless dodge: jump fences, duck under banners, chase high scores',
      },
      race_ai: {
        name: 'Speed Race vs AI',
        tag: '4 Racers',
        desc: 'Race 3 AI skiers 1200m down Jikepulin to Hemu Village through boost gates',
      },
      versus_2p: {
        name: '2P Split-Screen',
        tag: 'Local VS',
        desc: 'P1 (WASD) vs P2 (Arrows) side-by-side downhill speed duel',
      },
      solo_time: {
        name: 'Solo Time Trial',
        tag: 'Speedrun',
        desc: 'Pure downhill speed & ramp jumps to set your personal record',
      },
    },
    costumes: {
      tuva: { name: 'Tuva Winter Coat', sub: 'Traditional fur hat & timber robe' },
      kazakh: { name: 'Altay Crimson Gold', sub: 'Festive red parka & gold scarf' },
      jike: { name: 'Jikepulin Blaze', sub: 'Pro orange alpine shell & goggles' },
      aurora: { name: 'Kanas Glacier', sub: 'Ice-blue jacket & warm gold scarf' },
    },
    boards: {
      snowboard: { name: 'Snowboard', perk: 'Nimble carving & stylish jumps' },
      ski: { name: 'Twin Skis', perk: 'Higher top speed & dual poles' },
      fur_ski: { name: 'Ancient Fur Skis', perk: 'Altay Heritage · +15% Score' },
    },
    hud: {
      speed: 'SPEED',
      score: 'SCORE',
      dist: 'DIST',
      rank: 'RANK',
      combo: 'COMBO',
      time: 'TIME',
      best: 'BEST',
      p1: 'P1 (WASD)',
      p2: 'P2 (Arrows)',
      finish: 'HEMU FINISH!',
      go: 'GO!',
      jump: 'JUMP',
      duck: 'DUCK',
      boost: 'BOOST',
      controlsEndless: 'A/D or ←/→ Lane · W/Space Jump · S/↓ Duck',
      controlsRace: 'A/D or ←/→ Carve · Space Jump · Shift Boost',
      controls2P: 'P1: A/D Steer W Jump S Boost  |  P2: ←/→ Steer ↑ Jump ↓ Boost',
      mobileHint: 'Swipe Left/Right to steer · Up Jump · Down Duck',
    },
    results: {
      finishTitle: 'Arrived at Hemu Village!',
      runOverTitle: 'Run Complete',
      p1Wins: '🏆 Player 1 Wins!',
      p2Wins: '🏆 Player 2 Wins!',
      tie: 'Photo Finish Tie!',
      newBest: '✨ New Record!',
      rankLabel: 'Rank',
      timeLabel: 'Time',
      scoreLabel: 'Score',
      distLabel: 'Distance',
      titles: ['Altay Powder Legend', 'Jikepulin Speed Hawk', 'Hemu Snow Explorer'],
      postcardSaved: 'Ski Postcard Saved 📸',
    },
  },
  ru: {
    brandTitle: 'Цзикэпулинь · Лыжи',
    brandSub: '3D-лыжи Алтая · Родина горных лыж',
    modeLabel: 'Режим игры',
    costumeLabel: 'Костюм и этно-стиль',
    boardLabel: 'Снаряжение',
    startBtn: '▶ НА СТАРТ',
    backMenu: 'Меню',
    replayBtn: 'Ещё раз',
    postcardBtn: '📷 Открытка',
    pauseTitle: 'Пауза',
    resumeBtn: 'Продолжить',
    soundOn: '🔊 Звук',
    soundOff: '🔇 Тихо',
    modes: {
      endless: {
        name: 'Раннер с преградами',
        tag: 'Для телефона',
        desc: '3 полосы: объезжай ели, перепрыгивай заборы, пригибайся под арками',
      },
      race_ai: {
        name: 'Гонка против ИИ',
        tag: '4 лыжника',
        desc: 'Спуск 1200 м с 3 соперниками ИИ до деревни Хэму через ворота ускорения',
      },
      versus_2p: {
        name: '2 игрока на экране',
        tag: 'Сплит-скрин',
        desc: 'P1 (WASD) против P2 (Стрелки) — дуэль на одном экране',
      },
      solo_time: {
        name: 'Соло на время',
        tag: 'Рекорд',
        desc: 'Свободный скоростной спуск и прыжки с трамплинов на лучшее время',
      },
    },
    costumes: {
      tuva: { name: 'Тувинская шуба', sub: 'Меховая шапка и тёплый кафтан' },
      kazakh: { name: 'Алтайский красный', sub: 'Алый наряд и золотой шарф' },
      jike: { name: 'Оранжевый фрирайд', sub: 'Яркая куртка и лыжная маска' },
      aurora: { name: 'Ледник Канас', sub: 'Ледяной синий и тёплый шарф' },
    },
    boards: {
      snowboard: { name: 'Сноуборд', perk: 'Ловкий манёвр и стильные прыжки' },
      ski: { name: 'Горные лыжи', perk: 'Выше макс. скорость и две палки' },
      fur_ski: { name: 'Меховые лыжи', perk: 'Наследие Алтая · +15% очков' },
    },
    hud: {
      speed: 'СКР',
      score: 'ОЧКИ',
      dist: 'ДИСТ',
      rank: 'МЕСТО',
      combo: 'КОМБО',
      time: 'ВРЕМЯ',
      best: 'РЕКОРД',
      p1: 'Игрок 1 (WASD)',
      p2: 'Игрок 2 (Стрелки)',
      finish: 'ФИНИШ ХЭМУ!',
      go: 'ВПЕРЁД!',
      jump: 'ПРЫЖОК',
      duck: 'ПРИСЕД',
      boost: 'РЫВОК',
      controlsEndless: 'A/D или ←/→ Полоса · W/Space Прыжок · S/↓ Присед',
      controlsRace: 'A/D или ←/→ Поворот · Space Прыжок · Shift Ускорение',
      controls2P: 'P1: A/D W S  |  P2: ←/→ ↑ ↓',
      mobileHint: 'Свайп влево/вправо · Вверх прыжок · Вниз присед',
    },
    results: {
      finishTitle: 'Финиш в деревне Хэму!',
      runOverTitle: 'Заезд завершён',
      p1Wins: '🏆 Победил Игрок 1!',
      p2Wins: '🏆 Победил Игрок 2!',
      tie: 'Ничья!',
      newBest: '✨ Новый рекорд!',
      rankLabel: 'Место',
      timeLabel: 'Время',
      scoreLabel: 'Очки',
      distLabel: 'Дистанция',
      titles: ['Легенда Алтая', 'Снежный сокол', 'Первооткрыватель Хэму'],
      postcardSaved: 'Открытка сохранена 📸',
    },
  },
};
