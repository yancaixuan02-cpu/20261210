// 全班共用多人連線伺服器網址
const SERVER_URL = 'https://cfchen58.synology.me:3443';

// 宣告全域陣列，用來儲存所有在土地與橋樑上走動的路人
let movers = [];
// 宣告全域陣列，用來儲存所有在動物土地上會移動的木柵動物園動物
let animals = [];
// 宣告全域陣列，用來儲存舞台上表演者的關節參考以播放表演動作
let performers = [];
// 宣告全域陣列，用來儲存舞台下方觀眾的關節參考以播放觀賞擺動動作
let audience = [];
// 宣告全域陣列，用來儲存天空中飛翔鳥群的資料
let skyBirds = [];
// 宣告全域陣列，用來儲存所有樹木的碰撞座標與半徑，防止玩家穿過樹木
let treeColliders = [];
// 宣告全域陣列，用來儲存所有可走動的土地與橋樑網格供點擊射線偵測
let walkableMeshes = [];
// 宣告全域陣列，用來儲存地圖上 5 個數學考題點的狀態與 3D 圈圈物件
let quizStations = [];
// 宣告全域變數，儲存玩家角色物件與移動目標狀態
let playerState = null;
// 宣告全域變數，記錄目前正在作答的考題站索引
let activeQuizIndex = null;
// 宣告全域變數，儲存目前本地玩家自訂設定
let localPlayerConfig = null;
// 宣告全域物件，儲存其他線上玩家 { [id]: { mesh, userData, targetPos, isMoving, walkCycle, config } }
let remotePlayers = {};
// 宣告變數，控制發送移動同步封包的節流計時器
let lastMoveSyncTime = 0;
// 宣告旗標，確保 MP 事件監聽只綁定一次
let mpListenersBound = false;

// 定義 11 塊土地中心與尺寸的共用資料陣列
const LAND_SPECS = [
  { cx: -28, cz: -28, w: 18, d: 18 }, // 1: 左後
  { cx: 0, cz: -28, w: 18, d: 18 },   // 2: 中後
  { cx: 28, cz: -28, w: 18, d: 18 },  // 3: 右後
  { cx: -32, cz: 0, w: 18, d: 18 },   // 4: 左中
  { cx: -4, cz: 0, w: 18, d: 18 },    // 5: 正中央水池區
  { cx: 24, cz: 0, w: 18, d: 18 },    // 6: 右中
  { cx: -28, cz: 28, w: 18, d: 18 },  // 7: 左前
  { cx: 0, cz: 28, w: 18, d: 18 },    // 8: 中前
  { cx: 28, cz: 28, w: 18, d: 18 },   // 9: 右前
  { cx: 0, cz: 53, w: 20, d: 16 },    // 10: 兒童動物區
  { cx: 0, cz: 79, w: 24, d: 20 }     // 11: 表演舞台土地
];

// 定義所有連接橋樑端點與寬度 (寬度放大為原本 2 倍：6.8 與 7.2)
const BRIDGE_SPECS = [
  { x1: -19, z1: -28, x2: -9, z2: -28, width: 6.8 },
  { x1: 9, z1: -28, x2: 19, z2: -28, width: 6.8 },
  { x1: -29, z1: -19, x2: -31, z2: -9, width: 6.8 },
  { x1: -1, z1: -19, x2: -3, z2: -9, width: 6.8 },
  { x1: 27, z1: -19, x2: 25, z2: -9, width: 6.8 },
  { x1: -23, z1: 0, x2: -13, z2: 0, width: 6.8 },
  { x1: 5, z1: 0, x2: 15, z2: 0, width: 6.8 },
  { x1: -31, z1: 9, x2: -29, z2: 19, width: 6.8 },
  { x1: -3, z1: 9, x2: -1, z2: 19, width: 6.8 },
  { x1: 25, z1: 9, x2: 27, z2: 19, width: 6.8 },
  { x1: -19, z1: 28, x2: -9, z2: 28, width: 6.8 },
  { x1: 9, z1: 28, x2: 19, z2: 28, width: 6.8 },
  { x1: 0, z1: 37, x2: 0, z2: 45, width: 6.8 },
  { x1: 0, z1: 61, x2: 0, z2: 69, width: 7.2 }
];

// 定義地圖上 5 個數學選擇題考題點與題目資料 (每題皆有 4 個選項)
const QUIZ_SPECS = [
  {
    id: 0,
    x: -28,
    z: -28,
    question: '15 + 27 = ?',
    options: ['32', '42', '44', '52'],
    answerIndex: 1
  },
  {
    id: 1,
    x: 28,
    z: -28,
    question: '9 × 8 = ?',
    options: ['64', '72', '81', '68'],
    answerIndex: 1
  },
  {
    id: 2,
    x: -28,
    z: 28,
    question: '64 ÷ 8 + 5 = ?',
    options: ['11', '12', '13', '14'],
    answerIndex: 2
  },
  {
    id: 3,
    x: 28,
    z: 28,
    question: '100 - 37 = ?',
    options: ['53', '63', '67', '73'],
    answerIndex: 1
  },
  {
    id: 4,
    x: 0,
    z: 53,
    question: '25 × 4 - 16 = ?',
    options: ['74', '84', '94', '96'],
    answerIndex: 1
  }
];

// 建立場景中所有靜態與動態 3D 物件的主函式
function buildScene(scene) {
  // 重置碰撞、可走動網格、考題站與遠端玩家陣列
  treeColliders = [];
  walkableMeshes = [];
  quizStations = [];
  activeQuizIndex = null;
  remotePlayers = {};

  // 呼叫建立淡藍色水面的函式
  createWater(scene);
  // 呼叫建立 11 塊方形土地與寬度加倍橋樑的函式
  createPlatformsAndBridges(scene);
  // 呼叫在各塊土地上放置樹木、長椅、路燈、水池、草地泥巴、動物、舞台與 10 位台下觀眾的函式
  createProps(scene);
  // 呼叫建立地圖上 5 個數學考題點 (初始為空心綠色圈圈)
  createQuizStations(scene);
  // 呼叫建立每塊土地 5 人與橋樑上隨時走動行人的函式
  createMovers(scene);
  // 呼叫建立天空中展翅飛行鳥群的函式
  createSkyBirds(scene);
  // 重設左上角考題打勾進度顯示
  updateQuizHud();
}

// 連線至共用多人伺服器並註冊 MP 事件
function connectMultiplayer(config) {
  if (typeof MP === 'undefined') return;

  const pos = playerState && playerState.mesh
    ? playerState.mesh.position
    : { x: 0, y: 1.2, z: 28 };

  if (!mpListenersBound) {
    mpListenersBound = true;

    MP.on('players', (playersData) => {
      syncRemotePlayers(playersData);
    });

    MP.onMessage((msg) => {
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'quiz_solved' && typeof msg.stationIdx === 'number') {
        markQuizStationSolid(msg.stationIdx);
        updateQuizHud();
      } else if (msg.type === 'chat' && msg.text) {
        console.log(`[${msg.nickname || '玩家'}]: ${msg.text}`);
      }
    });
  }

  MP.connect(SERVER_URL, {
    nickname: config.nickname,
    gender: config.gender,
    shirtColor: config.shirtColor,
    hairColor: config.hairColor,
    hasBackpack: config.hasBackpack,
    hasPet: config.hasPet,
    x: pos.x,
    y: pos.y,
    z: pos.z
  });

  if (typeof MP.chat === 'function') {
    MP.chat(`${config.nickname} 加入動物園區探險！`);
  }
}

// 取得本地玩家在 MP 中的 ID（若 mp.js 有提供）
function getLocalPlayerId() {
  if (typeof MP === 'undefined') return null;
  if (MP.id) return MP.id;
  if (MP.playerId) return MP.playerId;
  if (MP.socket && MP.socket.id) return MP.socket.id;
  return null;
}

// 同步線上其他玩家角色網格與位置
function syncRemotePlayers(playersData) {
  if (!scene || !playersData) return;

  const myId = getLocalPlayerId();
  const list = Array.isArray(playersData)
    ? playersData
    : Object.entries(playersData).map(([id, val]) => ({ id, ...(val || {}) }));

  const activeIds = new Set();

  list.forEach((p) => {
    if (!p || !p.id) return;
    if (myId && p.id === myId) return;
    if (localPlayerConfig && p.nickname === localPlayerConfig.nickname && p.isSelf) return;

    activeIds.add(p.id);
    const px = typeof p.x === 'number' ? p.x : 0;
    const py = typeof p.y === 'number' ? p.y : 1.2;
    const pz = typeof p.z === 'number' ? p.z : 28;

    let rp = remotePlayers[p.id];
    if (!rp) {
      const mesh = createPersonMesh({
        nickname: p.nickname || '探險家',
        gender: p.gender || 'male',
        shirtColor: typeof p.shirtColor === 'number' ? p.shirtColor : 0x3498DB,
        hairColor: typeof p.hairColor === 'number' ? p.hairColor : 0x3E2723,
        hasHat: (p.gender || 'male') === 'male',
        hasBackpack: Boolean(p.hasBackpack),
        hasPet: Boolean(p.hasPet),
        petColor: 0x10B981
      });
      mesh.position.set(px, py, pz);
      scene.add(mesh);

      rp = {
        mesh,
        userData: mesh.userData,
        targetPos: new THREE.Vector3(px, py, pz),
        isMoving: false,
        walkCycle: 0
      };
      remotePlayers[p.id] = rp;
    } else {
      const dist = Math.hypot(px - rp.targetPos.x, pz - rp.targetPos.z);
      rp.targetPos.set(px, py, pz);
      if (dist > 0.05) {
        rp.isMoving = true;
      }
    }
  });

  // 移除已離線的玩家模型
  Object.keys(remotePlayers).forEach((id) => {
    if (!activeIds.has(id)) {
      scene.remove(remotePlayers[id].mesh);
      delete remotePlayers[id];
    }
  });
}

// 通知伺服器玩家目前位置
function syncPlayerMoveToServer(force = false) {
  if (!playerState || typeof MP === 'undefined' || typeof MP.move !== 'function') return;
  const now = performance.now();
  if (!force && now - lastMoveSyncTime < 80) return;
  lastMoveSyncTime = now;

  const pos = playerState.mesh.position;
  MP.move({
    x: pos.x,
    y: pos.y,
    z: pos.z,
    rotY: playerState.mesh.rotation.y
  });
}

// 每幀更新遠端玩家插值移動與走路動畫
function updateRemotePlayers(dt) {
  Object.keys(remotePlayers).forEach((id) => {
    const rp = remotePlayers[id];
    if (!rp || !rp.mesh) return;
    const d = rp.userData;
    const cur = rp.mesh.position;
    const dx = rp.targetPos.x - cur.x;
    const dz = rp.targetPos.z - cur.z;
    const dist = Math.hypot(dx, dz);

    if (dist > 0.04) {
      const step = Math.min(dist, 12.0 * dt);
      cur.x += (dx / dist) * step;
      cur.z += (dz / dist) * step;
      rp.mesh.lookAt(rp.targetPos.x, cur.y, rp.targetPos.z);
      rp.walkCycle += dt * 10;

      const swing = Math.sin(rp.walkCycle) * 0.55;
      if (d && d.leftLegPivot) {
        d.leftLegPivot.rotation.x = swing;
        d.rightLegPivot.rotation.x = -swing;
        d.leftArmPivot.rotation.x = -swing;
        d.rightArmPivot.rotation.x = swing;
        if (d.petMesh) {
          d.petMesh.position.y = Math.abs(Math.sin(rp.walkCycle * 1.4)) * 0.08;
        }
      }
    } else if (d && d.leftLegPivot) {
      d.leftLegPivot.rotation.x *= 0.8;
      d.rightLegPivot.rotation.x *= 0.8;
      d.leftArmPivot.rotation.x *= 0.8;
      d.rightArmPivot.rotation.x *= 0.8;
      if (d.petMesh) {
        d.petMesh.position.y *= 0.8;
      }
    }
  });
}

// 在地圖上建立 5 個考題點 (原本為空心綠色圈圈，答對後轉為實心綠色圈圈)
function createQuizStations(scene) {
  const greenMat = new THREE.MeshStandardMaterial({
    color: 0x22C55E,
    emissive: 0x16A34A,
    emissiveIntensity: 0.35,
    roughness: 0.4,
    side: THREE.DoubleSide
  });

  QUIZ_SPECS.forEach((spec, idx) => {
    const stationGroup = new THREE.Group();
    stationGroup.position.set(spec.x, 1.24, spec.z);

    // 初始為空心綠色圈圈 (內徑 1.15，外徑 1.65)
    const hollowGeo = new THREE.RingGeometry(1.15, 1.65, 32);
    const hollowCircle = new THREE.Mesh(hollowGeo, greenMat);
    hollowCircle.rotation.x = -Math.PI / 2;
    hollowCircle.receiveShadow = true;
    stationGroup.add(hollowCircle);

    // 答對時顯示的實心綠色圈圈 (半徑 1.65，初始隱藏)
    const solidGeo = new THREE.CircleGeometry(1.65, 32);
    const solidCircle = new THREE.Mesh(solidGeo, greenMat);
    solidCircle.rotation.x = -Math.PI / 2;
    solidCircle.position.y = 0.01;
    solidCircle.receiveShadow = true;
    solidCircle.visible = false;
    stationGroup.add(solidCircle);

    scene.add(stationGroup);

    quizStations.push({
      id: idx,
      x: spec.x,
      z: spec.z,
      question: spec.question,
      options: spec.options,
      answerIndex: spec.answerIndex,
      solved: false,
      triggered: false,
      hollowCircle,
      solidCircle
    });
  });
}

// 將指定考題站於原地切換為實心綠色圈圈
function markQuizStationSolid(stationIdx) {
  const st = quizStations[stationIdx];
  if (!st) return;
  st.solved = true;
  st.hollowCircle.visible = false;
  st.solidCircle.visible = true;
}

// 更新左上角打勾進度與全部答對完成訊息
function updateQuizHud() {
  const barEl = document.getElementById('progress-bar');
  const completeEl = document.getElementById('complete-banner');
  if (!barEl) return;

  const icons = quizStations.map(st => (st.solved ? '✓' : '○'));
  const solvedCount = quizStations.filter(st => st.solved).length;
  barEl.textContent = `考題進度：${icons.join(' ')}（${solvedCount} / ${quizStations.length}）`;

  if (completeEl) {
    completeEl.style.display = (quizStations.length > 0 && solvedCount === quizStations.length)
      ? 'block'
      : 'none';
  }
}

// 開啟指定考題站的數學選擇題視窗
function openQuizModal(stationIdx) {
  const st = quizStations[stationIdx];
  if (!st || st.solved) return;
  activeQuizIndex = stationIdx;

  const modal = document.getElementById('quiz-modal');
  const titleEl = document.getElementById('quiz-title');
  const qEl = document.getElementById('quiz-question');
  const fbEl = document.getElementById('quiz-feedback');
  const optBtns = document.querySelectorAll('.quiz-opt-btn');

  if (titleEl) titleEl.textContent = `數學考題 #${stationIdx + 1}`;
  if (qEl) qEl.textContent = st.question;
  if (fbEl) fbEl.textContent = '';

  const labels = ['A', 'B', 'C', 'D'];
  optBtns.forEach((btn, i) => {
    btn.textContent = `${labels[i]}. ${st.options[i]}`;
  });

  if (modal) modal.style.display = 'flex';
}

// 處理玩家選擇的數學選項：答對畫實心綠圈並打勾、同步 MP 進度；答錯在考題區顯示打叉符號
function submitQuizAnswer(optionIdx) {
  if (activeQuizIndex === null) return;
  const st = quizStations[activeQuizIndex];
  const fbEl = document.getElementById('quiz-feedback');
  const modal = document.getElementById('quiz-modal');

  if (optionIdx === st.answerIndex) {
    const solvedIdx = activeQuizIndex;
    markQuizStationSolid(solvedIdx);
    updateQuizHud();

    if (typeof MP !== 'undefined') {
      const solvedCount = quizStations.filter(item => item.solved).length;
      if (typeof MP.progress === 'function') {
        MP.progress({
          stationIdx: solvedIdx,
          solvedCount,
          totalCount: quizStations.length
        });
      }
      if (typeof MP.send === 'function') {
        MP.send({
          type: 'quiz_solved',
          stationIdx: solvedIdx,
          nickname: localPlayerConfig ? localPlayerConfig.nickname : '探險家'
        });
      }
    }

    if (fbEl) {
      fbEl.style.color = '#16A34A';
      fbEl.textContent = '✓ 答對了！已畫上實心綠色圈圈';
    }
    setTimeout(() => {
      if (modal) modal.style.display = 'none';
      activeQuizIndex = null;
    }, 550);
  } else {
    if (fbEl) {
      fbEl.style.color = '#DC2626';
      fbEl.textContent = '✗ 答錯了！請再試一次';
    }
  }
}

// 動態產生黃黑斜條紋畫布貼圖的函式
function createHazardTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#FFD700';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#1A1A1A';
  for (let i = -128; i < 256; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 16, 0);
    ctx.lineTo(i - 48, 128);
    ctx.lineTo(i - 64, 128);
    ctx.closePath();
    ctx.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(12, 1);
  return texture;
}

// 建立淡藍色水面的函式
function createWater(scene) {
  const waterGeo = new THREE.PlaneGeometry(660, 660);
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x89CFF0,
    roughness: 0.3,
    metalness: 0.1
  });
  const water = new THREE.Mesh(waterGeo, waterMat);
  water.rotation.x = -Math.PI / 2;
  water.position.y = 0;
  water.receiveShadow = true;
  scene.add(water);
}

// 建立單一帶黃黑斜條紋側面的方形平台函式
function createSinglePlatform(scene, x, z, width, depth, hazardTex) {
  const height = 1.2;
  const geo = new THREE.BoxGeometry(width, height, depth);
  const topMat = new THREE.MeshStandardMaterial({ color: 0xE2E8F0, roughness: 0.8 });
  const sideMat = new THREE.MeshStandardMaterial({ map: hazardTex, roughness: 0.6 });
  const materials = [sideMat, sideMat, topMat, topMat, sideMat, sideMat];
  const platform = new THREE.Mesh(geo, materials);
  platform.position.set(x, height / 2, z);
  platform.castShadow = true;
  platform.receiveShadow = true;
  walkableMeshes.push(platform);
  scene.add(platform);
}

// 建立連接兩座平台的橋樑與黃色欄杆函式
function createBridge(scene, x1, z1, x2, z2, width) {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const length = Math.hypot(dx, dz);
  const angle = Math.atan2(dx, dz);
  const bridgeGroup = new THREE.Group();
  bridgeGroup.position.set((x1 + x2) / 2, 1.15, (z1 + z2) / 2);
  bridgeGroup.rotation.y = angle;

  const deckGeo = new THREE.BoxGeometry(width, 0.2, length);
  const deckMat = new THREE.MeshStandardMaterial({ color: 0xD2B48C, roughness: 0.7 });
  const deck = new THREE.Mesh(deckGeo, deckMat);
  deck.castShadow = true;
  deck.receiveShadow = true;
  bridgeGroup.add(deck);
  walkableMeshes.push(deck);

  const railMat = new THREE.MeshStandardMaterial({ color: 0xFFCC00, roughness: 0.4 });
  const topRailGeo = new THREE.BoxGeometry(0.12, 0.12, length);
  const postGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.9, 8);

  [-1, 1].forEach(side => {
    const offsetX = side * (width / 2 - 0.1);
    const topRail = new THREE.Mesh(topRailGeo, railMat);
    topRail.position.set(offsetX, 0.9, 0);
    topRail.castShadow = true;
    bridgeGroup.add(topRail);

    const postCount = Math.max(1, Math.floor(length / 1.5));
    for (let i = 0; i <= postCount; i++) {
      const posZ = -length / 2 + (i / postCount) * length;
      const post = new THREE.Mesh(postGeo, railMat);
      post.position.set(offsetX, 0.45, posZ);
      post.castShadow = true;
      bridgeGroup.add(post);
    }
  });

  scene.add(bridgeGroup);
}

// 建立 11 塊方形土地與其間連接橋樑的統籌函式
function createPlatformsAndBridges(scene) {
  const hazardTex = createHazardTexture();
  LAND_SPECS.forEach(land => {
    createSinglePlatform(scene, land.cx, land.cz, land.w, land.d, hazardTex);
  });
  BRIDGE_SPECS.forEach(br => {
    createBridge(scene, br.x1, br.z1, br.x2, br.z2, br.width);
  });
}

// 檢查某個 (x, z) 點是否落在合法的土地或橋樑上 (不可走在水面上)
function isPointWalkable(x, z) {
  for (let i = 0; i < LAND_SPECS.length; i++) {
    const l = LAND_SPECS[i];
    const hw = l.w / 2 - 0.45;
    const hd = l.d / 2 - 0.45;
    if (Math.abs(x - l.cx) <= hw && Math.abs(z - l.cz) <= hd) {
      return true;
    }
  }
  for (let j = 0; j < BRIDGE_SPECS.length; j++) {
    const b = BRIDGE_SPECS[j];
    const mx = (b.x1 + b.x2) / 2;
    const mz = (b.z1 + b.z2) / 2;
    const dx = b.x2 - b.x1;
    const dz = b.z2 - b.z1;
    const len = Math.hypot(dx, dz);
    const angle = Math.atan2(dx, dz);
    const rx = x - mx;
    const rz = z - mz;
    const cosA = Math.cos(-angle);
    const sinA = Math.sin(-angle);
    const localX = rx * cosA - rz * sinA;
    const localZ = rx * sinA + rz * cosA;
    const halfW = b.width / 2 - 0.35;
    const halfL = len / 2 + 0.6;
    if (Math.abs(localX) <= halfW && Math.abs(localZ) <= halfL) {
      return true;
    }
  }
  return false;
}

// 檢查並修正某個位置，確保不會穿過樹木碰撞體
function resolveTreeCollisions(x, z, playerRadius = 0.65) {
  let outX = x;
  let outZ = z;
  for (let i = 0; i < treeColliders.length; i++) {
    const tc = treeColliders[i];
    const dx = outX - tc.x;
    const dz = outZ - tc.z;
    const dist = Math.hypot(dx, dz);
    const minDist = tc.radius + playerRadius;
    if (dist < minDist) {
      if (dist > 0.0001) {
        const push = (minDist - dist) / dist;
        outX += dx * push;
        outZ += dz * push;
      } else {
        outX += minDist;
      }
    }
  }
  return { x: outX, z: outZ };
}

// 建立單一膠囊網格的輔助函式
function createCapsuleMesh(radius, length, material) {
  const capGroup = new THREE.Group();
  const bodyCyl = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, 12, 1), material);
  bodyCyl.castShadow = true;
  bodyCyl.receiveShadow = true;
  capGroup.add(bodyCyl);

  const topSphere = new THREE.Mesh(new THREE.SphereGeometry(radius, 12, 10), material);
  topSphere.position.y = length / 2;
  topSphere.castShadow = true;
  capGroup.add(topSphere);

  const bottomSphere = new THREE.Mesh(new THREE.SphereGeometry(radius, 12, 10), material);
  bottomSphere.position.y = -length / 2;
  bottomSphere.castShadow = true;
  capGroup.add(bottomSphere);

  return capGroup;
}

// 輔助函式：建立帶四條可擺動圓柱腿的動物身體與頭部
function buildQuadrupedBase(animal, legPivots, bodyMesh, headPivot, legRadius, legLength, legOffsets, legMat) {
  animal.add(bodyMesh);
  legOffsets.forEach(lp => {
    const pivot = new THREE.Group();
    pivot.position.set(lp[0], lp[1], lp[2]);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(legRadius, legRadius * 0.88, legLength, 8), legMat);
    leg.position.y = -legLength / 2;
    leg.castShadow = true;
    pivot.add(leg);
    animal.add(pivot);
    legPivots.push(pivot);
  });
  if (headPivot) {
    animal.add(headPivot);
  }
}

// 建立木柵動物園裡有的各種動物模型與動畫關節
function createZooAnimal(type, scale = 1.0) {
  const animal = new THREE.Group();
  animal.scale.set(scale, scale, scale);
  const legPivots = [];
  let headPivot = null;
  let trunkPivot = null;

  if (type === 'elephant') {
    const greyMat = new THREE.MeshStandardMaterial({ color: 0x95A5A6, roughness: 0.7 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.9, 1.5), greyMat);
    body.position.set(0, 0.92, 0);
    body.castShadow = true;
    headPivot = new THREE.Group();
    headPivot.position.set(0, 1.2, 0.82);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 12), greyMat);
    head.castShadow = true;
    headPivot.add(head);
    trunkPivot = new THREE.Group();
    trunkPivot.position.set(0, -0.1, 0.45);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.06, 0.8, 8), greyMat);
    trunk.position.set(0, -0.35, 0.1);
    trunk.rotation.x = 0.25;
    trunk.castShadow = true;
    trunkPivot.add(trunk);
    headPivot.add(trunkPivot);
    [-0.55, 0.55].forEach(ex => {
      const ear = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.52, 0.42), greyMat);
      ear.position.set(ex, 0.05, -0.05);
      ear.rotation.z = ex > 0 ? -0.25 : 0.25;
      ear.castShadow = true;
      headPivot.add(ear);
    });
    buildQuadrupedBase(animal, legPivots, body, headPivot, 0.16, 0.62, [[-0.36, 0.62, -0.5], [0.36, 0.62, -0.5], [-0.36, 0.62, 0.5], [0.36, 0.62, 0.5]], greyMat);
  } else if (type === 'giraffe') {
    const yellowMat = new THREE.MeshStandardMaterial({ color: 0xF4B41A, roughness: 0.6 });
    const brownMat = new THREE.MeshStandardMaterial({ color: 0x7E4A24, roughness: 0.7 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.72, 1.35), yellowMat);
    body.position.set(0, 1.08, 0);
    body.castShadow = true;
    headPivot = new THREE.Group();
    headPivot.position.set(0, 1.38, 0.55);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.22, 1.25, 8), yellowMat);
    neck.position.set(0, 0.58, 0.12);
    neck.rotation.x = 0.2;
    neck.castShadow = true;
    headPivot.add(neck);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 10), yellowMat);
    head.position.set(0, 1.22, 0.3);
    head.castShadow = true;
    headPivot.add(head);
    [-0.11, 0.11].forEach(hx => {
      const horn = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.22, 6), brownMat);
      horn.position.set(hx, 1.48, 0.28);
      headPivot.add(horn);
    });
    buildQuadrupedBase(animal, legPivots, body, headPivot, 0.08, 0.75, [[-0.28, 0.75, -0.45], [0.28, 0.75, -0.45], [-0.28, 0.75, 0.45], [0.28, 0.75, 0.45]], yellowMat);
  } else if (type === 'formosanBear') {
    const blackMat = new THREE.MeshStandardMaterial({ color: 0x1E2226, roughness: 0.75 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xFFFFFF, roughness: 0.5 });
    const body = createCapsuleMesh(0.45, 0.55, blackMat);
    body.position.set(0, 0.75, 0);
    [-0.1, 0.1].forEach(vx => {
      const vMark = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.28, 0.07), whiteMat);
      vMark.position.set(vx, 0.9, 0.43);
      vMark.rotation.z = vx > 0 ? -0.35 : 0.35;
      animal.add(vMark);
    });
    headPivot = new THREE.Group();
    headPivot.position.set(0, 1.36, 0.15);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.38, 12, 12), blackMat);
    head.castShadow = true;
    headPivot.add(head);
    [-0.28, 0.28].forEach(ex => {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), blackMat);
      ear.position.set(ex, 0.3, 0);
      headPivot.add(ear);
    });
    buildQuadrupedBase(animal, legPivots, body, headPivot, 0.1, 0.4, [[-0.24, 0.4, -0.25], [0.24, 0.4, -0.25], [-0.24, 0.4, 0.25], [0.24, 0.4, 0.25]], blackMat);
  } else if (type === 'sikaDeer') {
    const deerMat = new THREE.MeshStandardMaterial({ color: 0xC67D3B, roughness: 0.65 });
    const dotMat = new THREE.MeshStandardMaterial({ color: 0xFFF8E7, roughness: 0.5 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.48, 0.95), deerMat);
    body.position.set(0, 0.76, 0);
    body.castShadow = true;
    [[-0.26, 0.82, -0.15], [0.26, 0.82, 0.15]].forEach(dp => {
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 6), dotMat);
      dot.position.set(dp[0], dp[1], dp[2]);
      animal.add(dot);
    });
    headPivot = new THREE.Group();
    headPivot.position.set(0, 0.98, 0.4);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 10), deerMat);
    head.position.set(0, 0.38, 0.1);
    head.castShadow = true;
    headPivot.add(head);
    [-0.09, 0.09].forEach(ax => {
      const antler = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.28, 6), dotMat);
      antler.position.set(ax, 0.62, 0.1);
      antler.rotation.z = ax > 0 ? -0.25 : 0.25;
      headPivot.add(antler);
    });
    buildQuadrupedBase(animal, legPivots, body, headPivot, 0.05, 0.52, [[-0.17, 0.52, -0.32], [0.17, 0.52, -0.32], [-0.17, 0.52, 0.32], [0.17, 0.52, 0.32]], deerMat);
  } else if (type === 'redPanda') {
    const rustMat = new THREE.MeshStandardMaterial({ color: 0xD35400, roughness: 0.7 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x2C2C2C, roughness: 0.7 });
    const body = createCapsuleMesh(0.28, 0.45, rustMat);
    body.position.set(0, 0.45, 0);
    body.rotation.x = Math.PI / 2;
    headPivot = new THREE.Group();
    headPivot.position.set(0, 0.55, 0.42);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 10), rustMat);
    head.castShadow = true;
    headPivot.add(head);
    [-0.18, 0.18].forEach(ex => {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), rustMat);
      ear.position.set(ex, 0.22, 0);
      headPivot.add(ear);
    });
    buildQuadrupedBase(animal, legPivots, body, headPivot, 0.055, 0.28, [[-0.16, 0.28, -0.25], [0.16, 0.28, -0.25], [-0.16, 0.28, 0.25], [0.16, 0.28, 0.25]], darkMat);
  } else if (type === 'wolf') {
    const wolfMat = new THREE.MeshStandardMaterial({ color: 0x7F8C8D, roughness: 0.75 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.46, 1.05), wolfMat);
    body.position.set(0, 0.65, 0);
    body.castShadow = true;
    headPivot = new THREE.Group();
    headPivot.position.set(0, 0.82, 0.48);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 10), wolfMat);
    head.castShadow = true;
    headPivot.add(head);
    [-0.12, 0.12].forEach(ex => {
      const ear = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.08, 0.18, 6), wolfMat);
      ear.position.set(ex, 0.26, 0);
      headPivot.add(ear);
    });
    buildQuadrupedBase(animal, legPivots, body, headPivot, 0.055, 0.42, [[-0.17, 0.42, -0.35], [0.17, 0.42, -0.35], [-0.17, 0.42, 0.35], [0.17, 0.42, 0.35]], wolfMat);
  } else if (type === 'camel') {
    const sandMat = new THREE.MeshStandardMaterial({ color: 0xD4A373, roughness: 0.75 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.68, 1.35), sandMat);
    body.position.set(0, 1.05, 0);
    body.castShadow = true;
    const hump = new THREE.Mesh(new THREE.SphereGeometry(0.36, 10, 10), sandMat);
    hump.position.set(0, 1.48, -0.05);
    hump.castShadow = true;
    animal.add(hump);
    headPivot = new THREE.Group();
    headPivot.position.set(0, 1.32, 0.6);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 0.85, 8), sandMat);
    neck.position.set(0, 0.38, 0.15);
    neck.rotation.x = 0.35;
    headPivot.add(neck);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), sandMat);
    head.position.set(0, 0.78, 0.35);
    head.castShadow = true;
    headPivot.add(head);
    buildQuadrupedBase(animal, legPivots, body, headPivot, 0.08, 0.72, [[-0.25, 0.72, -0.45], [0.25, 0.72, -0.45], [-0.25, 0.72, 0.45], [0.25, 0.72, 0.45]], sandMat);
  } else if (type === 'zebra') {
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xF8F9FA, roughness: 0.65 });
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0x1A1A1A, roughness: 0.7 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.58, 1.2), whiteMat);
    body.position.set(0, 0.88, 0);
    body.castShadow = true;
    [-0.25, 0, 0.25].forEach(sz => {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.56, 0.1), stripeMat);
      stripe.position.set(0, 0.88, sz);
      animal.add(stripe);
    });
    headPivot = new THREE.Group();
    headPivot.position.set(0, 1.12, 0.52);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 10), whiteMat);
    head.position.set(0, 0.35, 0.15);
    head.castShadow = true;
    headPivot.add(head);
    buildQuadrupedBase(animal, legPivots, body, headPivot, 0.06, 0.6, [[-0.2, 0.6, -0.4], [0.2, 0.6, -0.4], [-0.2, 0.6, 0.4], [0.2, 0.6, 0.4]], stripeMat);
  } else if (type === 'koala') {
    const koalaMat = new THREE.MeshStandardMaterial({ color: 0x95A5A6, roughness: 0.8 });
    const body = createCapsuleMesh(0.32, 0.35, koalaMat);
    body.position.set(0, 0.55, 0);
    headPivot = new THREE.Group();
    headPivot.position.set(0, 1.0, 0.08);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 12), koalaMat);
    head.castShadow = true;
    headPivot.add(head);
    [-0.28, 0.28].forEach(ex => {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), koalaMat);
      ear.position.set(ex, 0.14, 0);
      headPivot.add(ear);
    });
    buildQuadrupedBase(animal, legPivots, body, headPivot, 0.065, 0.28, [[-0.16, 0.28, -0.15], [0.16, 0.28, -0.15], [-0.16, 0.28, 0.15], [0.16, 0.28, 0.15]], koalaMat);
  } else if (type === 'penguin') {
    const blackMat = new THREE.MeshStandardMaterial({ color: 0x1A1A1A, roughness: 0.5 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xFFFFFF, roughness: 0.5 });
    const orangeMat = new THREE.MeshStandardMaterial({ color: 0xF39C12, roughness: 0.5 });
    const body = createCapsuleMesh(0.28, 0.42, blackMat);
    body.position.set(0, 0.52, 0);
    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), whiteMat);
    belly.position.set(0, 0.52, 0.08);
    animal.add(belly);
    headPivot = new THREE.Group();
    headPivot.position.set(0, 0.98, 0.02);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 10), blackMat);
    head.castShadow = true;
    headPivot.add(head);
    const beak = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.06, 0.16, 6), orangeMat);
    beak.rotation.x = Math.PI / 2;
    beak.position.set(0, -0.02, 0.24);
    headPivot.add(beak);
    buildQuadrupedBase(animal, legPivots, body, headPivot, 0.05, 0.18, [[-0.12, 0.18, 0], [0.12, 0.18, 0], [-0.12, 0.18, 0.02], [0.12, 0.18, 0.02]], orangeMat);
  } else {
    const palette = {
      crane: { body: 0xFFFFFF, accent: 0xE74C3C, leg: 0x1A1A1A },
      otter: { body: 0x6D4C41, accent: 0xA1887F, leg: 0x5D4037 },
      parrot: { body: 0x2ECC71, accent: 0xE74C3C, leg: 0x7F8C8D },
      muntjac: { body: 0xB86B28, accent: 0xF5CBA7, leg: 0x8D5524 },
      pony: { body: 0xC87D55, accent: 0x5D4037, leg: 0x5D4037 },
      goat: { body: 0xF4F6F7, accent: 0xD5DBDB, leg: 0x566573 }
    };
    const pal = palette[type] || palette.goat;
    const mainMat = new THREE.MeshStandardMaterial({ color: pal.body, roughness: 0.65 });
    const subMat = new THREE.MeshStandardMaterial({ color: pal.accent, roughness: 0.6 });
    const legMat = new THREE.MeshStandardMaterial({ color: pal.leg, roughness: 0.7 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.5, 0.95), mainMat);
    body.position.set(0, 0.72, 0);
    body.castShadow = true;
    headPivot = new THREE.Group();
    headPivot.position.set(0, 0.95, 0.42);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), mainMat);
    head.castShadow = true;
    headPivot.add(head);
    const crest = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), subMat);
    crest.position.set(0, 0.2, 0.05);
    headPivot.add(crest);
    buildQuadrupedBase(animal, legPivots, body, headPivot, 0.055, 0.48, [[-0.18, 0.48, -0.32], [0.18, 0.48, -0.32], [-0.18, 0.48, 0.32], [0.18, 0.48, 0.32]], legMat);
  }

  return { mesh: animal, legPivots, headPivot, trunkPivot };
}

// 建立單一動物土地上的草地、泥巴地面色塊、圍欄、造景與會移動的動物
function createPlotEnclosure(scene, cx, cz, groundColor, mudColor, grassColor, animalList) {
  const group = new THREE.Group();
  group.position.set(cx, 1.2, cz);

  const ground = new THREE.Mesh(
    new THREE.BoxGeometry(11.8, 0.08, 10.8),
    new THREE.MeshStandardMaterial({ color: groundColor, roughness: 0.9 })
  );
  ground.position.y = 0.04;
  ground.receiveShadow = true;
  group.add(ground);

  const grassPatch = new THREE.Mesh(
    new THREE.BoxGeometry(5.6, 0.09, 4.8),
    new THREE.MeshStandardMaterial({ color: grassColor || 0x58B368, roughness: 0.9 })
  );
  grassPatch.position.set(-2.5, 0.045, 2.0);
  grassPatch.receiveShadow = true;
  group.add(grassPatch);

  const mudPatch = new THREE.Mesh(
    new THREE.BoxGeometry(5.4, 0.09, 4.6),
    new THREE.MeshStandardMaterial({ color: mudColor || 0x8D6E63, roughness: 0.95 })
  );
  mudPatch.position.set(2.5, 0.045, -2.0);
  mudPatch.receiveShadow = true;
  group.add(mudPatch);

  const pond = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 0.07, 1.8),
    new THREE.MeshStandardMaterial({ color: 0x4FC3F7, roughness: 0.2 })
  );
  pond.position.set(-3.5, 0.095, -2.6);
  pond.receiveShadow = true;
  group.add(pond);

  const rock = new THREE.Mesh(
    new THREE.DodecahedronGeometry(0.68, 0),
    new THREE.MeshStandardMaterial({ color: 0x7F8C8D, roughness: 0.9, flatShading: true })
  );
  rock.position.set(3.8, 0.42, 2.6);
  rock.castShadow = true;
  group.add(rock);

  const fenceMat = new THREE.MeshStandardMaterial({ color: 0x8B5A2B, roughness: 0.7 });
  const hw = 5.6;
  const hd = 5.1;
  [-hw, 0, hw].forEach(ix => {
    [-hd, hd].forEach(iz => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.85, 8), fenceMat);
      post.position.set(ix, 0.425, iz);
      post.castShadow = true;
      group.add(post);
    });
  });
  const railLong = new THREE.Mesh(new THREE.BoxGeometry(hw * 2 + 0.1, 0.08, 0.08), fenceMat);
  [-hd, hd].forEach(iz => {
    const r = railLong.clone();
    r.position.set(0, 0.65, iz);
    r.castShadow = true;
    group.add(r);
  });
  const railSide = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, hd * 2 + 0.1), fenceMat);
  [-hw, hw].forEach(ix => {
    const r = railSide.clone();
    r.position.set(ix, 0.65, 0);
    r.castShadow = true;
    group.add(r);
  });

  animalList.forEach(item => {
    const aData = createZooAnimal(item.type, item.scale || 1.0);
    aData.mesh.position.copy(item.points[0]);
    group.add(aData.mesh);
    animals.push({
      mesh: aData.mesh,
      legPivots: aData.legPivots,
      headPivot: aData.headPivot,
      trunkPivot: aData.trunkPivot,
      points: item.points,
      currentIdx: 0,
      progress: item.startProgress || 0,
      speed: item.speed || 0.003
    });
  });

  scene.add(group);
}

// 建立九宮格正中央 (第 5 格) 的大型水池區與岸邊造景
function createCenterPondPlot(scene, cx, cz) {
  const pondGroup = new THREE.Group();
  pondGroup.position.set(cx, 1.2, cz);

  const shoreBase = new THREE.Mesh(
    new THREE.BoxGeometry(13.6, 0.12, 13.6),
    new THREE.MeshStandardMaterial({ color: 0x66BB6A, roughness: 0.85 })
  );
  shoreBase.position.y = 0.06;
  shoreBase.receiveShadow = true;
  pondGroup.add(shoreBase);

  const mudRim = new THREE.Mesh(
    new THREE.BoxGeometry(11.4, 0.14, 11.4),
    new THREE.MeshStandardMaterial({ color: 0x8D6E63, roughness: 0.92 })
  );
  mudRim.position.y = 0.07;
  mudRim.receiveShadow = true;
  pondGroup.add(mudRim);

  const bigPool = new THREE.Mesh(
    new THREE.BoxGeometry(9.2, 0.18, 9.2),
    new THREE.MeshStandardMaterial({ color: 0x29B6F6, roughness: 0.18, metalness: 0.15 })
  );
  bigPool.position.y = 0.09;
  bigPool.receiveShadow = true;
  pondGroup.add(bigPool);

  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x78909C, roughness: 0.85, flatShading: true });
  [[-3.8, -3.8], [3.8, -3.8], [-3.8, 3.8], [3.8, 3.8], [0, 0]].forEach((sp, idx) => {
    const rad = idx === 4 ? 1.1 : 0.65;
    const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(rad, 0), stoneMat);
    stone.position.set(sp[0], rad * 0.45, sp[1]);
    stone.castShadow = true;
    stone.receiveShadow = true;
    pondGroup.add(stone);
  });

  const otterData = createZooAnimal('otter', 0.95);
  otterData.mesh.position.set(4.5, 0.12, 0);
  pondGroup.add(otterData.mesh);
  animals.push({
    mesh: otterData.mesh,
    legPivots: otterData.legPivots,
    headPivot: otterData.headPivot,
    trunkPivot: otterData.trunkPivot,
    points: [
      new THREE.Vector3(4.8, 0.12, -2.5),
      new THREE.Vector3(4.8, 0.12, 2.5),
      new THREE.Vector3(-4.8, 0.12, 2.5),
      new THREE.Vector3(-4.8, 0.12, -2.5)
    ],
    currentIdx: 0,
    progress: 0,
    speed: 0.0038
  });

  scene.add(pondGroup);
}

// 建立第 11 塊土地上的精緻表演舞台、燈架、音箱、表演者與 10 位台下觀眾 (無動物)
function createPerformanceStage(scene, cx, cz) {
  const stageGroup = new THREE.Group();
  stageGroup.position.set(cx, 1.2, cz);

  const trimMat = new THREE.MeshStandardMaterial({ color: 0xFFB300, roughness: 0.4, metalness: 0.4 });
  const stageTrim = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.25, 7.6), trimMat);
  stageTrim.position.set(0, 0.125, -2.4);
  stageTrim.castShadow = true;
  stageTrim.receiveShadow = true;
  stageGroup.add(stageTrim);

  const stageDeck = new THREE.Mesh(
    new THREE.BoxGeometry(11.6, 0.85, 7.0),
    new THREE.MeshStandardMaterial({ color: 0x7B1FA2, roughness: 0.55 })
  );
  stageDeck.position.set(0, 0.55, -2.4);
  stageDeck.castShadow = true;
  stageDeck.receiveShadow = true;
  stageGroup.add(stageDeck);

  const frontStrip = new THREE.Mesh(
    new THREE.BoxGeometry(11.4, 0.12, 0.14),
    new THREE.MeshStandardMaterial({ color: 0xFFF176, emissive: 0xFFD54F, emissiveIntensity: 0.85 })
  );
  frontStrip.position.set(0, 0.92, 1.12);
  stageGroup.add(frontStrip);

  const archMat = new THREE.MeshStandardMaterial({ color: 0xE91E63, roughness: 0.5 });
  const bannerMat = new THREE.MeshStandardMaterial({ color: 0x1A237E, roughness: 0.6 });
  [-5.2, 5.2].forEach(ax => {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.55, 4.6, 0.55), archMat);
    col.position.set(ax, 3.2, -5.0);
    col.castShadow = true;
    stageGroup.add(col);
  });
  const archTop = new THREE.Mesh(new THREE.BoxGeometry(11.2, 0.65, 0.65), archMat);
  archTop.position.set(0, 5.5, -5.0);
  archTop.castShadow = true;
  stageGroup.add(archTop);

  const backPanel = new THREE.Mesh(new THREE.BoxGeometry(9.8, 3.4, 0.25), bannerMat);
  backPanel.position.set(0, 2.7, -5.1);
  backPanel.castShadow = true;
  backPanel.receiveShadow = true;
  stageGroup.add(backPanel);

  const stepMat = new THREE.MeshStandardMaterial({ color: 0xD2B48C, roughness: 0.7 });
  for (let s = 0; s < 3; s++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.3, 0.5), stepMat);
    step.position.set(0, 0.15 + s * 0.3, 1.3 + (2 - s) * 0.45);
    step.castShadow = true;
    step.receiveShadow = true;
    stageGroup.add(step);
  }

  const speakerMat = new THREE.MeshStandardMaterial({ color: 0x263238, roughness: 0.5 });
  const coneMat = new THREE.MeshStandardMaterial({ color: 0x546E7A, roughness: 0.6 });
  [-6.6, 6.6].forEach(sx => {
    const speaker = new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.6, 1.2), speakerMat);
    speaker.position.set(sx, 2.2, -2.0);
    speaker.castShadow = true;
    speaker.receiveShadow = true;
    stageGroup.add(speaker);

    [1.65, 2.65].forEach(cy => {
      const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.12, 12), coneMat);
      cone.rotation.x = Math.PI / 2;
      cone.position.set(sx, cy, -1.38);
      stageGroup.add(cone);
    });
  });

  const trussMat = new THREE.MeshStandardMaterial({ color: 0x37474F, metalness: 0.6, roughness: 0.4 });
  const topBar = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.18, 0.18), trussMat);
  topBar.position.set(0, 6.0, -3.7);
  topBar.castShadow = true;
  stageGroup.add(topBar);

  const lightColors = [0xFF5252, 0xFFD740, 0x40C4FF, 0xFF4081, 0x69F0AE, 0xEA80FC, 0xFFAB40];
  for (let i = 0; i < 7; i++) {
    const lx = -4.8 + i * 1.6;
    const spotBulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 10, 10),
      new THREE.MeshStandardMaterial({
        color: lightColors[i],
        emissive: lightColors[i],
        emissiveIntensity: 0.95
      })
    );
    spotBulb.position.set(lx, 5.75, -3.6);
    stageGroup.add(spotBulb);
  }

  const dancerConfigs = [
    { x: 0, z: -1.8, shirt: 0xFF4081, hair: 0x2C3E50, hat: true, phase: 0 },
    { x: -2.2, z: -2.3, shirt: 0x00B0FF, hair: 0xF1C40F, hat: false, phase: 1.2 },
    { x: 2.2, z: -2.3, shirt: 0xFFAB00, hair: 0x6D4C41, hat: false, phase: 2.4 },
    { x: -4.1, z: -2.7, shirt: 0x69F0AE, hair: 0x1E1E24, hat: true, phase: 3.6 }
  ];

  dancerConfigs.forEach(cfg => {
    const dancer = createPersonMesh({
      shirtColor: cfg.shirt,
      hairColor: cfg.hair,
      hasHat: cfg.hat,
      hasBackpack: false,
      hasPet: false
    });
    dancer.position.set(cfg.x, 0.98, cfg.z);
    stageGroup.add(dancer);
    performers.push({
      mesh: dancer,
      userData: dancer.userData,
      baseX: cfg.x,
      phase: cfg.phase
    });
  });

  const audienceSpecs = [
    { x: -6.4, z: 3.5, shirt: 0xE74C3C, hair: 0x3E2723, hat: true, bag: false, phase: 0.2 },
    { x: -3.8, z: 3.7, shirt: 0x3498DB, hair: 0xF1C40F, hat: false, bag: true, phase: 0.9 },
    { x: -1.3, z: 3.4, shirt: 0x2ECC71, hair: 0x1E1E24, hat: false, bag: false, phase: 1.6 },
    { x: 1.3, z: 3.6, shirt: 0xF39C12, hair: 0x6D4C41, hat: true, bag: false, phase: 2.3 },
    { x: 3.8, z: 3.7, shirt: 0x9B59B6, hair: 0x2C3E50, hat: false, bag: true, phase: 3.0 },
    { x: 6.4, z: 3.5, shirt: 0x1ABC9C, hair: 0xD35400, hat: false, bag: false, phase: 3.7 },
    { x: -4.8, z: 5.7, shirt: 0xFF70A6, hair: 0x1E1E24, hat: true, bag: false, phase: 4.4 },
    { x: -1.6, z: 5.9, shirt: 0x5DADE2, hair: 0x4E342E, hat: false, bag: true, phase: 1.1 },
    { x: 1.6, z: 5.7, shirt: 0xF5B041, hair: 0x1E1E24, hat: true, bag: false, phase: 2.0 },
    { x: 4.8, z: 5.9, shirt: 0xEC7063, hair: 0x8E44AD, hat: false, bag: true, phase: 2.9 }
  ];

  audienceSpecs.forEach(spec => {
    const viewer = createPersonMesh({
      shirtColor: spec.shirt,
      hairColor: spec.hair,
      hasHat: spec.hat,
      hasBackpack: spec.bag,
      hasPet: false
    });
    viewer.position.set(spec.x, 0, spec.z);
    viewer.lookAt(cx + spec.x * 0.5, 0, cz - 2);
    stageGroup.add(viewer);
    audience.push({
      mesh: viewer,
      userData: viewer.userData,
      baseY: 0,
      phase: spec.phase
    });
  });

  scene.add(stageGroup);
}

// 建立天空中展翅飛行鳥群的函式
function createSkyBirds(scene) {
  skyBirds = [];
  const birdMat = new THREE.MeshStandardMaterial({ color: 0xFFFFFF, roughness: 0.5, side: THREE.DoubleSide });
  const wingTipMat = new THREE.MeshStandardMaterial({ color: 0x34495E, roughness: 0.6, side: THREE.DoubleSide });

  for (let i = 0; i < 12; i++) {
    const birdGroup = new THREE.Group();
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 8), birdMat);
    body.scale.set(0.7, 0.65, 1.4);
    birdGroup.add(body);

    const leftWingPivot = new THREE.Group();
    leftWingPivot.position.set(-0.15, 0.05, 0);
    const leftWing = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.05, 0.42), wingTipMat);
    leftWing.position.set(-0.55, 0, 0);
    leftWingPivot.add(leftWing);
    birdGroup.add(leftWingPivot);

    const rightWingPivot = new THREE.Group();
    rightWingPivot.position.set(0.15, 0.05, 0);
    const rightWing = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.05, 0.42), wingTipMat);
    rightWing.position.set(0.55, 0, 0);
    rightWingPivot.add(rightWing);
    birdGroup.add(rightWingPivot);

    const radius = 15 + (i % 4) * 11;
    const height = 22 + (i % 5) * 3.5;
    const angularSpeed = 0.22 + (i % 3) * 0.06;
    const phase = (i / 12) * Math.PI * 2;
    const centerZ = 18;

    scene.add(birdGroup);
    skyBirds.push({
      mesh: birdGroup,
      leftWingPivot,
      rightWingPivot,
      radius,
      height,
      angularSpeed,
      phase,
      centerZ
    });
  }
}

// 建立多邊形樹木的函式並登錄碰撞半徑防止玩家穿過樹木
function createTree(scene, x, z, isPurple) {
  treeColliders.push({ x, z, radius: 0.85 });

  const treeGroup = new THREE.Group();
  treeGroup.position.set(x, 1.2, z);

  const trunkGeo = new THREE.CylinderGeometry(0.25, 0.4, 2.2, 8);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6B4423, roughness: 0.9 });
  const trunk = new THREE.Mesh(trunkGeo, trunkMat);
  trunk.position.y = 1.1;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  treeGroup.add(trunk);

  const leafColor = isPurple ? 0x9B59B6 : 0x4CAF50;
  const leafMat = new THREE.MeshStandardMaterial({
    color: leafColor,
    flatShading: true,
    roughness: 0.7
  });

  const crowns = [
    { radius: 1.5, pos: [0, 2.6, 0] },
    { radius: 1.1, pos: [-0.8, 3.3, 0.4] },
    { radius: 0.9, pos: [0.7, 3.5, -0.3] }
  ];

  crowns.forEach(c => {
    const crownGeo = new THREE.IcosahedronGeometry(c.radius, 0);
    const crown = new THREE.Mesh(crownGeo, leafMat);
    crown.position.set(...c.pos);
    crown.rotation.set(Math.random(), Math.random(), 0);
    crown.castShadow = true;
    crown.receiveShadow = true;
    treeGroup.add(crown);
  });

  scene.add(treeGroup);
}

// 建立公園長椅的函式
function createBench(scene, x, z, rotationY) {
  const benchGroup = new THREE.Group();
  benchGroup.position.set(x, 1.2, z);
  benchGroup.rotation.y = rotationY;

  const woodMat = new THREE.MeshStandardMaterial({ color: 0xA0522D, roughness: 0.6 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x333333, metalness: 0.5 });

  const seat = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.12, 0.7), woodMat);
  seat.position.set(0, 0.5, 0);
  seat.castShadow = true;
  seat.receiveShadow = true;
  benchGroup.add(seat);

  const back = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.6, 0.12), woodMat);
  back.position.set(0, 0.85, -0.3);
  back.rotation.x = -0.15;
  back.castShadow = true;
  back.receiveShadow = true;
  benchGroup.add(back);

  const legGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.5, 8);
  [[-0.9, -0.25], [0.9, -0.25], [-0.9, 0.25], [0.9, 0.25]].forEach(pos => {
    const leg = new THREE.Mesh(legGeo, metalMat);
    leg.position.set(pos[0], 0.25, pos[1]);
    leg.castShadow = true;
    benchGroup.add(leg);
  });

  scene.add(benchGroup);
}

// 建立路燈的函式
function createLampPost(scene, x, z) {
  const lampGroup = new THREE.Group();
  lampGroup.position.set(x, 1.2, z);

  const poleMat = new THREE.MeshStandardMaterial({ color: 0x2C3E50, metalness: 0.6, roughness: 0.4 });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.35, 0.3, 12), poleMat);
  base.position.y = 0.15;
  base.castShadow = true;
  lampGroup.add(base);

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 3.8, 12), poleMat);
  pole.position.y = 2.0;
  pole.castShadow = true;
  lampGroup.add(pole);

  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xFFFACD,
    emissive: 0xFFDD44,
    emissiveIntensity: 0.8
  });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.35, 16, 16), bulbMat);
  bulb.position.y = 4.0;
  lampGroup.add(bulb);

  const pointLight = new THREE.PointLight(0xFFEE88, 0.6, 10);
  pointLight.position.set(0, 4.0, 0);
  lampGroup.add(pointLight);

  scene.add(lampGroup);
}

// 在 11 塊土地上配置草地與泥巴色塊、動物、中央水池、樹木、長椅、路燈與舞台設施的函式
function createProps(scene) {
  createPlotEnclosure(scene, -28, -28, 0xE6B87D, 0x8D6E63, 0x66BB6A, [
    { type: 'elephant', scale: 0.95, points: [new THREE.Vector3(-2.8, 0.09, 2.0), new THREE.Vector3(1.6, 0.09, 2.0), new THREE.Vector3(1.6, 0.09, -1.2), new THREE.Vector3(-2.8, 0.09, -1.2)], speed: 0.0025 },
    { type: 'giraffe', scale: 0.95, points: [new THREE.Vector3(3.0, 0.09, 1.6), new THREE.Vector3(3.0, 0.09, -2.8), new THREE.Vector3(0.2, 0.09, -2.8), new THREE.Vector3(0.2, 0.09, 1.6)], startProgress: 0.4, speed: 0.0032 }
  ]);
  createTree(scene, -35, -35, false);
  createTree(scene, -21, -35, true);
  createTree(scene, -35, -21, true);
  createBench(scene, -28, -21, 0);
  createLampPost(scene, -20.5, -20.5);

  createPlotEnclosure(scene, 0, -28, 0x7CCD7C, 0x795548, 0x4CAF50, [
    { type: 'formosanBear', scale: 1.0, points: [new THREE.Vector3(-2.8, 0.09, 2.0), new THREE.Vector3(1.4, 0.09, 2.0), new THREE.Vector3(1.4, 0.09, -1.2), new THREE.Vector3(-2.8, 0.09, -1.2)], speed: 0.0032 },
    { type: 'sikaDeer', scale: 0.95, points: [new THREE.Vector3(3.0, 0.09, 1.8), new THREE.Vector3(3.0, 0.09, -2.6), new THREE.Vector3(0.0, 0.09, -2.6), new THREE.Vector3(0.0, 0.09, 1.8)], startProgress: 0.3, speed: 0.0042 }
  ]);
  createTree(scene, -7, -35, true);
  createTree(scene, 7, -35, false);
  createBench(scene, 0, -21, 0);
  createLampPost(scene, 7.5, -20.5);

  createPlotEnclosure(scene, 28, -28, 0x82C99A, 0x8D6E63, 0x558B2F, [
    { type: 'redPanda', scale: 1.0, points: [new THREE.Vector3(-2.4, 0.09, 1.6), new THREE.Vector3(1.2, 0.09, 1.6), new THREE.Vector3(1.2, 0.09, -1.6), new THREE.Vector3(-2.4, 0.09, -1.6)], speed: 0.0038 },
    { type: 'wolf', scale: 0.95, points: [new THREE.Vector3(2.8, 0.09, 1.8), new THREE.Vector3(2.8, 0.09, -2.4), new THREE.Vector3(0.2, 0.09, -2.4), new THREE.Vector3(0.2, 0.09, 1.8)], startProgress: 0.5, speed: 0.0045 }
  ]);
  createTree(scene, 35, -35, false);
  createTree(scene, 21, -35, true);
  createTree(scene, 35, -21, false);
  createBench(scene, 28, -21, 0);
  createLampPost(scene, 20.5, -20.5);

  createPlotEnclosure(scene, -32, 0, 0xE8C37E, 0xA1887F, 0x7CB342, [
    { type: 'camel', scale: 0.95, points: [new THREE.Vector3(-2.6, 0.09, 1.8), new THREE.Vector3(1.6, 0.09, 1.8), new THREE.Vector3(1.6, 0.09, -1.4), new THREE.Vector3(-2.6, 0.09, -1.4)], speed: 0.0028 },
    { type: 'zebra', scale: 0.95, points: [new THREE.Vector3(2.8, 0.09, 1.8), new THREE.Vector3(2.8, 0.09, -2.4), new THREE.Vector3(0.0, 0.09, -2.4), new THREE.Vector3(0.0, 0.09, 1.8)], startProgress: 0.25, speed: 0.004 }
  ]);
  createTree(scene, -39, -7, true);
  createTree(scene, -39, 7, false);
  createBench(scene, -32, 7.2, 0);
  createLampPost(scene, -24.5, 7.2);

  createCenterPondPlot(scene, -4, 0);
  createTree(scene, -11, -7, false);
  createTree(scene, 3, -7, true);
  createTree(scene, -11, 7, true);
  createTree(scene, 3, 7, false);
  createBench(scene, -4, 7.3, 0);
  createLampPost(scene, 3.2, 7.3);

  createPlotEnclosure(scene, 24, 0, 0x76C893, 0x795548, 0x43A047, [
    { type: 'koala', scale: 1.05, points: [new THREE.Vector3(-2.4, 0.09, 1.8), new THREE.Vector3(2.2, 0.09, 1.8), new THREE.Vector3(2.2, 0.09, -1.6), new THREE.Vector3(-2.4, 0.09, -1.6)], speed: 0.0026 }
  ]);
  createTree(scene, 31, -7, true);
  createTree(scene, 31, 7, false);
  createBench(scene, 24, 7.2, 0);
  createLampPost(scene, 16.5, 7.2);

  createPlotEnclosure(scene, -28, 28, 0xD6EAF8, 0x8D6E63, 0x66BB6A, [
    { type: 'penguin', scale: 1.05, points: [new THREE.Vector3(-2.6, 0.09, 1.8), new THREE.Vector3(2.4, 0.09, 1.8), new THREE.Vector3(2.4, 0.09, -1.6), new THREE.Vector3(-2.6, 0.09, -1.6)], speed: 0.0035 }
  ]);
  createTree(scene, -35, 35, false);
  createTree(scene, -35, 21, true);
  createBench(scene, -28, 21, 0);
  createLampPost(scene, -20.5, 21);

  createPlotEnclosure(scene, 0, 28, 0xA3E4D7, 0x6D4C41, 0x4CAF50, [
    { type: 'crane', scale: 0.95, points: [new THREE.Vector3(-2.6, 0.09, 1.8), new THREE.Vector3(1.4, 0.09, 1.8), new THREE.Vector3(1.4, 0.09, -1.6), new THREE.Vector3(-2.6, 0.09, -1.6)], speed: 0.0032 },
    { type: 'otter', scale: 0.95, points: [new THREE.Vector3(2.8, 0.09, 1.8), new THREE.Vector3(2.8, 0.09, -2.4), new THREE.Vector3(0.2, 0.09, -2.4), new THREE.Vector3(0.2, 0.09, 1.8)], startProgress: 0.45, speed: 0.0042 }
  ]);
  createTree(scene, -7, 35, true);
  createTree(scene, 7, 35, false);
  createBench(scene, 0, 21, 0);
  createLampPost(scene, 7.5, 21);

  createPlotEnclosure(scene, 28, 28, 0x7CCD7C, 0x795548, 0x558B2F, [
    { type: 'parrot', scale: 0.95, points: [new THREE.Vector3(-2.6, 0.09, 1.8), new THREE.Vector3(1.4, 0.09, 1.8), new THREE.Vector3(1.4, 0.09, -1.6), new THREE.Vector3(-2.6, 0.09, -1.6)], speed: 0.0036 },
    { type: 'muntjac', scale: 0.95, points: [new THREE.Vector3(2.8, 0.09, 1.8), new THREE.Vector3(2.8, 0.09, -2.4), new THREE.Vector3(0.2, 0.09, -2.4), new THREE.Vector3(0.2, 0.09, 1.8)], startProgress: 0.35, speed: 0.004 }
  ]);
  createTree(scene, 35, 35, false);
  createTree(scene, 35, 21, true);
  createBench(scene, 28, 21, 0);
  createLampPost(scene, 20.5, 21);

  createPlotEnclosure(scene, 0, 53, 0x82E0AA, 0x8D6E63, 0x4CAF50, [
    { type: 'pony', scale: 0.95, points: [new THREE.Vector3(-3.0, 0.09, 1.4), new THREE.Vector3(0.6, 0.09, 1.4), new THREE.Vector3(0.6, 0.09, -1.4), new THREE.Vector3(-3.0, 0.09, -1.4)], speed: 0.0035 },
    { type: 'goat', scale: 0.92, points: [new THREE.Vector3(3.2, 0.09, 1.4), new THREE.Vector3(3.2, 0.09, -1.4), new THREE.Vector3(0.8, 0.09, -1.4), new THREE.Vector3(0.8, 0.09, 1.4)], startProgress: 0.5, speed: 0.0038 }
  ]);
  createTree(scene, -8.5, 53, true);
  createTree(scene, 8.5, 53, false);
  createBench(scene, -6.5, 47, 0);
  createBench(scene, 6.5, 47, 0);
  createLampPost(scene, -8, 47);
  createLampPost(scene, 8, 47);

  createPerformanceStage(scene, 0, 79);
  createTree(scene, -10.5, 85, false);
  createTree(scene, 10.5, 85, true);
  createTree(scene, -10.5, 71, true);
  createTree(scene, 10.5, 71, false);
  createLampPost(scene, -9.5, 70);
  createLampPost(scene, 9.5, 70);
}

// 建立跟隨在路人或玩家旁邊的小寵物網格
function createPetMesh(petColor) {
  const petGroup = new THREE.Group();
  const petMat = new THREE.MeshStandardMaterial({ color: petColor, roughness: 0.7 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.42), petMat);
  body.position.y = 0.22;
  body.castShadow = true;
  petGroup.add(body);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), petMat);
  head.position.set(0, 0.42, 0.22);
  head.castShadow = true;
  petGroup.add(head);

  [-0.12, 0.12].forEach(ex => {
    const ear = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.14, 6), petMat);
    ear.position.set(ex, 0.58, 0.2);
    ear.rotation.z = ex > 0 ? -0.3 : 0.3;
    ear.castShadow = true;
    petGroup.add(ear);
  });
  return petGroup;
}

// 建立玩家頭頂暱稱 Sprite 標籤的輔助函式
function createNameTagSprite(nickname) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
  ctx.beginPath();
  ctx.roundRect(16, 10, 224, 44, 14);
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 24px "Microsoft JhengHei", "PingFang TC", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(nickname || '探險家', 128, 32);

  const tex = new THREE.CanvasTexture(canvas);
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.4, 0.6, 1);
  sprite.position.set(0, 2.35, 0);
  return sprite;
}

// 建立大頭可愛膠囊人物網格的輔助函式
function createPersonMesh(options = {}) {
  const {
    shirtColor = 0xFF6B6B,
    hairColor = 0x3E2723,
    gender = 'male',
    hasHat = false,
    hasBackpack = false,
    hasPet = false,
    petColor = 0xD4A373,
    nickname = ''
  } = options;

  const person = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xFFE0BD, roughness: 0.6 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.6 });
  const hairMat = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.8 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: gender === 'female' ? 0xE91E63 : 0x2C3E50, roughness: 0.7 });

  const bodyRadius = 0.24;
  const bodyLength = 0.24;
  const body = createCapsuleMesh(bodyRadius, bodyLength, shirtMat);
  body.position.y = 0.84;
  person.add(body);

  if (gender === 'female') {
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.34, 0.26, 12), pantsMat);
    skirt.position.set(0, 0.58, 0);
    skirt.castShadow = true;
    person.add(skirt);
  }

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.48, 0.04);

  const headSphere = new THREE.Mesh(new THREE.SphereGeometry(0.46, 16, 16), skinMat);
  headSphere.castShadow = true;
  headSphere.receiveShadow = true;
  headGroup.add(headSphere);

  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.475, 16, 14, 0, Math.PI * 2, 0, Math.PI * 0.62),
    hairMat
  );
  hairCap.rotation.x = -0.22;
  hairCap.castShadow = true;
  headGroup.add(hairCap);

  if (gender === 'female') {
    [-0.45, 0.45].forEach(px => {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), hairMat);
      puff.position.set(px, 0.12, -0.05);
      puff.castShadow = true;
      headGroup.add(puff);
    });
  }

  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x1A1A1A, roughness: 0.2 });
  [-0.15, 0.15].forEach(ex => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 10), eyeMat);
    eye.position.set(ex, -0.02, 0.42);
    headGroup.add(eye);
  });

  if (hasHat) {
    const hatMat = new THREE.MeshStandardMaterial({ color: 0xFFD166, roughness: 0.6 });
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.05, 16), hatMat);
    brim.position.set(0, 0.38, 0.02);
    brim.rotation.x = -0.15;
    brim.castShadow = true;
    headGroup.add(brim);

    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.24, 14), hatMat);
    crown.position.set(0, 0.5, 0);
    crown.rotation.x = -0.15;
    crown.castShadow = true;
    headGroup.add(crown);
  }

  person.add(headGroup);

  if (hasBackpack) {
    const bagMat = new THREE.MeshStandardMaterial({ color: 0xE67E22, roughness: 0.7 });
    const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.42, 0.2), bagMat);
    backpack.position.set(0, 0.88, -0.3);
    backpack.castShadow = true;
    backpack.receiveShadow = true;
    person.add(backpack);
  }

  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.32, 1.06, 0);
  const leftArmCapsule = createCapsuleMesh(0.085, 0.22, shirtMat);
  leftArmCapsule.position.set(0, -0.18, 0);
  leftArmPivot.add(leftArmCapsule);
  person.add(leftArmPivot);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.32, 1.06, 0);
  const rightArmCapsule = createCapsuleMesh(0.085, 0.22, shirtMat);
  rightArmCapsule.position.set(0, -0.18, 0);
  rightArmPivot.add(rightArmCapsule);
  person.add(rightArmPivot);

  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(-0.12, 0.56, 0);
  const leftLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.075, 0.5, 10), pantsMat);
  leftLeg.position.set(0, -0.25, 0);
  leftLeg.castShadow = true;
  leftLeg.receiveShadow = true;
  leftLegPivot.add(leftLeg);
  person.add(leftLegPivot);

  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(0.12, 0.56, 0);
  const rightLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.075, 0.5, 10), pantsMat);
  rightLeg.position.set(0, -0.25, 0);
  rightLeg.castShadow = true;
  rightLeg.receiveShadow = true;
  rightLegPivot.add(rightLeg);
  person.add(rightLegPivot);

  let petMesh = null;
  if (hasPet) {
    petMesh = createPetMesh(petColor);
    petMesh.position.set(-0.75, 0, -0.65);
    person.add(petMesh);
  }

  if (nickname) {
    const tagSprite = createNameTagSprite(nickname);
    person.add(tagSprite);
  }

  person.userData = { leftLegPivot, rightLegPivot, leftArmPivot, rightArmPivot, petMesh };
  return person;
}

// 根據玩家自訂設定建立並放置玩家角色於中前區起點，並連線至多人伺服器
function spawnPlayerCharacter(scene, config) {
  localPlayerConfig = config;
  if (playerState && playerState.mesh) {
    scene.remove(playerState.mesh);
  }
  const mesh = createPersonMesh({
    nickname: config.nickname,
    gender: config.gender,
    shirtColor: config.shirtColor,
    hairColor: config.hairColor,
    hasHat: config.gender === 'male',
    hasBackpack: config.hasBackpack,
    hasPet: config.hasPet,
    petColor: 0xF59E0B
  });
  const startPos = new THREE.Vector3(0, 1.2, 28);
  mesh.position.copy(startPos);
  scene.add(mesh);

  playerState = {
    mesh,
    userData: mesh.userData,
    targetPos: null,
    isMoving: false,
    walkCycle: 0
  };

  connectMultiplayer(config);
}

// 設定玩家點擊移動的目標點 (若點擊在水面則忽略)
function setPlayerMoveTarget(worldPoint) {
  if (!playerState || !worldPoint) return;
  if (!isPointWalkable(worldPoint.x, worldPoint.z)) {
    return;
  }
  const safePt = resolveTreeCollisions(worldPoint.x, worldPoint.z, 0.65);
  if (!isPointWalkable(safePt.x, safePt.z)) {
    return;
  }
  playerState.targetPos = new THREE.Vector3(safePt.x, 1.2, safePt.z);
  playerState.isMoving = true;
}

// 檢查玩家是否靠近尚未作答的考題點，若靠近則彈出數學選擇題
function checkQuizProximity() {
  if (!playerState || activeQuizIndex !== null) return;
  const px = playerState.mesh.position.x;
  const pz = playerState.mesh.position.z;

  for (let i = 0; i < quizStations.length; i++) {
    const st = quizStations[i];
    if (st.solved) continue;
    const dist = Math.hypot(px - st.x, pz - st.z);
    if (dist <= 2.1) {
      if (!st.triggered) {
        st.triggered = true;
        playerState.isMoving = false;
        playerState.targetPos = null;
        syncPlayerMoveToServer(true);
        openQuizModal(i);
      }
      break;
    } else {
      st.triggered = false;
    }
  }
}

// 建立每一塊土地 5 個人走動與橋樑上隨時走動行人的統籌函式
function createMovers(scene) {
  movers = [];
  const shirts = [0xE74C3C, 0x3498DB, 0x2ECC71, 0xF39C12, 0x9B59B6, 0x1ABC9C, 0xFF70A6, 0x00BCD4];
  const hairs = [0x3E2723, 0xF1C40F, 0x1E1E24, 0x6D4C41, 0x7F8C8D, 0x8E44AD];
  const petColors = [0xD4A373, 0x95A5A6, 0xE67E22];

  LAND_SPECS.forEach((land, lIdx) => {
    const rx = land.w * 0.34;
    const rz = land.d * 0.34;
    for (let p = 0; p < 5; p++) {
      const walker = createPersonMesh({
        shirtColor: shirts[(lIdx * 5 + p) % shirts.length],
        hairColor: hairs[(lIdx + p) % hairs.length],
        gender: (p % 2 === 0) ? 'male' : 'female',
        hasHat: (p % 2 === 0),
        hasBackpack: (p % 3 === 1),
        hasPet: (p === 4),
        petColor: petColors[(lIdx + p) % petColors.length]
      });
      scene.add(walker);

      const offsetAngle = (p / 5) * Math.PI * 2;
      const pts = [
        new THREE.Vector3(land.cx + Math.cos(offsetAngle) * rx, 1.2, land.cz + Math.sin(offsetAngle) * rz),
        new THREE.Vector3(land.cx + Math.cos(offsetAngle + Math.PI * 0.5) * rx, 1.2, land.cz + Math.sin(offsetAngle + Math.PI * 0.5) * rz),
        new THREE.Vector3(land.cx + Math.cos(offsetAngle + Math.PI) * rx, 1.2, land.cz + Math.sin(offsetAngle + Math.PI) * rz),
        new THREE.Vector3(land.cx + Math.cos(offsetAngle + Math.PI * 1.5) * rx, 1.2, land.cz + Math.sin(offsetAngle + Math.PI * 1.5) * rz)
      ];

      movers.push({
        mesh: walker,
        points: pts,
        currentIdx: 0,
        progress: (p * 0.2 + lIdx * 0.07) % 1,
        speed: 0.0035 + (p % 3) * 0.0006
      });
    }
  });

  BRIDGE_SPECS.forEach((br, bIdx) => {
    for (let k = 0; k < 2; k++) {
      const bridgeWalker = createPersonMesh({
        shirtColor: shirts[(bIdx + k * 3) % shirts.length],
        hairColor: hairs[(bIdx * 2 + k) % hairs.length],
        gender: (k === 0) ? 'male' : 'female',
        hasHat: (k === 0),
        hasBackpack: (k === 1),
        hasPet: false
      });
      scene.add(bridgeWalker);

      const pA = new THREE.Vector3(br.x1, 1.2, br.z1);
      const pB = new THREE.Vector3(br.x2, 1.2, br.z2);
      movers.push({
        mesh: bridgeWalker,
        points: k === 0 ? [pA, pB] : [pB, pA],
        currentIdx: 0,
        progress: (bIdx * 0.13 + k * 0.5) % 1,
        speed: 0.0042 + (k * 0.0008)
      });
    }
  });
}

// 每幀更新玩家點擊移動、碰撞檢查、考題點感應、MP 同步與走路動畫的函式
function updatePlayer(dt) {
  if (!playerState) return;
  const d = playerState.userData;

  if (playerState.isMoving && playerState.targetPos) {
    const cur = playerState.mesh.position;
    const dx = playerState.targetPos.x - cur.x;
    const dz = playerState.targetPos.z - cur.z;
    const dist = Math.hypot(dx, dz);
    const moveSpeed = 11.5 * dt;

    if (dist <= moveSpeed) {
      if (isPointWalkable(playerState.targetPos.x, playerState.targetPos.z)) {
        const safeFinal = resolveTreeCollisions(playerState.targetPos.x, playerState.targetPos.z, 0.65);
        cur.x = safeFinal.x;
        cur.z = safeFinal.z;
      }
      playerState.isMoving = false;
      playerState.targetPos = null;
      syncPlayerMoveToServer(true);
    } else {
      const stepX = cur.x + (dx / dist) * moveSpeed;
      const stepZ = cur.z + (dz / dist) * moveSpeed;
      if (!isPointWalkable(stepX, stepZ)) {
        playerState.isMoving = false;
        playerState.targetPos = null;
        syncPlayerMoveToServer(true);
      } else {
        const collided = resolveTreeCollisions(stepX, stepZ, 0.65);
        if (!isPointWalkable(collided.x, collided.z)) {
          playerState.isMoving = false;
          playerState.targetPos = null;
          syncPlayerMoveToServer(true);
        } else {
          cur.x = collided.x;
          cur.z = collided.z;
          playerState.mesh.lookAt(playerState.targetPos.x, cur.y, playerState.targetPos.z);
          syncPlayerMoveToServer(false);
        }
      }
    }

    playerState.walkCycle += dt * 10;
    const swing = Math.sin(playerState.walkCycle) * 0.55;
    d.leftLegPivot.rotation.x = swing;
    d.rightLegPivot.rotation.x = -swing;
    d.leftArmPivot.rotation.x = -swing;
    d.rightArmPivot.rotation.x = swing;
    if (d.petMesh) {
      d.petMesh.position.y = Math.abs(Math.sin(playerState.walkCycle * 1.4)) * 0.08;
      d.petMesh.rotation.z = Math.sin(playerState.walkCycle) * 0.12;
    }
  } else {
    d.leftLegPivot.rotation.x *= 0.8;
    d.rightLegPivot.rotation.x *= 0.8;
    d.leftArmPivot.rotation.x *= 0.8;
    d.rightArmPivot.rotation.x *= 0.8;
    if (d.petMesh) {
      d.petMesh.position.y *= 0.8;
    }
  }

  checkQuizProximity();
}

// 每幀更新天空中飛鳥的位置與拍翅動畫的函式
function updateSkyBirds(time) {
  skyBirds.forEach((b, idx) => {
    const angle = time * b.angularSpeed + b.phase;
    b.mesh.position.x = Math.cos(angle) * b.radius;
    b.mesh.position.z = b.centerZ + Math.sin(angle) * b.radius;
    b.mesh.position.y = b.height + Math.sin(time * 2 + idx) * 1.2;

    const nextAngle = angle + 0.05;
    const nextX = Math.cos(nextAngle) * b.radius;
    const nextZ = b.centerZ + Math.sin(nextAngle) * b.radius;
    b.mesh.lookAt(nextX, b.mesh.position.y, nextZ);

    const flap = Math.sin(time * 10 + idx * 1.4) * 0.55;
    b.leftWingPivot.rotation.z = flap;
    b.rightWingPivot.rotation.z = -flap;
  });
}

// 每幀更新所有路人、動物、舞台表演者、10位觀眾、玩家、遠端玩家與飛鳥動畫的函式
function updateMovers(time, dt = 0.016) {
  movers.forEach((m, idx) => {
    const pStart = m.points[m.currentIdx];
    const nextIdx = (m.currentIdx + 1) % m.points.length;
    const pEnd = m.points[nextIdx];

    const dist = pStart.distanceTo(pEnd);
    m.progress += (m.speed * 15) / Math.max(dist, 0.1);

    if (m.progress >= 1) {
      m.progress = 0;
      m.currentIdx = nextIdx;
    }

    m.mesh.position.lerpVectors(pStart, pEnd, m.progress);
    m.mesh.lookAt(pEnd);

    const data = m.mesh.userData;
    if (data && data.leftLegPivot) {
      const swing = Math.sin(time * 8 + idx * 1.3) * 0.55;
      data.leftLegPivot.rotation.x = swing;
      data.rightLegPivot.rotation.x = -swing;
      data.leftArmPivot.rotation.x = -swing;
      data.rightArmPivot.rotation.x = swing;

      if (data.petMesh) {
        data.petMesh.position.y = Math.abs(Math.sin(time * 12 + idx)) * 0.08;
        data.petMesh.rotation.z = Math.sin(time * 10) * 0.12;
      }
    }
  });

  animals.forEach((a, idx) => {
    const pStart = a.points[a.currentIdx];
    const nextIdx = (a.currentIdx + 1) % a.points.length;
    const pEnd = a.points[nextIdx];

    const dist = pStart.distanceTo(pEnd);
    a.progress += (a.speed * 15) / Math.max(dist, 0.1);

    if (a.progress >= 1) {
      a.progress = 0;
      a.currentIdx = nextIdx;
    }

    a.mesh.position.lerpVectors(pStart, pEnd, a.progress);
    a.mesh.lookAt(pEnd);

    const legSwing = Math.sin(time * 5 + idx * 1.7) * 0.35;
    a.legPivots.forEach((pivot, lIdx) => {
      const sign = (lIdx % 2 === 0) ? 1 : -1;
      pivot.rotation.x = legSwing * sign;
    });

    if (a.headPivot) {
      a.headPivot.rotation.x = Math.sin(time * 3 + idx) * 0.12;
    }

    if (a.trunkPivot) {
      a.trunkPivot.rotation.x = Math.sin(time * 4 + idx) * 0.25;
    }
  });

  performers.forEach(p => {
    const beat = Math.sin(time * 7 + p.phase);
    p.mesh.position.x = p.baseX + Math.sin(time * 3 + p.phase) * 0.65;
    p.mesh.position.y = 0.98 + Math.abs(beat) * 0.14;
    p.userData.leftLegPivot.rotation.x = beat * 0.48;
    p.userData.rightLegPivot.rotation.x = -beat * 0.48;
    p.userData.leftArmPivot.rotation.x = -beat * 0.9 - 0.55;
    p.userData.rightArmPivot.rotation.x = beat * 0.9 - 0.55;
  });

  audience.forEach(v => {
    const cheer = Math.sin(time * 6 + v.phase);
    v.mesh.position.y = v.baseY + Math.abs(cheer) * 0.08;
    v.userData.leftArmPivot.rotation.x = -0.8 + cheer * 0.55;
    v.userData.rightArmPivot.rotation.x = -0.8 - cheer * 0.55;
    v.userData.leftLegPivot.rotation.x = cheer * 0.22;
    v.userData.rightLegPivot.rotation.x = -cheer * 0.22;
  });

  updatePlayer(dt);
  updateRemotePlayers(dt);
  updateSkyBirds(time);
}