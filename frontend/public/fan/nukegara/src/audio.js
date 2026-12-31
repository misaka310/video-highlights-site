// 音。AudioContext は開始操作まで作らない。復号だけ OfflineAudioContext で先に済ませる。
const NAMES = 'amb_rain amb_hum amb_boiler mus_low mus_near mus_title slither breath_her step1 step2 step3 step4 heart tongue hiss switch paper pen valve steam door glassdoor glass_tap glass_squeak skin power_down fluor stinger_soft stinger_hard wrap hum_her bell dawn'.split(' ')
export class Sound {
  constructor() { this.buf = {}; this.vol = .8; this.ctx = null; this.loops = {} }
  async load() { const d = new OfflineAudioContext(2, 44100, 44100); await Promise.all(NAMES.map(async n => { const r = await fetch(`assets/audio/${n}.mp3`); if (!r.ok) throw Error('audio ' + n); this.buf[n] = await d.decodeAudioData(await r.arrayBuffer()) })) }
  start() {
    if (this.ctx) { this.ctx.resume(); return }
    const c = this.ctx = new AudioContext(); this.master = c.createGain(); this.master.gain.value = 0; this.master.gain.linearRampToValueAtTime(this.vol, c.currentTime + 1.2)
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; this.duck = c.createBiquadFilter(); this.duck.type = 'lowpass'; this.duck.frequency.value = 20000
    this.master.connect(this.duck).connect(comp).connect(c.destination)
    const n = c.sampleRate * 2.6 | 0, ir = c.createBuffer(2, n, c.sampleRate); for (let k = 0; k < 2; k++) { const a = ir.getChannelData(k); let lp = 0; for (let i = 0; i < n; i++) { const t = i / n, w = (Math.random() * 2 - 1) * Math.pow(1 - t, 3.2), m = .15 + t * .75; lp = lp * m + w * (1 - m); a[i] = lp } }
    this.rev = c.createConvolver(); this.rev.buffer = ir; const rg = c.createGain(); rg.gain.value = 1.1; this.rev.connect(rg).connect(this.master); c.resume()
  }
  setVol(v) { this.vol = v; if (this.ctx) { this.master.gain.cancelScheduledValues(this.ctx.currentTime); this.master.gain.setTargetAtTime(v, this.ctx.currentTime, .05) } }
  muffle(f, s = .3) { if (this.ctx) this.duck.frequency.setTargetAtTime(f, this.ctx.currentTime, s) }
  out(o) { // 出力の枝: 位置つき / そのまま
    const c = this.ctx, g = c.createGain(); g.gain.value = o.vol ?? 1; let n = g
    if (o.pos) { const p = c.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = o.ref || 1.4; p.rolloffFactor = o.roll || 1.1; p.positionX.value = o.pos.x; p.positionY.value = o.pos.y ?? 1; p.positionZ.value = o.pos.z; g.connect(p); n = p; g.panner = p }
    n.connect(this.master); if (o.rev !== 0) { const s = c.createGain(); s.gain.value = o.rev ?? .25; n.connect(s).connect(this.rev); g.send = s } g.last = n; return g
  }
  drop(g) { g.disconnect(); g.last.disconnect(); g.send?.disconnect() }
  play(name, o = {}) {
    if (!this.ctx) return; const c = this.ctx, s = c.createBufferSource(), g = this.out(o); s.buffer = this.buf[name]; s.playbackRate.value = o.rate || 1; s.connect(g); s.start(c.currentTime + (o.delay || 0)); s.onended = () => this.drop(g)
    return {stop: (t = .4) => { g.gain.setTargetAtTime(0, c.currentTime, t / 3); try { s.stop(c.currentTime + t * 2) } catch {} }}
  }
  // 前後を重ねて継ぎ目を消すループ
  loop(key, name, o = {}) {
    if (!this.ctx) return; if (this.loops[key]) return this.loops[key]
    const c = this.ctx, g = this.out({...o, vol: 0}), b = this.buf[name], X = Math.min(1.5, b.duration * .12), L = b.duration - X - .06; let next = c.currentTime + .02, live = [], dead = false
    const spawn = () => { next = Math.max(next, c.currentTime + .02); const s = c.createBufferSource(), e = c.createGain(); s.buffer = b; s.connect(e).connect(g); e.gain.setValueAtTime(0, next); e.gain.linearRampToValueAtTime(1, next + X); e.gain.setValueAtTime(1, next + L); e.gain.linearRampToValueAtTime(0, next + L + X); s.start(next, .03); s.stop(next + L + X); s.onended = () => e.disconnect(); live.push(s); if (live.length > 3) live.shift(); next += L }
    spawn(); const iv = setInterval(() => { if (!dead && c.currentTime > next - 3) spawn() }, 700)
    const h = this.loops[key] = {vol: (v, t = .6) => g.gain.setTargetAtTime(v, c.currentTime, t), move: p => { const k = g.panner; if (k) { k.positionX.value = p.x; k.positionY.value = p.y ?? 1; k.positionZ.value = p.z } }, stop: (t = .8) => { if (dead) return; dead = true; clearInterval(iv); g.gain.setTargetAtTime(0, c.currentTime, t / 3); setTimeout(() => { live.forEach(s => { try { s.stop() } catch {} }); this.drop(g) }, t * 2000); delete this.loops[key] }}
    h.vol(o.vol ?? 1, 1.2); return h
  }
  stopAll(t = 1) { for (const k in this.loops) this.loops[k].stop(t) }
  listen(p, yaw) { if (!this.ctx) return; const l = this.ctx.listener, fx = -Math.sin(yaw), fz = -Math.cos(yaw); if (l.positionX) { l.positionX.value = p.x; l.positionY.value = p.y; l.positionZ.value = p.z; l.forwardX.value = fx; l.forwardY.value = 0; l.forwardZ.value = fz; l.upX.value = 0; l.upY.value = 1; l.upZ.value = 0 } else { l.setPosition(p.x, p.y, p.z); l.setOrientation(fx, 0, fz, 0, 1, 0) } }
}
