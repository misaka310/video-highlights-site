// ドチタオ本体と抜け殻。骨はGLBに付けたもの、首は頭と胴をつなぐ動的な管。
import * as T from 'three'
import {clone as cloneSkinned} from 'three/addons/utils/SkeletonUtils.js'

const S = .92, FOOT = .952, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt))
export const POSES = {
  doll: {armL: [-.05, 0, .06], foreL: [-.15, 0, 0], handL: [0, 0, 0], armR: [-.05, 0, -.06], foreR: [-.15, 0, 0], handR: [0, 0, 0], spine: [0, 0, 0], chest: [0, 0, 0], legL: [0, 0, 0], shinL: [0, 0, 0], footL: [0, 0, 0], legR: [0, 0, 0], shinR: [0, 0, 0], footR: [0, 0, 0], drag: 0, hover: 0},
  glide: {armL: [.12, 0, -.12], foreL: [-.35, 0, 0], handL: [.5, 0, 0], armR: [.05, 0, .16], foreR: [-.5, 0, 0], handR: [.6, 0, 0], spine: [.1, 0, .03], chest: [.12, 0, -.05], legL: [.12, 0, .02], shinL: [.25, 0, 0], footL: [.75, 0, .1], legR: [-.08, 0, -.02], shinR: [.42, 0, 0], footR: [.85, 0, -.12], drag: 1, hover: .1},
  reach: {armL: [-1.25, .1, -.18], foreL: [-.35, 0, 0], handL: [.35, 0, .1], armR: [-1.05, -.1, .2], foreR: [-.6, 0, 0], handR: [.5, 0, 0], spine: [.2, 0, 0], chest: [.16, 0, .05], legL: [.2, 0, .02], shinL: [.3, 0, 0], footL: [.8, 0, 0], legR: [.05, 0, -.02], shinR: [.5, 0, 0], footR: [.9, 0, 0], drag: 1, hover: .1},
  glass: {armL: [-.55, 0, -.2], foreL: [-1.85, -1.3, 0], handL: [-.35, 0, 0], armR: [-.4, 0, .22], foreR: [-1.95, 1.3, 0], handR: [-.35, 0, 0], spine: [.06, 0, 0], chest: [.05, 0, 0], legL: [0, 0, 0], shinL: [0, 0, 0], footL: [0, 0, 0], legR: [0, 0, 0], shinR: [0, 0, 0], footR: [0, 0, 0], drag: .3, hover: 0},
  slump: {armL: [-.35, 0, -.05], foreL: [-.3, 0, 0], handL: [.6, 0, 0], armR: [-.2, 0, .02], foreR: [-.5, 0, 0], handR: [.7, 0, 0], spine: [.35, 0, .08], chest: [.3, 0, -.1], legL: [.05, 0, 0], shinL: [.15, 0, 0], footL: [.6, 0, 0], legR: [-.05, 0, 0], shinR: [.25, 0, 0], footR: [.7, 0, 0], drag: .6, hover: 0},
}
const JOINT = Object.keys(POSES.doll).filter(k => k !== 'drag' && k !== 'hover')

function setup(gltf, isHusk) {
  const root = isHusk ? cloneSkinned(gltf.scene) : gltf.scene, b = {}
  root.traverse(o => { if (o.isBone) b[o.name] = o; if (o.isMesh) { o.frustumCulled = false; o.castShadow = true; b.mesh = o } })
  const g = new T.Group(); root.scale.setScalar(S); root.position.set(-.106 * S, FOOT * S, -.1 * S); g.add(root)
  const rest = {}; for (const k in b) if (b[k].isBone) rest[k] = b[k].position.clone()
  const td = []; for (let i = 0; i < 10; i++) td.push(i < 9 ? rest['tail' + (i + 1)].clone().normalize() : V(.8, .5, -.2).normalize())
  return {group: g, root, b, rest, td}
}
const q1 = new T.Quaternion(), q2 = new T.Quaternion(), qa = new T.Quaternion(), qp = new T.Quaternion(), v1 = V(), v2 = V(), e1 = new T.Euler()
// 尾: 背中から床へ落ち、後ろへ引きずる形に向ける
function tailPose(m, drag, t, bend = 0, amp = 1) {
  qp.identity()
  for (let i = 0; i < 10; i++) {
    const down = [-.45, -1.1, -1.6, -1.5, -1.3, -.9, -.35, -.04, 0, .02][i], w = Math.sin(t * 1.7 - i * .65) * (.12 + i * .055) * amp + bend * (.1 + i * .09)
    v1.set(w, down, -1).normalize(); q1.setFromUnitVectors(m.td[i], v1)
    e1.set(Math.sin(t * .8 - i * .5) * .05 * amp * (1 - drag), Math.sin(t * .6 - i * .55) * .07 * amp * (1 - drag), 0); q2.setFromEuler(e1)
    for (let j = 0; j < 1; j++) qa.copy(q2).slerp(q1, drag)
    // 親の累積を外して局所回転へ (休止時も波を累積)
    if (drag < .02) { m.b['tail' + i].quaternion.copy(q2); continue }
    m.b['tail' + i].quaternion.copy(qp).invert().multiply(qa); qp.copy(qa)
  }
}

export function makeHusk(gltf, mat, pose = 'doll', o = {}) {
  const m = setup(gltf, true); m.b.mesh.material = mat; m.b.mesh.castShadow = false
  const P = POSES[pose], j = o.jitter || 0, s = o.seed || 1
  JOINT.forEach((k, i) => m.b[k].rotation.set(...P[k].map((v, a) => v + Math.sin(s * 7.1 + i * 3.3 + a * 5) * j)))
  m.root.position.y = (FOOT + P.hover) * S
  if (o.head) m.b.head.rotation.set(...o.head)
  tailPose(m, P.drag, s * 3, Math.sin(s * 5) * .5)
  m.group.updateMatrixWorld(true); return m
}
export function huskMaterial(tex) {
  const m = new T.MeshStandardMaterial({color: 0x9a8258, roughness: .5, normalMap: tex.scale_n, normalScale: new T.Vector2(.35, .35), transparent: true, side: 2, emissive: 0x4a3a20, emissiveIntensity: .12})
  m.onBeforeCompile = s => {
    s.uniforms.scl = {value: tex.scale}
    s.vertexShader = 'varying vec3 vR;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvR=position;')
    s.fragmentShader = 'uniform sampler2D scl;varying vec3 vR;\n' + s.fragmentShader.replace('#include <opaque_fragment>', `
      float fr=pow(clamp(1.-abs(dot(normalize(normal),normalize(vViewPosition))),0.,1.),1.6);float sc=texture2D(scl,vec2(vR.x+vR.z,vR.y)*7.).g;
      diffuseColor.a=clamp(.09+fr*.8+sc*.3,0.,.86);outgoingLight+=vec3(.5,.36,.2)*fr*.06*(outgoingLight.r+.15);
      if(sc<.05&&sin(vR.x*31.+vR.y*47.)>.72)diffuseColor.a*=.35;
      #include <opaque_fragment>`)
  }
  return m
}

export class Dotitao {
  constructor(scene, gltf, tex, low) {
    Object.assign(this, setup(gltf, false)); scene.add(this.group); this.scene = scene
    this.pos = this.group.position; this.yaw = 0; this.pose = 'doll'; this.cur = structuredClone(POSES.doll)
    this.look = V(0, 1.5, 5); this.headTo = null; this.roll = 0; this.reachK = 4; this.ext = 0; this.sway = 1; this.step = 0; this.pt = 0
    this.hp = V(); this.hq = new T.Quaternion(); this.first = true; this.wander = 0; this.tongueT = 0; this.nextTongue = 2; this.bend = 0; this.headYawFree = true
    this.eye = {value: .0}; this.pale = {value: 0}
    const m = this.b.mesh.material; m.roughness = .85; m.metalness = 0; m.metalnessMap = null; m.envMapIntensity = .8; m.normalScale.set(.8, .8); m.side = 2; this.mat = m
    m.onBeforeCompile = s => {
      s.uniforms.uEye = this.eye; s.uniforms.uPale = this.pale
      s.vertexShader = 'varying vec3 vR;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvR=position;')
      s.fragmentShader = 'uniform float uEye,uPale;varying vec3 vR;\n' + s.fragmentShader
        .replace('#include <map_fragment>', '#include <map_fragment>\nfloat gA=dot(diffuseColor.rgb,vec3(.3,.5,.2));vec3 ash=mix(diffuseColor.rgb,vec3(gA)*vec3(1.,.93,.86),.3);diffuseColor.rgb=ash*vec3(.66,.6,.6);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(gA)*vec3(.9,.75,.5),uPale);')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{vec2 e=vec2(abs(vR.x-.108)-.058,vR.y-.726);float k=smoothstep(1.,.55,length(e/vec2(.034,.03)))*step(.15,vR.z);float g=smoothstep(.02,.16,diffuseColor.g-diffuseColor.b);totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.1,1.5,.5)*k*g*uEye;}')
    }
    { // 影だけは軽い網で落とす
      let sm; low.scene.traverse(o => { if (o.isSkinnedMesh) sm = o }); const sk = sm.skeleton, p = new T.SkinnedMesh(sm.geometry, new T.MeshBasicMaterial({colorWrite: false, depthWrite: false})); p.bind(new T.Skeleton(sk.bones.map(b => this.b[b.name]), sk.boneInverses), sm.bindMatrix); p.castShadow = true; p.frustumCulled = false; this.root.add(p); this.b.mesh.castShadow = false }
    // 首
    this.NS = 40; this.NR = 14; const n = (this.NS + 1) * (this.NR + 1), g = new T.BufferGeometry(), uv = new Float32Array(n * 2), col = new Float32Array(n * 3), ix = []
    for (let i = 0; i <= this.NS; i++) for (let j = 0; j <= this.NR; j++) { const k = i * (this.NR + 1) + j; uv.set([j / this.NR * 3, i / this.NS * 14], k * 2); if (i < this.NS && j < this.NR) ix.push(k, k + 1, k + this.NR + 1, k + 1, k + this.NR + 2, k + this.NR + 1) }
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('normal', new T.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('uv', new T.BufferAttribute(uv, 2)); g.setAttribute('color', new T.BufferAttribute(col, 3)); g.setIndex(ix)
    this.neck = new T.Mesh(g, new T.MeshStandardMaterial({vertexColors: true, normalMap: tex.scale_n, normalScale: new T.Vector2(.55, .55), roughness: .5, side: 2})); this.neck.frustumCulled = false; this.neck.castShadow = true; scene.add(this.neck)
    // 舌
    const tg = new T.PlaneGeometry(.011, 1, 2, 12); { const p = tg.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i) + .5, x = p.getX(i), f = Math.max(0, y - .62) / .38; p.setXYZ(i, x * (1 - y * .5) + (x === 0 ? 0 : Math.sign(x) * f * .013), 0, y); if (x === 0 && y > .7) p.setZ(i, .68) } }
    this.tongue = new T.Mesh(tg, new T.MeshStandardMaterial({color: 0x5a0610, roughness: .25, side: 2})); this.tongue.frustumCulled = false; this.tongue.position.set(.002, .0535, .1); this.b.head.add(this.tongue); this.tongue.scale.z = .001
  }
  set visible(v) { this.group.visible = this.neck.visible = v } get visible() { return this.group.visible }
  place(x, z, yaw = this.yaw, y = 0) { this.pos.set(x, y, z); this.yaw = yaw; this.group.rotation.y = yaw; this.first = true }
  headWorld(out) { return out.copy(this.hp) }
  // 首の付け根(世界座標)
  base(out) { return this.b.chest.localToWorld(out.set(0, .165, .012)) }
  flick() { this.tongueT = .55; this.nextTongue = 1.5 + Math.random() * 4; this.onTongue?.() }
  update(dt, t) {
    if (!this.visible) return
    // 体はコマ落ちさせ、頭だけがなめらかに動く
    this.step += dt; const P = POSES[this.pose], tick = this.step > .085 || this.first
    if (tick) {
      const d = this.first ? 1 : 1 - Math.exp(-5 * this.step); this.step = 0; this.pt = t
      for (const k of JOINT) { const c = this.cur[k], p = P[k]; for (let a = 0; a < 3; a++) c[a] += (p[a] - c[a]) * d }
      this.cur.drag += (P.drag - this.cur.drag) * d; this.cur.hover += (P.hover - this.cur.hover) * d
      const sw = this.sway
      for (const k of JOINT) { const c = this.cur[k]; this.b[k].rotation.set(c[0], c[1], c[2]) }
      this.b.spine.rotation.y += Math.sin(t * .9) * .09 * sw; this.b.chest.rotation.y += Math.sin(t * .9 - .7) * .11 * sw; this.b.chest.rotation.x += Math.sin(t * 1.5) * .012
      this.b.handL.rotation.z += Math.sin(t * 2.3) * .09 * sw; this.b.handR.rotation.x += Math.sin(t * 1.9) * .1 * sw; this.b.legL.rotation.x += Math.sin(t * 1.8) * .05 * this.cur.drag; this.b.legR.rotation.x += Math.sin(t * 1.8 + 2) * .05 * this.cur.drag
      this.root.position.y = (FOOT + this.cur.hover) * S; tailPose(this, this.cur.drag, t, this.bend, .6 + sw * .5)
    }
    this.group.rotation.y = this.yaw; this.group.updateMatrixWorld(true)
    // 頭の目標
    const base = this.base(v1), up = v2.set(0, 1, 0).transformDirection(this.b.chest.matrixWorld), want = V().copy(this.headTo || V().copy(base).addScaledVector(up, .02 * S + .018 * S))
    if (this.headTo) { const w = this.wander; want.x += Math.sin(t * 1.1) * w; want.y += Math.sin(t * .83 + 1) * w * .6; want.z += Math.cos(t * .97) * w }
    const k = this.first ? 1 : 1 - Math.exp(-this.reachK * dt), kk = this.headTo ? k : Math.max(k, 1 - Math.exp(-(3 + 30 * Math.max(0, 1 - this.ext * 4)) * dt)); this.hp.lerp(want, kk)
    this.ext = this.hp.distanceTo(base)
    const m = new T.Matrix4().lookAt(this.look, this.hp, v2.set(0, 1, 0)), hq = new T.Quaternion().setFromRotationMatrix(m)
    hq.multiply(q1.setFromEuler(e1.set(0, 0, this.roll + Math.sin(t * .7) * .05 * this.sway)))
    // 首が伸びていない間は首の回転に限度を設ける
    const bq = this.b.chest.getWorldQuaternion(new T.Quaternion()); if (this.ext < .12 && this.headYawFree === false) { const a = bq.angleTo(hq); if (a > 1.1) hq.copy(bq.clone().slerp(hq, 1.1 / a)) }
    this.hq.slerp(hq, this.first ? 1 : 1 - Math.exp(-(this.turnK || 3.2) * dt)); this.first = false
    this.b.head.position.copy(this.b.chest.worldToLocal(v1.copy(this.hp))); this.b.head.quaternion.copy(bq.invert().multiply(this.hq)); this.b.head.updateMatrixWorld(true)
    this.neckMesh(t)
    // 舌
    this.nextTongue -= dt; if (this.nextTongue < 0) this.flick(); this.tongueT = Math.max(0, this.tongueT - dt); const f = Math.sin(this.tongueT / .55 * Math.PI); this.tongue.scale.z = .001 + f * .11; this.tongue.rotation.x = .06 + Math.sin(t * 46) * .3 * f; this.tongue.rotation.y = Math.sin(t * 9) * .12; this.tongue.visible = f > .01
  }
  neckMesh(t) {
    const A = this.base(V()).addScaledVector(V(0, 1, 0).transformDirection(this.b.chest.matrixWorld), -.035), hU = V(0, 1, 0).applyQuaternion(this.hq), Bp = V().copy(this.hp).addScaledVector(hU, .06), L = A.distanceTo(Bp), k = L * 1.25
    const dir = V().copy(Bp).sub(A).normalize(), ln = Math.min(1, Math.max(0, (L - .15) / .6)), Ta = V(0, 1, 0).transformDirection(this.b.chest.matrixWorld).addScaledVector(dir, .55 * ln).normalize().multiplyScalar(k), Tb = hU.clone().addScaledVector(dir, .3 * ln).normalize().multiplyScalar(k), p = V(), d = V(), n1 = V(), n2 = V(), side = V(1, 0, 0).transformDirection(this.b.chest.matrixWorld), pos = this.neck.geometry.attributes.position, nor = this.neck.geometry.attributes.normal, col = this.neck.geometry.attributes.color, wv = Math.min(.2, Math.max(0, L - .3) * .15)
    const at = (s, o) => { const a = 2 * s ** 3 - 3 * s * s + 1, b = s ** 3 - 2 * s * s + s, c = -2 * s ** 3 + 3 * s * s, e = s ** 3 - s * s; o.set(0, 0, 0).addScaledVector(A, a).addScaledVector(Ta, b).addScaledVector(Bp, c).addScaledVector(Tb, e); const w = Math.sin(s * Math.PI) ** 2 * wv * 1.2; o.x += Math.sin(s * 6.5 - t * .9) * w; o.y += Math.cos(s * 5.5 - t * .7) * w * .8; return o }
    const nx = V(); n1.copy(side); const lng = Math.min(1, Math.max(0, (L - .12) / .5))
    for (let i = 0; i <= this.NS; i++) {
      const s = i / this.NS; at(s, p); at(Math.min(1, s + .01), nx); d.copy(nx); if (s > .99) { at(s - .01, nx); d.copy(p).sub(nx) } else d.sub(p); d.normalize()
      n1.addScaledVector(d, -n1.dot(d)).normalize(); n2.crossVectors(d, n1)
      const mid = Math.sin(s * Math.PI), r = (.047 + .006 * s * s - .010 * mid * lng + .003 * Math.sin(s * 40 - t * 3) * lng * mid) * S
      for (let j = 0; j <= this.NR; j++) { const a = j / this.NR * 6.28318, c = Math.cos(a), q = Math.sin(a), id = i * (this.NR + 1) + j; const X = n1.x * c + n2.x * q, Y = n1.y * c + n2.y * q, Z = n1.z * c + n2.z * q; pos.setXYZ(id, p.x + X * r, p.y + Y * r, p.z + Z * r); nor.setXYZ(id, X, Y, Z); const g = Math.min(1, mid * 1.5) * lng * (.45 + .55 * Math.max(0, -q)); col.setXYZ(id, .5 - .43 * g, .41 - .28 * g, .4 - .34 * g) }
    }
    pos.needsUpdate = nor.needsUpdate = col.needsUpdate = true
  }
}
export {damp, S as SCALE}


