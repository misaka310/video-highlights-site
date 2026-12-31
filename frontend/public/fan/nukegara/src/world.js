// 舞台: 管理室 → 展示廊下 → 大温室(中央に檻) → 西:機関室 / 東:衣装室
import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

export const C = {x: 0, z: -29, r: 2.4}            // 檻
export const TANKS = []                             // 展示槽
const rnd = (() => { let s = 7; return (a = 1, b = 0) => { s = (s * 16807) % 2147483647; return b + (a - b) * (s / 2147483647) } })()

export function buildWorld(scene, tex) {
  const W = {emitters: [], swing: [], time: {value: 0}, wind: {value: 1}, refs: {}}
  const std = o => new T.MeshStandardMaterial(o)
  const maps = (n, extra) => std({map: tex[n], normalMap: tex[n + '_n'], roughnessMap: tex[n + '_r'], roughness: 1, metalness: 0, ...extra})
  const M = {
    tile: maps('tile', {color: 0x9aa89c, normalScale: new T.Vector2(.9, .9)}),
    floor: maps('floor', {color: 0x8a8f88, normalScale: new T.Vector2(.42, .42), roughness: .8}),
    ceil: maps('tile', {color: 0x4a524c, roughness: 1.3}),
    rust: maps('rust', {color: 0x8a8d84, metalness: .35}),
    iron: std({color: 0x161b19, roughness: .55, metalness: .7}),
    wood: maps('rust', {color: 0x4b3423, metalness: 0}),
    dark: std({color: 0x0b0d0c, roughness: .9}),
    cream: std({color: 0x8d8871, roughness: .8}),
    soil: maps('floor', {color: 0x2a2118, roughness: 1.4}),
    red: std({color: 0x7c1512, roughness: .5, metalness: .4}),
    brass: std({color: 0x9b7b3c, roughness: .35, metalness: .9}),
    cloth: std({color: 0x7d2027, roughness: .95, side: 2}),
  }
  const bins = new Map()
  const push = (g, mat) => { if (g.index) g = g.toNonIndexed(); for (const k in g.attributes) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); (bins.get(mat) || bins.set(mat, []).get(mat)).push(g) }
  // 箱: UVは実寸(1枚 = s m)
  function box(w, h, d, x, y, z, mat, {s = 1.8, ry = 0, rz = 0, rx = 0} = {}) {
    const g = new T.BoxGeometry(w, h, d), p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv
    for (let i = 0; i < p.count; i++) {
      const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), X = p.getX(i) + x, Y = p.getY(i) + y, Z = p.getZ(i) + z
      ax > .5 ? u.setXY(i, Z / s, Y / s) : ay > .5 ? u.setXY(i, X / s, Z / s) : u.setXY(i, X / s, Y / s)
    }
    if (rx || ry || rz) g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(rx, ry, rz)))
    g.translate(x, y, z); push(g, mat); return g
  }
  const cyl = (r1, r2, h, x, y, z, mat, {rx = 0, rz = 0, seg = 14} = {}) => { const g = new T.CylinderGeometry(r1, r2, h, seg); g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(rx, 0, rz))); g.translate(x, y, z); push(g, mat) }
  const pipe = (pts, r, mat, seg = 24) => push(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p => new T.Vector3(...p)), false, 'catmullrom', mat === M.wood ? .5 : .15), seg, r, 8), mat)
  const mesh = (g, m, x = 0, y = 0, z = 0, ry = 0) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); o.rotation.y = ry; scene.add(o); return o }

  // ---- 文字の札 ----
  function sign(w, h, draw, {bg = '#c9bf9f', px = 420, emissive = 0, map} = {}) {
    const c = document.createElement('canvas'); c.width = px; c.height = Math.round(px * h / w)
    const g = c.getContext('2d')
    if (map) g.drawImage(map, 0, 0, c.width, c.height); else { g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height); for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(60,45,20,${rnd(.09)})`; g.beginPath(); g.arc(rnd(c.width), rnd(c.height), rnd(14, 1), 0, 7); g.fill() } }
    draw(g, c.width, c.height)
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8
    const m = std({map: t, roughness: .75}); m.emissive.set(0xffffff); m.emissiveMap = t; m.emissiveIntensity = emissive || .03
    return new T.Mesh(new T.PlaneGeometry(w, h), m)
  }
  W.sign = sign
  const F = (g, px, col = '#1f1a12') => { g.font = `${px}px "Shippori Mincho"`; g.fillStyle = col; g.textAlign = 'center'; g.textBaseline = 'middle' }
  const vtext = (g, s, x, y, px, col, gap = 1.1) => { F(g, px, col); [...s].forEach((c, i) => { if (c === 'ー') { g.save(); g.translate(x, y + i * px * gap); g.rotate(Math.PI / 2); g.fillText(c, 0, 0); g.restore() } else g.fillText(c, x, y + i * px * gap) }) }

  // ---- 壁・床・天井 ----
  const wallX = (x0, x1, z, h, mat = M.tile, y0 = 0, t = .2) => box(x1 - x0, h, t, (x0 + x1) / 2, y0 + h / 2, z, mat)
  const wallZ = (z0, z1, x, h, mat = M.tile, y0 = 0, t = .2) => box(t, h, z1 - z0, x, y0 + h / 2, (z0 + z1) / 2, mat)
  // 管理室
  box(6.2, .1, 5.2, 0, -.05, 2.5, M.floor, {s: 2.6}); box(6.2, .1, 5.2, 0, 2.75, 2.5, M.ceil)
  wallZ(-.1, 5.1, -3, 2.7); wallZ(-.1, 5.1, 3, 2.7); wallX(-3, -.6, 0, 3.2); wallX(.6, 3, 0, 3.2); wallX(-.6, .6, 0, 1.1, M.tile, 2.1)
  wallX(-3, -.85, 5, 2.7); wallX(.85, 3, 5, 2.7); wallX(-.85, .85, 5, .5, M.tile, 2.2)
  // 廊下
  box(4.2, .1, 20.2, 0, -.05, -10, M.floor, {s: 2.6}); box(6.8, .1, 20, 0, 3.05, -10, M.ceil)
  // 温室
  box(18.4, .1, 18.4, 0, -.05, C.z, M.floor, {s: 2.6})
  for (const [a, b] of [[-9, -.9], [.9, 9]]) { wallX(a, b, -20, 4); wallX(a, b, -38, 4) }
  wallX(-.9, .9, -20, 1.6, M.tile, 2.4); wallX(-.9, .9, -38, 4)
  for (const x of [-9, 9]) { wallZ(-38, -29.7, x, 4); wallZ(-28.3, -20, x, 4); wallZ(-29.7, -28.3, x, 1.7, M.tile, 2.3) }
  // 機関室・衣装室
  for (const s of [-1, 1]) {
    box(8, .1, 8.2, s * 13, -.05, C.z, M.floor, {s: 2.6}); box(8, .1, 8.2, s * 13, 3.15, C.z, M.ceil)
    wallX(...(s < 0 ? [-17, -9] : [9, 17]), -33, 3.2, s < 0 ? M.rust : M.tile); wallX(...(s < 0 ? [-17, -9] : [9, 17]), -25, 3.2, s < 0 ? M.rust : M.tile); wallZ(-33, -25, s * 17, 3.2, s < 0 ? M.rust : M.tile)
  }
  // 巾木と見切り
  for (const s of [-1, 1]) { box(.06, .16, 20, s * 1.98, .08, -10, M.dark); box(.05, .16, 5, s * 2.88, .08, 2.5, M.dark) }
  // 扉枠
  const frame = (x, z, w, h, alongZ) => { for (const s of [-1, 1]) alongZ ? box(.3, h, .1, x, h / 2, z + s * w / 2, M.rust) : box(.1, h, .3, x + s * w / 2, h / 2, z, M.rust); alongZ ? box(.3, .12, w + .1, x, h + .03, z, M.rust) : box(w + .1, .12, .3, x, h + .03, z, M.rust) }
  frame(0, 0, 1.2, 2.1); frame(0, -20, 1.8, 2.4); frame(-9, C.z, 1.4, 2.3, true); frame(9, C.z, 1.4, 2.3, true)
  // 半開きの鉄扉
  box(.06, 2.05, 1.1, -.62, 1.04, .58, M.rust, {ry: 0}); box(.06, 2.2, 1.3, -9.8, 1.1, -28.25, M.rust, {}); 

  // ---- 展示槽 ----
  const glass = std({color: 0x9fc4b4, transparent: true, opacity: .1, roughness: .08, metalness: 0, depthWrite: false, envMapIntensity: 2.5})
  const grime = new T.MeshLambertMaterial({map: tex.grime, transparent: true, depthWrite: false, opacity: .75})
  const zs = [-3.6, -7.7, -11.8, -15.9], sp = [
    ['アオダイショウ', '日本・樹上性', 0x9fd08a, 1], ['ボールパイソン', '西アフリカ・夜行性', 0xffa352, 1],
    ['ミドリニシキヘビ', 'ニューギニア・樹上性', 0x6fd6a0, 1], ['ヒャン', '奄美・地中性', 0xff6a3a, 1],
    ['シロマダラ', '日本・夜行性', 0xbfd6c8, 1], ['貸出中', '', 0x57806a, 0],
    ['カーペットパイソン', '豪州・半樹上性', 0xe0b060, 1], ['アナコンダ（幼体）', '南米・水棲', 0x4fa58a, 1]]
  const ms = tex.mural.clone(); ms.repeat.set(.3, 1); ms.needsUpdate = true
  const muralS = std({map: ms, roughness: .95, color: 0xb0b0a8}), mural = std({map: tex.mural, roughness: .95}), leafM = std({map: tex.leaves, alphaTest: .45, side: 2, roughness: .55, color: 0x9fb09a})
  leafM.onBeforeCompile = s => { s.uniforms.uT = W.time; s.uniforms.uW = W.wind; s.vertexShader = 'uniform float uT,uW;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n{float k=.02*uW*min(1.,transformed.y*.5);transformed.x+=sin(uT*.9+transformed.z*1.3+transformed.y)*k;transformed.z+=cos(uT*.7+transformed.x*1.7)*k;}') }
  // 葉: 茎元が原点の曲げ板 (q: 0モンステラ 1シダ 2バナナ 3棕櫚)
  function leaf(q, x, y, z, size, yaw, tilt, droop = .5, bin = leafM) {
    const g = new T.PlaneGeometry(1, 1, 3, 6), p = g.attributes.position, u = g.attributes.uv, ox = q % 2 * .5, oy = q < 2 ? .5 : 0
    for (let i = 0; i < p.count; i++) { const a = p.getX(i), b = p.getY(i) + .5, k = tilt + droop * b * b; p.setXYZ(i, a, b * Math.cos(k), b * Math.sin(k) - Math.abs(a) * .18); u.setXY(i, ox + u.getX(i) * .5, oy + u.getY(i) * .5) }
    g.scale(size, size, size); g.rotateY(yaw); g.translate(x, y, z); g.computeVertexNormals(); push(g, bin)
  }
  const plant = (x, z, kind, s, y = .3) => { const n = kind === 1 ? 9 : kind === 2 ? 6 : 8, a0 = rnd(6.3); for (let i = 0; i < n; i++) leaf(kind, x + rnd(.1, -.1), y, z + rnd(.1, -.1), s * rnd(1.15, .7), a0 + i / n * 6.283 + rnd(.4, -.4), rnd(.75, .15), rnd(1.1, .5)) }
  const palm = (x, z, h, s, k = 3) => { const lx = rnd(.5, -.5), lz = rnd(.5, -.5); pipe([[x, 0, z], [x + lx * .3, h * .5, z + lz * .3], [x + lx, h, z + lz]], .09, M.wood, 10); for (let i = 0; i < 11; i++) leaf(k, x + lx, h - .05, z + lz, s * rnd(1.15, .8), i / 11 * 6.283 + rnd(.3, -.3), rnd(1.25, .35), rnd(1.3, .6)) }

  const snakeMat = c => { const m = std({map: tex.scale, normalMap: tex.scale_n, roughness: .62, envMapIntensity: .5, color: c, emissive: c, emissiveIntensity: .05}); m.onBeforeCompile = s => { s.uniforms.uT = W.time; s.vertexShader = 'uniform float uT;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y+=sin(uv.x*9.-uT*.8)*.008;transformed.x+=sin(uv.x*14.-uT*.6)*.012*uv.x;') }; return m }
  W.snakeGeo = (pts, r, seg = 90, rs = 10, uvx = 12) => {
    const cv = new T.CatmullRomCurve3(pts.map(p => new T.Vector3(...p))), g = new T.TubeGeometry(cv, seg, r, rs), p = g.attributes.position, u = g.attributes.uv, v = new T.Vector3(), c = new T.Vector3()
    for (let i = 0; i < p.count; i++) { const t = u.getX(i); cv.getPointAt(t, c); v.fromBufferAttribute(p, i).sub(c); const k = t > .93 ? 1.15 * Math.sqrt(Math.max(0, 1 - ((t - .95) / .05) ** 2 * (t > .95 ? 1 : 0))) : Math.min(1, .08 + t * 2.4) * (t > .88 ? .8 : 1); v.multiplyScalar(Math.max(.06, k)); p.setXYZ(i, c.x + v.x, c.y + v.y, c.z + v.z); u.setXY(i, t * uvx, u.getY(i) * 2) }
    g.computeVertexNormals(); return g
  }
  for (const s of [-1, 1]) {
    // 窓の間を埋める壁
    let z0 = 0; for (const z of zs) { wallZ(z - 0 + 1.35, z0, s * 2, 3); z0 = z - 1.35 } wallZ(-20, z0, s * 2, 3)
    zs.forEach((z, i) => {
      const id = i * 2 + (s > 0 ? 1 : 0), [name, sub, col, has] = sp[id]
      wallZ(z - 1.35, z + 1.35, s * 2, .85); wallZ(z - 1.35, z + 1.35, s * 2, .7, M.tile, 2.3)
      box(1.2, .06, 2.7, s * 2.7, .86, z, M.soil); box(1.2, .06, 2.7, s * 2.7, 2.32, z, M.dark); for (const e of [-1, 1]) box(1.2, 1.5, .05, s * 2.7, 1.6, z + e * 1.36, M.dark)
      const back = mesh(new T.PlaneGeometry(2.7, 1.45), mural, s * 3.25, 1.58, z, -s * Math.PI / 2)
      for (const e of [-1, 1]) { const o = mesh(new T.PlaneGeometry(1.2, 1.45), muralS, s * 2.7, 1.58, z + e * 1.33, e > 0 ? Math.PI : 0) }
      const gl = mesh(new T.PlaneGeometry(2.7, 1.45), glass, s * 2.02, 1.58, z, -s * Math.PI / 2); gl.renderOrder = 3
      const gr = mesh(new T.PlaneGeometry(2.7, 1.45), grime, s * 2.01, 1.58, z, -s * Math.PI / 2); gr.renderOrder = 4
      for (const e of [-1, 1]) box(.12, 1.55, .07, s * 1.93, 1.58, z + e * 1.35, M.rust); box(.12, .07, 2.77, s * 1.93, .85, z, M.rust); box(.12, .07, 2.77, s * 1.93, 2.31, z, M.rust)
      const b0 = rnd(.4, -.4); pipe([[s * 2.9, .9, z - 1.1], [s * 2.55, 1.35, z - .4 + b0], [s * 2.75, 1.55, z + .4], [s * 2.6, 2.1, z + 1.2]], .045, M.wood)
      for (let k = 0; k < 3; k++) { const n = 5, px = s * rnd(3, 2.6), pz = z + rnd(1.1, -1.1), kd = [1, 0, 1][k]; for (let q = 0; q < n; q++) leaf(kd, px, .9, pz, rnd(.75, .4), q / n * 6.28, rnd(.9, .3), .9) }
      if (has) {
        const pts = []; const cx = s * 2.5, cz = z + rnd(.5, -.5)
        if (id % 3 === 0) for (let k = 0; k < 14; k++) { const a = k * 1.0; pts.push([cx + Math.cos(a) * (.22 - k * .008), .95 + k * .012, cz + Math.sin(a) * (.3 - k * .012)]) }
        else for (let k = 0; k < 12; k++) { const t = k / 11; pts.push([s * (2.6 + Math.sin(k * 1.9) * .09), 1 + t * .85 + Math.cos(k * 1.9) * .06, z - .95 + t * 1.75]) }
        pts.push([s * 2.25, pts.at(-1)[1] + .08, pts.at(-1)[2] + .12], [s * 2.12, pts.at(-1)[1] + .06, pts.at(-1)[2] + .1])
        const sn = mesh(W.snakeGeo(pts, id === 7 ? .07 : .042), snakeMat([0x9fae7a, 0xb98a52, 0x9fe08a, 0xd8642e, 0xcfc8b8, 0, 0xb09a4c, 0x66704a][id]))
        W.swing.push(sn); sn.userData.tank = id
      }
      const tube = mesh(new T.BoxGeometry(.05, .04, 1.9), new T.MeshBasicMaterial({color: new T.Color(col).multiplyScalar(has ? 2.6 : .5)}), s * 2.3, 2.26, z)
      const em = {pos: new T.Vector3(s * 2.35, 1.95, z), color: new T.Color(col), i: has ? 5 : .9, range: 5.5, on: 1, tube, base: tube.material.color.clone(), id: 'tank' + id}
      W.emitters.push(em)
      const sg = sign(.62, .3, (g, w, h) => { F(g, name.length > 8 ? 40 : 50); g.fillText(name, w / 2, h * .4); F(g, 24, '#5a4c36'); g.fillText(sub, w / 2, h * .74) }); sg.position.set(s * 1.885, .62, z); sg.rotation.y = -s * Math.PI / 2; scene.add(sg)
      // 温度計
      const dial = sign(.17, .17, (g, w) => { g.fillStyle = '#e6dfc8'; g.beginPath(); g.arc(w / 2, w / 2, w * .47, 0, 7); g.fill(); g.strokeStyle = '#222'; g.lineWidth = 8; for (let k = 0; k < 11; k++) { const a = 2.4 + k * .45; g.beginPath(); g.moveTo(w / 2 + Math.cos(a) * w * .36, w / 2 + Math.sin(a) * w * .36); g.lineTo(w / 2 + Math.cos(a) * w * .43, w / 2 + Math.sin(a) * w * .43); g.stroke() } g.strokeStyle = '#a01c14'; g.lineWidth = 12; const a = [4.6, 4.9, 5.1, 5.3, 4.5, 2.6, 4.9, 4.7][id]; g.beginPath(); g.moveTo(w / 2, w / 2); g.lineTo(w / 2 + Math.cos(a) * w * .34, w / 2 + Math.sin(a) * w * .34); g.stroke() }, {bg: '#23201a'})
      dial.position.set(s * 1.865, 1.3, z + 1.62); dial.rotation.y = -s * Math.PI / 2; scene.add(dial); cyl(.1, .1, .05, s * 1.89, 1.3, z + 1.62, M.brass, {rz: Math.PI / 2})
      TANKS[id] = {id, z, side: s, name, em, dial: new T.Vector3(s * 1.86, 1.3, z + 1.62)}
    })
  }
  // 廊下の天井: 配管と死んだ蛍光灯
  for (const x of [-1.5, -1.25, 1.55]) pipe([[x, 2.85, -.2], [x, 2.85, -10], [x, 2.85, -19.8]], x > 0 ? .07 : .045, M.rust)
  const fl = (x, y, z, id, i = 3.2, col = 0xcfe8d6) => { box(.16, .07, 1.3, x, y + .05, z, M.cream); const tube = mesh(new T.CylinderGeometry(.02, .02, 1.2, 8), new T.MeshBasicMaterial({color: new T.Color(col).multiplyScalar(3)}), x, y, z); tube.rotation.x = Math.PI / 2; const e = {pos: new T.Vector3(x, y - .1, z), color: new T.Color(col), i, range: 7, on: 1, tube, base: tube.material.color.clone(), id, flick: 1}; W.emitters.push(e); return e }
  fl(0, 2.62, 2.6, 'office', 5); fl(0, 2.9, -9.8, 'hall', 1.6)
  const ex = sign(.62, .24, (g, w, h) => { F(g, 78, '#d8ffe6'); g.fillText('大 温 室', w / 2, h * .54) }, {bg: '#0c5a36', emissive: 1.1}); ex.position.set(0, 2.62, -19.86); scene.add(ex)
  W.emitters.push({pos: new T.Vector3(0, 2.5, -19.3), color: new T.Color(0x3dffa0), i: 1.5, range: 5, on: 1, id: 'exit'})

  // ---- 管理室の物 ----
  box(.85, .06, 1.7, -2.4, .76, 2.2, M.wood); for (const z of [1.42, 2.98]) box(.8, .74, .06, -2.4, .37, z, M.wood); box(.75, .5, .5, -2.42, .48, 2.68, M.wood)
  const logP = new T.Vector3(-2.35, .81, 2.15)
  const paper = std({map: tex.paper, roughness: .9, color: 0x9a948a}); for (const s of [-1, 1]) { const o = mesh(new T.PlaneGeometry(.24, .33), paper, logP.x, .806, logP.z + s * .122); o.rotation.set(-Math.PI / 2, 0, Math.PI / 2) } box(.36, .018, .52, logP.x, .795, logP.z, M.cloth)
  cyl(.09, .11, .03, -2.62, .805, 1.6, M.iron); pipe([[-2.62, .8, 1.6], [-2.62, 1.12, 1.62], [-2.48, 1.24, 1.72]], .012, M.brass, 14); { const g = new T.ConeGeometry(.12, .14, 20, 1, true); g.rotateZ(-.4); g.translate(-2.43, 1.2, 1.76); push(g, M.rust) }
  const bulb = mesh(new T.SphereGeometry(.035, 12, 8), new T.MeshBasicMaterial({color: new T.Color(0xffb868).multiplyScalar(4)}), -2.42, 1.15, 1.77)
  W.emitters.push({pos: new T.Vector3(-2.32, 1.08, 1.85), color: new T.Color(0xffb066), i: 1.5, range: 4.5, on: 1, tube: bulb, base: bulb.material.color.clone(), id: 'desk'})
  // 椅子・ロッカー・掲示
  box(.42, .05, .42, -1.55, .45, 2.2, M.cloth); box(.05, .5, .4, -1.33, .78, 2.2, M.cloth); for (const [a, b] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) cyl(.015, .015, .45, -1.55 + a * .18, .225, 2.2 + b * .18, M.iron)
  for (let i = 0; i < 4; i++) { box(.5, 1.85, .46, 2.68, .93, .6 + i * .5, M.rust, {s: 2.2}); box(.01, .2, .02, 2.42, 1, .44 + i * .5, M.brass) }
  const poster = sign(.72, .96, (g, w, h) => { F(g, 74, '#8d1c12'); g.fillText('市立爬蟲館', w / 2, h * .1); F(g, 34, '#1d4a30'); g.fillText('大温室　公開中', w / 2, h * .19) }, {px: 720, map: tex.poster.image})
  const pc = poster.clone(); poster.position.set(2.88, 1.55, 3.6); poster.rotation.y = -Math.PI / 2; scene.add(poster); pc.position.set(1.885, 1.6, -1.35); pc.rotation.y = -Math.PI / 2; scene.add(pc)
  const clock = W.refs.clock = sign(.36, .36, (g, w) => { g.fillStyle = '#ded6bd'; g.beginPath(); g.arc(w / 2, w / 2, w * .48, 0, 7); g.fill(); F(g, 44); for (let k = 1; k < 13; k++) g.fillText(k, w / 2 + Math.sin(k * .5236) * w * .38, w / 2 - Math.cos(k * .5236) * w * .38); g.lineCap = 'round'; g.strokeStyle = '#1a1712'; for (const [a, l, t] of [[2.14 * .5236, .22, 14], [.14 * 6.283, .32, 8]]) { g.lineWidth = t; g.beginPath(); g.moveTo(w / 2, w / 2); g.lineTo(w / 2 + Math.sin(a) * w * l, w / 2 - Math.cos(a) * w * l); g.stroke() } }, {bg: '#2a2419'}); clock.position.set(-1.5, 2.1, .11); scene.add(clock)
  // 玄関(出口)
  const door = W.refs.exit = new T.Group(); door.position.set(0, 0, 4.98); scene.add(door)
  for (const s of [-1, 1]) { const f = new T.Mesh(new T.BoxGeometry(.82, 2.18, .06), M.rust); f.position.set(s * .42, 1.09, 0); door.add(f); const g = new T.Mesh(new T.PlaneGeometry(.5, 1.1), new T.MeshBasicMaterial({color: 0x0c1518})); g.position.set(s * .42, 1.35, -.035); g.rotation.y = Math.PI; door.add(g); (W.refs.exitGlass ||= []).push(g) }
  const nw = sign(.5, .18, (g, w, h) => { F(g, 74, '#b02318'); g.fillText('閉 館', w / 2, h * .54) }); nw.position.set(0, 1.8, 4.93); nw.rotation.y = Math.PI; scene.add(nw)

  // ---- 温室 ----
  // ガラス屋根: 骨組みと月明かりの空
  const roofY = x => 4 + 3.6 * Math.cos(x / 9 * Math.PI / 2)
  for (let i = 0; i <= 9; i++) { const z = -20 - i * 2, pts = []; for (let k = 0; k <= 12; k++) { const x = -9 + k * 1.5; pts.push([x, roofY(x), z]) } pipe(pts, .06, M.iron, 24) }
  for (let k = 0; k <= 12; k++) { const x = -9 + k * 1.5; box(.05, .05, 18, x, roofY(x), C.z, M.iron) }
  for (const z of [-20, -38]) { const sh = new T.Shape(); sh.moveTo(-9, 4); for (let k = 0; k <= 24; k++) { const x = -9 + k * .75; sh.lineTo(x, roofY(x)) } sh.lineTo(9, 4); const o = mesh(new T.ShapeGeometry(sh), new T.MeshBasicMaterial({color: 0x0a1a1e, side: 2}), 0, 0, z) }
  const roofG = new T.PlaneGeometry(18, 18, 36, 1); { const p = roofG.attributes.position; for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i), roofY(p.getX(i)) + .05, p.getY(i)) }
  const roof = W.refs.roof = mesh(roofG, new T.ShaderMaterial({side: 2, uniforms: {t: W.time, dawn: {value: 0}}, vertexShader: 'varying vec3 p;varying vec2 u;void main(){u=uv;p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec3 p;varying vec2 u;uniform float t,dawn;
    float h(vec2 a){return fract(sin(dot(a,vec2(12.98,78.2)))*43758.5);}
    float n(vec2 a){vec2 i=floor(a),f=fract(a);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
    void main(){float c=n(p.xz*.35+t*.03)*.6+n(p.xz*.9-t*.05)*.4;float moon=exp(-length(p.xz-vec2(-2.5,-3.))*.42);
    vec2 g=p.xz*vec2(7.,1.1);g.y+=t*(1.4+h(vec2(floor(g.x),1.))*1.6)*(p.x>0.?1.:1.);float streak=smoothstep(.8,1.,n(vec2(floor(g.x)*3.1,g.y*2.)))*smoothstep(.5,.1,abs(fract(g.x)-.5));
    vec3 col=vec3(.012,.03,.038)*(.4+c)+vec3(.16,.25,.28)*moon*(.35+c*.9);col+=vec3(.12,.2,.22)*streak*(.15+moon);float d=smoothstep(.35,.75,n(p.xz*.8));col*=1.-.6*d;col=mix(col,vec3(.75,.68,.55)*(.6+c*.5),dawn);gl_FragColor=vec4(col,1.);}`}), 0, 0, C.z)
  // 花壇
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const zc = C.z + sz * 5.5
    box(3.75, .32, 6.9, sx * 7.1, .16, C.z + sz * 5.5, M.soil); box(.14, .42, 6.9, sx * 5.22, .21, C.z + sz * 5.5, M.tile, {s: 1.8}); box(3.75, .42, .14, sx * 7.1, .21, C.z + sz * 2.03, M.tile, {s: 1.8})
    box(3.6, .32, 3.3, sx * 3.35, .16, C.z + sz * 7.3, M.soil); box(3.6, .42, .14, sx * 3.35, .21, C.z + sz * 5.62, M.tile, {s: 1.8}); box(.14, .42, 3.3, sx * 1.55, .21, C.z + sz * 7.3, M.tile, {s: 1.8})
    palm(sx * 7.4, C.z + sz * 4, rnd(4.3, 3.2), 1.9, 3); palm(sx * 6.6, C.z + sz * 7.6, rnd(5, 4), 2.2, 2); palm(sx * 3.2, C.z + sz * 7.9, rnd(3.2, 2.4), 1.7, 3)
    for (let k = 0; k < 11; k++) plant(sx * rnd(8.6, 5.6), C.z + sz * rnd(8.7, 2.5), [0, 1, 2, 1][k % 4], rnd(1.35, .7))
    for (let k = 0; k < 6; k++) plant(sx * rnd(4.9, 1.9), C.z + sz * rnd(8.6, 6), [1, 0, 1][k % 3], rnd(1, .6))
    // 垂れる蔓
    for (let k = 0; k < 6; k++) { const x = sx * rnd(8, 2.6), z = C.z + sz * rnd(8, 2), y = roofY(x), l = rnd(3, 1.4); pipe([[x, y, z], [x + rnd(.3, -.3), y - l * .5, z + rnd(.3, -.3)], [x + rnd(.2, -.2), y - l, z]], .012, M.wood, 8); for (let q = 0; q < 7; q++) leaf(0, x + rnd(.1, -.1), y - l * (q + 1) / 7, z, rnd(.3, .16), rnd(6.3), 1.8, .8) }
    const e = {pos: new T.Vector3(sx * 5.4, .75, C.z + sz * 3.4), color: new T.Color(0xffa04a), i: 1.7, range: 5, on: 1, id: 'bed'}; e.tube = mesh(new T.SphereGeometry(.05, 10, 8), new T.MeshBasicMaterial({color: new T.Color(0xffa04a).multiplyScalar(3)}), sx * 5.22, .6, C.z + sz * 3.4); e.base = e.tube.material.color.clone(); box(.1, .14, .1, sx * 5.22, .49, C.z + sz * 3.4, M.iron); W.emitters.push(e)
  }
  // ---- 檻 ----
  const cg = new T.MeshBasicMaterial({color: 0x16211e, transparent: true, opacity: .1, side: 2, depthWrite: false})
  const cgr = new T.MeshLambertMaterial({map: tex.grime, transparent: true, opacity: .5, side: 2, depthWrite: false})
  const side = 2 * C.r * Math.tan(Math.PI / 8), H = 3.3
  { const g = new T.CylinderGeometry(C.r * 1.08, C.r * 1.08, .22, 8, 1); g.rotateY(Math.PI / 8); g.translate(0, .11 - .1, C.z); push(g, M.tile) } { const g = new T.CylinderGeometry(C.r - .05, C.r - .05, .06, 8, 1); g.rotateY(Math.PI / 8); g.translate(0, .115, C.z); push(g, M.soil) }
  const panel = () => { const g = new T.Group(), a = new T.Mesh(new T.PlaneGeometry(side, H), cg), b = new T.Mesh(new T.PlaneGeometry(side, H), cgr); a.renderOrder = 6; b.renderOrder = 7; b.position.z = .005; g.add(a, b); return g }
  for (let k = 0; k < 8; k++) {
    const a = k * Math.PI / 4, px = Math.sin(a) * C.r, pz = C.z + Math.cos(a) * C.r, v = a + Math.PI / 8, R = C.r / Math.cos(Math.PI / 8)
    box(.09, H + .1, .09, Math.sin(v) * R, H / 2 + .1, C.z + Math.cos(v) * R, M.rust)
    if (k === 0) { const d = W.refs.cage = new T.Group(); d.position.set(-side / 2, H / 2 + .12, pz); const p = panel(); p.position.x = side / 2; d.add(p); for (const [w, h, x, y] of [[.06, H, .05, 0], [.06, H, side - .05, 0], [side, .07, side / 2, -.45], [side, .07, side / 2, H / 2 - .04]]) { const b = new T.Mesh(new T.BoxGeometry(w, h, .06), M.rust); b.position.set(x, y, 0); d.add(b) } const l = new T.Mesh(new T.BoxGeometry(.07, .2, .12), M.brass); l.position.set(side - .12, -.45, .04); d.add(l); scene.add(d) }
    else { const p = panel(); p.position.set(px, H / 2 + .12, pz); p.rotation.y = a; scene.add(p) }
    for (const y of [.14, 1.2, H + .1]) if (!(k === 0 && y < 3)) box(side, .06, .06, px, y, pz, M.rust, {ry: 0}), (() => { const l = bins.get(M.rust), g = l[l.length - 1]; g.translate(-px, -y, -pz); g.rotateY(a); g.translate(px, y, pz) })()
    box(.05, .05, C.r, 0, 0, 0, M.rust); { const l = bins.get(M.rust), g = l[l.length - 1]; g.translate(0, H + .1, C.r / 2); g.rotateY(v); g.translate(0, 0, C.z) }
  }
  cyl(.42, .5, .3, 0, .27, C.z, M.wood, {seg: 20})                                      // 台座
  pipe([[-1.5, .1, C.z - 1.2], [-1.2, 1.2, C.z - 1.35], [-.5, 2.1, C.z - 1.5], [.6, 2.7, C.z - 1.4], [1.4, 3.1, C.z - 1]], .08, M.wood); for (let k = 0; k < 5; k++) plant(rnd(1.5, -1.5), C.z - rnd(1.7, 1.1), [1, 0][k % 2], rnd(.8, .5), .14)
  cyl(.03, .03, .5, 0, H - .12, C.z, M.iron); { const g = new T.ConeGeometry(.3, .32, 24, 1, true); g.translate(0, H - .45, C.z); const m = std({color: 0x232725, side: 2, metalness: .6, roughness: .5}); push(g, m) }
  const hb = W.refs.heatBulb = mesh(new T.SphereGeometry(.1, 16, 12), new T.MeshBasicMaterial({color: new T.Color(0xff5a30).multiplyScalar(6)}), 0, H - .52, C.z)
  const cone = W.refs.cone = mesh(new T.ConeGeometry(1.9, H - .6, 40, 1, true), new T.ShaderMaterial({transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: 2, uniforms: {k: {value: 1}, t: W.time}, vertexShader: 'varying vec2 u;varying vec3 n,v;void main(){u=uv;n=normalize(normalMatrix*normal);vec4 p=modelViewMatrix*vec4(position,1.);v=normalize(-p.xyz);gl_Position=projectionMatrix*p;}', fragmentShader: 'varying vec2 u;varying vec3 n,v;uniform float k,t;void main(){float e=pow(abs(dot(n,v)),2.);gl_FragColor=vec4(vec3(1.,.34,.17)*k*e*pow(max(u.y,0.),1.6)*.32,1.);}'}), 0, .14 + (H - .6) / 2, C.z)
  // 解説板
  const plate = sign(1.0, .62, (g, w, h) => { g.strokeStyle = '#5d4b2c'; g.lineWidth = 6; g.strokeRect(20, 20, w - 40, h - 40); F(g, 190, '#17130c'); g.fillText('ドチタオ', w / 2, h * .3); F(g, 58, '#241b0f'); g.fillText('学名なし　／　採集地不明　／　体温二十八度', w / 2, h * .54); F(g, 60, '#8a1c14'); g.fillText('硝子を叩かないでください', w / 2, h * .74) }, {px: 1400})
  plate.material.color.set(0x9a9a92); plate.position.set(1.62, 1.02, C.z + 3.3); plate.rotation.set(-.6, 0, 0); scene.add(plate); box(1.06, .04, .68, 1.62, .995, C.z + 3.28, M.wood, {}); cyl(.03, .04, 1, 1.62, .5, C.z + 3.25, M.iron)
  { const l = bins.get(M.wood), g = l[l.length - 1]; g.translate(-1.62, -1.0, -(C.z + 3.29)); g.rotateX(.97); g.translate(1.62, .998, C.z + 3.28) }

  // ---- 弁 ----
  W.refs.valves = {}
  const valve = (k, x, y, z, ry) => { const g = new T.Group(); g.position.set(x, y, z); g.rotation.y = ry; const w = new T.Group(); w.position.z = .16; w.add(new T.Mesh(new T.TorusGeometry(.15, .018, 10, 28), M.red)); for (let i = 0; i < 3; i++) { const b = new T.Mesh(new T.BoxGeometry(.3, .022, .02), M.red); b.rotation.z = i * Math.PI / 3; w.add(b) } const s = new T.Mesh(new T.CylinderGeometry(.022, .022, .2), M.brass); s.rotation.x = Math.PI / 2; s.position.z = .08; const p = new T.Mesh(new T.CylinderGeometry(.06, .06, 1.8, 14), M.rust); p.position.y = -.2; g.add(w, s, p); scene.add(g); W.refs.valves[k] = {wheel: w, pos: new T.Vector3(x + Math.sin(ry) * .2, y, z + Math.cos(ry) * .2)} }
  valve('hall', -1.82, 1.25, -9.75, Math.PI / 2); valve('green', .55, 1.3, -37.82, 0); valve('boiler', -13.2, 1.3, -25.18, Math.PI)
  // ---- 機関室 ----
  cyl(1.15, 1.15, 3, -14.9, 1.25, -30.4, M.rust, {rx: Math.PI / 2, seg: 28}); box(2.2, .4, 2.8, -14.9, .2, -30.4, M.dark); cyl(.9, .9, .12, -14.9, 1.25, -28.86, M.iron, {rx: Math.PI / 2, seg: 28})
  const fire = W.refs.fire = mesh(new T.CircleGeometry(.42, 24), new T.ShaderMaterial({uniforms: {t: W.time, k: {value: 1}}, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 u;uniform float t,k;float h(vec2 a){return fract(sin(dot(a,vec2(12.98,78.2)))*43758.5);}float n(vec2 a){vec2 i=floor(a),f=fract(a);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}void main(){float f=n(u*vec2(5.,3.)-vec2(0.,t*1.6))*n(u*vec2(9.,5.)-vec2(0.,t*2.6));float b=step(.32,fract(u.x*7.));gl_FragColor=vec4(vec3(5.,1.25,.2)*(f*2.2+.12)*b*k,1.);}'}), -14.9, 1.1, -28.79)
  const be = {pos: new T.Vector3(-14.7, 1.1, -28), color: new T.Color(0xff5a1c), i: 9, range: 7.5, on: 1, id: 'boiler', flame: 1}; W.emitters.push(be); W.emitters.push({pos: new T.Vector3(-11.4, 2.7, -27), color: new T.Color(0xffc080), i: 1.6, range: 6, on: 1, id: 'boilerlamp', flick: 1})
  for (const [a, b, r] of [[-16.4, -26, .1], [-16.1, -26.3, .06], [-10, -32.4, .13], [-10.4, -32.5, .06]]) { cyl(r, r, 3.2, a, 1.6, b, M.rust); pipe([[a, 2.7, b], [a + 1.4, 2.8, b - 1.1], [-14.9, 2.5, -30]], r * .8, M.rust, 16) }
  for (let i = 0; i < 3; i++) box(.5, .5 + i * .14, .5, -10.3 + i * .55, .3, -25.6 + (i % 2) * .15, M.wood, {ry: 0})
  // ---- 衣装室 ----
  const railY = 2.02; for (const z of [-31.9, -26.1]) { pipe([[10.3, railY, z], [16.4, railY, z]], .02, M.brass, 4); for (const x of [10.3, 13.3, 16.4]) cyl(.018, .022, railY, x, railY / 2, z, M.iron) }
  W.refs.railZ = [-31.9, -26.1]; W.refs.railY = railY
  box(1.5, .05, .7, 16.4, .76, -29, M.wood); for (const s of [-1, 1]) box(1.4, .74, .05, 16.4, .37, -29 + s * .3, M.wood); box(.5, .3, .18, 16.5, .93, -29.1, M.iron); cyl(.05, .05, .1, 16.75, 1.05, -29.1, M.brass, {rz: 1.57}); box(.9, .02, .5, 16.1, .8, -28.9, M.cloth, {ry: .2})
  box(.32, .04, 3, 16.75, 1.7, -29, M.wood); box(.32, .04, 3, 16.75, 2.15, -29, M.wood)
  const jar = std({color: 0xb8c98a, transparent: true, opacity: .32, roughness: .1, emissive: 0x35451a, emissiveIntensity: .35, depthWrite: false})
  for (let i = 0; i < 12; i++) { const x = 16.75, y = i < 6 ? 1.72 : 2.17, z = -30.3 + (i % 6) * .5, h = rnd(.34, .22), r = rnd(.1, .07); const o = mesh(new T.CylinderGeometry(r, r, h, 16), jar, x, y + h / 2, z); o.renderOrder = 2; cyl(r * 1.05, r * 1.05, .03, x, y + h + .01, z, M.dark); const p = []; for (let k = 0; k < 9; k++) p.push([x + Math.cos(k * 1.3) * r * .55, y + .03 + k * h * .09, z + Math.sin(k * 1.3) * r * .55]); push(W.snakeGeo(p, .014, 30, 6, 4), M.cream) }
  const sb = mesh(new T.SphereGeometry(.05, 12, 8), new T.MeshBasicMaterial({color: new T.Color(0xffc890).multiplyScalar(4)}), 13, 2.35, -29); pipe([[13, 3.1, -29], [13, 2.4, -29]], .008, M.dark, 2)
  W.emitters.push({pos: new T.Vector3(13, 2.25, -29), color: new T.Color(0xffbb7c), i: 9, range: 8, on: 1, tube: sb, base: sb.material.color.clone(), id: 'dress', flick: 1})
  const ds = sign(.7, .24, (g, w, h) => { F(g, 72); g.fillText('衣 装 室', w / 2, h * .54) }); ds.position.set(8.88, 2.55, C.z); ds.rotation.y = -Math.PI / 2; scene.add(ds)
  const bs = sign(.7, .24, (g, w, h) => { F(g, 72); g.fillText('機 関 室', w / 2, h * .54) }); bs.position.set(-8.88, 2.55, C.z); bs.rotation.y = Math.PI / 2; scene.add(bs)

  // ---- まとめる ----
  for (const [mat, gs] of bins) { const m = new T.Mesh(mergeGeometries(gs), mat); m.receiveShadow = true; m.castShadow = true; if (mat === leafM) m.customDepthMaterial = new T.MeshDepthMaterial({depthPacking: T.RGBADepthPacking, map: tex.leaves, alphaTest: .45}); scene.add(m) }

  // ---- 雨・塵・霧 ----
  { const n = 420, a = new Float32Array(n * 6), s = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const x = rnd(8.6, -8.6), z = C.z + rnd(8.6, -8.6), r = rnd(); a.set([x, 0, z, x, 1, z], i * 6); s[i * 2] = s[i * 2 + 1] = r } const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(a, 3)); g.setAttribute('s', new T.BufferAttribute(s, 1)); const m = new T.ShaderMaterial({transparent: true, depthWrite: false, uniforms: {t: W.time}, vertexShader: 'attribute float s;uniform float t;varying float v;void main(){vec3 p=position;float on=step(.93,fract(s*37.));float y=fract(s-t*(.9+s*.3))*8.;p.y=y+position.y*.28;v=on*(1.-position.y);gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}', fragmentShader: 'varying float v;void main(){if(v<.01)discard;gl_FragColor=vec4(.5,.65,.68,.35*v);}'}); const o = new T.LineSegments(g, m); o.frustumCulled = false; scene.add(o) }
  const mistM = W.mistMat = new T.ShaderMaterial({transparent: true, depthWrite: false, uniforms: {t: W.time, map: {value: tex.puff}}, vertexShader: 'attribute vec3 c;attribute vec3 q;varying vec2 u;varying float a;uniform float t;uniform float k;void main(){u=uv;float l=fract(q.x+t*q.y);vec3 p=c;p.x+=sin(q.x*40.+t*.3)*.5*l*q.z;p.z+=cos(q.x*31.+t*.27)*.5*l*q.z;p.y+=l*q.z*.7;a=sin(l*3.14159);vec4 m=modelViewMatrix*vec4(p,1.);m.xy+=position.xy*(1.+l*1.6)*q.z;a*=smoothstep(.4,1.8,-m.z);gl_Position=projectionMatrix*m;}', fragmentShader: 'uniform sampler2D map;uniform float k;uniform vec3 tint;varying vec2 u;varying float a;void main(){float d=texture2D(map,u).r;gl_FragColor=vec4(tint,d*a*k);}'})
  W.mist = (x, z, r, n = 26, size = 1.3, tint = 0x9fc4c8, k = .16, y = .1) => { const g = new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(1, 1)); g.instanceCount = n; const c = new Float32Array(n * 3), q = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const a = rnd(6.28), d = Math.sqrt(rnd()) * r; c.set([x + Math.cos(a) * d, y + rnd(.5), z + Math.sin(a) * d], i * 3); q.set([rnd(), rnd(.09, .04), size * rnd(1.3, .7)], i * 3) } g.setAttribute('c', new T.InstancedBufferAttribute(c, 3)); g.setAttribute('q', new T.InstancedBufferAttribute(q, 3)); const m = mistM.clone(); m.uniforms.t = W.time; m.uniforms.map.value = tex.puff; m.uniforms.k = {value: k}; m.uniforms.tint = {value: new T.Color(tint)}; const o = new T.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 8; o.userData.n = n; (W.mists ||= []).push(o); g.instanceCount = Math.ceil(n * (W.mistK || 1)); scene.add(o); return o }
  W.mist(0, C.z, 8, 40, 2.4, 0x35504e, .1, 0); W.mist(0, -10, 6, 16, 1.6, 0x2c4440, .07, 0)
  // 月の光条
  const shaft = new T.ShaderMaterial({transparent: true, depthWrite: false, side: 2, blending: T.AdditiveBlending, uniforms: {k: {value: 1}}, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 u;uniform float k;void main(){float e=sin(u.x*3.14159);gl_FragColor=vec4(vec3(.17,.3,.34)*e*e*pow(max(u.y,0.),.7)*.16*k*smoothstep(0.,.25,u.y),1.);}'})
  W.refs.shaft = shaft; for (const [x, z, w, r] of [[-3.6, -26, 1.6, .22], [2.8, -33, 2, .18], [-5.6, -32.5, 1.2, .25], [4.2, -24.5, 1, .2]]) for (const ry of [0, Math.PI / 2]) { const o = mesh(new T.PlaneGeometry(w, 7.4), shaft, x, 3.5, z, ry); o.rotation.z = r; o.renderOrder = 9 }

  // ---- 歩ける範囲 ----
  const R = [[-2.6, 2.6, .35, 4.6], [-.36, .36, -.6, .6], [-1.6, 1.6, -19.7, -.4], [-.6, .6, -20.9, -19.4], [-1.2, 1.2, -23.8, -20.4], [-4.85, 4.85, -34.3, -23.6], [-1.2, 1.2, -37.4, -34.1], [-8.75, -4.7, -30.7, -27.3], [4.7, 8.75, -30.7, -27.3], [-10, -8.5, -29.35, -28.65], [8.5, 10, -29.35, -28.65], [-16.5, -9.45, -32.5, -25.5], [9.45, 16.5, -32.5, -25.5]]
  const B = [[-3, -1.72, 1.1, 3.2], [-1.85, -1.2, 1.9, 2.5], [2.1, 3, 0, 2.6], [-16.3, -13.4, -32.6, -28.4], [15.4, 17, -30.7, -27.3], [10, 16.8, -32.6, -31.35], [10, 16.8, -26.65, -25.4], [1.0, 2.25, -26.1, -25.45], [-10.7, -8.9, -26, -25]]
  W.cageOpen = false
  W.canStand = (x, z) => {
    if (!R.some(r => x >= r[0] && x <= r[1] && z >= r[2] && z <= r[3])) return false
    if (B.some(r => x > r[0] && x < r[1] && z > r[2] && z < r[3])) return false
    const d = Math.hypot(x - C.x, z - C.z); if (d < .72) return false
    if (d < C.r + .42 && d > C.r - .5 && !(W.cageOpen && Math.abs(x) < .55 && z > C.z)) return false
    return true
  }
  W.zone = (x, z) => z > 0 ? 'office' : z > -20 ? 'hall' : x < -9 ? 'boiler' : x > 9 ? 'dress' : 'green'
  // ---- 経路 ----
  const N = {o1: [0, 3.4], o0: [0, .5], g0: [0, -1.4], g1: [0, -6], g2: [0, -11], g3: [0, -16], g4: [0, -20.6], b0: [-9, C.z], b1: [-12, C.z + 1], s0: [9, C.z], s1: [12.6, C.z], e0: [0, C.z + 2.4], e1: [0, C.z + 1.05], n: [0, -36], bv: [-12.6, -26.4]}
  for (let k = 0; k < 8; k++) N['r' + k] = [Math.sin(k * Math.PI / 4) * 4.1, C.z + Math.cos(k * Math.PI / 4) * 4.1]
  N.r1 = [3.2, -24.9]
  const E = [['o1', 'o0'], ['o0', 'g0'], ['g0', 'g1'], ['g1', 'g2'], ['g2', 'g3'], ['g3', 'g4'], ['g4', 'r0'], ['r6', 'b0'], ['b0', 'b1'], ['b1', 'bv'], ['r2', 's0'], ['s0', 's1'], ['r4', 'n'], ['r0', 'e0'], ['e0', 'e1']]; for (let k = 0; k < 8; k++) E.push(['r' + k, 'r' + (k + 1) % 8])
  const A = {}; for (const [a, b] of E) { const d = Math.hypot(N[a][0] - N[b][0], N[a][1] - N[b][1]); (A[a] ||= []).push([b, d]); (A[b] ||= []).push([a, d]) }
  const vis = (ax, az, bx, bz) => { const n = Math.ceil(Math.hypot(ax - bx, az - bz) / .25); for (let i = 0; i <= n; i++) { const t = i / n; if (!W.canStand(ax + (bx - ax) * t, az + (bz - az) * t)) return false } return true }
  W.nodes = N; W.clear = vis
  W.near = (x, z) => { let b = null, bd = 1e9; for (const k in N) { const d = Math.hypot(N[k][0] - x, N[k][1] - z); if (d < bd && (d < 1 || vis(x, z, ...N[k]))) { bd = d; b = k } } if (!b) for (const k in N) { const d = Math.hypot(N[k][0] - x, N[k][1] - z); if (d < bd) { bd = d; b = k } } return b }
  W.path = (x, z, X, Z) => { // 点の列と長さ
    if (vis(x, z, X, Z)) return {pts: [[X, Z]], len: Math.hypot(X - x, Z - z)}
    const a = W.near(x, z), b = W.near(X, Z), D = {[a]: 0}, P = {}, Q = new Set([a])
    while (Q.size) { let u = null; for (const q of Q) if (u === null || D[q] < D[u]) u = q; Q.delete(u); if (u === b) break; for (const [v, w] of A[u]) if (D[v] === undefined || D[u] + w < D[v]) { D[v] = D[u] + w; P[v] = u; Q.add(v) } }
    const ks = [b]; while (ks[0] !== a) { if (!P[ks[0]]) break; ks.unshift(P[ks[0]]) }
    let pts = ks.map(k => N[k]); while (pts.length > 1 && vis(x, z, ...pts[1])) pts = pts.slice(1)
    pts = [...pts, [X, Z]]; let len = 0, q = [x, z]; for (const p of pts) { len += Math.hypot(p[0] - q[0], p[1] - q[1]); q = p } return {pts, len}
  }
  return W
}


