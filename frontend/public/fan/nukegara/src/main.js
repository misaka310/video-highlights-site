import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {buildWorld, C, TANKS} from './world.js'
import {Dotitao, makeHusk, huskMaterial, damp} from './actor.js'
import {makePost} from './post.js'
import {Sound} from './audio.js'
import {LOGS, CARDS} from './text.js'

const $ = q => document.querySelector(q), V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const store = {vol: .8, bri: 1, sen: 1, qua: 'auto', night: 0, ends: [], ...(() => { try { return JSON.parse(localStorage.nukegara || '{}') } catch { return {} } })()}
{ // 壊れた保存値は既定へ戻す
  const num = (k, a, b, d) => { if (!Number.isFinite(store[k]) || store[k] < a || store[k] > b) store[k] = d }; num('vol', 0, 1, .8); num('bri', .6, 1.8, 1); num('sen', .3, 2.2, 1); num('night', 0, 2, 0); store.night |= 0; if (!['auto', 'high', 'mid', 'low'].includes(store.qua)) store.qua = 'auto'; if (!Array.isArray(store.ends)) store.ends = []
}
const save = () => { try { localStorage.nukegara = JSON.stringify(store) } catch {} }
const fail = e => { console.error(e); $('#start').textContent = '読み込みに失敗しました。再読み込みしてください' }

// ---------------------------------------------------------------- 準備
const r = new T.WebGLRenderer({canvas: $('#view'), powerPreference: 'high-performance', antialias: false})
r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap; r.toneMapping = T.NoToneMapping
const scene = new T.Scene(), cam = new T.PerspectiveCamera(66, 1, .04, 60); cam.rotation.order = 'YXZ'; scene.add(cam)
scene.background = new T.Color(0x020405); scene.fog = new T.FogExp2(0x071110, .05)
const snd = new Sound(), tex = {}
async function textures() {
  const L = new T.TextureLoader(), jobs = []
  const get = (k, f, srgb, rep = true) => jobs.push(L.loadAsync('assets/tex/' + f).then(t => { if (srgb) t.colorSpace = T.SRGBColorSpace; if (rep) t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; tex[k] = t }))
  for (const n of ['tile', 'floor', 'rust', 'scale']) { get(n, n + '.jpg', true); get(n + '_n', n + '_n.jpg'); get(n + '_r', n + '_r.jpg') }
  get('leaves', 'leaves.webp', true, false); get('mural', 'mural.jpg', true, false); get('paper', 'paper.jpg', true, false); get('poster', 'poster.jpg', true, false); await Promise.all(jobs)
  const cv = (w, h, f, srgb) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); if (srgb) t.colorSpace = T.SRGBColorSpace; return t }
  const dab = (g, x, y, R, stops) => { const q = g.createRadialGradient(x, y, 0, x, y, R); for (const [a, c] of stops) q.addColorStop(a, c); g.fillStyle = q; g.fillRect(x - R, y - R, R * 2, R * 2) }
  tex.puff = cv(128, 128, (g, w) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, w); g.globalCompositeOperation = 'lighter'; for (let i = 0; i < 26; i++) dab(g, w * (.5 + (Math.random() - .5) * .42), w * (.5 + (Math.random() - .5) * .42), w * (.12 + Math.random() * .16), [[0, 'rgba(255,255,255,.17)'], [1, 'rgba(255,255,255,0)']]) })
  tex.cookie = cv(512, 512, (g, w) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, w)
    dab(g, w / 2, w / 2, w / 2, [[0, 1], [.16, .95], [.24, .62], [.4, .5], [.55, .4], [.62, .47], [.7, .2], [.86, .07], [1, 0]].map(([a, b]) => [a, `rgb(${255 * b | 0},${250 * b | 0},${238 * b | 0})`]))
    g.globalAlpha = .1; g.fillStyle = '#000'; for (let i = 0; i < 40; i++) { g.beginPath(); g.arc(Math.random() * w, Math.random() * w, Math.random() * 14, 0, 7); g.fill() }
  })
  tex.grime = cv(512, 512, (g, w) => {
    for (let i = 0; i < 900; i++) { const e = Math.random(), y = e < .5 ? w - Math.random() ** 2 * 150 : e < .75 ? Math.random() ** 2 * 80 : Math.random() * w; dab(g, Math.random() * w, y, 6 + Math.random() * 34, [[0, `rgba(120,135,110,${e < .75 ? .07 : .018})`], [1, 'rgba(120,135,110,0)']]) }
    g.lineCap = 'round'; for (let i = 0; i < 46; i++) { const x = Math.random() * w, y = Math.random() * w * .6; g.strokeStyle = `rgba(150,170,150,${.03 + Math.random() * .07})`; g.lineWidth = 1 + Math.random() * 3; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.random() * 3, y + 40 + Math.random() * 230); g.stroke() }
    for (const [x, y, m, tilt] of [[.4, .47, 1, -.15], [.6, .45, -1, .2]]) { g.save(); g.translate(x * w, y * w); g.rotate(tilt); g.scale(m * .72, .72); g.fillStyle = 'rgba(196,210,196,.16)'; g.beginPath(); g.ellipse(0, 0, 8, 10, 0, 0, 7); g.fill(); for (const [a, l, d] of [[-.42, 9, 15], [-.14, 10.5, 18], [.12, 10, 17.5], [.38, 8, 15]]) { g.save(); g.rotate(a); g.beginPath(); g.ellipse(0, -d - l * .35, 2.1, l * .78, 0, 0, 7); g.fill(); g.restore() } g.save(); g.rotate(-1.15); g.beginPath(); g.ellipse(0, -13, 2.3, 7, 0, 0, 7); g.fill(); g.restore(); const q = g.createLinearGradient(0, 6, 0, 90); q.addColorStop(0, 'rgba(196,210,196,.09)'); q.addColorStop(1, 'rgba(196,210,196,0)'); g.fillStyle = q; g.fillRect(-6, 6, 13, 84); g.restore() }
  }, true)
}
function envMap() {
  const s = new T.Scene(), p = new T.PMREMGenerator(r); s.background = new T.Color(0x0a1312)
  const b = (c, i, w, h, x, y, z) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({color: new T.Color(c).multiplyScalar(i), side: 2})); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m) }
  b(0x9fd0d0, 2.2, 3, 5, -2, 6, -3); b(0xffa060, 2.5, 1, 2, 5, 0, 2); b(0x7fd0a0, 1.6, 4, .5, 0, 1, 6); b(0x40605c, .8, 8, 3, -6, 0, 0); return p.fromScene(s, .03).texture
}

let W, her, post, coil, cagedLamp, flash, flashFill, heatSpot, moon, hemi, huskMat, stage; const husks = {}, pool = [], lampDir = V(0, 0, -1)
async function init() {
  const G3 = new GLTFLoader(); let done = 0; const st = $('#start'), prog = p => p.then(x => { st.textContent = `読み込んでいます　${Math.round(++done / 5 * 100)}％`; return x })
  const [, , , g1, g2] = await Promise.all([prog(textures()), prog(document.fonts.load('40px "Shippori Mincho"', '蛇脱殻A').then(() => document.fonts.ready)), prog(snd.load()), prog(G3.loadAsync('assets/dotitao.glb')), prog(G3.loadAsync('assets/husk.glb'))])
  scene.environment = envMap(); scene.environmentIntensity = .32
  W = buildWorld(scene, tex)
  hemi = new T.HemisphereLight(0x5f8d92, 0x1c1a14, .16); scene.add(hemi)
  moon = new T.DirectionalLight(0x7fb0c4, .22); moon.position.set(-4, 9, -34); moon.target.position.set(1, 0, C.z); scene.add(moon, moon.target)
  heatSpot = new T.SpotLight(0xff7048, 46, 7, .72, .75, 1.6); heatSpot.position.set(0, 3.05, C.z); heatSpot.target.position.set(0, 0, C.z); heatSpot.castShadow = true; heatSpot.shadow.mapSize.set(1024, 1024); heatSpot.shadow.bias = -.0006; heatSpot.shadow.camera.near = .55; scene.add(heatSpot, heatSpot.target)
  flash = new T.SpotLight(0xffdcae, 0, 19, .56, .6, 1.2); flash.map = tex.cookie; flash.castShadow = true; flash.shadow.mapSize.set(1024, 1024); flash.shadow.bias = -.0007; flash.shadow.normalBias = .012; flash.shadow.camera.near = .25; scene.add(flash, flash.target)
  stage = new T.SpotLight(0xffc9a0, 0, 9, .34, .9, 1.4); scene.add(stage, stage.target)
  flashFill = new T.PointLight(0xffd9a8, 0, 3.4, 1.6); scene.add(flashFill)
  for (let i = 0; i < 6; i++) { const l = new T.PointLight(0xffffff, 0, 6, 1.7); l.userData = {e: null, v: 0}; pool.push(l); scene.add(l) }
  her = new Dotitao(scene, g1, tex, g2); her.onTongue = () => { if (her.visible && her.hp.distanceTo(cam.position) < 5) snd.play('tongue', {pos: her.hp, vol: .8}) }
  huskMat = huskMaterial(tex)
  const add = (k, x, z, yaw, pose, o = {}) => { const h = makeHusk(g2, huskMat, pose, o); h.group.position.set(x, o.y || 0, z); h.group.rotation.set(0, yaw, 0); h.group.visible = false; scene.add(h.group); return husks[k] = h.group }
  add('cage', .15, C.z + 1.62, .05, 'glass', {seed: 2, y: .14, head: [.1, .1, .16]})
  add('green', -3.6, C.z - 3.2, .7, 'slump', {seed: 3, jitter: .06, head: [.5, .2, .2]}); add('boiler', -11.3, -31.6, 1.2, 'reach', {seed: 4, jitter: .05, head: [.1, -.3, -.3]}); add('hall', .05, -1.35, 0, 'doll', {seed: 5, head: [0, 0, .24]})
  for (let i = 0; i < 9; i++) { const z = W.refs.railZ[i % 2], x = 10.7 + Math.floor(i / 2) * 1.12 + (i % 2) * .3; const o = add('rail' + i, x, z, (i % 2 ? Math.PI : 0) + Math.sin(i * 3) * .5, 'slump', {seed: i + 6, jitter: .12, y: .17, head: [.75, Math.sin(i) * .4, Math.sin(i * 2) * .25]}); o.scale.setScalar(.9 + i * .008) }
  { // 巻きつく胴
    const p = []; for (let i = 0; i <= 40; i++) { const a = i * .52, R = .5 + Math.sin(i * .9) * .05; p.push([Math.cos(a) * R, -1.5 + i * .062, Math.sin(a) * R * .92]) }
    coil = new T.Mesh(W.snakeGeo(p, .1, 420, 18, 34), new T.MeshStandardMaterial({map: tex.scale, normalMap: tex.scale_n, normalScale: new T.Vector2(1.2, 1.2), roughness: .45, color: 0xd6e6c8})); coil.visible = false; coil.frustumCulled = false; scene.add(coil)
  }
  { // 檻に置く灯り
    cagedLamp = new T.Group(); const b = new T.Mesh(new T.CylinderGeometry(.03, .025, .2, 16), new T.MeshStandardMaterial({color: 0x222622, metalness: .7, roughness: .4})); b.rotation.z = Math.PI / 2; const e = new T.Mesh(new T.SphereGeometry(.035, 12, 10), new T.MeshBasicMaterial({color: new T.Color(0xffd9a0).multiplyScalar(9)})); e.position.x = .11
    cagedLamp.add(b, e); cagedLamp.position.set(0, .47, C.z + .1); cagedLamp.visible = false; scene.add(cagedLamp); W.emitters.push({pos: V(.2, .75, C.z + .25), color: new T.Color(0xffce92), i: 0, range: 7, on: 1, id: 'placed'})
  }
  post = makePost(r, scene, cam); quality(store.qua === 'auto' ? 'high' : store.qua)
  toTitle(); tick(.016); flash.shadow.needsUpdate = heatSpot.shadow.needsUpdate = true; for (const h of Object.values(husks)) h.visible = true; coil.visible = true; await r.compileAsync(scene, cam); render(); for (const h of Object.values(husks)) h.visible = false; coil.visible = false
  document.body.dataset.ready = 1; st.disabled = false; labels(); last = performance.now(); r.setAnimationLoop(frame)
}
function labels() { $('#start').textContent = store.night ? 'はじめから' : '夜勤をはじめる'; $('#cont').hidden = !store.night; $('#cont').textContent = `つづきから（${['', '二日目', '三日目'][store.night]}）` }
// ---------------------------------------------------------------- 画面と画質
let Q = 'high', slow = 0, quick = 0, dyn = 1, cool = 0, frameN = 0
function resize() { const w = innerWidth, h = innerHeight; cam.aspect = w / h; cam.fov = cam.aspect < 1 ? 80 : 66; cam.updateProjectionMatrix(); const pr = Math.min(devicePixelRatio, {high: 1.5, mid: 1, low: .75}[Q]) * (Q === 'high' && w * h > 2.4e6 ? .85 : 1) * dyn; r.setPixelRatio(pr); r.setSize(w, h, false); if (post) { post.c.setPixelRatio(pr); post.c.setSize(w, h); post.u.asp.value = w / h } }
function quality(q) { Q = q; dyn = 1; const n = q === 'high' ? 4 : 0; for (const t of [post.c.renderTarget1, post.c.renderTarget2]) if (t.samples !== n) { t.samples = n; t.dispose() } pool.forEach((l, i) => l.visible = i < {high: 6, mid: 4, low: 3}[q]); flashFill.visible = q === 'high'; W.mistK = {high: 1, mid: .6, low: .35}[q]; for (const m of W.mists) m.geometry.instanceCount = Math.ceil(m.userData.n * W.mistK); post.ao.enabled = q === 'high'; post.bloom.enabled = q !== 'low'; const s = q === 'high' ? 1024 : 512; for (const l of [flash, heatSpot]) if (l.shadow.mapSize.x !== s) { l.shadow.mapSize.set(s, s); l.shadow.map?.dispose(); l.shadow.map = null } resize() }
addEventListener('resize', resize)
function autoQ(ms) { // 速度に合わせて画質段階、次に解像度を動かす
  if (store.qua !== 'auto' || document.hidden || ms > 700 || G.mode === 'card') return; cool -= ms
  slow = ms > 32 ? slow + ms : Math.max(0, slow - ms); quick = ms < 24 ? quick + ms : Math.max(0, quick - ms * 3); if (cool > 0) return
  if (slow > 1100) { slow = 0; cool = 900; if (Q === 'high') quality('mid'); else if (dyn > .8) { dyn = .75; resize() } else if (Q === 'mid') quality('low'); else if (dyn > .71) { dyn = Math.max(.7, dyn - .1); resize() } }
  else if (quick > 5000 && Q !== 'high' && dyn < 1) { quick = 0; cool = 4000; dyn = Math.min(1, dyn + .1); resize() }
}

// ---------------------------------------------------------------- 状態
const G = {mode: 'title', night: 0, step: 0, t: 0, heat: .35, lamp: false, hasLamp: false, pos: V(0, 1.55, 3.4), yaw: 0, pitch: 0, bob: 0, foot: 0, power: 1, cold: 0, fear: 0, fade: 1, fadeTo: 0, fadeK: 1.2, items: [], mist: [], hold: 0, valves: 0, got: 0, pull: null, exp: 1, hunts: 0, moved: 0, paused: false}
const keys = {}, inp = {x: 0, y: 0, act: false}; let timers = [], stepObj = null, last = 0
const after = (s, f) => timers.push({s, f})
let sayT = 0; const say = (s, d = 0) => { const e = $('#say'); e.textContent = s; e.classList.add('on'); sayT = d || 2.4 + s.length * .11 }
const task = s => { const e = $('#task'); e.textContent = s; e.classList.add('new'); after(6, () => e.classList.remove('new')) }
const show = (q, on) => $(q).classList.toggle('off', !on)
const em = id => W.emitters.find(e => e.id === id)
function flicker(n = 6, end = 1) { snd.play('fluor', {vol: .9}); for (let i = 0; i < n; i++) after(i * .11 + Math.random() * .05, () => G.power = i % 2 ? .9 : .06); after(n * .12 + .06, () => G.power = end) }

let wasLocked = false, ownExit = false; const unlock = () => { if (document.pointerLockElement) { ownExit = true; document.exitPointerLock() } }
// ---- 紙と札
let paperCb = null, cardCb = null, cardId = 0
function paper(html, cb) { G.reading = true; $('#sheet').innerHTML = html; show('#paper', true); snd.play('paper', {vol: .8}); paperCb = cb; unlock(); setTimeout(() => $('#closepaper').focus(), 50) }
$('#closepaper').onclick = () => { if (!G.reading) return; G.reading = false; G.released = true; show('#paper', false); snd.play('paper', {vol: .5, rate: 1.15}); lock(); const f = paperCb; paperCb = null; f?.() }
function lines(html, gap, d0 = .7) { $('#cardtext').innerHTML = html.map((s, i) => `<p style="animation-delay:${d0 + i * gap}s">${s}</p>`).join('') }
function button(sec, label, cb) { const id = ++cardId, b = $('#cardbtn'); b.className = 'off'; cardCb = null; setTimeout(() => { if (cardId !== id) return; if (label) { b.textContent = label; b.className = ''; cardCb = cb; b.focus() } else { show('#card', false); cb() } }, window.__fast ? 0 : sec * 1000) }
function card(html, o, cb) { G.mode = 'card'; if (o.btn) unlock(); $('#card').className = o.cls || ''; const gap = o.gap || 1.5; lines(html, gap); show('#hud', false); show('#touch', false); button(.7 + html.length * gap + (o.wait || 1.2), o.btn, cb) }
$('#cardbtn').onclick = () => { const f = cardCb; if (!f) return; cardCb = null; $('#cardbtn').className = 'off'; show('#card', false); f() }

// ---------------------------------------------------------------- 夜の流れ
const LOG = V(-2.35, .82, 2.15), CAGE = V(0, 1.45, C.z), LATCH = V(.35, 1.2, C.z + C.r), VALVES = [['hall', 0, -9.75], ['green', 0, -36.6], ['boiler', -13, -26.6]]
const log = (text, f, hold = 0) => ({p: LOG, text, hold, do: f})
const near = (x, z, d) => Math.hypot(G.pos.x - x, G.pos.z - z) < d
const NIGHTS = [
  [ // 一日目 — 観察
    {task: '机の引継ぎ帳を読む', items: () => [log('引継ぎ帳を読む', () => paper(LOGS[0], () => { G.hasLamp = true; G.lamp = true; snd.play('switch'); say('懐中電灯を取った。'); after(3.4, () => say(touch ? '「灯」で点けたり消したりできる。' : 'F か右クリックで、点けたり消したりできる。')); go(1) }))]},
    {task: '展示廊下で、槽の温度計を三つ確かめる', enter: () => { G.got = 0 }, items: () => [[0, '二十六度。異状なし。'], [3, '二十八度。……餌の減りが早い。'], [5, '十九度。空の槽だ。\n札だけが、新しい。']].map(([i, s]) => ({p: TANKS[i].dial, text: '温度計を見る', do(o) { o.done = true; say(s); snd.play('pen', {vol: .7}); if (i === 5) after(1.8, () => snd.play('glass_tap', {pos: V(-1.9, 1.5, TANKS[2].z), vol: 1.8})); task(`展示廊下で、槽の温度計を三つ確かめる\n${++G.got} ／ 3`); if (G.got === 3) after(2.8, () => go(2)) }}))},
    {task: '大温室の檻で、ドチタオを観察する', items: () => [{p: CAGE, r: 4.7, text: '観察する', hold: 2.6, snd: 'pen', do: () => { say('後ろを向いたまま、顔だけがこちらを見ている。\n瞬きを、しない。'); her.flick(); after(5.4, () => { say('……冷えてきた。'); G.cold = .5; go(3) }); G.items = [] }}]},
    {task: '機関室の弁を回し、二十八度に戻す', items: () => [{p: W.refs.valves.boiler.pos, text: '弁を回す', hold: 2.4, spin: 'boiler', do: () => { G.cold = 0; snd.play('steam', {pos: W.refs.valves.boiler.pos, vol: .4, rate: .7}); after(1.8, () => { flicker(9, .75); snd.play('stinger_soft', {vol: .8}) }); after(3.2, () => { snd.play('skin', {pos: V(-6, 1, C.z), vol: 2}); snd.play('glass_squeak', {pos: V(-2, 1, C.z), vol: 1.5, delay: 1.7}); say('大温室で、布を引きずる音がした。') }); go(4) }}]},
    {task: '檻をもう一度、観察する', enter: () => { husks.cage.visible = true; H.set('over') }, update: () => { if (!G.f1 && near(0, C.z + 1, 5.6)) { G.f1 = 1; snd.play('stinger_soft', {vol: 1.2}); say('二人、いる。') } }, items: () => [{p: CAGE, r: 4.7, text: '記録する', hold: 3, snd: 'pen', do: () => { say('手前のは、殻だ。\n脱いだばかりの、濡れた殻。'); G.items = []; after(4.5, () => { snd.play('hum_her', {pos: V(0, 2, C.z), vol: .9}); go(5) }) }}]},
    {task: '管理室へ戻り、日誌を書く', items: () => [log('日誌を書く', () => endNight(1), 1.6)]},
  ],
  [ // 二日目 — 殻を集める
    {task: '日誌を読む', items: () => [log('日誌を読む', () => paper(LOGS[1], () => go(1)))]},
    {task: '脱け殻を集める', enter: () => { G.got = 0; husks.green.visible = husks.boiler.visible = true }, update: () => { if (!G.f2 && near(0, C.z, 5.6)) { G.f2 = 1; say('檻が、開いている。'); snd.play('stinger_soft', {vol: 1}) } },
      items: () => [['green', V(-3.6, 1.1, C.z - 3.2)], ['boiler', V(-11.3, 1.1, -31.6)], ['hall', V(.05, 1.1, -1.35)]].map(([k, p]) => ({p, r: 2, text: '殻を剥がして、たたむ', hold: 2.6, snd: 'skin', on: () => husks[k].visible, do: () => {
        husks[k].visible = false; G.got++; task(`脱け殻を集める\n${G.got} ／ 3`)
        if (G.got === 1) { say('まだ、温かい。'); after(1.6, () => { flicker(7, .7); her.place(...W.nodes[farNode(6, 11)], 0); H.set('hunt'); H.sense = 1; G.heat = Math.max(G.heat, .55); snd.play('hiss', {pos: her.pos, vol: 1.2}); after(1.4, () => say('来る。\n灯りを消して、冷めるまで動かない。', 6)) }) }
        else if (G.got === 2) { say('あと一つ。……管理室の、前だ。'); husks.hall.visible = true }
        else { say('三つ揃った。衣装室へ掛ける。'); go(2) } }}))},
    {task: '衣装室の横木に、殻を掛ける', enter: () => { for (let i = 0; i < 6; i++) husks['rail' + i].visible = true }, items: () => [{p: V(12.4, 1.75, -31.3), r: 2.2, text: '殻を掛ける', hold: 2.4, snd: 'skin', do: () => {
      husks.rail6.visible = husks.rail7.visible = husks.rail8.visible = true; say('六つあった。\n掛けたのは、三つ。'); her.place(husks.rail7.position.x + 1.05, W.refs.railZ[1] + .1, Math.PI); H.set('rail')
      after(4.2, () => { say('……十、ある。'); snd.play('stinger_soft', {vol: 1.3}); flicker(5, .6); H.set('inspect'); G.pull = {p: () => her.hp, k: 2.4, t: 2.4} }); go(3) }}]},
    {task: '管理室へ戻り、日誌を書く', items: () => [log('日誌を書く', () => endNight(2), 1.6)]},
  ],
  [ // 三日目 — 冷やす
    {task: '日誌を読む', items: () => [log('日誌を読む', () => paper(LOGS[2], () => go(1)))]},
    {task: '冷気の弁を三つ開け、館を冷やす\n展示廊下・大温室の奥・機関室', enter: () => { G.valves = 0; her.place(...W.nodes.r4, 0); H.set('roam'); H.cool = 4 }, items: () => VALVES.map(([k, x, z]) => ({p: W.refs.valves[k].pos, text: '弁を開ける', hold: 3.2, spin: k, do(o) { o.done = true; openValve(k, x, z); task(`冷気の弁を三つ開け、館を冷やす\n${G.valves} ／ 3`); say(['', '霧が出た。……ここは、よく冷える。', '息が白い。どこかで、布の音が遅くなった。', '灯が、落ちていく。'][G.valves]); if (G.valves === 3) after(3, () => { blackout(); snd.play('power_down', {vol: 1.2}); go(2) }) }}))},
    {task: '灯りを、檻の台座に置く', enter: () => { G.cold = 1 }, items: () => [{p: V(0, .55, C.z), r: 2.2, text: '灯りを置く', hold: 1.6, do: () => { G.lamp = false; G.hasLamp = false; G.placed = true; cagedLamp.visible = true; em('placed').i = 9; snd.play('switch'); say('檻を出ろ。\n離れて、待つ。', 6); if (Math.hypot(her.pos.x, her.pos.z - C.z) < 7) her.place(...W.nodes[farNode(8, 16)], 0); H.set('lure'); go(3) }}]},
    {task: '檻を出て、ドチタオが入るのを待つ', items: () => [{p: LATCH, r: 2.1, text: '檻を閉める', hold: 1.2, on: () => H.mode === 'lured' && Math.hypot(G.pos.x, G.pos.z - C.z) > C.r - .1 && G.pos.z > C.z, do: () => { W.cageOpen = false; { const d = Math.hypot(G.pos.x, G.pos.z - C.z), k = Math.max(1, (C.r + .46) / d); G.pos.x *= k; G.pos.z = C.z + (G.pos.z - C.z) * k } // 戸の外へ下がって閉める
      snd.play('glassdoor', {pos: LATCH, vol: 1.6}); H.set('caught'); say('閉めた。'); G.items = []; after(3.5, () => { snd.play('glass_tap', {pos: LATCH, vol: 2.4}); say('硝子の向こうで、指が三度鳴った。\n寒い、と言っている。') }); after(7, () => go(4)) }}]},
    {task: '管理室へ戻って、帰る\n――それとも', enter: () => { snd.play('hum_her', {pos: V(0, 1.5, C.z), vol: .8}) }, items: () => [{p: LATCH, r: 2.1, text: '戸を開けてやる', hold: 3.4, snd: 'glass_squeak', do: endB}, {...log('日誌を開く', () => paper(LOGS[3], () => { G.read4 = true; say('……私の字だ。') })), on: () => !G.read4}, {p: V(0, 1.2, 4.9), r: 1.9, text: '帰る', hold: 2, snd: 'door', on: () => G.read4, do: endA}]},
  ],
]
function blackout() { G.power = .12; W.refs.fire.material.uniforms.k.value = .08; em('boiler').i = .5 }
function openValve(k, x, z) { G.valves++; snd.play('steam', {pos: W.refs.valves[k].pos, vol: .9}); G.mist.push({x, z, m: W.mist(x, z, 1.7, 34, 1.7, 0xa8ccd0, .13, .05)}); G.cold = G.valves / 3 }
function go(n) { G.step = n; stepObj = NIGHTS[G.night][n]; task(stepObj.task); stepObj.enter?.(); G.items = stepObj.items(); document.body.dataset.step = G.night + '-' + n }
function farNode(a, b) { const c = [], all = []; for (const k in W.nodes) { if (/^(o|g0|e|bv|b1|n)/.test(k)) continue; const [x, z] = W.nodes[k], l = W.path(x, z, G.pos.x, G.pos.z).len; all.push([k, l]); if (l > a && l < b) c.push(k) } return c.length ? c[Math.random() * c.length | 0] : all.sort((p, q) => q[1] - p[1])[0][0] }

function clearNight() { timers = []; $('#say').classList.remove('on'); for (const k in husks) husks[k].visible = false; for (const m of G.mist) { scene.remove(m.m); W.mists.splice(W.mists.indexOf(m.m), 1); m.m.geometry.dispose(); m.m.material.dispose() } G.mist = []; coil.visible = cagedLamp.visible = false; em('placed').i = 0; em('boiler').i = 9; W.refs.fire.material.uniforms.k.value = 1; W.refs.roof.material.uniforms.dawn.value = 0; scene.fog.color.set(0x071110); her.pale.value = 0; her.headTo = null; her.roll = her.wander = 0; Object.assign(G, {cold: 0, fear: 0, placed: false, read4: false, f1: 0, f2: 0, got: 0, valves: 0, pull: null, dead: 0, soft: 0, hold: 0, reading: false, cut: null, fcol: null, shot: null, items: []}) }
function reset(n, step = 0) {
  clearNight(); Object.assign(G, {night: n, heat: .35, lamp: n > 0, hasLamp: n > 0, yaw: 0, pitch: -.05, power: [1, .8, .62][n]}); G.pos.set(.3, 1.55, 3.3)
  W.cageOpen = n > 0; if (n === 0) { her.visible = true; her.place(0, C.z, Math.PI, .42); her.pose = 'doll'; H.set('cage') } else H.set('none')
  rails(n); G.mode = 'play'; show('#hud', true); show('#touch', touch); show('#card', false); show('#title', false); G.fade = 1; G.fadeTo = 0; G.fadeK = .9; snd.muffle(20000)
  if (n === 2 && step >= 2) { go(1); for (const v of VALVES) openValve(...v); blackout(); go(2) } else { if (n === 1 && step === 3) rails(2); go(step) }
  if (step > 0 && n > 0) { her.place(...W.nodes[farNode(14, 60)], 0); H.set('roam'); H.cool = 10 }
  ambience(); lock()
}
function rails(n) { for (let i = 0; i < 9; i++) husks['rail' + i].visible = i < [3, 6, 9][n] }
function ambience() { snd.loops.title?.stop(2); snd.loop('rain', 'amb_rain', {vol: .4}); snd.loop('hum', 'amb_hum', {vol: .3}); snd.loop('mus', 'mus_low', {vol: .55}); snd.loop('near', 'mus_near', {vol: 0}); snd.loop('boil', 'amb_boiler', {pos: V(-14.7, 1, -29), vol: .9, ref: 2.5}); snd.loop('slither', 'slither', {pos: V(0, 0, C.z), vol: 0, ref: 1.8, rev: .4}); snd.loop('breath', 'breath_her', {pos: V(0, 1, C.z), vol: 0, ref: .7}) }
function startNight(n) { store.night = n; save(); snd.play('bell', {vol: .5}); card([`<big>${'一二三'[n]}日目</big>`, CARDS.sub[n]], {gap: 1.1, wait: 1.6}, () => reset(n)) }
function endNight(n) { H.set('none'); G.cut = 1; snd.play('pen'); G.fadeTo = 1; G.fadeK = 1.4; after(2.4, () => { snd.loops.slither?.vol(0); snd.loops.breath?.vol(0); snd.loops.near?.vol(0); startNight(n) }) }

// ---- 捕まる / 結末
function die() {
  if (G.dead) return; G.dead = .001; G.lamp = G.lamp && false; H.set('wrap'); snd.play('stinger_hard', {vol: .9}); snd.play('wrap', {vol: 1.4, delay: .5}); snd.muffle(420, 1.1); coil.visible = true
  after(3.3, () => { G.fadeTo = 1; G.fadeK = 2 }); after(5.4, () => {
    const n = G.night, s = G.step, got = G.got, left = ['green', 'boiler', 'hall'].filter(k => husks[k].visible)
    card(CARDS.dead[G.hunts++ % CARDS.dead.length], {btn: 'もう一度、目を開ける', gap: 1.4, wait: .4}, () => {
      if (n === 1 && s === 1) { reset(1, 1); G.got = got; G.f2 = 1; for (const k of ['green', 'boiler', 'hall']) husks[k].visible = left.includes(k); task(`脱け殻を集める\n${got} ／ 3`) } else reset(n, n === 2 && s > 2 ? 2 : s)
    }) })
}
function finish(id, text, cls, pose) {
  if (!store.ends.includes(id)) store.ends.push(id); store.night = 0; save(); snd.stopAll(3); snd.muffle(20000); document.body.dataset.end = id; unlock()
  card(text, {cls, gap: 2.1, wait: 1.2, btn: '……'}, () => {
    clearNight(); pose(); G.mode = 'end'; G.fade = 1; G.fadeTo = 0; G.fadeK = 2.4; snd.loop('title', 'mus_title', {vol: .7}); $('#card').className = 'clear'
    lines(['<big>脱け殻</big>', `結末　${id === 'A' ? '一　閉館' : '二　冬眠'}`, `<small>${store.ends.length > 1 ? 'ふたつの結末を見届けた' : 'もうひとつの結末がある'}</small>`], 1.5, 2.5); button(7, '題名へ', toTitle) })
}
function endA() { G.cut = 1; G.fcol = [.85, .815, .74]; G.fadeTo = 1; G.fadeK = 3; snd.play('dawn', {vol: .8, delay: 1.2}); after(4, () => finish('A', CARDS.endA, 'dawn', () => { shot(V(-.3, 1.5, C.z + 4.3), V(.5, 1.42, C.z)); W.refs.roof.material.uniforms.dawn.value = .5; G.power = .5; W.cageOpen = false; her.visible = true; her.place(-.35, C.z + 1.2, .25, .14); her.pose = 'glass'; H.set('pose'); scene.fog.color.set(0x1c211e) })) }
function endB() {
  W.cageOpen = true; G.cut = 1; snd.play('glassdoor', {pos: LATCH, vol: 1.2, rate: .85}); H.set('embrace'); G.pull = {p: () => her.hp, k: 1.6, t: 9}; after(1.5, () => say('……'))
  after(6, () => { coil.visible = true; G.dead = .001; G.soft = 1; snd.play('wrap', {vol: .9, rate: .8}); snd.muffle(700, 2) }); after(9.5, () => { G.fadeTo = 1; G.fadeK = 2.6 })
  after(12.6, () => finish('B', CARDS.endB, '', () => { rails(2); husks.rail4.visible = husks.rail6.visible = false; shot(V(13.7, 1.5, -28.9), V(14.1, 1.3, -31.9)); G.power = .85; her.visible = true; her.place(12.95, -31.55, .25, .1); her.pose = 'doll'; H.set('pose') }))
}
function shot(p, look) { G.shot = {p, look}; G.pos.copy(p) }
function toTitle() {
  clearNight(); G.lamp = false; G.power = .85; G.paused = false; W.cageOpen = false; her.visible = true; her.place(-.25, C.z - .75, .35, .14); her.pose = 'reach'; H.set('title'); shot(V(.02, 1.5, C.z + 3.2), V(-.2, 1.47, C.z)); G.fade = 1; G.fadeTo = 0; G.fadeK = 1.4; cardId++; cardCb = null
  G.mode = 'title'; show('#title', true); show('#hud', false); show('#touch', false); show('#card', false); show('#pause', false); show('#paper', false); unlock()
  if (snd.ctx) { snd.muffle(20000); for (const k in snd.loops) if (k !== 'title') snd.loops[k].stop(1); snd.loop('title', 'mus_title', {vol: .7}) }
  if (document.body.dataset.ready) labels()
}

// ---------------------------------------------------------------- ドチタオの振る舞い
const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a))
const H = {mode: 'none', t: 0, cool: 0, sense: 0, target: null, path: null, rp: 0, sp: 0,
  set(m) { this.mode = m; this.t = 0; this.path = null; this.warned = 0; her.visible = m !== 'none'; her.turnK = 3.2; if (m === 'roam') { this.target = null; this.sense = 0 } document.body.dataset.her = m },
  move(dt, X, Z, v) {
    this.rp -= dt; if (!this.path || this.rp < 0) { this.path = W.path(her.pos.x, her.pos.z, X, Z); this.rp = .5 }
    const p = this.path.pts[0], dx = p[0] - her.pos.x, dz = p[1] - her.pos.z, d = Math.hypot(dx, dz), left = Math.hypot(X - her.pos.x, Z - her.pos.z)
    if (d < .15) { if (this.path.pts.length > 1) this.path.pts.shift(); return left < .3 ? left : this.path.len }
    const e = wrapA(Math.atan2(dx, dz) - her.yaw); her.yaw += clamp(e, -2.6 * dt, 2.6 * dt); her.bend = damp(her.bend, clamp(-e, -1, 1), 3, dt)
    const k = Math.min(d, v * dt * clamp(1.15 - Math.abs(e) * .55, .15, 1) * (.72 + .28 * Math.sin(G.t * 4.4))); her.pos.x += dx / d * k; her.pos.z += dz / d * k; her.pos.y = damp(her.pos.y, Math.hypot(her.pos.x, her.pos.z - C.z) < C.r + .1 ? .14 : 0, 5, dt); this.sp = v; return this.path.len
  },
  fwd(f, y, s = 0) { const c = Math.cos(her.yaw), n = Math.sin(her.yaw); return V(her.pos.x + n * f + c * s, y, her.pos.z + c * f - n * s) },
  update(dt) {
    this.t += dt; this.cool -= dt; this.sp = 0; const P = G.pos, dx = P.x - her.pos.x, dz = P.z - her.pos.z, d = Math.hypot(dx, dz), slow = 1 - G.cold * .35; let fear = 0, eyeG = clamp(1.4 - d * .06, .15, 1); her.wander = 0; her.sway = 1; her.reachK = 3
    const face = k => { her.yaw += wrapA(Math.atan2(dx, dz) - her.yaw) * (1 - Math.exp(-k * dt)) }
    switch (this.mode) {
      case 'title': her.look.set(-.25 + Math.sin(G.t * .13) * .35, 1.5, C.z + 5); her.headTo = V(.62 + Math.sin(G.t * .17) * .07, 1.6 + Math.sin(G.t * .23) * .05, C.z + 2.02); her.reachK = 1; her.roll = -.24 + Math.sin(G.t * .21) * .16; her.sway = .5; her.turnK = 1.4; eyeG = 1.3; break
      case 'pose': her.look.copy(P); her.roll = .16; her.turnK = 1.2; her.sway = .3; break
      case 'cage': her.sway = .12; her.look.copy(d < 9 && P.z < -21 ? P : V(0, 1.7, -45)); her.turnK = .9; her.roll = d < 5 ? .22 : 0; eyeG = G.lamp ? 1 : .35; fear = clamp(1 - d / 9) * .25; break
      case 'over': her.pose = 'glide'; her.look.copy(P); her.headTo = V(Math.sin(G.t * .35) * .35, 2.45 + Math.sin(G.t * .5) * .12, C.z + (d < 8 ? 1.45 : .5)); her.wander = .06; her.reachK = .7; her.roll = Math.sin(G.t * .3) * .5; fear = clamp(1 - d / 8) * .45; break
      case 'roam': {
        her.pose = 'glide'; if (!this.target || this.arr) { this.target = farNode(this.cool > 0 ? 9 : 4, this.cool > 0 ? 40 : 10); this.arr = 0; this.path = null; this.t = 0 }
        const l = this.move(dt, ...W.nodes[this.target], (.95 + G.night * .1) * slow); if (l < .4 || this.t > 40) this.arr = 1
        her.headTo = this.fwd(.5 + Math.sin(G.t * .5) * .12, 1.52 + Math.sin(G.t * .9) * .16, Math.sin(G.t * .7) * .4); her.look.copy(this.fwd(4, 1.2, Math.sin(G.t * .6) * 3)); her.roll = Math.sin(G.t * .4) * .35
        const L = W.path(her.pos.x, her.pos.z, P.x, P.z).len, R = 3.4 + G.heat * 10 + G.valves * .6; this.sense = this.cool > 0 || P.z > -.3 ? 0 : clamp(this.sense + (L < R && G.heat > .3 ? (1 - L / R) * 2.3 : -.35) * dt); fear = clamp(1 - L / 11) * .5
        if (this.sense >= 1 || (this.cool <= 0 && L < 1.9 && P.z < -.3)) { this.set('hunt'); this.sense = 1; snd.play('hiss', {pos: her.hp, vol: 1}); snd.play('stinger_soft', {vol: .7}) } break }
      case 'hunt': {
        her.pose = 'reach'; const l = this.move(dt, P.x, Math.min(P.z, -1.1), (1.3 + G.night * .08) * slow), n = clamp((l - 1.5) / 5); her.headTo = this.fwd(.95 - n * .35, 1.5 + n * .35 + Math.sin(G.t * 1.3) * .08, Math.sin(G.t * 1.1) * .3); her.look.copy(P); her.roll = Math.sin(G.t * .8) * .4; her.wander = .05; fear = .45 + clamp(1 - l / 8) * .4
        this.sense = G.heat < .3 ? this.sense - dt * .3 : 1; if (this.sense <= 0 && d > 2.6) { this.set('roam'); this.cool = 7; break }
        if (P.z > .2) { if (l < 1.6 || this.t > 25) { this.set('roam'); this.cool = 14 } break }
        if (d < 2.05 && W.clear(her.pos.x, her.pos.z, P.x, P.z)) { this.set('inspect'); snd.play('hiss', {pos: her.hp, vol: .7, rate: .8}) } break }
      case 'rail': her.pose = 'slump'; her.pale.value = 1; her.sway = 0; her.headTo = null; her.look.copy(this.fwd(1, .4)); eyeG = 0; break
      case 'inspect': {
        her.pose = 'reach'; her.pale.value = damp(her.pale.value, 0, .8, dt); face(2.5); if (d > 1.85) this.move(dt, P.x, P.z, 1.25)
        const a = Math.atan2(-dx, -dz), k = clamp(this.t / 1.6), rr = 1.15 - .62 * k, sw = Math.sin(this.t * .9) * .34 * k; her.headTo = V(P.x + Math.sin(a + sw) * rr, P.y - .02 + Math.sin(this.t * .7) * .1, P.z + Math.cos(a + sw) * rr); her.reachK = 2.3; her.look.copy(P); her.turnK = 5; her.roll = this.t < 2 ? .15 : Math.sin((this.t - 2) * .55) * 1.25; her.wander = .015; fear = 1; eyeG = .55
        if (!G.pull) G.pull = {p: () => her.hp, k: this.t < 1.8 ? 3 : 1.1, t: .4}
        if (this.t > .5 && !this.warned) { this.warned = 1; say(G.lamp ? (touch ? '灯りを消せ。動くな。' : '灯りを消せ（F）。動くな。') : '動くな。', 4) } if (this.t > 1 && her.nextTongue > 1.4) her.nextTongue = .5 + Math.random()
        if (this.t > 2.8 && G.heat < .295) { say('……離れていく。'); if (G.placed) this.set('lure'); else { this.set('leave'); this.target = farNode(9, 40) } break } if (this.t > 9.2) die(); break }
      case 'leave': { her.pose = 'glide'; if (this.t < 1.5) { her.headTo = this.fwd(.5, 1.7); her.look.copy(P); fear = .7; break } const l = this.move(dt, ...W.nodes[this.target], 1.5); her.headTo = this.fwd(.45, 1.55); her.look.copy(this.fwd(4, 1.3)); her.roll = 0; fear = clamp(1 - d / 8) * .5; if (l < .5 || this.t > 16) { this.set('roam'); this.cool = G.night === 2 ? 8 : 11 } break }
      case 'wrap': { face(4); const a = Math.atan2(-dx, -dz); her.headTo = V(P.x + Math.sin(a) * .42, P.y + .02, P.z + Math.cos(a) * .42); her.look.copy(P); her.reachK = 5; her.roll = -.3 + this.t * .1; fear = 1; eyeG = .8; G.pull = {p: () => her.hp, k: 5, t: 1}; break }
      case 'lure': {
        her.pose = 'glide'; if (Math.hypot(P.x, P.z - C.z) < C.r + .3 && Math.hypot(her.pos.x, her.pos.z - C.z) < 4.4 && this.t > 3) { face(3); her.headTo = this.fwd(.9, 1.7); her.look.copy(P); fear = .9; if (d > 1.9) this.move(dt, P.x, P.z, .8); else this.set('inspect'); break }
        const l = this.move(dt, 0, C.z + 1.05, 1.15); her.headTo = this.fwd(.7, 1.35 - clamp(1 - l / 4) * .45); her.look.set(0, .6, C.z); fear = clamp(1 - d / 8) * .6; if (l < .35) { this.set('lured'); say('入った。\n戸を、閉める。', 5) } break }
      case 'lured': her.pose = 'slump'; her.yaw += wrapA(Math.PI - her.yaw) * dt * 2; her.headTo = V(Math.sin(G.t * .6) * .2, 1.0 + Math.sin(G.t * .8) * .06, C.z + .5); her.look.set(0, .5, C.z); her.roll = Math.sin(G.t * .5) * .3; fear = .4; break
      case 'caught': her.pose = this.t < 2.4 ? 'slump' : 'glass'; if (this.t > 1.2) face(2); if (this.t > 2) { her.pos.z += clamp(1.45 - (her.pos.z - C.z), -1, 1) * dt * .8; her.pos.x = damp(her.pos.x, clamp(P.x, -.35, .35), 1, dt) } her.headTo = this.t < 2.4 ? V(0, 1.2, C.z + .7) : null; her.look.copy(P); her.roll = .2; her.turnK = 1.6; fear = clamp(1 - d / 6) * .3; break
      case 'embrace': { her.pose = this.t > 3 ? 'reach' : 'glide'; face(2); if (d > 1.05 && this.t > 1.6) { her.pos.x += dx / d * dt * .5; her.pos.z += dz / d * dt * .5 } const k = clamp((this.t - 2) / 5), a = Math.atan2(-dx, -dz); her.headTo = this.t < 2 ? null : V(P.x + Math.sin(a) * (1 - .55 * k), P.y + .03, P.z + Math.cos(a) * (1 - .55 * k)); her.look.copy(P); her.roll = Math.sin(this.t * .4) * .25; her.reachK = 1.2; fear = .35; break }
    }
    her.eye.value = damp(her.eye.value, eyeG * (G.lamp ? 1.6 : .55), 4, dt); G.fear = damp(G.fear, fear, 2.4, dt)
    if (snd.ctx && G.mode === 'play') { const L = snd.loops; L.slither?.move({x: her.pos.x, y: .2, z: her.pos.z}); L.slither?.vol(her.visible && this.sp > 0 ? 1.5 : 0, .25); L.breath?.move(her.hp); L.breath?.vol(['inspect', 'wrap', 'embrace', 'hunt'].includes(this.mode) ? 1.2 : 0, .4); L.near?.vol(G.fear * .85, .7); L.mus?.vol(.55 - G.fear * .25, .8) }
  }}

// ---------------------------------------------------------------- 入力
const touch = matchMedia('(pointer:coarse)').matches; document.body.classList.toggle('touch', touch)
const grab = () => { if (!touch && !document.pointerLockElement) try { r.domElement.requestPointerLock()?.catch?.(() => {}) } catch {} }
const lock = () => { if (G.mode === 'play' && !G.reading) grab() }
const lampKey = () => { if (G.mode !== 'play' || G.reading || G.paused || !G.hasLamp || G.dead) return; G.lamp = !G.lamp; snd.play('switch', {vol: .8}) }
addEventListener('keydown', e => {
  if (e.code === 'Escape' || e.code === 'KeyP') { if (G.reading) $('#closepaper').click(); else if (G.mode === 'play') pause(!G.paused); else if (G.paused) pause(false); return }
  if (G.mode !== 'play' || G.paused) return; if (G.reading) { if (e.code === 'KeyE' && !e.repeat) $('#closepaper').click(); return }
  if (/^(Arrow|Space|Key)/.test(e.code) && !e.ctrlKey && !e.metaKey) e.preventDefault(); if (e.repeat) return; keys[e.code] = 1; if (e.code === 'KeyF') lampKey() })
addEventListener('keyup', e => { delete keys[e.code] }); addEventListener('blur', () => { for (const k in keys) delete keys[k]; inp.act = false })
let drag = null
r.domElement.addEventListener('mousedown', e => { if (touch || G.mode !== 'play' || G.paused) return; if (!document.pointerLockElement) { lock(); drag = 1; return } if (e.button === 0) inp.act = true; if (e.button === 2) lampKey() })
addEventListener('mouseup', e => { if (touch) return; if (e.button === 0) inp.act = false; drag = null }); addEventListener('contextmenu', e => e.preventDefault())
const turn = (x, y) => { if (G.dead) return; G.yaw -= x * .0021 * store.sen; G.pitch = clamp(G.pitch - y * .0021 * store.sen, -1.35, 1.35) }
addEventListener('mousemove', e => { if (G.mode === 'play' && !G.reading && !G.paused && (document.pointerLockElement || drag !== null)) turn(clamp(e.movementX, -160, 160), clamp(e.movementY, -160, 160)) })
document.addEventListener('pointerlockchange', () => { const l = !!document.pointerLockElement; if (wasLocked && !l && !ownExit && G.mode === 'play' && !G.reading && !G.paused && !G.cut) pause(true); wasLocked = l; if (!l) ownExit = false })
document.addEventListener('visibilitychange', () => { if (document.hidden && G.mode === 'play' && !G.paused) pause(true) })
{ const T0 = {}, st = $('#stick'), el = r.domElement
  el.addEventListener('touchstart', e => { e.preventDefault(); if (G.mode !== 'play') return; for (const t of e.changedTouches) { const L = t.clientX < innerWidth * .42; T0[t.identifier] = {L, x: t.clientX, y: t.clientY, px: t.clientX, py: t.clientY}; if (L) { st.style.left = t.clientX - 59 + 'px'; st.style.top = t.clientY - 59 + 'px'; st.style.bottom = 'auto' } } }, {passive: false})
  el.addEventListener('touchmove', e => { e.preventDefault(); for (const t of e.changedTouches) { const s = T0[t.identifier]; if (!s) continue; if (s.L) { const x = clamp((t.clientX - s.x) / 48, -1, 1), y = clamp((t.clientY - s.y) / 48, -1, 1); inp.x = x; inp.y = -y; st.firstChild.style.transform = `translate(${x * 39}px,${y * 39}px)` } else { turn((t.clientX - s.px) * 2.3, (t.clientY - s.py) * 2.3); s.px = t.clientX; s.py = t.clientY } } }, {passive: false})
  const end = e => { for (const t of e.changedTouches) { if (T0[t.identifier]?.L) { inp.x = inp.y = 0; st.firstChild.style.transform = '' } delete T0[t.identifier] } }; el.addEventListener('touchend', end); el.addEventListener('touchcancel', end)
  $('#tlamp').onclick = lampKey; $('#tmenu').onclick = () => pause(true); const a = $('#tact'); a.addEventListener('pointerdown', () => inp.act = true); for (const k of ['pointerup', 'pointercancel', 'pointerleave']) a.addEventListener(k, () => inp.act = false) }
function pause(on) { G.paused = on; show('#pause', on); $('#quit').hidden = G.mode !== 'play'; if (on) { unlock(); for (const k in keys) delete keys[k]; inp.act = false; $('#resume').focus(); if (G.mode === 'play') snd.ctx?.suspend() } else { snd.ctx?.resume(); lock() } }
$('#resume').onclick = () => pause(false); $('#quit').onclick = () => { snd.ctx?.resume(); toTitle() }; $('#opt').onclick = () => pause(true)
const begin = n => { snd.start(); show('#title', false); G.hunts = 0; if (n === 0) card(CARDS.intro, {gap: 1.7, wait: 1.4, btn: '館に入る'}, () => { grab(); snd.play('door', {vol: .8}); startNight(0) }); else { grab(); startNight(n) } }
$('#start').onclick = () => begin(0); $('#cont').onclick = () => begin(store.night)
for (const k of ['vol', 'bri', 'sen']) { const e = $('#' + k); e.value = store[k]; e.oninput = () => { store[k] = +e.value; save(); if (k === 'vol') snd.setVol(store.vol) } } snd.vol = store.vol
$('#qua').value = store.qua; $('#qua').onchange = e => { store.qua = e.target.value; save(); quality(store.qua === 'auto' ? 'high' : store.qua) }

// ---------------------------------------------------------------- 毎フレーム
let item = null, heartT = 0; const fw = V(), tv = V()
function player(dt) {
  const locked = G.reading || G.dead || G.cut; let mx = 0, my = 0
  if (!locked) { mx = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0) + inp.x; my = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0) + inp.y }
  const l = Math.hypot(mx, my); if (l > 1) { mx /= l; my /= l }
  const mv = Math.min(1, l), sp = 1.95 * (H.mode === 'inspect' ? .3 : 1) * (G.hold > 0 ? .2 : 1), s = Math.sin(G.yaw), c = Math.cos(G.yaw), vx = (mx * c - my * s) * sp * dt, vz = (-mx * s - my * c) * sp * dt; let moved = 0
  if (mv > .05) {
    const p = G.pos, ox = p.x, oz = p.z
    if (W.canStand(p.x + vx, p.z + vz)) { p.x += vx; p.z += vz } else if (Math.abs(vx) > .002 && W.canStand(p.x + vx, p.z)) p.x += vx; else if (Math.abs(vz) > .002 && W.canStand(p.x, p.z + vz)) p.z += vz
    else for (const a of [.6, -.6, 1.1, -1.1]) { const q = Math.cos(a), w = Math.sin(a), X = p.x + (vx * q - vz * w) * .7, Z = p.z + (vx * w + vz * q) * .7; if (W.canStand(X, Z)) { p.x = X; p.z = Z; break } }
    moved = Math.hypot(p.x - ox, p.z - oz)
  }
  G.moved = damp(G.moved, moved / Math.max(dt, .001) / 1.95, 10, dt); G.foot += moved; G.bob += moved * 4.3; if (G.foot > .72) { G.foot = 0; snd.play('step' + (1 + Math.random() * 4 | 0), {vol: .45, rate: .92 + Math.random() * .16, rev: .5}) }
  // 体温
  const mist = G.mist.some(m => Math.hypot(m.x - G.pos.x, m.z - G.pos.z) < 2.1), rate = (G.lamp ? .026 : -.135) + (mv > .05 ? .02 : -.012) - (mist ? .3 : 0) - G.cold * .012 + (H.mode === 'inspect' && mv > .05 ? .3 : 0)
  G.heat = clamp(G.heat + rate * dt, Math.min(G.heat, mist ? .02 : .14), 1); G.inMist = mist
  if (G.pull) { G.pull.t -= dt; const p = G.pull.p(), a = Math.atan2(-(p.x - G.pos.x), -(p.z - G.pos.z)), b = Math.atan2(p.y - G.pos.y, Math.hypot(p.x - G.pos.x, p.z - G.pos.z)), k = 1 - Math.exp(-G.pull.k * dt); G.yaw += wrapA(a - G.yaw) * k; G.pitch += (b - G.pitch) * k; if (G.pull.t <= 0) G.pull = null }
  // 調べる
  item = null; if (!locked) { fw.set(-Math.sin(G.yaw) * Math.cos(G.pitch), Math.sin(G.pitch), -Math.cos(G.yaw) * Math.cos(G.pitch)); let best = .74; for (const o of G.items) { if (o.done || (o.on && !o.on())) continue; tv.copy(o.p).sub(G.pos); const d = tv.length(); if (d > (o.r || 1.9)) continue; const k = tv.normalize().dot(fw) + (d < .9 ? .1 : 0); if (k > best) { best = k; item = o } } }
  const act = keys.KeyE || inp.act
  if (item && act && !G.released) {
    G.hold += dt; if (item.spin) W.refs.valves[item.spin].wheel.rotation.z -= dt * 2.2; if (item.hold && !G.hsnd) G.hsnd = snd.play(item.spin ? 'valve' : item.snd || 'paper', {vol: .9}) || {stop() {}}
    if (G.hold >= (item.hold || 0)) { const o = item; G.hold = 0; G.released = true; G.hsnd?.stop(.8); G.hsnd = null; item = null; o.do(o) }
  } else { G.hold = 0; if (G.hsnd) { G.hsnd.stop(.2); G.hsnd = null } if (!act) G.released = false }
}
function hud() {
  $('#click').classList.toggle('off', touch || !!document.pointerLockElement || G.reading || G.cut || !!G.dead)
  $('#act').classList.toggle('on', !!item); if (item) { $('#acttext').textContent = item.text + (item.hold ? '（長押し）' : ''); $('#hold').style.width = item.hold ? G.hold / item.hold * 100 + '%' : '0' }
  const end = G.night === 2 && G.step === 4; $('#merc').style.height = (end ? 14 : 6 + G.heat * 92) + '%'; $('#line').style.bottom = 6 + .3 * 92 + '%'; $('#deg').textContent = (end ? 28 : 26.4 + G.heat * 11.6).toFixed(1); $('#deg').classList.toggle('cool', end || G.heat < .3)
}
function lights(dt) {
  const p = cam.position, zone = W.zone(p.x, p.z), list = W.emitters, dawn = W.refs.roof.material.uniforms.dawn.value
  for (const e of list) { let k = e.flame ? .82 + .18 * Math.sin(G.t * 9) * Math.sin(G.t * 5.3) : e.id === 'placed' ? 1 : e.id === 'exit' ? .4 + G.power * .6 : G.power; if (e.flick && Math.sin(G.t * 1.7 + e.pos.z) > .985) k *= .35 + Math.random() * .5; e.now = e.i * k; if (e.tube) e.tube.material.color.copy(e.base).multiplyScalar(k * .97 + .015); const d = e.pos.distanceTo(p); e.score = e.now / (2 + d * d) * (W.zone(e.pos.x, e.pos.z) === zone ? 1 : d < 9 ? .4 : .08) }
  const live = pool.filter(l => l.visible), top = [...list].sort((a, b) => b.score - a.score).slice(0, live.length), used = new Set(live.map(l => l.userData.e))
  for (const l of live) { const u = l.userData; if (u.e && !top.includes(u.e)) { u.v = Math.max(0, u.v - dt * 3.5); if (u.v === 0) u.e = null } else if (u.e) u.v = Math.min(1, u.v + dt * 3.5); if (!u.e) { const e = top.find(e => !used.has(e)); if (e) { used.add(e); u.e = e; u.v = 0; l.position.copy(e.pos); l.color.copy(e.color); l.distance = e.range } } l.intensity = u.e ? u.e.now * u.v : 0 }
  const play = G.mode === 'play', hk = (G.placed ? .02 : G.night > 0 && play ? .22 : 1) * (play ? .35 + .65 * G.power : 1); heatSpot.intensity = 46 * hk; W.refs.heatBulb.material.color.set(0xff5a30).multiplyScalar(6 * hk + .02); W.refs.cone.material.uniforms.k.value = hk
  stage.intensity = play || G.mode === 'card' ? 0 : 3.2; if (stage.intensity) { stage.position.copy(p).add(tv.set(-1.3, -.75, -.1)); stage.target.position.copy(her.hp) }
  // 手元の灯り: 視線に少し遅れてついてくる
  fw.set(0, 0, -1).applyQuaternion(cam.quaternion); lampDir.lerp(fw, 1 - Math.exp(-9 * dt)).normalize(); let wall = 3; for (let k = .4; k < 3; k += .3) if (!W.canStand(p.x + lampDir.x * k, p.z + lampDir.z * k)) { wall = k; break } const closeUp = play ? clamp(wall / 2.6, .42, 1) : 1, fk = closeUp * (!G.lamp ? 0 :  Math.random() < .004 * (1 + G.fear * 6) ? .5 : 1); flash.intensity = damp(flash.intensity, 40 * fk * (her.visible ? clamp(her.hp.distanceTo(p) / 2.6, .16, 1) : 1), 22, dt); flashFill.intensity = flash.intensity * .012; tv.set(.16, -.2, .02).applyQuaternion(cam.quaternion).add(p); flash.position.copy(tv); flash.target.position.copy(tv).addScaledVector(lampDir, 5); flashFill.position.copy(p)
  const dark = flash.intensity < 3 ? 1 : 0; G.exp = damp(G.exp, (dark ? 1.75 : 1) * (play ? 1 : .8), dark ? .9 : 3.5, dt); hemi.intensity = (.16 + dark * .16) * (.6 + .4 * G.power) + dawn * 1.2; moon.intensity = .22 + G.cold * .25; W.refs.shaft.uniforms.k.value = .8 + G.cold * .6
}
function tick(dt) {
  G.t += dt; W.time.value = G.t; for (const o of [...timers]) { if (!timers.includes(o)) continue; o.s -= dt; if (o.s <= 0) { timers.splice(timers.indexOf(o), 1); o.f() } }
  if (sayT > 0 && (sayT -= dt) <= 0) $('#say').classList.remove('on')
  G.fade += clamp(G.fadeTo - G.fade, -dt / G.fadeK, dt / G.fadeK)
  if (G.mode === 'play') {
    player(dt); stepObj?.update?.(); hud(); cam.position.set(G.pos.x, G.pos.y + Math.sin(G.bob) * .022 * G.moved, G.pos.z); cam.rotation.set(G.pitch + Math.sin(G.t * 1.1) * .003, G.yaw, Math.cos(G.bob * .5) * .004 * G.moved + (G.dead ? Math.sin(G.dead * 1.4) * .13 : 0))
    heartT -= dt; const hb = Math.max(G.fear, G.heat > .85 ? .3 : 0); if (hb > .28 && heartT < 0) { heartT = 1.15 - hb * .62; snd.play('heart', {vol: hb * .9, rev: 0}) }
    if (G.dead) { G.dead += dt; const k = clamp(G.dead / (G.soft ? 3 : 2.2)); coil.position.copy(cam.position).add(tv.set(0, -1.25 + k * .55, 0)); coil.scale.set(1.25 - k * .42, 1, 1.25 - k * .42); coil.rotation.set(.13, G.t * (.55 - k * .4), .1) }
  } else if (G.shot) { const q = G.shot, a = G.t * .11; cam.position.set(q.p.x + Math.sin(a) * .16, q.p.y + Math.sin(a * 1.7) * .05, q.p.z + Math.cos(a) * .1); cam.lookAt(q.look) }
  cam.updateMatrixWorld()
  if (G.mode !== 'card') H.update(dt); her.update(dt, G.t)
  const cg = W.refs.cage; cg.rotation.y = damp(cg.rotation.y, W.cageOpen ? -1.75 : 0, 2.4, dt); lights(dt); snd.listen(cam.position, G.mode === 'play' ? G.yaw : 0)
}
function render() { const u = post.u, p = G.mode === 'play'; u.t.value = G.t % 97; u.ex.value = G.exp * store.bri; u.fade.value = clamp(G.fade); u.fcol.value.setRGB(...(G.fcol || [0, 0, 0]), T.LinearSRGBColorSpace); u.heat.value = p ? clamp((G.heat - .5) * 1.5) * .8 : .1; u.cold.value = damp(u.cold.value, p ? Math.max(G.cold * .75, G.inMist ? .9 : 0, G.heat < .3 ? .35 : 0) : 0, .05, 1); u.fear.value = p ? G.fear : 0; frameN++; const green = Math.abs(cam.position.x) < 9 && cam.position.z < -12, half = Q === 'high' || frameN % 2; flash.shadow.autoUpdate = !!(flash.intensity > 1 && half); heatSpot.shadow.autoUpdate = !!(green && heatSpot.intensity > 1 && (Q === 'high' || frameN % 3 === 0)); post.c.render() }
let ft = 16; function frame(n) { const ms = Math.max(0, n - last); last = n; if (window.__hold) return; ft += (ms - ft) * .05; if (!G.paused) tick(Math.min(.05, ms / 1000)); if (G.mode !== 'card') render(); autoQ(ms) }
// 検証用の入口(遊びでは使わない)
window.__game = {G, H, get W() { return W }, keys, tick, render, quality, TANKS, C, husks, cam, r, snd, lampKey, die, reset, go, scene, store, get her() { return her }, get item() { return item }, get ft() { return ft }, get Q() { return Q }, get post() { return post }}
init().catch(fail)

