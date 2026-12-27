// Last pass: tone curve, edge smoothing, light sharpening and grading.
import * as THREE from 'three';
export const FINAL = {
  uniforms: { tDiffuse: { value: null }, res: { value: new THREE.Vector2() }, exposure: { value: 1 }, t: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }',
  fragmentShader: `
  uniform sampler2D tDiffuse; uniform vec2 res; uniform float exposure,t; varying vec2 vUv;
  vec3 aces(vec3 v){ mat3 a=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777),b=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602); v=a*v; vec3 n=v*(v+.0245786)-.000090537,d=v*(.983729*v+.432951)+.238081; return clamp(b*(n/d),0.,1.); }
  vec3 S(vec2 u){ return aces(texture2D(tDiffuse,u).rgb*exposure/.6); }
  float L(vec3 c){ return dot(sqrt(c),vec3(.299,.587,.114)); }
  void main(){ vec2 p=1./res; vec3 m=S(vUv); float lm=L(m),a=L(S(vUv+p*vec2(-.5,-.5))),b=L(S(vUv+p*vec2(.5,-.5))),c=L(S(vUv+p*vec2(-.5,.5))),d=L(S(vUv+p*vec2(.5,.5))); float mn=min(lm,min(min(a,b),min(c,d))),mx=max(lm,max(max(a,b),max(c,d))); vec3 o=m;
    if(mx-mn>max(.03,mx*.10)){ vec2 g=vec2(-((a+b)-(c+d)),(a+c)-(b+d)); float r=max((a+b+c+d)*.03,.008),k=1./(min(abs(g.x),abs(g.y))+r); g=clamp(g*k,-8.,8.)*p; vec3 x=.5*(S(vUv+g*(-1./6.))+S(vUv+g*(1./6.))),y=x*.5+.25*(S(vUv-g*.5)+S(vUv+g*.5)); float ly=L(y); o=(ly<mn||ly>mx)?x:y; }
    else { vec3 bl=(S(vUv+vec2(p.x,0.))+S(vUv-vec2(p.x,0.))+S(vUv+vec2(0.,p.y))+S(vUv-vec2(0.,p.y)))*.25; o=clamp(m+(m-bl)*.35,0.,1.); }
    float lu=dot(o,vec3(.2126,.7152,.0722)); o=mix(vec3(lu),o,1.06); o=mix(o,o*o*(3.-2.*o),.12); o*=mix(vec3(.96,1.,1.05),vec3(1.03,1.,.96),smoothstep(.0,.7,lu)); vec2 q=vUv-.5; o*=1.-dot(q,q)*.42; o=mix(12.92*o,1.055*pow(max(o,0.),vec3(1./2.4))-.055,step(.0031308,o)); o+=(fract(sin(dot(vUv*res+t,vec2(12.9898,78.233)))*43758.5453)-.5)*.014; gl_FragColor=vec4(o,1.); }`,
};
