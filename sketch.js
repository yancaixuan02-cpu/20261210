// 宣告 Three.js 核心變數：場景、透視攝影機、渲染器、軌道控制器
var scene, camera, renderer, controls;
// 宣告變數記錄基礎攝影機距離，用來配合滑鼠滾輪改變 viewSize 進行縮放
var viewSize = 104;
// 宣告射線投射器與滑鼠二維向量，用於偵測點擊移動位置
var raycaster, pointerNDC;
// 宣告變數記錄滑鼠按下時的螢幕座標，以區分「點擊移動」與「拖曳旋轉」
var pointerDownPos = { x: 0, y: 0 };
// 宣告變數記錄上一幀毫秒時間以計算 dt
var lastMillis = 0;

// p5.js 的初始化設定函式
function setup() {
  // 隱藏 p5.js 預設的 2D 畫布，因為我們要直接使用 Three.js 的 WebGL 畫布
  noCanvas();

  // 建立 Three.js 3D 場景物件
  scene = new THREE.Scene();
  // 設定天空背景色為柔和的淺天藍色
  scene.background = new THREE.Color(0xD6EAF8);
  // 加入淡藍色距離霧氣，讓遠方水面與天空自然融合
  scene.fog = new THREE.FogExp2(0xD6EAF8, 0.0042);

  // 建立透視攝影機 (初始視角 35 度、長寬比、近裁剪面 0.1、遠裁剪面 1000)
  camera = new THREE.PerspectiveCamera(35, window.innerWidth / window.innerHeight, 0.1, 1000);
  // 設定攝影機初始位置在場景右上方約 45 度俯視角
  camera.position.set(viewSize * 0.7, viewSize * 0.7, viewSize * 0.7);
  // 讓攝影機鏡頭對準場景中心點 (0, 0, 0)
  camera.lookAt(0, 0, 0);

  // 建立 WebGL 渲染器並開啟抗鋸齒讓邊緣平滑
  renderer = new THREE.WebGLRenderer({ antialias: true });
  // 設定渲染器輸出尺寸為整個瀏覽器視窗大小
  renderer.setSize(window.innerWidth, window.innerHeight);
  // 設定裝置像素比以支援高解析度螢幕
  renderer.setPixelRatio(window.devicePixelRatio);
  // 啟用渲染器的陰影貼圖功能
  renderer.shadowMap.enabled = true;
  // 設定陰影類型為 PCFSoftShadowMap 以產生柔和陰影
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  // 將 Three.js 產生的畫布元素附加到網頁 body 中
  document.body.appendChild(renderer.domElement);

  // 初始化軌道控制器 (OrbitControls) 綁定攝影機與畫布
  controls = new THREE.OrbitControls(camera, renderer.domElement);
  // 啟用阻尼慣性效果讓旋轉更滑順
  controls.enableDamping = true;
  // 設定阻尼係數
  controls.dampingFactor = 0.05;
  // 停用控制器內建的滾輪縮放，改由下方自訂的 viewSize 邏輯精準控制
  controls.enableZoom = false;
  // 限制攝影機垂直旋轉最大角度，避免視角穿入水面底下
  controls.maxPolarAngle = Math.PI / 2 - 0.05;
  // 指定滑鼠左鍵為旋轉視角功能
  controls.mouseButtons = {
    LEFT: THREE.MOUSE.ROTATE,
    MIDDLE: THREE.MOUSE.DOLLY,
    RIGHT: THREE.MOUSE.PAN
  };

  // 初始化射線投射器與滑鼠標準化座標
  raycaster = new THREE.Raycaster();
  pointerNDC = new THREE.Vector2();

  // 呼叫設定場景燈光與柔和陰影的函式
  setupLights();
  // 呼叫 scene.js 中的函式建立場景與 5 個數學考題點
  buildScene(scene);

  // 綁定角色設定表單的「開始遊戲」事件
  bindPlayerSetupUI();
  // 綁定數學選擇題彈窗按鈕事件
  bindQuizModalUI();
  // 綁定畫布點擊移動事件
  bindClickToMoveEvents();
  // 監聽瀏覽器視窗大小改變事件
  window.addEventListener('resize', onWindowResize);
}

// 綁定遊戲開始角色設定面板的函式
function bindPlayerSetupUI() {
  const modal = document.getElementById('player-setup-modal');
  const startBtn = document.getElementById('start-game-btn');
  if (!startBtn || !modal) return;

  startBtn.addEventListener('click', () => {
    const nickname = document.getElementById('player-nickname').value.trim() || '探險家';
    const gender = document.getElementById('player-gender').value;
    const shirtHex = document.getElementById('player-shirt').value;
    const hairHex = document.getElementById('player-hair').value;
    const hasBackpack = document.getElementById('player-backpack').value === 'true';
    const hasPet = document.getElementById('player-pet').value === 'true';

    spawnPlayerCharacter(scene, {
      nickname,
      gender,
      shirtColor: parseInt(shirtHex.replace('#', ''), 16),
      hairColor: parseInt(hairHex.replace('#', ''), 16),
      hasBackpack,
      hasPet
    });

    modal.style.display = 'none';
  });
}

// 綁定數學選擇題四個選項與關閉按鈕事件
function bindQuizModalUI() {
  const optBtns = document.querySelectorAll('.quiz-opt-btn');
  optBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const idx = parseInt(btn.getAttribute('data-idx'), 10);
      submitQuizAnswer(idx);
    });
  });

  const closeBtn = document.getElementById('close-quiz-btn');
  const modal = document.getElementById('quiz-modal');
  if (closeBtn && modal) {
    closeBtn.addEventListener('click', () => {
      modal.style.display = 'none';
      activeQuizIndex = null;
    });
  }
}

// 綁定滑鼠點擊移動事件的函式
function bindClickToMoveEvents() {
  const dom = renderer.domElement;
  dom.addEventListener('pointerdown', (e) => {
    pointerDownPos.x = e.clientX;
    pointerDownPos.y = e.clientY;
  });

  dom.addEventListener('pointerup', (e) => {
    const setupModal = document.getElementById('player-setup-modal');
    const quizModal = document.getElementById('quiz-modal');
    if (setupModal && setupModal.style.display !== 'none') return;
    if (quizModal && quizModal.style.display === 'flex') return;
    if (e.button !== 0) return;

    const movedDist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
    if (movedDist > 6) return;

    const rect = dom.getBoundingClientRect();
    pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    raycaster.setFromCamera(pointerNDC, camera);
    const hits = raycaster.intersectObjects(walkableMeshes, false);
    if (hits.length > 0) {
      setPlayerMoveTarget(hits[0].point);
      return;
    }
    const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.2);
    const planePt = new THREE.Vector3();
    if (raycaster.ray.intersectPlane(groundPlane, planePt)) {
      setPlayerMoveTarget(planePt);
    }
  });
}

// 設定場景照明與柔和陰影的函式
function setupLights() {
  const hemiLight = new THREE.HemisphereLight(0xFFFFFF, 0x89CFF0, 0.65);
  scene.add(hemiLight);

  const dirLight = new THREE.DirectionalLight(0xFFFDF5, 0.95);
  dirLight.position.set(50, 82, 44);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.width = 2048;
  dirLight.shadow.mapSize.height = 2048;
  const d = 92;
  dirLight.shadow.camera.left = -d;
  dirLight.shadow.camera.right = d;
  dirLight.shadow.camera.top = d;
  dirLight.shadow.camera.bottom = -d;
  dirLight.shadow.camera.near = 1;
  dirLight.shadow.camera.far = 230;
  dirLight.shadow.bias = -0.0005;
  scene.add(dirLight);
}

// p5.js 的每幀重複執行繪圖迴圈
function draw() {
  const now = millis();
  const dt = lastMillis > 0 ? Math.min((now - lastMillis) * 0.001, 0.05) : 0.016;
  lastMillis = now;
  const time = now * 0.001;

  updateMovers(time, dt);
  controls.update();
  renderer.render(scene, camera);
}

// p5.js 的滑鼠移動事件：游標上下移動改變攝影機視角 (FOV) 由 50 度到 20 度
function mouseMoved() {
  if (!camera) return;
  let targetFov = map(mouseY, 0, windowHeight, 50, 20, true);
  camera.fov = targetFov;
  camera.updateProjectionMatrix();
}

// p5.js 的滑鼠滾輪事件：改變 viewSize 進行場景縮放
function mouseWheel(event) {
  if (!camera) return;
  viewSize += event.delta * 0.04;
  viewSize = constrain(viewSize, 20, 180);
  const dir = new THREE.Vector3().subVectors(camera.position, controls.target).normalize();
  camera.position.copy(controls.target).addScaledVector(dir, viewSize);
  return false;
}

// 視窗尺寸變更時同步更新攝影機比例與渲染器大小的函式
function onWindowResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}