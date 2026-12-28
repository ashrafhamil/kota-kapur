// Everything between the drawn scene and the screen: contact shading and reflections (high and ultra), glow, film curve, edge smoothing and sharp upscaling.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { NZ, U } from './materials.js';
const V = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }',
  V2 = THREE.Vector2,
  pass = (uniforms, fragmentShader, defines = {}) => new FullScreenQuad(new THREE.ShaderMaterial({ uniforms, defines, vertexShader: V, fragmentShader: 'varying vec2 vUv;\n' + fragmentShader, depthTest: false, depthWrite: false, blending: THREE.NoBlending })),
  u = (value) => ({ value });
const VIEW = 'uniform sampler2D tD; uniform mat4 iP; vec3 at(vec2 q){ vec4 c=iP*vec4(vec3(q,textureLod(tD,q,0.).r)*2.-1.,1.); return c.xyz/c.w; } float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }\n';

// how much sky each point misses because something stands close to it (half size)
const AO = `${VIEW} uniform vec2 px; uniform float rad;
void main(){ vec3 p=at(vUv); if(p.z<-75.){ gl_FragColor=vec4(1.,1.,0.,1.); return; }
  vec3 r=at(vUv+vec2(px.x,0.))-p,l=p-at(vUv-vec2(px.x,0.)),t=at(vUv+vec2(0.,px.y))-p,b=p-at(vUv-vec2(0.,px.y)); vec3 n=normalize(cross(abs(r.z)<abs(l.z)?r:l,abs(t.z)<abs(b.z)?t:b));
  float a=ign(gl_FragCoord.xy)*6.2832,s=0.,R=min(rad/-p.z,.16); float asp=px.x/px.y;
  for(int i=0;i<TAPS;i++){ float k=(float(i)+.5)/float(TAPS),g=a+float(i)*2.399963; vec3 v=at(vUv+vec2(cos(g)*asp,sin(g))*R*k)-p; float d=dot(v,v); s+=max(0.,dot(v,n)-.012-.0025*-p.z)/(d+.06)*smoothstep(2.6,.4,d); }
  gl_FragColor=vec4(mix(clamp(1.-s*1.15/float(TAPS),0.,1.),1.,smoothstep(45.,75.,-p.z)),-p.z/75.,0.,1.); }`;
// smooths the noise away without crossing edges
const AOB = `uniform sampler2D tA; uniform vec2 px;
void main(){ vec2 c=texture2D(tA,vUv).rg; float s=0.,w=0.; for(int j=-2;j<2;j++) for(int i=-2;i<2;i++){ vec2 t=texture2D(tA,vUv+(vec2(i,j)+.5)*px).rg; float k=max(1e-3,1.-abs(t.g-c.g)*160.*(.3/(c.g+.05))); s+=t.r*k; w+=k; } gl_FragColor=vec4(s/w,c.g,0.,1.); }`;
// walks the reflected ray over the depth picture; only wet ground and the river ask for it, through the alpha channel
const SSR = `${VIEW} uniform sampler2D tC,uNz; uniform mat4 P,cw; uniform float t,wet;
float vns(vec2 p){ vec2 i=floor(p),f=p-i; f=f*f*(3.-2.*f); return textureLod(uNz,(i+f+.5)/256.,0.).r; }
void main(){ gl_FragColor=vec4(0.); float want=1.-textureLod(tC,vUv,0.).a; if(want<.03) return; vec3 p=at(vUv); if(p.z<-260.) return;
  vec3 V=normalize(p),w=(cw*vec4(p,1.)).xyz; vec2 b=w.y<-1.5?vec2(vns(w.xz*vec2(.55,.24)+vec2(t*.07,-t*.22))-vns(w.xz*vec2(.55,.24)+vec2(.4+t*.07,-t*.22)),vns(w.xz*vec2(1.7,.9)-vec2(t*.21,t*.46))-.5)*vec2(.10,.05):(vec2(ign(gl_FragCoord.xy),ign(gl_FragCoord.yx+7.))-.5)*.11*(1.-smoothstep(.6,1.,want));
  vec3 n=normalize((vec4(b.x,1.,b.y,0.)*cw).xyz),r=reflect(V,n); float F=.02+.98*pow(1.-max(0.,dot(-V,n)),5.);
  float s=.12+.012*-p.z,d=s*(.5+ign(gl_FragCoord.xy+3.)); vec2 q; bool hit=false;
  for(int i=0;i<STEPS;i++){ vec3 m=p+r*d; if(m.z>-.12) break; vec4 c=P*vec4(m,1.); q=c.xy/c.w*.5+.5; if(q.x<0.||q.x>1.||q.y<0.||q.y>1.) break; float z=at(q).z;
    if(z>m.z&&z-m.z<s*1.6+.25){ float lo=d-s,hi=d; for(int k=0;k<4;k++){ float h=(lo+hi)*.5; vec3 e=p+r*h; vec4 g=P*vec4(e,1.); q=g.xy/g.w*.5+.5; if(at(q).z>e.z) hi=h; else lo=h; } hit=true; break; }
    s*=GROW; d+=s; }
  if(!hit||textureLod(tD,q,0.).r>=1.) return; vec2 e=smoothstep(vec2(0.),vec2(.1),q)*smoothstep(vec2(0.),vec2(.06),1.-q); float k=F*want*e.x*e.y; gl_FragColor=vec4(min(textureLod(tC,q,0.).rgb,vec3(9.))*k,k); }`;
// evens out the scattered rays: four texel-pair rows, stretched downwards like a reflection on a wet road
const SSRB = `uniform sampler2D tR; uniform vec2 px; void main(){ vec4 s=vec4(0.); for(int j=-2;j<2;j++) for(int i=-1;i<1;i++) s+=texture2D(tR,vUv+(vec2(i,j)*2.+1.)*px); gl_FragColor=s*.125; }`;
const MIX = `uniform sampler2D tC,tA,tR; uniform vec2 px;
void main(){ vec4 c=texture2D(tC,vUv); float a=texture2D(tA,vUv).r; c.rgb*=mix(a,1.,clamp(dot(c.rgb,vec3(.3))*.5,0.,.55));
  // the surface already mirrors plain sky; where something real was found it takes that light's place
  if(c.a<.98){ vec4 r=texture2D(tR,vUv)*.28+(texture2D(tR,vUv+vec2(px.x*.5,px.y*1.6))+texture2D(tR,vUv-vec2(px.x*.5,px.y*1.6))+texture2D(tR,vUv+vec2(-px.x*1.2,px.y*.6))+texture2D(tR,vUv+vec2(px.x*1.2,-px.y*.6)))*.18; c.rgb=c.rgb*(1.-.85*pow(min(r.a,1.),.55))+r.rgb; }
  gl_FragColor=vec4(c.rgb,1.); }`;
// glow: shrink a few times, then add the levels back up
const DOWN = `uniform sampler2D t; uniform vec2 px; uniform float first; vec3 k(vec2 o){ vec3 c=min(texture2D(t,vUv+o*px).rgb,vec3(24.)); return first>.5?c/(1.+max(c.r,max(c.g,c.b))*.35):c; }
void main(){ vec3 c=(k(vec2(-1.,-1.))+k(vec2(1.,-1.))+k(vec2(-1.,1.))+k(vec2(1.,1.)))*.25; gl_FragColor=vec4(first>.5?c/(1.-min(.96,max(c.r,max(c.g,c.b))*.35)):c,1.); }`;
const UP = `uniform sampler2D t,b; uniform vec2 px; uniform float w; void main(){ vec3 c=(texture2D(t,vUv+px*vec2(-1.,-.4)).rgb+texture2D(t,vUv+px*vec2(.4,-1.)).rgb+texture2D(t,vUv+px*vec2(1.,.4)).rgb+texture2D(t,vUv+px*vec2(-.4,1.)).rgb)*.25; gl_FragColor=vec4(mix(texture2D(b,vUv).rgb,c,w),1.); }`;
const DITHER = 'float dz(vec2 p,float t){ return (fract(sin(dot(p+t,vec2(12.9898,78.233)))*43758.5453)-.5)*.012; }\n';
// Film curve after Troy Sobotka's AgX (fit by Benjamin Wrensch, MIT) with a stronger, richer look on top.
const FINAL = `${DITHER} uniform sampler2D tC,tB; uniform vec2 res; uniform float exposure,t,glow,grain,contrast,sat;
vec3 S(vec2 q){ vec3 c=max(texture2D(tC,q).rgb,0.)*exposure; return c/(1.+max(c.r,max(c.g,c.b))); }
float L(vec3 c){ return sqrt(dot(c,vec3(.299,.587,.114))); }
vec3 film(vec3 c){ c=mat3(.842479062,.0423282422,.0423756549,.0784336,.878468636,.0784336,.0792237451,.0791661274,.879142973)*c; c=clamp((log2(max(c,1e-7))+12.47393)/16.5,0.,1.); vec3 a=c*c,b=a*a; c=15.5*b*a-40.14*b*c+31.96*b-6.868*a*c+.4298*a+.1191*c-.00232;
  c=pow(max(c,0.),vec3(contrast)); float l=dot(c,vec3(.2126,.7152,.0722)); c=l+(c-l)*sat; return mat3(1.196879005,-.0528968517,-.0529716355,-.0980208811,1.15190313,-.0980434501,-.0990297441,-.0989611768,1.15107367)*c; }
void main(){ vec2 p=1./res; vec3 m=S(vUv); float lm=L(m),a=L(S(vUv+p*vec2(-.5,-.5))),b=L(S(vUv+p*vec2(.5,-.5))),c=L(S(vUv+p*vec2(-.5,.5))),d=L(S(vUv+p*vec2(.5,.5))),mn=min(lm,min(min(a,b),min(c,d))),mx=max(lm,max(max(a,b),max(c,d))); vec3 o=m;
  if(mx-mn>max(.03,mx*.10)){ vec2 g=vec2(-((a+b)-(c+d)),(a+c)-(b+d)); float r=max((a+b+c+d)*.03,.008),k=1./(min(abs(g.x),abs(g.y))+r); g=clamp(g*k,-8.,8.)*p; vec3 x=.5*(S(vUv+g*(-1./6.))+S(vUv+g*(1./6.))),y=x*.5+.25*(S(vUv-g*.5)+S(vUv+g*.5)); float ly=L(y); o=(ly<mn||ly>mx)?x:y; }
  else { vec3 bl=(S(vUv+vec2(p.x,0.))+S(vUv-vec2(p.x,0.))+S(vUv+vec2(0.,p.y))+S(vUv-vec2(0.,p.y)))*.25; o=clamp(m+(m-bl)*SHARP,0.,.995); }
  o/=max(1.-max(o.r,max(o.g,o.b)),.004); if(glow>0.) o=mix(o,texture2D(tB,vUv).rgb*exposure,glow);
  o=film(o); vec2 q=vUv-.5; o*=1.-dot(q,q)*.30; gl_FragColor=vec4(clamp(o,0.,1.)+dz(gl_FragCoord.xy,t)*grain,1.); }`;
// Edge-following upscale after AMD FidelityFX Super Resolution 1 (MIT): a stretched kernel that runs along edges instead of across them.
const SCALE = `${DITHER} uniform sampler2D tC; uniform vec2 src; uniform float t; vec3 T(vec2 i){ return texelFetch(tC,ivec2(clamp(i,vec2(0.),src-1.)),0).rgb; } float Y(vec3 c){ return c.g+.5*(c.r+c.b); }
void E(inout vec2 D,inout float N,float w,float a,float b,float c,float d,float e){ float x=d-b,m=max(abs(d-c),abs(c-b)),l=clamp(abs(x)/max(m,1e-4),0.,1.); D.x+=x*w; N+=l*l*w; x=e-a; m=max(abs(e-c),abs(c-a)); l=clamp(abs(x)/max(m,1e-4),0.,1.); D.y+=x*w; N+=l*l*w; }
vec3 A; float W; void K(vec2 o,vec2 D,vec2 l,float lob,float clp,vec3 c){ vec2 v=vec2(o.x*D.x+o.y*D.y,-o.x*D.y+o.y*D.x)*l; float d=min(dot(v,v),clp),b=.4*d-1.,a=lob*d-1.; b*=b; a*=a; b=1.5625*b-.5625; A+=c*b*a; W+=b*a; }
void main(){ vec2 g=vUv*src-.5,i=floor(g),f=g-i; vec3 F=T(i),G=T(i+vec2(1.,0.)),j=T(i+vec2(0.,1.)),k=T(i+1.);
  // no edge here: a plain blend looks the same and saves eight reads
  vec3 lo=min(min(F,G),min(j,k)),hi=max(max(F,G),max(j,k)),df=hi-lo; if(max(df.r,max(df.g,df.b))<.035){ gl_FragColor=vec4(mix(mix(F,G,f.x),mix(j,k,f.x),f.y)+dz(gl_FragCoord.xy,t),1.); return; }
  vec3 b=T(i+vec2(0.,-1.)),c=T(i+vec2(1.,-1.)),e=T(i+vec2(-1.,0.)),h=T(i+vec2(2.,0.)),I=T(i+vec2(-1.,1.)),l=T(i+vec2(2.,1.)),n=T(i+vec2(0.,2.)),o=T(i+vec2(1.,2.));
  float yb=Y(b),yc=Y(c),ye=Y(e),yf=Y(F),yg=Y(G),yh=Y(h),yi=Y(I),yj=Y(j),yk=Y(k),yl=Y(l),yn=Y(n),yo=Y(o); vec2 D=vec2(0.); float N=0.;
  E(D,N,(1.-f.x)*(1.-f.y),yb,ye,yf,yg,yj); E(D,N,f.x*(1.-f.y),yc,yf,yg,yh,yk); E(D,N,(1.-f.x)*f.y,yf,yi,yj,yk,yn); E(D,N,f.x*f.y,yg,yj,yk,yl,yo);
  float r=dot(D,D); D=r<3e-5?vec2(1.,0.):D*inversesqrt(r); N*=.5; N*=N; float st=1./max(abs(D.x),abs(D.y)); vec2 z=vec2(1.+(st-1.)*N,1.-.5*N); float lob=.5-.29*N,cl=1./lob; A=vec3(0.); W=0.;
  K(vec2(0.,-1.)-f,D,z,lob,cl,b); K(vec2(1.,-1.)-f,D,z,lob,cl,c); K(vec2(-1.,1.)-f,D,z,lob,cl,I); K(vec2(0.,1.)-f,D,z,lob,cl,j); K(-f,D,z,lob,cl,F); K(vec2(-1.,0.)-f,D,z,lob,cl,e); K(1.-f,D,z,lob,cl,k); K(vec2(2.,1.)-f,D,z,lob,cl,l); K(vec2(2.,0.)-f,D,z,lob,cl,h); K(vec2(1.,0.)-f,D,z,lob,cl,G); K(vec2(1.,2.)-f,D,z,lob,cl,o); K(vec2(0.,2.)-f,D,z,lob,cl,n);
  gl_FragColor=vec4(clamp(A/W,lo,hi)+dz(gl_FragCoord.xy,t),1.); }`;

const LEVELS = 5;
export class Post {
  // q: a row of the quality table. The canvas stays at full size; only the scene is drawn smaller.
  constructor(renderer, scene, cam, q) {
    Object.assign(this, { r: renderer, scene, cam, q });
    const hq = q.hq > 0, H = { type: THREE.HalfFloatType, depthBuffer: false }, T = (w, o) => new THREE.WebGLRenderTarget(4, 4, { ...o, ...w });
    // without the reflection mask in alpha, a packed 32-bit colour is enough and halves the traffic to memory
    const P = hq ? H : { format: THREE.RGBFormat, type: THREE.UnsignedInt101111Type, depthBuffer: false };
    this.main = T({ depthBuffer: true, samples: q.msaa || 0 }, P);
    this.bloom = { enabled: q.bloom };
    this.g = Array.from({ length: LEVELS }, () => [T({}, P), T({}, P)]);
    this.small = T({}, { depthBuffer: false });
    this.down = pass({ t: u(null), px: u(new V2()), first: u(0) }, DOWN);
    this.up = pass({ t: u(null), b: u(null), px: u(new V2()), w: u(0.6) }, UP);
    this.end = pass({ tC: u(null), tB: u(null), res: u(new V2()), exposure: u(1), t: u(0), glow: u(0), grain: u(1), contrast: u(1.42), sat: u(1.26) }, FINAL, { SHARP: q.scale < 1 ? '.28' : '.3' });
    this.uniforms = this.end.material.uniforms;
    this.scale = pass({ tC: u(null), src: u(new V2()), t: u(0) }, SCALE);
    if (hq) {
      this.main.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
      const D = u(this.main.depthTexture), iP = u(cam.projectionMatrixInverse), h2 = { type: THREE.HalfFloatType, format: THREE.RGFormat, depthBuffer: false };
      this.a = [T({}, h2), T({}, h2)];
      this.s = T({}, H);
      this.s2 = T({}, H);
      this.out = T({}, H);
      this.ao = pass({ tD: D, iP, px: u(new V2()), rad: u(1) }, AO, { TAPS: q.hq > 1 ? 18 : 11 });
      this.aob = pass({ tA: u(this.a[0].texture), px: u(new V2()) }, AOB);
      this.ssr = pass({ tD: D, tC: u(this.main.texture), uNz: NZ, iP, P: u(cam.projectionMatrix), cw: u(cam.matrixWorld), t: U.time, wet: U.wet }, SSR, { STEPS: q.hq > 1 ? 44 : 26, GROW: q.hq > 1 ? '1.10' : '1.19' });
      this.mix = pass({ tC: u(this.main.texture), tA: u(this.a[1].texture), tR: u(this.s2.texture), px: u(new V2()) }, MIX);
      this.ssrb = pass({ tR: u(this.s.texture), px: u(new V2()) }, SSRB);
    }
  }
  setSize(w, h, k) {
    const W = Math.round(w * k), H = Math.round(h * k);
    this.main.setSize(W, H);
    this.small.setSize(W, H);
    this.uniforms.res.value.set(W, H);
    U.half.value = H / 2;
    this.scale.material.uniforms.src.value.set(W, H);
    this.g.forEach((p, i) => p.forEach((t) => t.setSize(Math.max(2, W >> (i + 2)), Math.max(2, H >> (i + 2)))));
    this.native = k > 0.99;
    if (!this.ao) return;
    const a = W >> 1, b = H >> 1;
    for (const t of [...this.a, this.s, this.s2]) t.setSize(a, b);
    this.out.setSize(W, H);
    for (const p of [this.ao, this.aob, this.ssrb, this.mix]) p.material.uniforms.px.value.set(1 / a, 1 / b);
  }
  draw(p, to) {
    this.r.setRenderTarget(to);
    p.render(this.r);
  }
  render() {
    const { r, g } = this;
    r.setRenderTarget(this.main);
    r.render(this.scene, this.cam);
    let c = this.main;
    if (this.ao) {
      this.ao.material.uniforms.rad.value = this.cam.projectionMatrix.elements[5] * 0.5 * 1.5;
      this.draw(this.ao, this.a[0]);
      this.draw(this.aob, this.a[1]);
      this.draw(this.ssr, this.s);
      this.draw(this.ssrb, this.s2);
      this.draw(this.mix, this.out);
      c = this.out;
    }
    const e = this.uniforms;
    e.glow.value = this.bloom.enabled ? 0.055 : 0;
    if (this.bloom.enabled) {
      const d = this.down.material.uniforms, n = this.up.material.uniforms;
      let s = c;
      g.forEach(([t], i) => {
        d.t.value = s.texture;
        d.px.value.set(1 / s.width, 1 / s.height);
        d.first.value = i ? 0 : 1;
        this.draw(this.down, t);
        s = t;
      });
      for (let i = LEVELS - 2; i >= 0; i--) {
        n.t.value = s.texture;
        n.b.value = g[i][0].texture;
        n.px.value.set(1 / s.width, 1 / s.height);
        this.draw(this.up, g[i][1]);
        s = g[i][1];
      }
      e.tB.value = s.texture;
    }
    e.tC.value = c.texture;
    e.grain.value = this.native ? 1 : 0;
    this.draw(this.end, this.native ? null : this.small);
    if (this.native) return;
    const q = this.scale.material.uniforms;
    q.tC.value = this.small.texture;
    q.t.value = e.t.value;
    this.draw(this.scale, null);
  }
}
