/*
 * BufferMaker — verrerie dessinée en temps réel (WebGL, sans dépendance).
 * Copyright (C) 2026 BridgEnzo — AGPL-3.0-or-later (voir LICENSE).
 *
 * Chaque récipient est un solide de révolution décrit par un profil rayon(hauteur). Le shader
 * en déduit épaisseur de verre, reflets, réfraction, absorption du liquide (Beer-Lambert) et
 * surface libre. Le niveau vient du volume réel du profil : 80 % d'une fiole remplit 80 % de
 * son volume, pas 80 % de sa hauteur.
 *
 *   new Glass(canvas, 'flask')   récipient vivant (hero, mode guidé)
 *   Glass.still(canvas, {...})   image fixe (étagères, listes), même moteur
 */
(function (root) {
  'use strict';
  const N = 256;
  // [hauteur, rayon, matière] ; matière 1 = plastique du bouchon. h: hauteur totale en unités.
  const SHAPES = {
    flask: { h: 1, w: 0.011, floor: 0.02, top: 0.93, fill: 0.70, pts: [[0, .205], [.008, .236]].concat([.02, .05, .08, .11, .14, .17, .205, .24, .27, .30, .33, .36, .39, .415, .435].map(h => [h, .345 * Math.sqrt(1 - Math.pow((h - .205) / .28, 2))]), [[.455, .150], [.475, .108], [.50, .076], [.53, .063], [.57, .059], [.70, .058], [.90, .058], [.955, .060], [.975, .074], [1, .076]]) },
    bottle: { h: 1, w: 0.016, floor: 0.03, top: 0.80, fill: 0.62, cap: .815, pts: [[0, .262], [.015, .288], [.04, .295], [.55, .295], [.62, .288], [.68, .245], [.72, .180], [.745, .150], [.80, .146], [.815, .146]], capR: .178 },
    tube: { h: 1, w: 0.010, floor: 0.012, top: 0.9, fill: 0.80, cap: .885, round: 1, pts: [[0, .004], [.006, .032], [.018, .055], [.040, .073], [.066, .078], [.5, .078], [.885, .078]], capR: .092 },
    falcon: { h: 1, w: 0.012, floor: 0.02, top: .82, fill: 0.78, cap: .84, pts: [[0, .018], [.012, .034], [.05, .062], [.16, .138], [.21, .150], [.5, .152], [.84, .155]], capR: .182 }
  };
  Object.values(SHAPES).forEach(s => {
    const r = new Float32Array(N), m = new Uint8Array(N), p = s.pts;
    const n = p.length, d = [], t = [];
    for (let i = 0; i < n - 1; i++) d.push((p[i + 1][1] - p[i][1]) / (p[i + 1][0] - p[i][0]));
    for (let i = 0; i < n; i++) t.push(i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]));
    for (let k = 0; k < N; k++) {
      const h = k / (N - 1);
      if (s.cap && h >= s.cap) { m[k] = 1; const e = Math.min((h - s.cap) / .012, (1 - h) / .02, 1); r[k] = s.capR - .014 * (1 - Math.max(0, e)) ; continue; }
      let i = 0; while (i < n - 2 && h > p[i + 1][0]) i++;
      const w = p[i + 1][0] - p[i][0], x = Math.min(1, Math.max(0, (h - p[i][0]) / w)), x2 = x * x, x3 = x2 * x;
      r[k] = Math.max(.001, (2 * x3 - 3 * x2 + 1) * p[i][1] + (x3 - 2 * x2 + x) * w * t[i] + (3 * x2 - 2 * x3) * p[i + 1][1] + (x3 - x2) * w * t[i + 1]);
    }
    s.r = r; s.m = m; s.max = Math.max(...r);
    const vol = new Float32Array(N); let acc = 0;
    for (let k = 1; k < N; k++) { const h = k / (N - 1), ri = Math.max(0, r[k] - s.w); if (h > s.floor && !m[k]) acc += ri * ri; vol[k] = acc; }
    const kf = Math.round(s.fill * (N - 1)), full = vol[kf];
    s.level = f => { const v = Math.max(0, f) * full; if (v <= 0) return s.floor; for (let k = 1; k < N; k++) if (vol[k] >= v) { const a = vol[k - 1], b = vol[k]; return (k - 1 + (b > a ? (v - a) / (b - a) : 0)) / (N - 1); } return s.top; };
    const px = new Uint8Array(N * 4);
    for (let k = 0; k < N; k++) { const v = Math.round(r[k] / .5 * 65535); px[k * 4] = v >> 8; px[k * 4 + 1] = v & 255; px[k * 4 + 2] = m[k] * 255; px[k * 4 + 3] = 255; }
    s.px = px;
  });

  const FS = `precision highp float;
uniform vec2 res; uniform vec4 view; /* x0,y0 bas-centre en px, échelle px/unité */
uniform sampler2D prof, decal; uniform float wall, flr, time, slosh, wave, vortex, pour, powder, stir, hasDecal, mark, lift;
uniform vec3 field, capc; uniform vec4 lv; uniform vec3 c0, c1, c2, pourc; uniform float mixw, dark, ground;
const float E=.17;
vec2 P(float h){ float x=clamp(h,0.,1.)*255.; float i=floor(x),f=x-i; vec4 a=texture2D(prof,vec2((i+.5)/256.,.5)),b=texture2D(prof,vec2((min(i+1.,255.)+.5)/256.,.5));
  return vec2(mix(a.x*255.*256.+a.y*255.,b.x*255.*256.+b.y*255.,f)/65535.*.5, a.z); }
float hash(float n){return fract(sin(n*91.345)*47453.5453);}
float box(float x,float a,float b,float s){return smoothstep(a-s,a+s,x)*(1.-smoothstep(b-s,b+s,x));}
vec3 env(vec3 r){ float az=atan(r.x,r.z), el=r.y;
  float k=box(az,-1.62,-.98,.05)*box(el,-.62,.72,.05); k*=1.-.75*box(az,-1.325,-1.285,.012)-.0; 
  float s=box(az,1.22,1.5,.05)*box(el,-.8,.6,.08)*.55; float top=smoothstep(.55,1.,el)*.35;
  return vec3(k*1.05+s+top); }
vec3 liq(float h){ vec3 c=c0; c=mix(c,c1,smoothstep(lv.x-mixw,lv.x+mixw,h)); c=mix(c,c2,smoothstep(lv.y-mixw,lv.y+mixw,h)); return c; }
void main(){
  vec2 q=(gl_FragCoord.xy-view.xy)/view.z; float px=1.2/view.z; float x=q.x,y=q.y-lift;
  vec4 o=vec4(0.);
  /* ombre et caustique au sol */
  if(ground>0.){ float r0=P(.02).x; vec2 s=vec2(q.x-r0*.55-(-q.y)*0.,(q.y+.008)/E); float d=length(vec2((q.x-.10*r0)/(r0*1.55),(q.y+.012)/(r0*E*1.7)));
    float sh=exp(-d*d*2.2)*.42*ground; vec3 cc=liq(lv.x*.5); float ca=exp(-pow(length(vec2((q.x-r0*1.35)/(r0*1.1),(q.y+.022)/(r0*E*1.15))),2.)*2.6)*ground*step(flr+.01,lv.w);
    o=vec4(cc*ca*.62+vec3(.02,.05,.06)*sh*(1.-ca*.6), sh*(1.-ca*.5)+ca*.55); float ex=gl_FragCoord.x/res.x; o*=smoothstep(0.,.14,ex)*smoothstep(1.,.86,ex)*smoothstep(0.,6.,gl_FragCoord.y); }
  /* hauteur réelle du point visible sur la paroi avant */
  float hh=y,z=0.; vec2 pr; for(int i=0;i<3;i++){ pr=P(hh); z=sqrt(max(0.,pr.x*pr.x-x*x)); hh=y+E*z; }
  float topY=1.; pr=P(hh); float R=pr.x; bool inS=abs(x)<R && hh>=0. && hh<=topY;
  float topR=P(1.).x; float te=length(vec2(x/topR,(y-topY)/(topR*E)));
  float cov=clamp((R-abs(x))/px,0.,1.)*smoothstep(-px,px,hh);
  if(inS||te<1.){
    float dr=(P(hh+.012).x-P(hh-.012).x)/.024; vec3 n=normalize(vec3(x/R,-dr*.9,z/R+.0001));
    vec3 v=vec3(0.,-E,1.); vec3 rf=reflect(-normalize(v),n); float fr=pow(1.-clamp(n.z,0.,1.),3.);
    if(pr.y>.5||(te<1.&&P(1.).y>.5)){ /* bouchon */
      float rib=.5+.5*cos(asin(clamp(x/R,-1.,1.))*46.); float side=step(1.,te);
      float l=.52+.5*max(0.,dot(n,normalize(vec3(-.55,.45,.7)))); vec3 c=capc*l*mix(1.,.80+.24*rib,side*box(hh,P(hh).y>.5?.0:2.,.965,.004));
      if(te<1.) c=capc*(1.12+.16*(-x/topR))+.06*smoothstep(.80,.84,te)*(1.-smoothstep(.9,.95,te));
      c+=env(rf)*.16*side; float a=te<1.?1.:cov; o=mix(o,vec4(c,1.),a);
    } else {
      float ri=max(0.,R-wall); vec3 col=vec3(0.); float al=0.;
      /* paroi arrière + épaisseur du verre au bord */
      float ed=smoothstep(ri*.93,R,abs(x)); vec3 gt=mix(vec3(.05,.17,.18),vec3(.62,.80,.82),dark);
      al=.07+.36*ed*ed; col=gt*al; 
      float bz=sqrt(max(0.,ri*ri-x*x));
      if(lv.w>flr+.002&&abs(x)<ri){
        float L=lv.w+slosh*x+wave*sin(x*24.+time*7.)*.5;
        float fy=y+E*bz, by=y-E*bz;           /* paroi interne avant / arrière */
        float rl=max(.001,P(L).x-wall); vec2 sp=vec2(x/rl,(y-L)/(rl*E)); float se=length(sp);
        float dip=vortex*exp(-dot(sp,sp)*7.);
        float inB=smoothstep(-px,px,L-fy)*smoothstep(flr-px,flr+px,fy+.004);
        vec3 lc=liq(fy);
        if(inB>0.){
          float u=x/ri; float th=2.*bz/ri;                       /* trajet optique */
          vec3 ab=-log(clamp(lc,.02,.985)); vec3 T=exp(-ab*(.40+.62*th));
          float lens=.78+.24*smoothstep(-.2,.95,u)+.10*smoothstep(flr,L,fy); 
          float core=.90+.16*exp(-pow((u-.58)*3.2,2.));
          vec3 b=T*lens*core*mix(1.12,.92,dark); b*=1.-.42*smoothstep(.86,1.,abs(u)); 
          b+=lc*.16*smoothstep(.16,0.,fy-flr);
          b+=vec3(.30)*smoothstep(.012,0.,abs(fy-(L-.005)))*.5;    /* ménisque */
          float vx=vortex*smoothstep(.55*(1.-(L-fy)/max(.02,vortex*1.4)),0.,abs(x)/ri)*step(0.,vortex*1.4-(L-fy)); b=mix(b,b*1.28+.05,clamp(vx,0.,1.)*.8);
          if(stir>0.){ float a=time*stir; float bx=abs(cos(a))*.085+.012; vec2 bp=vec2(x,(y-flr-.020-sin(a)*.012)); float bd=length(vec2(max(abs(bp.x)-bx,0.),bp.y))-.013; b=mix(b,vec3(.95)*(.8+.3*bp.y/.013),smoothstep(px,-px,bd)); }
          for(int i=0;i<9;i++){ float k=float(i); float sp1=.05+.07*hash(k); float bt=fract(time*sp1+hash(k+3.)); float act=max(pour,max(powder,vortex*4.)); if(act<=.01) break;
            vec2 bp=vec2((hash(k+7.)-.5)*1.3*ri+sin(time*2.+k)*.006, mix(flr,L-.01,bt)); float d=length(vec2(x-bp.x,fy-bp.y)); float br=.004+.006*hash(k+1.); b+=vec3(.5)*smoothstep(px*1.5,0.,abs(d-br))*act; }
          col=mix(col,b,inB); al=mix(al,1.,inB);
        }
        if(se<1.){ /* surface vue de dessus */
          vec3 s=mix(liq(L),vec3(1.),.30)*(1.02-.10*sp.y); s*=1.-dip*2.4; s+=.22*smoothstep(.90,.99,se); 
          s+=.10*sin(length(sp)*18.-time*8.)*clamp(wave*40.+pour*.4,0.,1.)*(1.-se);
          float a=smoothstep(1.,1.-px/(rl*E),se); col=mix(col,s,a*.96); al=mix(al,1.,a*.96); }
      }
      /* fond épais */
      float bt=smoothstep(flr+.012,0.,hh); col=mix(col,gt*1.5+.30,bt*.40); al=mix(al,1.,bt*.40);
      /* poudre et filet qui tombent */
      if(powder>0.) for(int i=0;i<26;i++){ float k=float(i); float t=fract(time*1.25+hash(k)); float gy=1.04-t*t*1.1; if(gy<lv.w) continue; vec2 g=vec2((hash(k+11.)-.5)*.055*(1.+t),gy); float d=length(vec2(x,y)-g)-.0038-.003*hash(k+5.); float a=smoothstep(px,-px,d)*powder; col=mix(col,vec3(1.),a); al=mix(al,1.,a); }
      if(pour>0.&&y>lv.w-.01){ float w=.0085+.0022*sin(y*30.+time*18.); float a=smoothstep(px,-px,abs(x+.004*sin(y*9.+time*6.))-w)*pour; vec3 pc=pourc*(.92+.5*smoothstep(-w,0.,-abs(x-.003))); col=mix(col,pc,a*.9); al=mix(al,1.,a*.9); }
      /* étiquette sérigraphiée */
      if(hasDecal>0.){ float u=asin(clamp(x/R,-1.,1.))/1.5708*.5+.5; vec4 d=texture2D(decal,vec2(u,1.-hh)); float sh=.74+.30*n.z-.10*n.x; col=mix(col,d.rgb/max(d.a,.001)*sh,d.a); al=mix(al,1.,d.a); }
      if(mark>0.){ float a=smoothstep(px*1.1,0.,abs(hh-mark)-.0012)*.85; vec3 mc=mix(vec3(.06,.16,.17),vec3(.95),dark); col=mix(col,mc,a); al=mix(al,1.,a); }
      /* reflets */
      vec3 sp3=env(rf)*(.50+.5*fr)+fr*.10; col+=sp3*.82; al=clamp(al+sp3.x*.55,0.,1.);
      float rim=smoothstep(.985,1.,abs(x)/R); col=mix(col,gt*.8,rim*.45*(1.-dark)); al=mix(al,1.,rim*.35);
      if(te<1.){ float a=smoothstep(.80,.95,te); col=mix(col,vec3(.96),a*.55); al=mix(al,1.,a*.5); cov=max(cov,smoothstep(1.,1.-px/(topR*E),te)); }
      vec4 c=vec4(col,al)*cov; o=vec4(o.rgb*(1.-c.a)+c.rgb,o.a+c.a*(1.-o.a));
    }
  } else if(y>1.){ /* au-dessus du col */
    if(powder>0.) for(int i=0;i<26;i++){ float k=float(i); float t=fract(time*1.25+hash(k)); float gy=1.04+.12*(1.-t); vec2 g=vec2((hash(k+11.)-.5)*.05,1.16-t*.16); float d=length(vec2(x,y)-g)-.0038-.003*hash(k+5.); float a=smoothstep(px,-px,d)*powder; o=mix(o,vec4(1.),a); }
    if(pour>0.){ float w=.0095; float a=smoothstep(px,-px,abs(x)-w)*pour; o=mix(o,vec4(pourc*1.02,1.),a*.92); }
  }
  gl_FragColor=vec4(min(o.rgb,vec3(1.)),clamp(o.a,0.,1.));
}`;
  const UN = 'res view prof decal wall flr time slosh wave vortex pour powder stir hasDecal mark lift field capc lv c0 c1 c2 pourc mixw dark ground'.split(' ');
  function hex(c) { const v = parseInt(c.slice(1), 16); return [(v >> 16) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255]; }

  function engine(canvas) {
    const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: true });
    if (!gl) return null;
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
    const p = gl.createProgram();
    try { gl.attachShader(p, sh(gl.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}')); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS)); } catch (e) { console.warn(e.message); return null; }
    gl.linkProgram(p); gl.useProgram(p);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(p, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    const u = {}; UN.forEach(n => { u[n] = gl.getUniformLocation(p, n); });
    const tex = (unit, filter) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(([k, v]) => gl.texParameteri(gl.TEXTURE_2D, k, v)); return t; };
    tex(0, gl.NEAREST); tex(1, gl.LINEAR); gl.uniform1i(u.prof, 0); gl.uniform1i(u.decal, 1);
    let curS = null, curD = undefined;
    return function draw(S, o) {
      const W = canvas.width, H = canvas.height; gl.viewport(0, 0, W, H);
      if (curS !== S) { curS = S; gl.activeTexture(gl.TEXTURE0); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, N, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, S.px); }
      if (curD !== o.decal) { curD = o.decal; gl.activeTexture(gl.TEXTURE1); if (o.decal) { gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, o.decal); } else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); }
      const f = (k, v) => gl.uniform1f(u[k], v || 0), c = (k, v) => gl.uniform3fv(u[k], v);
      gl.uniform2f(u.res, W, H); gl.uniform4f(u.view, o.x * W, o.y * H, o.scale, 0);
      f('wall', S.w); f('flr', S.floor); ['time', 'slosh', 'wave', 'vortex', 'pour', 'powder', 'stir', 'mark', 'lift', 'dark', 'ground'].forEach(k => f(k, o[k])); f('hasDecal', o.decal ? 1 : 0); f('mixw', o.mixw || .004);
      c('field', [0, 0, 0]); c('capc', o.cap); c('c0', o.colors[0]); c('c1', o.colors[1] || o.colors[0]); c('c2', o.colors[2] || o.colors[1] || o.colors[0]); c('pourc', o.pourc || o.colors[0]);
      gl.uniform4f(u.lv, o.levels[0], o.levels[1] != null ? o.levels[1] : 9, 9, o.top);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
  }
  const isDark = () => document.documentElement.dataset.theme === 'dark' || (document.documentElement.dataset.theme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
  /** Couches [{v: fraction du volume plein, c: '#hex'}] → niveaux et couleurs. */
  function layers(S, ls) {
    let acc = 0; const lev = [], col = [];
    ls.filter(l => l.v > 0).slice(0, 3).forEach(l => { acc += l.v; lev.push(S.level(acc)); col.push(hex(l.c)); });
    if (!lev.length) return { levels: [9], colors: [[.8, .9, .95]], top: 0 };
    const top = lev[lev.length - 1]; lev[lev.length - 1] = 9;
    return { levels: lev, colors: col, top };
  }
  /** Étiquette enroulée sur le récipient. lines: [grand, petit, petit] ; from/to en hauteur. */
  function label(lines, opt) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 512; const g = c.getContext('2d');
    const y1 = (1 - opt.to) * 512, y2 = (1 - opt.from) * 512, x1 = 256 - 256 * opt.span, w = 512 * opt.span;
    g.fillStyle = opt.bg || '#fdfefd'; g.beginPath(); g.rect(x1, y1, w, y2 - y1); g.fill();
    if (opt.band) { g.fillStyle = opt.band; g.fillRect(x1, y1, w, (y2 - y1) * .13); }
    g.fillStyle = '#10201f'; g.textAlign = 'center';
    let y = y1 + (y2 - y1) * (opt.band ? .13 : 0), room = y2 - y;
    lines.forEach((t, i) => { let s = room * (i ? .17 : .36); g.font = `600 ${s}px "BM Cond", sans-serif`; const m = g.measureText(t).width; if (m > w * .80) { s *= w * .80 / m; g.font = `600 ${s}px "BM Cond", sans-serif`; } y += (i ? room * .23 : room * .42); g.fillText(t, 256, y); });
    return c;
  }

  let shared;
  const Glass = function (canvas, shape) {
    this.canvas = canvas; this.S = SHAPES[shape]; this.draw = engine(canvas); this.shape = shape;
    this.o = { cap: hex('#17302f'), ground: 1, x: .5, y: .1, mark: shape === 'flask' ? this.S.fill : 0, decal: null };
    this.cur = 0; this.target = 0; this.ls = []; this.a = 0; this.va = 0; this.fx = { pour: 0, powder: 0, vortex: 0, wave: 0 }; this.want = { pour: 0, powder: 0, vortex: 0 };
    this.t = 0; this.last = 0; this.raf = 0; this.colorNow = null; this.colorTo = null; this.spin = 0;
    this.reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let px = null;
    canvas.addEventListener('pointerdown', e => { px = e.clientX; });
    canvas.addEventListener('pointermove', e => { if (px === null) return; this.va += Math.max(-.6, Math.min(.6, (e.clientX - px) * .03)); px = e.clientX; this.wake(); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(n => canvas.addEventListener(n, () => { px = null; }));
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.stop(); this.draw = null; });
    canvas.addEventListener('webglcontextrestored', () => { this.draw = engine(canvas); this.wake(); });
    if (window.ResizeObserver) { this.ro = new ResizeObserver(() => this.wake()); this.ro.observe(canvas); }
  };
  Glass.prototype = {
    /** Contenu : couches, instantané ou animé. */
    set(ls, animate) {
      const tot = ls.reduce((s, l) => s + Math.max(0, l.v), 0); this.ls = ls; this.target = tot;
      if (!animate || this.reduce) { this.cur = tot; this.colorNow = ls.map(l => hex(l.c)); }
      this.colorTo = ls.map(l => hex(l.c)); if (!this.colorNow || this.colorNow.length !== this.colorTo.length) this.colorNow = this.colorTo.map((c, i) => (this.colorNow && this.colorNow[i]) || c);
      if (animate) this.va += .25; this.wake(); return this;
    },
    /** kind: 'pour' | 'powder' | 'stir' | null */
    effect(kind, color) { this.want = { pour: kind === 'pour' ? 1 : 0, powder: kind === 'powder' ? 1 : 0, vortex: kind === 'stir' ? .085 : 0 }; if (color) this.o.pourc = hex(color); this.wake(); return this; },
    nudge(k) { this.va += k || .5; this.wake(); },
    wake() { if (!this.raf && this.draw) { this.last = 0; this.raf = requestAnimationFrame(t => this.tick(t)); } },
    stop() { cancelAnimationFrame(this.raf); this.raf = 0; },
    tick(ts) {
      this.raf = 0;
      const c = this.canvas, r = c.getBoundingClientRect(); if (!r.width || !r.height) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1), W = Math.round(r.width * dpr), H = Math.round(r.height * dpr);
      if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
      const dt = this.last ? Math.min(.04, (ts - this.last) / 1000) : .016; this.last = ts; this.t += dt;
      const ease = (a, b, k) => a + (b - a) * (1 - Math.exp(-dt * k));
      this.cur = ease(this.cur, this.target, 2.6);
      this.colorNow = this.colorNow && this.colorNow.map((v, i) => v.map((x, j) => ease(x, (this.colorTo[i] || v)[j], 2)));
      this.va += (-this.a * 150 - this.va * 2.6) * dt; this.a += this.va * dt; this.a = Math.max(-.32, Math.min(.32, this.a));
      if (this.reduce) { this.a = this.va = 0; this.fx = { pour: 0, powder: 0, vortex: 0, wave: 0 }; this.cur = this.target; }
      else { for (const k of ['pour', 'powder', 'vortex']) this.fx[k] = Math.abs(this.want[k] - this.fx[k]) < .002 ? this.want[k] : ease(this.fx[k], this.want[k], 5); this.fx.wave = ease(this.fx.wave, this.fx.pour * .012 + this.fx.vortex * .05, 4); }
      const tot = this.ls.reduce((s, l) => s + Math.max(0, l.v), 0) || 1, k = this.cur / tot;
      const L = layers(this.S, this.ls.map(l => ({ v: Math.max(0, l.v) * k, c: l.c }))); if (this.ls.length === (this.colorNow || []).length && L.top) L.colors = this.colorNow.filter((_, i) => this.ls[i].v > 0);
      const o = this.o, pad = o.pad || { t: .04, b: .10 }, sc = Math.min(H * (1 - pad.t - pad.b) / 1.03, W * .94 / (2 * this.S.max) * (o.wide || 1));
      this.draw(this.S, Object.assign({}, o, L, { y: pad.b, scale: sc, time: this.t, slosh: this.a, dark: isDark() ? 1 : 0, stir: this.fx.vortex > .004 ? 15 : 0 }, this.fx));
      this.geom = { scale: sc / dpr, x: o.x * r.width, base: r.height * (1 - pad.b) };
      if (this.onframe) this.onframe(this);
      const live = this.fx.pour > .003 || this.fx.powder > .003 || this.fx.vortex > .003 || Math.abs(this.cur - this.target) > 5e-4 || Math.abs(this.a) > 6e-4 || Math.abs(this.va) > .004 || (this.colorNow || []).some((v, i) => v.some((x, j) => Math.abs(x - (this.colorTo[i] || v)[j]) > .004));
      if (live && !this.reduce && !document.hidden) this.raf = requestAnimationFrame(t => this.tick(t));
    }
  };
  /** Image fixe dans un canvas 2D. o: {shape, layers, cap, label, dark, scale} */
  Glass.still = function (canvas, o) {
    const S = SHAPES[o.shape], dpr = Math.min(2.5, window.devicePixelRatio || 1), r = canvas.getBoundingClientRect();
    const w = Math.round((r.width || +canvas.getAttribute('width') || 60) * dpr), h = Math.round((r.height || +canvas.getAttribute('height') || 90) * dpr);
    if (!shared) { const c = document.createElement('canvas'); shared = { c, draw: engine(c) }; c.addEventListener('webglcontextlost', () => { shared = null; }); }
    if (canvas.width !== w) canvas.width = w; if (canvas.height !== h) canvas.height = h;
    const g = canvas.getContext('2d'); g.clearRect(0, 0, w, h); if (!shared.draw) return;
    shared.c.width = w; shared.c.height = h; const b = o.ground === 0 ? .03 : .075;
    shared.draw(S, Object.assign({ x: .5, y: b, scale: Math.min(h * (1 - b - .03) / 1.03, w * .96 / (2 * S.max)), cap: hex(o.cap || '#17302f'), ground: o.ground == null ? 1 : o.ground, mark: o.shape === 'flask' ? S.fill : 0, decal: o.label || null, dark: isDark() ? 1 : 0, slosh: 0, wave: 0, time: 0 }, layers(S, o.layers)));
    g.drawImage(shared.c, 0, 0);
  };
  Glass.label = label; Glass.SHAPES = SHAPES;
  root.Glass = Glass;

  // ---------- Couleur du pH (indicateur universel) ----------
  const STOPS = [[2, '#ef5340'], [3, '#f4693c'], [4, '#f98d3e'], [5, '#fbb23c'], [6, '#ecd043'], [6.6, '#c3d44c'], [7, '#93cf63'], [7.5, '#56c78c'], [8, '#33bcaa'], [8.5, '#35abcb'], [9, '#4b93e2'], [10, '#7580e6'], [12, '#9a6cda']];
  const toLab = c => { const [r, g, b] = c.map(v => (v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4))); const l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b), m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b), s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b); return [.2104542553 * l + .793617785 * m - .0040720468 * s, 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, .0259040371 * l + .7827717662 * m - .808675766 * s]; };
  const toHex = ([L, a, b]) => { const l = (L + .3963377774 * a + .2158037573 * b) ** 3, m = (L - .1055613458 * a - .0638541728 * b) ** 3, s = (L - .0894841775 * a - 1.291485548 * b) ** 3; return '#' + [4.0767416621 * l - 3.3077115913 * m + .2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s, -.0041960863 * l - .7034186147 * m + 1.707614701 * s].map(v => { v = v <= .0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - .055; return Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0'); }).join(''); };
  function phLab(pH) { const p = Math.max(2, Math.min(12, pH)); let i = 0; while (i < STOPS.length - 2 && p > STOPS[i + 1][0]) i++; const [a, ca] = STOPS[i], [b, cb] = STOPS[i + 1], t = (p - a) / (b - a), x = toLab(hex(ca)), y = toLab(hex(cb)); return x.map((v, k) => v + (y[k] - v) * t); }
  const NEUTRAL = toLab(hex('#a9cfe0'));
  root.PhColor = {
    /** Couleur d'indicateur ; null = incolore (eau). */
    field: (pH, dark) => { const l = pH == null ? NEUTRAL : phLab(pH); return toHex(dark ? [.34, l[1] * .62, l[2] * .62] : l); },
    /** Couleur du liquide vu dans le verre : plus claire et saturée, pour contraster avec le fond. */
    liquid: pH => { const l = pH == null ? toLab(hex('#d3ecf6')) : phLab(pH); return toHex([Math.min(.93, l[0] + (pH == null ? 0 : .03)), l[1] * .98, l[2] * .98]); },
    pale: (pH, k) => { const l = phLab(pH), w = toLab(hex('#dff2f7')); return toHex(l.map((v, i) => w[i] + (v - w[i]) * k)); },
    /** Encre foncée de la même teinte (tampons encreurs). */
    ink: pH => { const l = phLab(pH); return toHex([.46, l[1] * .85, l[2] * .85]); },
    /** Dégradé CSS entre deux pH (curseurs, barres). */
    range: (a, b) => `linear-gradient(90deg,${Array.from({ length: 9 }, (_, i) => toHex(phLab(a + (b - a) * i / 8))).join(',')})`,
    css: () => STOPS.map(([p, c]) => `${c} ${(p - 2) * 10}%`).join(',')
  };
})(typeof window !== 'undefined' ? window : globalThis);
