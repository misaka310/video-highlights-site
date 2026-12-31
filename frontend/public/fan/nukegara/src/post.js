// 画作り: 発光のにじみ、階調、粒子、周辺減光、湿気のゆらぎ
import * as T from 'three'
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js'
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js'
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js'
import {GTAOPass} from 'three/addons/postprocessing/GTAOPass.js'
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js'
export function makePost(r, scene, cam) {
  const size = r.getDrawingBufferSize(new T.Vector2()), rt = new T.WebGLRenderTarget(size.x, size.y, {type: T.HalfFloatType, samples: 4}), c = new EffectComposer(r, rt)
  c.addPass(new RenderPass(scene, cam))
  const ao = new GTAOPass(scene, cam, size.x, size.y); ao.updateGtaoMaterial({radius: .45, distanceExponent: 1.4, thickness: 1, scale: 1.25, samples: 10}); ao.blendIntensity = .9
  // 半透明・加算の板は深度/法線の下書きに入れない
  const ov = ao._overrideVisibility.bind(ao); ao._overrideVisibility = function () { ov(); const k = []; scene.traverseVisible(o => { if (o.isMesh && (o.material.transparent || o.material.alphaTest > 0 || o.material.isShaderMaterial || o.material.colorWrite === false)) k.push(o) }); for (const o of k) { o.visible = false; this._visibilityCache.push(o) } }
  c.addPass(ao); const bloom = new UnrealBloomPass(size.clone().multiplyScalar(.5), .42, .75, .9); { const m = bloom.materialHighPassFilter; m.fragmentShader = m.fragmentShader.replace(/vec4 texel = texture2D\( tDiffuse, vUv \);/, 'vec4 texel = texture2D( tDiffuse, vUv ); texel = vec4( clamp( texel.r, 0., 40. ), clamp( texel.g, 0., 40. ), clamp( texel.b, 0., 40. ), 1. );') }
  c.addPass(bloom)
  const f = new ShaderPass(new T.ShaderMaterial({uniforms: {tDiffuse: {value: null}, t: {value: 0}, ex: {value: 1}, fade: {value: 0}, fcol: {value: new T.Color(0)}, heat: {value: 0}, cold: {value: 0}, fear: {value: 0}, asp: {value: 1}},
    vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `varying vec2 u;uniform sampler2D tDiffuse;uniform float t,ex,fade,heat,cold,fear,asp;uniform vec3 fcol;
    float h(vec2 p){p=fract(p*vec2(443.897,441.423));p+=dot(p,p.yx+19.19);return fract((p.x+p.y)*p.x);}
    vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
    void main(){vec2 c=u-.5;vec2 e=c*vec2(mix(1.,asp,.35),1.);float d=dot(e,e);vec2 q=u;
      q+=vec2(sin(u.y*38.+t*2.1),cos(u.x*31.-t*1.7))*.0009*(heat*1.6+.15);q-=c*d*.045*(1.+fear*2.2*(.6+.4*sin(t*5.)));
      float ca=.0006+fear*.0007;vec3 col=vec3(texture2D(tDiffuse,q+c*ca*d*8.).r,texture2D(tDiffuse,q).g,texture2D(tDiffuse,q-c*ca*d*8.).b);
      col*=ex;col=aces(col*1.05);float l=dot(col,vec3(.25,.6,.15));
      col=mix(vec3(l),col,.86-cold*.25);col=mix(col,col*vec3(.86,1.04,1.02)+vec3(0.,.003,.0035),1.-smoothstep(.0,.42,l));col*=mix(vec3(1.),vec3(1.05,1.,.93),smoothstep(.3,.9,l));
      col=mix(col,col*vec3(.75,.95,1.12),cold*.6);col+=vec3(.05,.006,0.)*heat*smoothstep(.12,.55,d);
      col*=1.-smoothstep(.1,.72+.1*(1.-fear),d)*(.82+fear*.15);
      col=pow(col,vec3(1./2.2));float g=h(u*vec2(1.31,.77)+fract(t*.71))-.5;col+=g*(.036-.02*l);
      gl_FragColor=vec4(mix(col,fcol,fade),1.);}`}))
  c.addPass(f); return {c, ao, bloom, u: f.uniforms}
}


