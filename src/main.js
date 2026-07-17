// ============================================================
// 3D 跳一跳 —— 按住蓄力，松开起跳，落在下一个平台得分
// Three.js r160，无构建步骤，直接以 ES Module 运行
// ============================================================
import * as THREE from 'three';

// ------------------------- 可调参数 -------------------------
const CFG = {
  maxHold: 1.2,          // 蓄满所需秒数
  minJump: 1.0,          // 最小跳跃距离
  maxJump: 7.0,          // 最大跳跃距离
  jumpDurBase: 0.4,      // 跳跃基础时长
  jumpDurScale: 0.3,     // 蓄力对时长的加成
  jumpHBase: 1.5,        // 基础跳跃高度
  jumpHScale: 1.0,       // 蓄力对高度的加成
  edgeTol: 0.12,         // 落点容差（边缘宽松度）
  centerTol: 0.35,       // 命中中心奖励判定半径
  camOffset: new THREE.Vector3(6.4, 7.2, 6.4),
  colors: [0xf56c6c, 0xe6a23c, 0x67c23a, 0x409eff, 0x9b59b6,
           0x1abc9c, 0xf39c12, 0xec87bf, 0x5c8d89, 0x7c94b6],
};

// ------------------------- 基础场景 -------------------------
const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xcfe8f5, 26, 70);

const camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 0.1, 300);

// 渐变天空球（跟随相机）
const sky = new THREE.Mesh(
  new THREE.SphereGeometry(120, 24, 16),
  new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      top: { value: new THREE.Color(0x6fb3e8) },
      bottom: { value: new THREE.Color(0xeaf6fd) },
    },
    vertexShader: `varying vec3 vP; void main(){ vP = position;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `varying vec3 vP; uniform vec3 top; uniform vec3 bottom;
      void main(){ float h = normalize(vP).y * .5 + .5;
      gl_FragColor = vec4(mix(bottom, top, smoothstep(.05, .7, h)), 1.0); }`,
  })
);
scene.add(sky);

// 灯光
scene.add(new THREE.HemisphereLight(0xffffff, 0x8fa8bf, 0.95));
const sun = new THREE.DirectionalLight(0xfff6e8, 1.6);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = sun.shadow.camera.bottom = -14;
sun.shadow.camera.right = sun.shadow.camera.top = 14;
sun.shadow.camera.far = 60;
sun.shadow.bias = -0.0015;
scene.add(sun, sun.target);

// ------------------------- 音效 -------------------------
const sfx = {};
for (const name of ['jump', 'land', 'bonus', 'fall', 'gameover', 'start']) {
  sfx[name] = `assets/audio/${name}.ogg`;
}
let muted = false;
function play(name, volume = 1) {
  if (muted) return;
  const a = new Audio(sfx[name]);
  a.volume = volume;
  a.play().catch(() => {});
}

// 程序化轻快 BGM（WebAudio 五声音阶琶音循环，无需音频文件）
const bgm = (() => {
  let ctx = null, timer = null, step = 0, master = null;
  const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5]; // C 大调五声
  const bass = [261.63, 196.0, 220.0, 174.61];
  const melody = [0, 2, 4, 3, 5, 4, 2, 1, 0, 2, 3, 4, 5, 3, 2, 4];
  function note(freq, t, dur, vol, type) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(master);
    o.start(t); o.stop(t + dur + 0.05);
  }
  return {
    start() {
      if (ctx || muted) return;
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain();
      master.gain.value = 0.16;
      master.connect(ctx.destination);
      timer = setInterval(() => {
        if (muted) return;
        const t = ctx.currentTime + 0.05;
        note(scale[melody[step % melody.length]], t, 0.5, 0.5, 'triangle');
        if (step % 4 === 0) note(bass[(step / 4 | 0) % bass.length], t, 0.9, 0.5, 'sine');
        step++;
      }, 240);
    },
    toggle(m) { if (master) master.gain.value = m ? 0 : 0.16; },
  };
})();

// ------------------------- 游戏对象 -------------------------
const world = new THREE.Group();
scene.add(world);

// 小人
const player = new THREE.Group();
const playerMat = new THREE.MeshStandardMaterial({ color: 0xfefefe, roughness: 0.5 });
const body = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.34, 0.72, 24), playerMat);
body.position.y = 0.36;
const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 24, 18), playerMat);
head.position.y = 0.98;
const eyeMat = new THREE.MeshStandardMaterial({ color: 0x2b3a4a, roughness: 0.4 });
for (const s of [-1, 1]) {
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), eyeMat);
  eye.position.set(0.11 * s, 1.02, 0.26);
  player.add(eye);
}
body.castShadow = head.castShadow = true;
player.add(body, head);
world.add(player);

// 平台
const platforms = [];
function makePlatform(cx, cz) {
  const isCyl = Math.random() < 0.3;
  const size = 0.9 + Math.random() * 0.5; // 半宽 / 半径
  const color = CFG.colors[Math.floor(Math.random() * CFG.colors.length)];
  const geo = isCyl
    ? new THREE.CylinderGeometry(size, size, 1.2, 36)
    : new THREE.BoxGeometry(size * 2, 1.2, size * 2);
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.65, metalness: 0.05 });
  const m = new THREE.Mesh(geo, mat);
  m.position.set(cx, -0.6, cz);
  m.receiveShadow = m.castShadow = true;
  world.add(m);
  const p = { mesh: m, x: cx, z: cz, size, isCyl };
  platforms.push(p);
  return p;
}

function spawnNext() {
  const cur = platforms[platforms.length - 1];
  const size = 0.9 + Math.random() * 0.5;
  const gap = 1.3 + Math.random() * 2.6;
  const dist = cur.size + size + gap;
  const alongX = Math.random() < 0.5;
  return makePlatform(
    alongX ? cur.x + dist : cur.x,
    alongX ? cur.z : cur.z + dist
  );
}

// ------------------------- 游戏状态 -------------------------
let state = 'idle'; // idle | charging | jumping | falling | over
let score = 0;
let best = +(localStorage.getItem('jump3d_best') || 0);
let holdStart = 0, power = 0;
let jump = null; // { start, dir, dist, dur, h, t, axis }
let fallVel = 0;
let camFocus = new THREE.Vector3();

const $ = id => document.getElementById(id);
$('best').textContent = `最高分 ${best}`;

function currentPlatform() { return platforms[0]; }
function nextPlatform() { return platforms[1]; }

function reset() {
  // 清空平台
  for (const p of platforms) {
    world.remove(p.mesh);
    p.mesh.geometry.dispose(); p.mesh.material.dispose();
  }
  platforms.length = 0;

  makePlatform(0, 0);
  spawnNext();
  player.position.set(0, 0, 0);
  player.rotation.set(0, 0, 0);
  player.scale.set(1, 1, 1);
  player.visible = true;

  score = 0; power = 0; jump = null;
  state = 'idle';
  $('score').textContent = '0';
  $('overlay').classList.remove('show');
  $('power-wrap').classList.remove('show');
  camFocus.set(2.5, 0, 2.5);
  updateCamera(1);
}

// ------------------------- 输入 -------------------------
function pressStart(e) {
  if (e.target.closest('#restart') || e.target.closest('#mute')) return;
  if (e.cancelable) e.preventDefault();
  if (state !== 'idle') return;
  state = 'charging';
  holdStart = performance.now();
  $('power-wrap').classList.add('show');
  bgm.start();
}

function pressEnd() {
  if (state !== 'charging') return;
  const hold = (performance.now() - holdStart) / 1000;
  power = Math.min(1, hold / CFG.maxHold);
  $('power-wrap').classList.remove('show');
  $('power-bar').style.width = '0%';
  $('hint').classList.add('hidden');

  // 朝向下一个平台方向起跳
  const cur = currentPlatform(), nxt = nextPlatform();
  const dir = new THREE.Vector3(nxt.x - cur.x, 0, nxt.z - cur.z).normalize();
  const dist = CFG.minJump + power * (CFG.maxJump - CFG.minJump);
  jump = {
    start: player.position.clone(),
    dir,
    dist,
    dur: CFG.jumpDurBase + power * CFG.jumpDurScale,
    h: CFG.jumpHBase + power * CFG.jumpHScale,
    t: 0,
    axis: new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), dir).normalize(),
  };
  state = 'jumping';
  play('jump', 0.9);
}

addEventListener('pointerdown', pressStart);
addEventListener('pointerup', pressEnd);
addEventListener('pointercancel', pressEnd);
addEventListener('keydown', e => {
  if (e.code === 'Space' && !e.repeat) {
    if (state === 'over') { reset(); return; }
    pressStart(e);
  }
});
addEventListener('keyup', e => { if (e.code === 'Space') pressEnd(); });
addEventListener('contextmenu', e => e.preventDefault());

$('restart').addEventListener('click', () => { play('start', 0.8); reset(); });
$('mute').addEventListener('click', () => {
  muted = !muted;
  $('mute').textContent = muted ? '🔇' : '🔊';
  bgm.toggle(muted);
});

// ------------------------- 判定与流程 -------------------------
function onLanded() {
  const nxt = nextPlatform(), cur = currentPlatform();
  const { x, z } = player.position;
  const inNext = nxt.isCyl
    ? Math.hypot(x - nxt.x, z - nxt.z) <= nxt.size + CFG.edgeTol
    : Math.abs(x - nxt.x) <= nxt.size + CFG.edgeTol && Math.abs(z - nxt.z) <= nxt.size + CFG.edgeTol;

  if (inNext) {
    const dCenter = Math.hypot(x - nxt.x, z - nxt.z);
    const isCenter = dCenter <= CFG.centerTol;
    score += isCenter ? 2 : 1;
    $('score').textContent = score;
    showPopup(isCenter ? '+2' : '+1', nxt);
    play(isCenter ? 'bonus' : 'land', 0.9);

    // 弹一下小动画
    squashTime = 0.18;

    // 平台队列前移，移除身后旧平台
    platforms.shift();
    world.remove(cur.mesh);
    cur.mesh.geometry.dispose(); cur.mesh.material.dispose();
    spawnNext();

    state = 'idle';
    if (score > best) {
      best = score;
      localStorage.setItem('jump3d_best', best);
      $('best').textContent = `最高分 ${best}`;
    }
    return;
  }

  // 落回当前平台：不加分，继续
  const inCur = cur.isCyl
    ? Math.hypot(x - cur.x, z - cur.z) <= cur.size + CFG.edgeTol
    : Math.abs(x - cur.x) <= cur.size + CFG.edgeTol && Math.abs(z - cur.z) <= cur.size + CFG.edgeTol;
  if (inCur) {
    state = 'idle';
    play('land', 0.5);
    squashTime = 0.15;
    return;
  }

  // 掉落
  state = 'falling';
  fallVel = 0;
  play('fall', 0.9);
}

function gameOver() {
  state = 'over';
  player.visible = false;
  play('gameover', 0.9);
  $('final-score').textContent = score;
  $('final-best').textContent = `最高分 ${best}`;
  $('overlay').classList.add('show');
}

function showPopup(text, platform) {
  const v = new THREE.Vector3(platform.x, 1.2, platform.z).project(camera);
  const el = document.createElement('div');
  el.className = 'popup';
  el.textContent = text;
  el.style.left = `${(v.x * 0.5 + 0.5) * innerWidth}px`;
  el.style.top = `${(-v.y * 0.5 + 0.5) * innerHeight}px`;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 950);
}

// ------------------------- 相机 -------------------------
function updateCamera(snap = 0) {
  const cur = currentPlatform(), nxt = nextPlatform();
  const target = new THREE.Vector3(
    (cur.x + nxt.x) / 2, 0, (cur.z + nxt.z) / 2
  );
  if (snap) camFocus.copy(target);
  camera.position.copy(camFocus).add(CFG.camOffset);
  camera.lookAt(camFocus.x, 0.6, camFocus.z);
  sun.position.set(camFocus.x + 8, 14, camFocus.z + 5);
  sun.target.position.set(camFocus.x, 0, camFocus.z);
  sky.position.copy(camera.position);
}

// ------------------------- 主循环 -------------------------
let squashTime = 0;
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  update(dt);
  renderer.render(scene, camera);
}

function update(dt) {
  if (state === 'charging') {
    const hold = (performance.now() - holdStart) / 1000;
    power = Math.min(1, hold / CFG.maxHold);
    $('power-bar').style.width = `${power * 100}%`;
    // 压扁蓄力动画
    player.scale.set(1 + power * 0.25, 1 - power * 0.45, 1 + power * 0.25);
  }

  if (state === 'jumping' && jump) {
    jump.t += dt / jump.dur;
    const t = Math.min(jump.t, 1);
    player.position.x = jump.start.x + jump.dir.x * jump.dist * t;
    player.position.z = jump.start.z + jump.dir.z * jump.dist * t;
    player.position.y = 4 * jump.h * t * (1 - t);
    player.setRotationFromAxisAngle(jump.axis, Math.PI * 2 * t);
    if (jump.t >= 1) {
      player.position.y = 0;
      player.rotation.set(0, 0, 0);
      player.scale.set(1, 1, 1);
      jump = null;
      onLanded();
    }
  }

  if (state === 'falling') {
    fallVel += 22 * dt;
    player.position.y -= fallVel * dt;
    player.rotation.x += 3 * dt;
    if (player.position.y < -9) gameOver();
  }

  // 落地挤压回弹
  if (squashTime > 0 && state === 'idle') {
    squashTime -= dt;
    const k = Math.max(0, squashTime) / 0.18;
    player.scale.set(1 + 0.2 * k, 1 - 0.3 * k, 1 + 0.2 * k);
    if (squashTime <= 0) player.scale.set(1, 1, 1);
  }

  // 相机平滑跟随
  const cur = currentPlatform(), nxt = nextPlatform();
  if (cur && nxt) {
    const tx = (cur.x + nxt.x) / 2, tz = (cur.z + nxt.z) / 2;
    const k = 1 - Math.exp(-4.5 * dt);
    camFocus.x += (tx - camFocus.x) * k;
    camFocus.z += (tz - camFocus.z) * k;
    updateCamera();
  }

}

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

reset();
animate();

// 自动化测试钩子：?testjump=1 精确跳中心得分；?testfall=1 蓄满力必掉落
const params = new URLSearchParams(location.search);
if (params.has('testjump') || params.has('testfall')) {
  setTimeout(() => {
    const cur = currentPlatform(), nxt = nextPlatform();
    const centerDist = Math.hypot(nxt.x - cur.x, nxt.z - cur.z);
    let need = (centerDist - CFG.minJump) / (CFG.maxJump - CFG.minJump);
    if (params.has('testfall')) need = 1;
    const holdMs = Math.min(1, Math.max(0, need)) * CFG.maxHold * 1000;
    pressStart({ target: document.body, cancelable: false });
    setTimeout(() => {
      pressEnd();
      // 手动步进直到落地/掉落结束（无头环境不依赖 rAF）
      for (let i = 0; i < 900 && state !== 'idle' && state !== 'over'; i++) update(1 / 60);
      document.title = `RESULT score=${score} state=${state}`;
    }, holdMs);
  }, 600);
}
