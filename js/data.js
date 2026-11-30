/* 善意迴響 — game data: layout, SDGs, NPCs, quests, dialogue */
(function () {
  'use strict';
  const KE = window.KE;
  const D = (KE.data = {});

  // ---------------------------------------------------------------
  // SDGs (official colours)
  // ---------------------------------------------------------------
  D.SDG = {
    1: { name: '消除貧窮', color: '#E5243B' },
    2: { name: '終結飢餓', color: '#DDA63A' },
    3: { name: '健康與福祉', color: '#4C9F38' },
    4: { name: '優質教育', color: '#C5192D' },
    5: { name: '性別平等', color: '#FF3A21' },
    6: { name: '淨水與衛生', color: '#26BDE2' },
    7: { name: '可負擔的潔淨能源', color: '#FCC30B' },
    8: { name: '尊嚴就業與經濟發展', color: '#A21942' },
    9: { name: '產業創新與基礎建設', color: '#FD6925' },
    10: { name: '減少不平等', color: '#DD1367' },
    11: { name: '永續城鄉', color: '#FD9D24' },
    12: { name: '責任消費與生產', color: '#BF8B2E' },
    13: { name: '氣候行動', color: '#3F7E44' },
    14: { name: '保育海洋生態', color: '#0A97D9' },
    15: { name: '保育陸域生態', color: '#56C02B' },
    16: { name: '和平正義與有力的制度', color: '#00689D' },
    17: { name: '夥伴關係', color: '#19486A' },
  };

  // ---------------------------------------------------------------
  // Districts & layout (x = east, z = south, metres)
  // ---------------------------------------------------------------
  D.DISTRICTS = {
    square: { name: '晨曦廣場', short: '廣場', color: '#ffb547', center: { x: 0, z: -6 } },
    market: { name: '朝市街區', short: '市集', color: '#ff8a5c', center: { x: 70, z: 0 } },
    school: { name: '書香學區', short: '學區', color: '#6cc4ff', center: { x: -72, z: -60 } },
    river: { name: '清溪河濱', short: '河濱', color: '#5fcf8a', center: { x: -30, z: 72 } },
  };
  D.districtAt = function (x, z) {
    if (z > 42) return 'river';
    if (x > 28) return 'market';
    if (x < -28) return 'school';
    return 'square';
  };

  D.WORLD = { half: 140, playRadius: 132, river: { z0: 80, z1: 96, y: -0.7 }, bridge: { x0: -5, x1: 5 } };

  // roads: [x0, z0, x1, z1] axis-aligned rectangles
  D.ROADS = [
    [-128, -4, 128, 4], // main street
    [-4, -126, 4, 126], // central avenue (bridge across river)
    [-112, -53.5, 112, -46.5], // north street
    [-112, 44.5, 112, 51.5], // riverside road
    [-63.5, -112, -56.5, 51.5], // west street
    [58.5, -112, 65.5, 51.5], // east street
  ];

  // named landmark buildings: x,z centre, w (x size), d (z size), h height, door side
  D.LANDMARKS = [
    { id: 'townhall', name: '晨曦鎮公所', x: 0, z: -36, w: 22, d: 12, h: 11, floors: 3, style: 'civic', door: 's', wall: '#efe6d6', roof: '#7d4b3a' },
    { id: 'clinic', name: '晨曦診所', x: 20, z: 31, w: 13, d: 9, h: 7.5, floors: 2, style: 'clinic', door: 'n', wall: '#f4f6f6', roof: '#5f7d8c' },
    { id: 'markethall', name: '朝市市場館', x: 82, z: -32, w: 26, d: 13, h: 8, floors: 2, style: 'hall', door: 's', wall: '#e8d2b4', roof: '#8a4f32' },
    { id: 'kitchen', name: '共享廚房', x: 47, z: 32, w: 12, d: 9, h: 6, floors: 1, style: 'shop', door: 'n', wall: '#f2d9b8', roof: '#9a5a3a' },
    { id: 'workshop', name: '老街木工坊', x: 40, z: -34, w: 11, d: 9, h: 5.5, floors: 1, style: 'shop', door: 's', wall: '#d9c4a5', roof: '#6b4b35' },
    { id: 'school', name: '晨曦國小', x: -82, z: -84, w: 38, d: 12, h: 11, floors: 3, style: 'school', door: 's', wall: '#f1e3c8', roof: '#a1543d' },
    { id: 'library', name: '晨曦圖書館', x: -38, z: -84, w: 17, d: 12, h: 7.5, floors: 2, style: 'civic', door: 's', wall: '#e2d6c2', roof: '#4f6a5a' },
    { id: 'farmhouse', name: '廖家三合院', x: -26, z: 116, w: 14, d: 9, h: 5, floors: 1, style: 'house', door: 'n', wall: '#e9dcc4', roof: '#8c3b2f' },
    { id: 'cafe', name: '晨光咖啡', x: 100, z: 14, w: 10, d: 8, h: 6, floors: 1, style: 'shop', door: 'n', wall: '#e6c9a8', roof: '#5a3a2a' },
  ];

  // areas where generic houses must not be placed: [x0,z0,x1,z1]
  D.RESERVED = [
    [-26, -26, 26, 26], // plaza
    [-104, -76, -58, -50], // schoolyard
    [32, -20, 100, 22], // market stalls
    [-120, 52, 120, 100], // riverside park + river
    [-40, 100, -10, 130], // farmhouse
    [8, 22, 34, 40], // clinic plot
  ];

  D.PLAZA = { x: 0, z: 0, r: 22 };
  D.FOUNTAIN = { x: 0, z: 0 };
  D.STALLS = [
    { x: 40, z: 11, face: 'n' }, { x: 52, z: 11, face: 'n' }, { x: 74, z: 11, face: 'n' }, { x: 86, z: 11, face: 'n' },
    { x: 40, z: -11, face: 's' }, { x: 52, z: -11, face: 's' }, { x: 74, z: -11, face: 's' }, { x: 86, z: -11, face: 's' },
  ];
  D.SCHOOLYARD = { x0: -102, z0: -74, x1: -60, z1: -52 };
  D.PLANT_PLOTS = [
    { x: -98, z: 64 }, { x: -90, z: 70 }, { x: -82, z: 63 }, { x: -74, z: 70 }, { x: -66, z: 64 },
  ];
  D.MURAL_WALL = { x: -30, z: 70, len: 14 };
  D.BENCHES = [
    { x: -15, z: -12, rot: Math.PI / 4 }, { x: 15, z: -12, rot: -Math.PI / 4 },
    { x: -15, z: 12, rot: (3 * Math.PI) / 4 }, { x: 15, z: 12, rot: (-3 * Math.PI) / 4 },
  ];

  // spots where things appear / quest objects live
  D.SPOTS = {
    cat: { x: 97, z: -45, label: '躲在市場館後方的貓咪' },
    wallet: { x: -46, z: 58, label: '草叢裡的錢包' },
    toolbox: { x: 8, z: -18, label: '修繕工具箱' },
    fountainValve: { x: 3.5, z: 4.5, label: '噴水池管線閥門' },
    clothes: { x: 92, z: 30, label: '愛心衣物站' },
    recycle: { x: 68, z: 30, label: '回收分類站' },
    fruitStall: { x: 74, z: 11, label: '阿明的水果攤' },
    rampSite: { x: -82, z: -75, label: '學校正門台階' },
    solarSite: { x: -66, z: -76, label: '學校屋頂太陽能架' },
    aidStation: { x: -60, z: -70, label: '保健室急救櫃' },
    tutorDesk: { x: -76, z: -60, label: '操場邊的課輔桌' },
    muralWall: { x: -30, z: 66.5, label: '河濱塗鴉牆' },
    sdgWall: { x: -103, z: -63, label: '操場 SDGs 牆' },
    kitchenDoor: { x: 47, z: 26.5, label: '共享廚房' },
    schoolDoor: { x: -82, z: -75.5, label: '學校正門' },
    clinicDoor: { x: 20, z: 25.5, label: '晨曦診所門口' },
    festival: { x: 0, z: 0, label: '晨曦廣場' },
    library: { x: -38, z: -77, label: '圖書館還書箱' },
    duckPond: { x: 30, z: 86, label: '清溪' },
  };

  // collectible groups for quests: id -> list of positions
  D.ITEMS = {
    books: { name: '圖書', icon: '📘', pos: [{ x: -96, z: -46 }, { x: -30, z: -58 }, { x: 13, z: -15 }, { x: -70, z: 38 }, { x: 34, z: -26 }] },
    litter_market: { name: '垃圾', icon: '🥤', pos: [{ x: 36, z: 6 }, { x: 46, z: -7 }, { x: 58, z: 18 }, { x: 69, z: -18 }, { x: 81, z: 6 }, { x: 95, z: -6 }] },
    river_trash: { name: '河岸垃圾', icon: '🛍️', pos: [{ x: -96, z: 77.5 }, { x: -72, z: 78 }, { x: -48, z: 77.5 }, { x: -20, z: 78 }, { x: 18, z: 77.5 }, { x: 42, z: 78 }, { x: 66, z: 77.5 }, { x: 92, z: 78 }] },
    cat: { name: '小貓麻糬', icon: '🐱', pos: [D.SPOTS.cat] },
    wallet: { name: '遺失的錢包', icon: '👛', pos: [D.SPOTS.wallet] },
  };

  // free-roam litter for small repeatable good deeds
  D.STREET_LITTER = [
    { x: -40, z: 2 }, { x: -86, z: -2 }, { x: 22, z: -49 }, { x: -20, z: -51 }, { x: 105, z: -50 }, { x: -110, z: 47 },
    { x: 6, z: 60 }, { x: 2, z: -100 }, { x: -60, z: -30 }, { x: 62, z: -80 }, { x: -60, z: 20 }, { x: 110, z: 2 },
    { x: 30, z: 49 }, { x: -2, z: 108 }, { x: -18, z: -2 }, { x: 62, z: 40 },
  ];

  // ---------------------------------------------------------------
  // NPCs
  // look: skin, hair, hairStyle, top, bottom, hat, scale, elder, wheelchair, child
  // ---------------------------------------------------------------
  D.NPCS = {
    lin: { name: '林里長', role: '晨曦鎮里長', x: 6, z: -20, face: Math.PI, look: { skin: '#e8bf9a', hair: '#3b2b25', hairStyle: 'bun', top: '#b0413e', bottom: '#2f3640', scale: 0.97 },
      greet: ['早安！晨曦鎮雖然不大，但每個人都是一家人。', '看到你到處幫忙，大家的笑容都變多了。'] },
    ade: { name: '阿德師傅', role: '水電師傅', x: 6, z: 7, face: -Math.PI / 2, look: { skin: '#c99a72', hair: '#1d1d1d', hairStyle: 'short', top: '#3a6ea5', bottom: '#3d3a33', hat: '#e0b32c' },
      greet: ['水是城鎮的生命，一滴都不能浪費。', '修東西就像照顧人，要有耐心。'] },
    kui: { name: '小葵', role: '國小二年級', x: -10, z: 14, face: 0.6, look: { skin: '#f0c9a8', hair: '#2a1d18', hairStyle: 'pigtails', top: '#f6a5c0', bottom: '#5a7bb5', child: true, scale: 0.62 },
      greet: ['麻糬是我最好的朋友！', '大哥哥大姊姊，你好！'] },
    wang: { name: '王警官', role: '晨曦派出所', x: -12, z: -23, face: Math.PI * 0.9, look: { skin: '#d8ab86', hair: '#222', hairStyle: 'short', top: '#2c3e66', bottom: '#1f2a44', hat: '#1f2a44' },
      greet: ['維護秩序靠警察，維護信任靠每一位鎮民。'] },
    meiling: { name: '美玲', role: '上班族・小葵的媽媽', x: 99, z: 20, face: Math.PI, look: { skin: '#efc5a2', hair: '#5a3825', hairStyle: 'long', top: '#7fb8a4', bottom: '#3e3e48' },
      greet: ['晨光咖啡的拿鐵是我每天的動力。'] },
    wu: { name: '吳伯', role: '吳記麵包店老闆', x: 44.5, z: 8, face: -Math.PI / 2, look: { skin: '#dcae88', hair: '#d8d8d8', hairStyle: 'bald', top: '#f2efe6', bottom: '#585048', hat: '#ffffff', elder: true },
      greet: ['剛出爐的麵包最香了，要不要聞一聞？', '每天都有賣不完的麵包，丟掉太可惜了。'] },
    xiuqin: { name: '秀琴姐', role: '愛心衣物站志工', x: 89, z: 27, face: Math.PI * 0.8, look: { skin: '#e2b591', hair: '#4a2f22', hairStyle: 'bun', top: '#c78bd6', bottom: '#454545' },
      greet: ['一件不穿的衣服，可能是別人整個冬天的溫暖。'] },
    aming: { name: '阿明', role: '水果攤老闆', x: 78.5, z: 8, face: -Math.PI / 2, look: { skin: '#b98660', hair: '#111', hairStyle: 'short', top: '#ef8a3c', bottom: '#2e4a3a' },
      greet: ['來喔！在地當季的水果，又甜又新鮮！'] },
    lili: { name: '莉莉', role: '環保志工', x: 64, z: 26, face: Math.PI, look: { skin: '#f2cdb0', hair: '#7a4a2a', hairStyle: 'ponytail', top: '#59b36b', bottom: '#38404a' },
      greet: ['垃圾放對地方，就會變成資源喔！'] },
    zhang: { name: '張館員', role: '圖書館館員', x: -36, z: -74, face: Math.PI, look: { skin: '#eac3a0', hair: '#30241e', hairStyle: 'long', top: '#8b5e3c', bottom: '#2f2f3a', glasses: true },
      greet: ['書是一扇窗，打開它，世界就變大了。'] },
    chen: { name: '陳老師', role: '晨曦國小老師', x: -78, z: -64, face: Math.PI, look: { skin: '#e5b994', hair: '#22201e', hairStyle: 'short', top: '#d9d4c6', bottom: '#3a4660', glasses: true },
      greet: ['教育不是把桶子裝滿，而是把火點燃。'] },
    jie: { name: '小傑', role: '五年級學生', x: -86, z: -71, face: Math.PI, look: { skin: '#e9c1a0', hair: '#1b1b1b', hairStyle: 'short', top: '#4d8fd6', bottom: '#3b3b3b', wheelchair: true, child: true, scale: 0.75 },
      greet: ['我最喜歡自然課了！', '總有一天，我也想環遊世界。'] },
    huang: { name: '黃工友', role: '學校總務工友', x: -64, z: -72, face: -Math.PI / 2, look: { skin: '#c89670', hair: '#888', hairStyle: 'short', top: '#6a7d4f', bottom: '#4a4a3c', hat: '#6a7d4f' },
      greet: ['學校的每一盞燈，都是我親手換的。'] },
    xu: { name: '許護理師', role: '學校護理師', x: -58, z: -66, face: -Math.PI * 0.6, look: { skin: '#f0c8a6', hair: '#3a2a20', hairStyle: 'bun', top: '#ffffff', bottom: '#8fbcd4' },
      greet: ['預防勝於治療，大家都要多喝水喔。'] },
    ahai: { name: '阿海', role: '清溪巡守隊', x: 10, z: 56, face: 0, look: { skin: '#b07e55', hair: '#1a1a1a', hairStyle: 'short', top: '#2b8a9e', bottom: '#2a3a46', hat: '#f2f2f2' },
      greet: ['我小時候，清溪的水清到可以看見魚。'] },
    su: { name: '蘇奶奶', role: '社區園藝社', x: -80, z: 56, face: Math.PI, look: { skin: '#e0b48e', hair: '#e6e6e6', hairStyle: 'bun', top: '#8fb36a', bottom: '#5c4f3e', elder: true, hat: '#d6b36a' },
      greet: ['種樹的人，往往不是乘涼的人，但沒關係。'] },
    yu: { name: '小羽', role: '街頭藝術家', x: -22, z: 62, face: Math.PI * 0.8, look: { skin: '#f3d2b5', hair: '#c94f7c', hairStyle: 'short', top: '#2e2e2e', bottom: '#5b6c8c' },
      greet: ['顏色會說話，牆壁也是。'] },
    liao: { name: '廖阿嬤', role: '河對岸的獨居長者', x: -26, z: 109, face: Math.PI, look: { skin: '#d9a982', hair: '#f0f0f0', hairStyle: 'bun', top: '#7d6aa8', bottom: '#3f3a4a', elder: true, scale: 0.92 },
      greet: ['少年仔，有閒來坐，阿嬤泡茶給你喝。'] },
  };

  // generic townsfolk lines
  D.TOWNSFOLK_LINES = {
    low: ['唉，最近鎮上好像少了點活力……', '噴水池壞了好久，都沒人管。', '路上垃圾好多，走路都要小心。', '大家好像都只顧著自己。'],
    mid: ['聽說有人在到處幫忙，鎮上氣氛變好了呢！', '今天的天空好像特別藍。', '我也想找點事來幫忙看看。', '最近跟鄰居打招呼的人變多了。'],
    high: ['晨曦鎮是全世界最棒的地方！', '謝謝你！你的善意傳到每個角落了。', '我今天也幫隔壁阿伯提菜了喔！', '原來一點點善意，就能讓整個城鎮發光。'],
  };

  // ---------------------------------------------------------------
  // Quests
  // step types: talk, collect, minigame, deliver, hold, escort, deduce, invite
  // ---------------------------------------------------------------
  const S = D.SPOTS;
  D.QUESTS = [
    // ===== 廣場 =====
    {
      id: 'fountain', district: 'square', sdg: [6], giver: 'ade', reward: 30,
      title: '讓噴水池再次歌唱', summary: '廣場噴水池的管線鏽蝕漏水，幫阿德師傅重新接好水管。',
      offer: ['唉，你看這噴水池……管線老舊又漏水，一天浪費好幾噸的水。', '我一個人實在忙不過來。你願意幫我把管線重新接起來嗎？只要把水管轉到正確方向，讓水從水源流到噴口就好。'],
      accept: '交給我吧！', decline: '我晚點再來。',
      steps: [{ type: 'minigame', game: 'pipe', at: S.fountainValve, text: '到噴水池的管線閥門，接通水管' }],
      done: ['聽！水聲回來了！沒有漏水，一滴都沒浪費。', '乾淨的水是每個人的權利，謝謝你守護了它。'],
      after: ['孩子們又開始在噴水池邊玩了，真好。'],
      change: { pos: S.fountainValve, text: '噴水池重新湧出清水，廣場草地恢復翠綠' },
    },
    {
      id: 'benches', district: 'square', sdg: [11], giver: 'lin', reward: 25,
      title: '長椅與路燈的約定', summary: '廣場的長椅壞了、路燈不亮，長輩們晚上都不敢出門。',
      offer: ['廣場的長椅壞了好一陣子，路燈也不亮。', '長輩們想坐下來聊聊天都沒地方，晚上更不敢出門。工具箱在鎮公所前，你能幫忙修一修嗎？'],
      accept: '沒問題，我來修！', decline: '等等再說。',
      steps: [{ type: 'minigame', game: 'timing', params: { hits: 5, label: '敲釘子' }, at: S.toolbox, text: '用鎮公所前的工具箱，修好長椅與路燈' }],
      done: ['哇，長椅好穩，路燈也亮了！', '一個安全、舒適的公共空間，就是讓城鎮更永續的第一步。'],
      after: ['晚上在廣場散步的人變多了呢。'],
      change: { pos: { x: 0, z: -10 }, text: '廣場長椅修復、路燈點亮，長輩們回來聊天了' },
    },
    {
      id: 'cat', district: 'square', sdg: [15], giver: 'kui', reward: 20,
      title: '麻糬去哪裡了？', summary: '小葵的貓咪麻糬走失了，聽說有人在市場館附近聽到貓叫聲。',
      offer: ['嗚嗚……我的貓咪麻糬不見了……', '牠是一隻橘色的小貓，脖子上有紅色鈴鐺。有人說在市場館後面聽到喵喵叫……你可以幫我找牠嗎？'],
      accept: '別哭，我幫你找！', decline: '我現在有點忙……',
      steps: [
        { type: 'collect', item: 'cat', count: 1, text: '到朝市市場館後方尋找麻糬（靠近時聽聽貓叫聲）' },
        { type: 'talk', npc: 'kui', text: '把麻糬帶回給廣場的小葵' },
      ],
      done: ['麻糬！！你回來了！', '謝謝你！我以後會好好照顧牠，還要幫流浪貓做一個家！'],
      after: ['我跟媽媽在廣場做了貓屋，流浪貓也可以來躲雨喔！'],
      change: { pos: { x: -10, z: 16 }, text: '廣場出現了社區貓屋，動物們有了避風港' },
    },
    {
      id: 'wallet', district: 'square', sdg: [16], giver: 'wang', reward: 25,
      title: '誠實的回聲', summary: '有人報案遺失錢包。找到它，並推理出真正的失主。',
      offer: ['你好，今天早上有人報案說錢包掉了，但是報案人留的電話打不通。', '民眾說好像掉在河濱公園附近的草叢。如果你找到了，帶回來給我，我們一起找出失主。'],
      accept: '我去找找看。', decline: '晚點再幫忙。',
      steps: [
        { type: 'collect', item: 'wallet', count: 1, text: '到河濱公園的草叢附近找遺失的錢包' },
        { type: 'deduce', npc: 'wang', text: '把錢包交給王警官，推理失主是誰',
          question: '錢包裡有：一張「晨曦國小家長會」收據、一張橘色小貓的照片、一張晨光咖啡集點卡。你覺得失主是誰？',
          options: [
            { text: '吳伯（麵包店老闆）', correct: false, reply: '吳伯的店就在市集，可是他不喝咖啡，也沒有養貓喔。再想想？' },
            { text: '美玲（小葵的媽媽）', correct: true, reply: '有道理！家長會收據、橘貓照片……小葵的貓咪麻糬就是橘色的，而美玲每天都在晨光咖啡。' },
            { text: '阿哲（大學生）', correct: false, reply: '阿哲還沒有小孩，應該不會有家長會收據。再想想？' },
          ] },
        { type: 'talk', npc: 'meiling', text: '把錢包送還給在晨光咖啡的美玲' },
      ],
      done: ['天啊，我的錢包！裡面的照片是小葵最寶貝的麻糬……', '謝謝你這麼誠實。這個鎮讓人好安心。'],
      after: ['派出所旁邊多了一個「失物招領站」，大家撿到東西都會送過去。'],
      change: { pos: { x: -14, z: -27 }, text: '鎮公所旁設立失物招領站，誠信成為晨曦鎮的驕傲' },
    },

    // ===== 市集 =====
    {
      id: 'bread', district: 'market', sdg: [2, 12], giver: 'wu', reward: 30,
      title: '剩食大救援', summary: '市集每天有賣不完的麵包與蔬果，把它們送到共享廚房。',
      offer: ['每天收攤時，總有賣不完的麵包跟蔬菜。以前都只能丟掉，好可惜。', '共享廚房說他們願意接收，煮給需要的人吃。你能幫我把三箱食物搬過去嗎？'],
      accept: '好，食物不該被浪費！', decline: '我等等再來。',
      steps: [{ type: 'deliver', pickups: [{ x: 40, z: 8 }, { x: 52, z: -8 }, { x: 86, z: 8 }], dropoff: S.kitchenDoor, cargo: '食物箱', text: '到市集攤位領取食物箱，送到共享廚房' }],
      done: ['三箱全部送到了！今晚又有好多人能吃上熱騰騰的飯菜。', '剩食不是垃圾，是還沒被好好珍惜的禮物。'],
      after: ['共享廚房外面的愛心冰箱，每天都被填得滿滿的。'],
      change: { pos: S.kitchenDoor, text: '共享廚房開設愛心冰箱與午餐桌，沒有人餓肚子' },
    },
    {
      id: 'clothes', district: 'market', sdg: [1], giver: 'xiuqin', reward: 25,
      title: '溫暖衣櫥', summary: '愛心衣物站收到好多捐贈衣物，幫忙分類給需要的家庭。',
      offer: ['冬天快到了，愛心衣物站收到好多捐贈，可是全部混在一起。', '可以幫我把衣服分類嗎？兒童的、大人的、冬天保暖的分開放，破掉的就放到修補區。'],
      accept: '我來幫忙分類！', decline: '下次吧。',
      steps: [{ type: 'minigame', game: 'sort', params: { set: 'clothes' }, at: S.clothes, text: '在愛心衣物站把捐贈衣物分類' }],
      done: ['分得好整齊！這樣需要的家庭一來就能找到合適的衣服。', '消除貧窮，有時候就是從一件剛好合身的外套開始。'],
      after: ['免費衣架上的衣服，每一件都有人好好穿著。'],
      change: { pos: S.clothes, text: '愛心衣物站設立免費衣架，弱勢家庭溫暖過冬' },
    },
    {
      id: 'vendor', district: 'market', sdg: [8], giver: 'aming', reward: 25,
      title: '攤販小幫手', summary: '水果攤生意太好忙不過來，幫阿明記住客人的訂單。',
      offer: ['哎呀，今天客人好多，我一個人顧不來！', '你記性好嗎？我念客人的訂單，你幫我照順序把水果拿給他們。做得好，我請你吃芒果！'],
      accept: '我記性很好！', decline: '我怕記不住……',
      steps: [{ type: 'minigame', game: 'memory', params: { rounds: 3 }, at: S.fruitStall, text: '在水果攤幫阿明照順序拿水果' }],
      done: ['太厲害了！今天的營業額創新高！', '有了你的幫忙，我決定多請一位鎮上的年輕人來幫忙，讓大家都有好工作。'],
      after: ['我的攤位擴大了，還請了兩個在地年輕人。'],
      change: { pos: S.fruitStall, text: '水果攤擴大營業、增加在地工作機會，市集掛上彩旗' },
    },
    {
      id: 'recycle', district: 'market', sdg: [12], giver: 'lili', reward: 30,
      title: '資源回收大作戰', summary: '市集到處是隨手丟的垃圾，撿起來並正確分類回收。',
      offer: ['你看，市集地上好多垃圾，飲料杯、紙盒、鐵罐……', '其實它們很多都能回收再利用！先幫我把市集的 6 件垃圾撿起來，再到回收站分類好嗎？'],
      accept: '一起讓市集變乾淨！', decline: '我晚點再來。',
      steps: [
        { type: 'collect', item: 'litter_market', count: 6, text: '撿起市集街道上的 6 件垃圾' },
        { type: 'minigame', game: 'sort', params: { set: 'recycle' }, at: S.recycle, text: '到回收分類站把垃圾正確分類' },
      ],
      done: ['分得完全正確！資源回收，讓垃圾變黃金。', '負責任的消費，從丟對每一個垃圾開始。'],
      after: ['現在大家買東西都自備購物袋了！'],
      change: { pos: S.recycle, text: '市集設立回收分類站，街道上的垃圾消失了' },
    },

    // ===== 學區 =====
    {
      id: 'books', district: 'school', sdg: [4], giver: 'zhang', reward: 25,
      title: '迷路的圖書', summary: '圖書館有 5 本書被借走後散落在鎮上，把它們找回來。',
      offer: ['糟糕，有 5 本繪本被借出去後就沒有還回來，聽說散落在鎮上各個角落。', '下週要辦兒童說故事時間，你可以幫我找回來嗎？地圖上會標出大概的位置。'],
      accept: '書本們，我來找你們了！', decline: '我晚點再找。',
      steps: [
        { type: 'collect', item: 'books', count: 5, text: '找回散落在鎮上各處的 5 本繪本' },
        { type: 'talk', npc: 'zhang', text: '把繪本還給圖書館的張館員' },
      ],
      done: ['五本都回來了！孩子們一定會很開心。', '每個孩子都應該有機會讀到好書，這就是優質教育。'],
      after: ['圖書館外的閱讀角，每天下午都坐滿了小朋友。'],
      change: { pos: { x: -38, z: -72 }, text: '圖書館外開設戶外閱讀角，孩子們沉浸在書香中' },
    },
    {
      id: 'tutor', district: 'school', sdg: [4, 5], giver: 'chen', reward: 30,
      title: '課後陪讀時光', summary: '陪孩子們一起認識永續發展目標，回答 SDGs 小問答。',
      offer: ['放學後，有些孩子的爸媽要工作到很晚，沒人陪他們寫功課。', '今天的主題是「聯合國永續發展目標 SDGs」，你可以當小老師，陪孩子們一起答題嗎？答對 3 題就算成功喔！'],
      accept: '我來當小老師！', decline: '我還沒準備好。',
      steps: [{ type: 'minigame', game: 'quiz', params: { count: 4, pass: 3 }, at: S.tutorDesk, text: '到操場邊的課輔桌，陪孩子完成 SDGs 問答' }],
      done: ['孩子們都學會了！不管是男生女生，大家都說長大要當改變世界的人。', '我們把學到的 17 個目標畫成牆，讓大家都記得。'],
      after: ['操場的 SDGs 牆是孩子們親手畫的喔。'],
      change: { pos: S.sdgWall, text: '操場出現孩子們親手彩繪的 SDGs 牆' },
    },
    {
      id: 'ramp', district: 'school', sdg: [10], giver: 'jie', reward: 35,
      title: '每個人都能走進來', summary: '坐輪椅的小傑進不了學校大門，幫他蓋一座無障礙坡道。',
      offer: ['學校正門有三個台階……每天都要等別人把我抬上去。', '黃工友說木工坊有木板，如果有人幫忙，可以做一座坡道。你可以幫我嗎？'],
      accept: '我們一起蓋坡道！', decline: '我晚點來幫你。',
      steps: [
        { type: 'deliver', pickups: [{ x: 37, z: -28.5 }, { x: 40, z: -28.5 }, { x: 43, z: -28.5 }], dropoff: S.schoolDoor, cargo: '木板', text: '從老街木工坊搬 3 塊木板到學校正門' },
        { type: 'minigame', game: 'timing', params: { hits: 4, label: '固定木板' }, at: S.rampSite, text: '在學校正門把坡道釘牢' },
      ],
      done: ['我……我自己進來了！不用等任何人！', '謝謝你。原來「平等」就是讓每個人都能用自己的方式前進。'],
      after: ['今天我自己去了圖書館、福利社，還有操場！'],
      change: { pos: S.rampSite, text: '學校正門建好無障礙坡道，小傑能自由進出' },
    },
    {
      id: 'solar', district: 'school', sdg: [7, 13], giver: 'huang', reward: 30,
      title: '屋頂上的太陽', summary: '協助架設學校屋頂的太陽能板，調整到最佳角度。',
      offer: ['學校申請到太陽能板了！但是角度要調對，發電效率才會高。', '我年紀大了，爬上去調整有點吃力，你可以幫我對準太陽嗎？'],
      accept: '我來對準太陽！', decline: '改天吧。',
      steps: [{ type: 'minigame', game: 'solar', at: S.solarSite, text: '到學校東側的太陽能架，把面板對準太陽' }],
      done: ['發電量滿格！以後學校的燈和路燈都用乾淨的太陽能。', '每少用一度火力發電，地球就多喘一口氣。'],
      after: ['晚上學區的路燈，都是白天太陽送來的禮物。'],
      change: { pos: { x: -82, z: -84 }, text: '學校屋頂裝上太陽能板，學區路燈改用潔淨能源' },
    },
    {
      id: 'firstaid', district: 'school', sdg: [3], giver: 'xu', reward: 25,
      title: '守護生命的急救箱', summary: '幫保健室補齊急救箱，並設置社區 AED。',
      offer: ['上週有小朋友跌倒，結果急救箱裡的東西都過期了。', '可以幫我挑出急救箱真正需要的物品嗎？還有，我們要在學校和廣場設置 AED（自動體外心臟去顫器）。'],
      accept: '我來幫忙！', decline: '等一下再說。',
      steps: [{ type: 'minigame', game: 'pick', params: { set: 'firstaid' }, at: S.aidStation, text: '到保健室急救櫃，挑出正確的急救用品' }],
      done: ['完全正確！這樣遇到緊急狀況，我們就能及時幫忙。', '健康與福祉，是每個人都該擁有的基本權利。'],
      after: ['廣場和學校都有 AED 了，全鎮也開了急救課程。'],
      change: { pos: S.aidStation, text: '學校與廣場設置 AED 急救站，守護每一條生命' },
    },

    // ===== 河濱 =====
    {
      id: 'river', district: 'river', sdg: [14, 6], giver: 'ahai', reward: 35,
      title: '清溪淨灘行動', summary: '清溪岸邊卡了好多塑膠垃圾，把它們撿乾淨。',
      offer: ['你看清溪……塑膠袋、寶特瓶卡在岸邊，魚和鴨子都不見了。', '這些垃圾最後都會流進大海。幫我把河岸邊的 8 件垃圾撿起來，好嗎？'],
      accept: '還給清溪清澈的模樣！', decline: '我晚點再來。',
      steps: [{ type: 'collect', item: 'river_trash', count: 8, text: '撿起清溪岸邊的 8 件垃圾' }],
      done: ['你看！水變清了，鴨子也回來了！', '河川乾淨，海洋才會乾淨。謝謝你守護了清溪。'],
      after: ['今天我看到魚在跳耶！好多年沒看到了。'],
      change: { pos: S.duckPond, text: '清溪恢復清澈，魚群與野鴨回來了' },
    },
    {
      id: 'trees', district: 'river', sdg: [13, 15], giver: 'su', reward: 35,
      title: '為晨曦種一片綠', summary: '在河濱公園的 5 個植穴種下樹苗，為城鎮留住綠意。',
      offer: ['河濱公園的土都裸露了，一下大雨就被沖走。', '園藝社準備了 5 棵原生樹苗，幫我把它們種下去好嗎？按住互動鍵就能挖土、種樹、澆水。'],
      accept: '我們一起種樹吧！', decline: '我晚點再來。',
      steps: [{ type: 'hold', spots: D.PLANT_PLOTS, duration: 2.2, verb: '種下樹苗', text: '在河濱公園的 5 個植穴種下樹苗（按住 E）' }],
      done: ['種好了！再過幾年，這裡就會是一片樹林。', '樹木吸收二氧化碳、留住水土，是對抗氣候變遷最溫柔的力量。'],
      after: ['小樹苗長得好快，鳥兒都來築巢了。'],
      change: { pos: { x: -82, z: 66 }, text: '河濱公園種下原生樹林，鳥兒回來築巢' },
    },
    {
      id: 'mural', district: 'river', sdg: [11], giver: 'yu', reward: 30,
      title: '塗鴉牆的新生', summary: '河濱的牆被亂塗鴉，和小羽一起把它變成社區壁畫。',
      offer: ['這面牆被亂噴漆好久了，大家經過都繞路走。', '我設計了一幅「晨曦鎮的一天」壁畫，你可以幫我把灰色的牆面塗滿嗎？'],
      accept: '一起畫出晨曦鎮！', decline: '我手不太巧……',
      steps: [{ type: 'minigame', game: 'paint', at: S.muralWall, text: '到河濱塗鴉牆，把牆面彩繪完成' }],
      done: ['好美！這面牆終於有了自己的故事。', '當社區願意一起美化公共空間，城市就會變得更有溫度。'],
      after: ['好多人來這面牆前面拍照呢！'],
      change: { pos: S.muralWall, text: '河濱塗鴉牆化身彩色社區壁畫' },
    },
    {
      id: 'escort', district: 'river', sdg: [3, 10], giver: 'liao', reward: 35,
      title: '陪阿嬤去看病', summary: '獨居的廖阿嬤要過橋去診所回診，陪她慢慢走過去。',
      offer: ['唉，阿嬤今天要去診所拿藥，可是過橋的路好遠，車子又多……', '少年仔，你可以陪阿嬤走一段嗎？阿嬤走路比較慢，你要等等我喔。'],
      accept: '阿嬤，我陪您去！', decline: '阿嬤，我晚點再來。',
      steps: [{ type: 'escort', npc: 'liao', dest: S.clinicDoor, text: '陪廖阿嬤過橋走到晨曦診所（別走太快）' }],
      done: ['到了到了，謝謝你這麼有耐心陪阿嬤。', '下次你來，阿嬤請你吃自己種的番薯！'],
      after: ['橋上加了扶手，路口也畫了斑馬線，阿嬤自己過橋也放心了。'],
      change: { pos: { x: 0, z: 74 }, text: '橋上加裝扶手、路口畫上斑馬線，長者出門更安全' },
    },

    // ===== 終章 =====
    {
      id: 'festival', district: 'square', sdg: [17], giver: 'lin', reward: 80, finale: true, requireHappiness: 70,
      title: '晨曦節：善意的迴響', summary: '城鎮幸福度達到 70% 後，邀請各街區代表一起舉辦晨曦節。',
      offer: ['孩子，你發現了嗎？你的每一個善行，都像石頭丟進湖裡，一圈一圈擴散出去。', '我想辦一場「晨曦節」，感謝所有一起努力的人。你能幫我邀請各街區的代表嗎？'],
      accept: '我去邀請大家！', decline: '我再準備一下。',
      steps: [
        { type: 'invite', npcs: ['wu', 'chen', 'ahai', 'ade'], text: '邀請吳伯、陳老師、阿海、阿德師傅參加晨曦節' },
        { type: 'talk', npc: 'lin', text: '回到廣場告訴林里長' },
      ],
      inviteLines: {
        wu: '晨曦節？我要烤一百個愛心麵包給大家！',
        chen: '我會帶孩子們來表演，他們練了好久的 SDGs 之歌！',
        ahai: '我會帶巡守隊的大家來，順便講清溪的故事。',
        ade: '燈光音響交給我，保證一滴電都不浪費！',
      },
      done: ['大家都來了……你看，這就是善意的迴響。', '一個人的力量或許很小，但當善意被傳遞，它會回到每個人身上。晨曦鎮，謝謝你。'],
      after: ['晨曦節讓大家更靠近了。明年也要一起辦喔！'],
      change: { pos: { x: 0, z: 0 }, text: '晨曦節盛大舉行，燈籠點亮了整座城鎮' },
    },
  ];
  D.QUEST_BY_ID = {};
  D.QUESTS.forEach((q) => (D.QUEST_BY_ID[q.id] = q));

  // ---------------------------------------------------------------
  // Mini-game content
  // ---------------------------------------------------------------
  D.SORT_SETS = {
    clothes: {
      title: '溫暖衣櫥：衣物分類', desc: '把每件衣物拖曳（或點選後點分類籃）到正確的分類籃。',
      bins: [{ id: 'kid', name: '👧 兒童衣物' }, { id: 'adult', name: '🧑 成人衣物' }, { id: 'winter', name: '🧣 冬季保暖' }, { id: 'mend', name: '🪡 需要修補' }],
      items: [
        { t: '👕 小熊童裝 T 恤', b: 'kid' }, { t: '👗 兒童洋裝 (110cm)', b: 'kid' }, { t: '🩳 幼兒短褲', b: 'kid' },
        { t: '👔 成人襯衫 (L)', b: 'adult' }, { t: '👖 成人牛仔褲', b: 'adult' }, { t: '👚 女用上衣 (M)', b: 'adult' },
        { t: '🧥 羽絨外套', b: 'winter' }, { t: '🧤 毛線手套', b: 'winter' }, { t: '🧣 羊毛圍巾', b: 'winter' },
        { t: '🧦 破洞的襪子', b: 'mend' }, { t: '👕 掉扣子的制服', b: 'mend' },
      ],
    },
    recycle: {
      title: '資源回收：正確分類', desc: '把撿來的垃圾放進正確的回收桶。分對了，垃圾就變成資源！',
      bins: [{ id: 'paper', name: '📦 紙類' }, { id: 'plastic', name: '🧴 塑膠類' }, { id: 'metal', name: '🥫 金屬類' }, { id: 'food', name: '🍌 廚餘' }],
      items: [
        { t: '📦 紙箱', b: 'paper' }, { t: '📰 舊報紙', b: 'paper' }, { t: '🥛 鋁箔包（已壓扁）', b: 'paper' },
        { t: '🧴 洗髮精空瓶', b: 'plastic' }, { t: '🥤 寶特瓶', b: 'plastic' }, { t: '🍱 塑膠便當盒（已洗淨）', b: 'plastic' },
        { t: '🥫 鐵罐', b: 'metal' }, { t: '🍺 鋁罐', b: 'metal' },
        { t: '🍌 香蕉皮', b: 'food' }, { t: '🥬 菜葉', b: 'food' }, { t: '🍎 果核', b: 'food' },
      ],
    },
  };

  D.PICK_SETS = {
    firstaid: {
      title: '急救箱補給', desc: '從下列物品中，選出 6 樣急救箱真正需要的東西。選錯會被退回喔！',
      need: 6,
      items: [
        { e: '🩹', t: 'OK 繃', ok: true }, { e: '🧻', t: '無菌紗布', ok: true }, { e: '🧴', t: '生理食鹽水', ok: true },
        { e: '🧤', t: '拋棄式手套', ok: true }, { e: '✂️', t: '剪刀', ok: true }, { e: '🌡️', t: '體溫計', ok: true },
        { e: '🍬', t: '糖果', ok: false }, { e: '💊', t: '過期藥品', ok: false }, { e: '🧸', t: '玩具熊', ok: false },
        { e: '📱', t: '舊手機', ok: false }, { e: '🔋', t: '廢電池', ok: false }, { e: '🖍️', t: '蠟筆', ok: false },
      ],
    },
  };

  D.MEMORY_FRUITS = [
    { e: '🍎', t: '蘋果' }, { e: '🍌', t: '香蕉' }, { e: '🍇', t: '葡萄' }, { e: '🥭', t: '芒果' },
    { e: '🍍', t: '鳳梨' }, { e: '🍉', t: '西瓜' }, { e: '🍊', t: '橘子' }, { e: '🍓', t: '草莓' },
  ];

  D.QUIZ = [
    { q: 'SDGs（永續發展目標）是由哪個組織在 2015 年通過的？', o: ['聯合國', '世界銀行', '奧林匹克委員會', '世界衛生組織'], a: 0, e: '2015 年聯合國大會通過《2030 永續發展議程》，提出 17 項 SDGs。' },
    { q: 'SDGs 一共有幾項目標？', o: ['10 項', '12 項', '17 項', '20 項'], a: 2, e: '總共 17 項目標，涵蓋社會、經濟與環境。' },
    { q: 'SDGs 的核心精神是哪一句話？', o: ['先發展再說', '不遺落任何一個人', '越快越好', '自己顧好自己'], a: 1, e: '「Leave no one behind」——不遺落任何一個人。' },
    { q: '把賣不完的麵包送到共享廚房，最符合哪一項目標？', o: ['SDG 2 終結飢餓', 'SDG 9 產業創新', 'SDG 14 海洋生態', 'SDG 16 和平正義'], a: 0, e: '減少剩食、讓需要的人有飯吃，就是終結飢餓。' },
    { q: '下列哪一個行為，最能幫助「保育海洋生態」（SDG 14）？', o: ['多用一次性吸管', '減少使用塑膠並做好回收', '把垃圾丟進河裡', '多買包裝精美的商品'], a: 1, e: '河川的塑膠垃圾最後會流入海洋，減塑是最直接的行動。' },
    { q: '在學校門口設置無障礙坡道，最能呼應哪一項目標？', o: ['SDG 7 潔淨能源', 'SDG 10 減少不平等', 'SDG 12 責任消費', 'SDG 15 陸域生態'], a: 1, e: '讓每個人都能平等使用公共空間，就是減少不平等。' },
    { q: '使用太陽能發電，屬於哪一項目標？', o: ['SDG 3 健康與福祉', 'SDG 7 可負擔的潔淨能源', 'SDG 8 尊嚴就業', 'SDG 11 永續城鄉'], a: 1, e: '太陽能是潔淨又可再生的能源。' },
    { q: 'SDGs 希望在哪一年之前達成？', o: ['2025 年', '2030 年', '2050 年', '2100 年'], a: 1, e: '因此 SDGs 也被稱為「2030 議程」。' },
    { q: '「男生女生都可以學程式、當科學家」最符合哪一項目標？', o: ['SDG 5 性別平等', 'SDG 6 淨水', 'SDG 13 氣候行動', 'SDG 2 終結飢餓'], a: 0, e: '性別平等，讓每個人都能自由追求夢想。' },
  ];

  D.RANKS = [
    { min: 0, name: '善意新芽' },
    { min: 60, name: '熱心鄰居' },
    { min: 180, name: '社區守護者' },
    { min: 340, name: '晨曦之光' },
    { min: 500, name: '善意迴響者' },
  ];

  D.HELP_TEXT = [
    ['<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> / 方向鍵', '移動'],
    ['<kbd>Shift</kbd>', '奔跑'],
    ['<kbd>Space</kbd>', '跳躍 / 對話下一句'],
    ['滑鼠拖曳', '旋轉鏡頭'],
    ['滑鼠滾輪', '拉近 / 拉遠鏡頭'],
    ['<kbd>E</kbd>', '互動、交談、撿拾（按住可種樹）'],
    ['<kbd>J</kbd>', '任務日誌'],
    ['<kbd>M</kbd>', '城鎮地圖'],
    ['<kbd>T</kbd>', '城鎮狀態（幸福度與 SDGs）'],
    ['<kbd>F5</kbd>', '快速存檔'],
    ['<kbd>Tab</kbd>', '切換追蹤中的任務'],
    ['<kbd>Esc</kbd>', '選單 / 關閉視窗'],
  ];
})();
