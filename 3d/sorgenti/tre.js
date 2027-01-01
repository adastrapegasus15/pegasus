/* ============================================================
   CIELO 3D — logo in particelle, costellazione di Pegaso, campo stellare
   Si attiva solo se lo script nell'head ha messo la classe "tre"
   (WebGL presente e nessuna richiesta di movimento ridotto).
   Se Three.js non arriva, la classe si toglie e resta il sito normale.
   ============================================================ */
/* three.js sta accanto alla pagina (solo le parti usate, 540 KB, 135 KB compressi);
   se non si carica si prova la stessa versione dal CDN */
const THREE_LOCALE = "./3d/three.min.js";
const THREE_CDN = "https://cdn.jsdelivr.net/npm/three@0.187.0/+esm";
const R = document.documentElement;

(async function(){
  if(!R.classList.contains("tre")) return;
  let THREE;
  try{ THREE = await import(THREE_LOCALE); }
  catch(e){
    try{ THREE = await import(THREE_CDN); }
    catch(e2){ spegni(); return; }
  }
  try{ avvia(THREE); }
  catch(e){ console.error(e); spegni(); }
})();

function spegni(){
  R.classList.remove("tre", "tre-pronto");
  const c = document.getElementById("cielo"); if(c) c.remove();
}

function avvia(THREE){
  const canvas = document.getElementById("cielo");
  const traccia = document.getElementById("traccia");
  const tip = document.getElementById("stellaTip");
  const heroCard = document.querySelector(".hero-card");
  const cap1 = document.getElementById("cap1"), cap2 = document.getElementById("cap2");
  const scorri = document.querySelector(".scorri");

  const piccolo = Math.min(innerWidth, innerHeight) < 700 || (navigator.hardwareConcurrency||8) <= 4;
  let dprMax = piccolo ? 1.25 : 2;
  const touch = matchMedia("(pointer:coarse)").matches;

  const renderer = new THREE.WebGLRenderer({canvas, antialias:false, alpha:true, powerPreference:"high-performance"});
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(devicePixelRatio||1, dprMax));

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 200);
  camera.position.set(0, 0, 11);

  const cosmo = new THREE.Group();     /* logo, costellazione, polvere: si muovono insieme */
  scene.add(cosmo);

  /* ---------- numeri casuali ripetibili ---------- */
  let seme = 1234567;
  const rnd = ()=>{ seme = (seme*16807) % 2147483647; return (seme-1)/2147483646; };
  const gauss = ()=>{ let u=0,v=0; while(!u) u=rnd(); while(!v) v=rnd(); return Math.sqrt(-2*Math.log(u))*Math.cos(6.2831853*v); };

  /* ---------- 1 · costellazione di Pegaso, posizioni reali ----------
     nome, sigla, ascensione retta (ore), declinazione (gradi), magnitudine, distanza (anni luce) */
  const STELLE = [
    ["Markab",    "α Pegasi",     23.0794, 15.2053, 2.48, 133],
    ["Scheat",    "β Pegasi",     23.0629, 28.0828, 2.42, 196],
    ["Algenib",   "γ Pegasi",      0.2206, 15.1836, 2.83, 392],
    ["Alpheratz", "α Andromedae",  0.1398, 29.0904, 2.06,  97],
    ["Enif",      "ε Pegasi",     21.7364,  9.8750, 2.38, 690],
    ["Homam",     "ζ Pegasi",     22.6910, 10.8314, 3.40, 204],
    ["Biham",     "θ Pegasi",     22.1700,  6.1978, 3.53,  92],
    ["Matar",     "η Pegasi",     22.7167, 30.2214, 2.94, 214],
    ["Sadalbari", "μ Pegasi",     22.8334, 24.6017, 3.51, 113],
    ["λ Pegasi",  "",             22.7755, 23.5656, 3.95, 379],
    ["ι Pegasi",  "",             22.1169, 25.3451, 3.76,  39],
    ["κ Pegasi",  "",             21.7441, 25.6450, 4.13,   0]
  ];
  /* figura: il Grande Quadrato, il collo fino a Enif, le zampe anteriori */
  const LINEE = [[3,1],[1,0],[0,2],[2,3],[0,5],[5,6],[6,4],[1,8],[8,9],[9,10],[10,11],[1,7]];

  const RA0 = 22.95*15*Math.PI/180, DEC0 = 19*Math.PI/180;
  function proietta(raH, decD){
    const ra = ((raH<12?raH+24:raH)*15)*Math.PI/180, dec = decD*Math.PI/180;
    const dr = ra-RA0;
    const D = Math.sin(DEC0)*Math.sin(dec)+Math.cos(DEC0)*Math.cos(dec)*Math.cos(dr);
    /* il cielo si guarda dal basso: l'est sta a sinistra */
    return [-(Math.cos(dec)*Math.sin(dr))/D, (Math.cos(DEC0)*Math.sin(dec)-Math.sin(DEC0)*Math.cos(dec)*Math.cos(dr))/D];
  }
  const grezzi = STELLE.map(s=>proietta(s[2], s[3]));
  const xs = grezzi.map(p=>p[0]), ys = grezzi.map(p=>p[1]);
  const cx = (Math.min(...xs)+Math.max(...xs))/2, cy = (Math.min(...ys)+Math.max(...ys))/2;
  const KS = 1.1/(Math.max(...xs)-Math.min(...xs));
  const piano = q=>[(q[0]-cx)*KS, (q[1]-cy)*KS];
  /* profondità in scala logaritmica: le distanze vere vanno da 39 a 690 anni luce */
  const prof = d=> d ? -(Math.log(d)-Math.log(160))*0.16 : 0.02;
  const Z_PIANO = -0.40;
  const posStella = STELLE.map((s,i)=>{ const p=piano(grezzi[i]); return new THREE.Vector3(p[0], p[1], prof(s[5])); });

  /* ---------- 2 · particelle: logo → costellazione → cielo ---------- */
  const raw = atob(document.getElementById("logoDati").textContent.trim());
  const N0 = raw.length/7|0;
  const N = piccolo ? Math.min(N0, 9000) : N0;
  const byte = i=>raw.charCodeAt(i);
  const pA = new Float32Array(N*3), pB = new Float32Array(N*3), pC = new Float32Array(N*3);
  const aR = new Float32Array(N*4), aL = new Float32Array(N*2);

  /* segmenti pesati per lunghezza, per stendere la polvere lungo le linee */
  const seg = LINEE.map(([a,b])=>({a:posStella[a], b:posStella[b], l:posStella[a].distanceTo(posStella[b])}));
  const lTot = seg.reduce((t,s)=>t+s.l,0);
  const pesoStella = STELLE.map(s=>Math.pow(2.512, 4.4-s[4]));
  const pTot = pesoStella.reduce((a,b)=>a+b,0);
  const tmp = new THREE.Vector3();

  for(let i=0;i<N;i++){
    const o = i*7;
    const fx = (byte(o)|(byte(o+1)<<8))/65535, fy = (byte(o+2)|(byte(o+3)<<8))/65535;
    const lum = byte(o+4)/255;
    let tint = byte(o+5); if(tint>127) tint -= 256; tint /= 127;
    /* logo: quadrato di lato 1, con un rilievo leggero che si vede quando ruota */
    pA[i*3]   = fx-0.5;
    pA[i*3+1] = 0.5-fy;
    pA[i*3+2] = (lum-0.5)*0.07 + (rnd()-0.5)*0.05;

    /* costellazione: polvere sulle linee, alone attorno alle stelle, poco fondo */
    const r = rnd();
    if(r < 0.70){
      let t = rnd()*lTot, k = 0;
      while(k<seg.length-1 && t>seg[k].l){ t -= seg[k].l; k++; }
      const s = seg[k], u = t/s.l, sp = rnd()<0.82 ? 0.006 : 0.022;
      tmp.copy(s.a).lerp(s.b, u);
      pB[i*3]=tmp.x+gauss()*sp; pB[i*3+1]=tmp.y+gauss()*sp; pB[i*3+2]=tmp.z+gauss()*sp;
    }else if(r < 0.90){
      let t = rnd()*pTot, k = 0;
      while(k<STELLE.length-1 && t>pesoStella[k]){ t -= pesoStella[k]; k++; }
      const sp = 0.012 + 0.03*rnd()*rnd();
      pB[i*3]=posStella[k].x+gauss()*sp; pB[i*3+1]=posStella[k].y+gauss()*sp; pB[i*3+2]=posStella[k].z+gauss()*sp;
    }else{
      pB[i*3]=gauss()*0.55; pB[i*3+1]=gauss()*0.35; pB[i*3+2]=Z_PIANO+gauss()*0.25;
    }

    /* cielo: volume ampio attorno alla scena, mai addosso alla camera */
    pC[i*3]   = (rnd()-0.5)*3.6;
    pC[i*3+1] = (rnd()-0.5)*2.2;
    pC[i*3+2] = -2.4 + rnd()*2.9;

    aR[i*4]=rnd(); aR[i*4+1]=rnd(); aR[i*4+2]=rnd(); aR[i*4+3]=rnd();
    aL[i*2]=lum; aL[i*2+1]=tint;
  }

  const gP = new THREE.BufferGeometry();
  gP.setAttribute("position", new THREE.BufferAttribute(pA,3));
  gP.setAttribute("aB", new THREE.BufferAttribute(pB,3));
  gP.setAttribute("aC", new THREE.BufferAttribute(pC,3));
  gP.setAttribute("aR", new THREE.BufferAttribute(aR,4));
  gP.setAttribute("aL", new THREE.BufferAttribute(aL,2));
  /* spostamento di ogni particella dovuto al vento, calcolato a ogni frame (x, y in altezze di schermo; z = agitazione) */
  const aOff = new Float32Array(N*3);
  const offAttr = new THREE.BufferAttribute(aOff,3); offAttr.setUsage(THREE.DynamicDrawUsage);
  gP.setAttribute("aOff", offAttr);
  gP.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 10);

  const U = {
    uTime:{value:0}, uP:{value:0}, uIn:{value:0}, uPR:{value:1}, uSize:{value:2.5},
    uMouse:{value:new THREE.Vector2(9,9)}, uMS:{value:0}, uAspect:{value:1}, uRad:{value:0.24},
    uLight:{value:0}, uFade:{value:1}, uScale:{value:1},
    uTanH:{value:Math.tan(THREE.MathUtils.degToRad(35/2))}
  };

  const COLORI = /* glsl */`
    vec3 colore(float lum, float tint, float light){
      vec3 baseD = vec3(.60,.65,.76) + lum*vec3(.40,.37,.30);
      vec3 baseL = mix(vec3(.36,.40,.52), vec3(.06,.08,.14), lum);
      vec3 base = mix(baseD, baseL, light);
      vec3 rosso = mix(vec3(1.,.40,.42), vec3(.80,.19,.23), light);
      vec3 blu   = mix(vec3(.47,.64,1.), vec3(.17,.34,.62), light);
      return mix(base, tint>0. ? rosso : blu, abs(tint));
    }`;

  const matP = new THREE.ShaderMaterial({
    uniforms:U, transparent:true, depthWrite:false, depthTest:false, blending:THREE.AdditiveBlending,
    vertexShader:/* glsl */`
      uniform float uTime,uP,uIn,uPR,uSize,uLight,uScale,uTanH;

      attribute vec3 aB; attribute vec3 aC; attribute vec4 aR; attribute vec2 aL; attribute vec3 aOff;
      varying vec3 vCol; varying float vA;
      ${COLORI}
      float io(float x){ return x<.5 ? 4.*x*x*x : 1.-pow(-2.*x+2.,3.)/2.; }
      void main(){
        float k1 = io(clamp((uP - aR.x*.38)/.62, 0., 1.));
        float k2 = io(clamp((uP - 1. - aR.x*.38)/.62, 0., 1.));
        float kin = io(clamp((uIn - aR.y*.45)/.55, 0., 1.));
        vec3 p = mix(position, aB, k1);
        p = mix(p, aC, k2);
        p = mix(aC, p, kin);
        /* durante i passaggi le particelle curvano invece di andare dritte */
        vec3 arco = vec3(sin(aR.y*6.283+uTime*.21), cos(aR.z*6.283+uTime*.17), sin(aR.w*6.283)-.3);
        float viaggio = sin(k1*3.1416) + sin(k2*3.1416) + sin(kin*3.1416);
        p += arco * viaggio * (.10 + .16*aR.x);
        /* respiro lento, più ampio quando diventano cielo */
        float amp = mix(mix(.0028, .004, k1), .03, k2);
        p += vec3(sin(uTime*.55+aR.y*40.), cos(uTime*.47+aR.z*40.), sin(uTime*.41+aR.w*40.)) * amp;

        vec4 mv = modelViewMatrix*vec4(p,1.);
        vec4 cl = projectionMatrix*mv;
        /* spostamento dal vento: calcolato particella per particella sulla CPU */
        mv.xy += aOff.xy * (-mv.z) * 2. * uTanH;
        mv.z  += aOff.z * (aR.y-.5) * 2.;
        float f = clamp(aOff.z*1.6, 0., 1.);
        gl_Position = projectionMatrix*mv;

        float sz = uSize * (.55 + aR.w*.9) * mix(1., .85, k1) * mix(1., 1.25, k2) * (1. + f*.35);
        gl_PointSize = sz * uPR * (11./-mv.z);

        float tint = mix(aL.y, aL.y*.35, k1);
        vec3 c = colore(mix(aL.x, .75, k1), tint, uLight);
        vCol = c + f*mix(.22, -.08, uLight);
        float tw = .72 + .28*sin(uTime*(.8+aR.z*2.2) + aR.y*30.);
        vA = mix(.9, tw*.9, max(k1*.6, k2)) * mix(1., .78, k2) * (.4 + .6*kin);
      }`,
    fragmentShader:/* glsl */`
      uniform float uFade, uLight;
      varying vec3 vCol; varying float vA;
      void main(){
        float r = length(gl_PointCoord-.5);
        float a = smoothstep(.5, 0., r); a *= a;
        float core = smoothstep(.2, 0., r);
        vec3 col = vCol + core*mix(.25, 0., uLight);
        gl_FragColor = vec4(col, a*vA*uFade*mix(.82, 1., uLight));
      }`
  });
  const punti = new THREE.Points(gP, matP);
  punti.frustumCulled = false;
  cosmo.add(punti);

  /* ---------- 3 · stelle principali (punti luminosi) ---------- */
  const gS = new THREE.BufferGeometry();
  gS.setAttribute("position", new THREE.BufferAttribute(new Float32Array(posStella.flatMap(v=>[v.x,v.y,v.z])),3));
  gS.setAttribute("aMag", new THREE.BufferAttribute(new Float32Array(STELLE.map(s=>s[4])),1));
  gS.setAttribute("aIdx", new THREE.BufferAttribute(new Float32Array(STELLE.map((s,i)=>i)),1));
  const US = { uO:{value:0}, uPR:U.uPR, uHover:{value:-1}, uHk:{value:0}, uLight:U.uLight, uTime:U.uTime };
  const matS = new THREE.ShaderMaterial({
    uniforms:US, transparent:true, depthWrite:false, depthTest:false, blending:THREE.AdditiveBlending,
    vertexShader:/* glsl */`
      uniform float uPR,uHover,uHk,uTime; attribute float aMag; attribute float aIdx; varying float vB;
      void main(){
        vec4 mv = modelViewMatrix*vec4(position,1.);
        gl_Position = projectionMatrix*mv;
        float h = abs(aIdx-uHover) < .5 ? uHk : 0.;
        vB = clamp((4.6-aMag)/2.4, .25, 1.) * (1.+h*.4);
        gl_PointSize = (14. + (4.6-aMag)*13.) * (1.+h*.55) * uPR * (11./-mv.z);
      }`,
    fragmentShader:/* glsl */`
      uniform float uO, uLight; varying float vB;
      void main(){
        vec2 c = gl_PointCoord-.5; float r = length(c);
        float core = smoothstep(.07, .0, r);
        float halo = exp(-r*r*48.) * .55;
        float a = (core + halo) * vB * uO;
        vec3 col = mix(vec3(1.,.97,.93) , vec3(.10,.13,.22), uLight);
        gl_FragColor = vec4(col, a * mix(1., 1.25, uLight));
      }`
  });
  const stelle = new THREE.Points(gS, matS);
  stelle.frustumCulled = false;
  cosmo.add(stelle);

  /* ---------- 4 · linee della figura, carta celeste e aste di profondità ---------- */
  const lineaMat = (op)=> new THREE.LineBasicMaterial({color:0xBFD0F5, transparent:true, opacity:0, depthWrite:false, depthTest:false, blending:THREE.AdditiveBlending, userData:{op}});
  const posLinee = new Float32Array(LINEE.length*6);
  const gL = new THREE.BufferGeometry(); gL.setAttribute("position", new THREE.BufferAttribute(posLinee,3));
  const linee = new THREE.LineSegments(gL, lineaMat(.34)); linee.frustumCulled=false; cosmo.add(linee);

  /* carta celeste: paralleli ogni 10°, meridiani ogni ora, stessa proiezione delle stelle */
  const griglia = [];
  const pushCurva = (pts)=>{ for(let i=0;i<pts.length-1;i++){ const a=piano(pts[i]), b=piano(pts[i+1]); griglia.push(a[0],a[1],Z_PIANO,b[0],b[1],Z_PIANO); } };
  for(let dec=0; dec<=40; dec+=10){ const pts=[]; for(let h=21.3; h<=24.7; h+=0.05) pts.push(proietta(h%24, dec)); pushCurva(pts); }
  for(let h=21.5; h<=24.6; h+=0.5){ const pts=[]; for(let dec=0; dec<=40; dec+=1) pts.push(proietta(h%24, dec)); pushCurva(pts); }
  const gG = new THREE.BufferGeometry(); gG.setAttribute("position", new THREE.BufferAttribute(new Float32Array(griglia),3));
  const grid = new THREE.LineSegments(gG, lineaMat(.10)); grid.frustumCulled=false; cosmo.add(grid);

  /* aste: da ogni stella alla sua posizione sulla carta, si leggono quando la scena gira */
  const aste = [];
  posStella.forEach((v,i)=>{ if(STELLE[i][5]) aste.push(v.x,v.y,v.z, v.x,v.y,Z_PIANO); });
  const gD = new THREE.BufferGeometry(); gD.setAttribute("position", new THREE.BufferAttribute(new Float32Array(aste),3));
  const drops = new THREE.LineSegments(gD, lineaMat(.22)); drops.frustumCulled=false; cosmo.add(drops);
  /* piedi delle aste: piccoli punti sulla carta */
  const gF = new THREE.BufferGeometry();
  gF.setAttribute("position", new THREE.BufferAttribute(new Float32Array(posStella.filter((v,i)=>STELLE[i][5]).flatMap(v=>[v.x,v.y,Z_PIANO])),3));
  const piedi = new THREE.Points(gF, new THREE.PointsMaterial({color:0xBFD0F5, size:3, sizeAttenuation:false, transparent:true, opacity:0, depthWrite:false, depthTest:false, blending:THREE.AdditiveBlending}));
  piedi.material.userData.op = .5; piedi.frustumCulled=false; cosmo.add(piedi);
  const lineeTutte = [linee, grid, drops, piedi];

  /* ---------- 5 · campo stellare di fondo ---------- */
  const NF = piccolo ? 900 : 1800;
  const pF = new Float32Array(NF*3), rF = new Float32Array(NF*2);
  for(let i=0;i<NF;i++){
    const th = rnd()*6.2832, ph = Math.acos(2*rnd()-1), rr = 40 + rnd()*40;
    pF[i*3]=rr*Math.sin(ph)*Math.cos(th); pF[i*3+1]=rr*Math.sin(ph)*Math.sin(th)*.75; pF[i*3+2]=-Math.abs(rr*Math.cos(ph))*.9 - 8;
    rF[i*2]=rnd(); rF[i*2+1]=rnd();
  }
  const gFo = new THREE.BufferGeometry();
  gFo.setAttribute("position", new THREE.BufferAttribute(pF,3));
  gFo.setAttribute("aR", new THREE.BufferAttribute(rF,2));
  const UF = { uTime:U.uTime, uPR:U.uPR, uLight:U.uLight, uFade:U.uFade };
  const fondo = new THREE.Points(gFo, new THREE.ShaderMaterial({
    uniforms:UF, transparent:true, depthWrite:false, depthTest:false, blending:THREE.AdditiveBlending,
    vertexShader:/* glsl */`
      uniform float uTime,uPR; attribute vec2 aR; varying float vA; varying float vT;
      void main(){
        vec4 mv = modelViewMatrix*vec4(position,1.);
        gl_Position = projectionMatrix*mv;
        gl_PointSize = (1.2 + aR.x*aR.x*2.6) * uPR;
        vA = (.35 + .65*aR.x) * (.6 + .4*sin(uTime*(.5+aR.y*1.7) + aR.y*50.));
        vT = aR.y;
      }`,
    fragmentShader:/* glsl */`
      uniform float uLight, uFade; varying float vA; varying float vT;
      void main(){
        float r = length(gl_PointCoord-.5);
        float a = smoothstep(.5, .1, r);
        vec3 col = vT < .08 ? vec3(1.,.62,.62) : (vT > .9 ? vec3(.68,.8,1.) : vec3(.92,.94,1.));
        col = mix(col, vec3(.16,.2,.32), uLight);
        gl_FragColor = vec4(col, a*vA*uFade*mix(.9, .45, uLight));
      }`
  }));
  fondo.frustumCulled = false;
  scene.add(fondo);

  /* ---------- tema ---------- */
  function applicaTema(){
    const light = R.getAttribute("data-theme")==="light";
    U.uLight.value = light ? 1 : 0;
    const bl = light ? THREE.NormalBlending : THREE.AdditiveBlending;
    [matP, matS, fondo.material, ...lineeTutte.map(o=>o.material)].forEach(m=>{ m.blending = bl; m.needsUpdate = true; });
    lineeTutte.forEach(o=>o.material.color.set(light ? 0x2A3A60 : 0xBFD0F5));
  }
  applicaTema();
  new MutationObserver(applicaTema).observe(R, {attributes:true, attributeFilter:["data-theme"]});

  /* ---------- misure ---------- */
  let W=1, H=1, visH=1, visW=1, scala=1;
  let tracciaTop = 0;
  function misuraTraccia(){ tracciaTop = traccia.getBoundingClientRect().top + scrollY; }
  function misura(){
    /* su telefono la barra del browser che entra ed esce cambia l'altezza a ogni scorrimento:
       ridimensionare il canvas lì costa un frame pieno, quindi si ignora (il canvas si allunga di poco) */
    if(touch && innerWidth === W && Math.abs(innerHeight-H) < 160){ misuraTraccia(); return; }
    W = innerWidth; H = innerHeight;
    renderer.setSize(W, H, false);
    camera.aspect = W/H; camera.updateProjectionMatrix();
    visH = 2*camera.position.z*Math.tan(THREE.MathUtils.degToRad(camera.fov/2));
    visW = visH*camera.aspect;
    scala = Math.min(visH*0.66, visW*(camera.aspect<1 ? 0.76 : 0.5));
    U.uAspect.value = camera.aspect;
    U.uPR.value = renderer.getPixelRatio();
    misuraTraccia();
  }
  misura();
  addEventListener("resize", misura, {passive:true});

  /* ---------- puntatore ---------- */
  const mTgt = new THREE.Vector2(9,9), mCur = new THREE.Vector2(9,9);
  let msTgt = 0, ultimoMov = -1e9, px = -1, py = -1, tocco = false;
  addEventListener("pointermove", e=>{
    px = e.clientX; py = e.clientY; tocco = e.pointerType !== "mouse";
    mTgt.set(px/W*2-1, -(py/H*2-1));
    if(mCur.x > 5) mCur.copy(mTgt);
    msTgt = 1; ultimoMov = performance.now();
  }, {passive:true});
  addEventListener("pointerdown", e=>{ px=e.clientX; py=e.clientY; tocco = e.pointerType!=="mouse"; mTgt.set(px/W*2-1, -(py/H*2-1)); mCur.copy(mTgt); msTgt=1; ultimoMov=performance.now(); }, {passive:true});
  document.addEventListener("pointerleave", ()=>{ msTgt = 0; px = -1; }, {passive:true});
  addEventListener("blur", ()=>{ msTgt = 0; });

  /* ---------- vento: campo di spostamento in coordinate di schermo ----------
     Ogni movimento del cursore soffia lungo il suo tragitto; il campo si smorza da solo
     e le particelle, che ne leggono il valore, rientrano con dolcezza. */
  const GW = 96, GH = 56;
  const campo = new Float32Array(GW*GH*2);
  let ventoVivo = false, mPrec = null;
  const MAXW = 0.075;
  function soffia(dt){
    let vivo = false;
    if(ventoVivo){
      const dec = Math.exp(-dt*5);
      for(let i=0;i<campo.length;i++){
        let v = campo[i]*dec; if(Math.abs(v) < 2e-4) v = 0; else vivo = true;
        campo[i] = v;
      }
    }
    if(px >= 0 && mPrec && !(st.stars < .02 && st.p > 1.9)){
      const ddx = px-mPrec[0], ddy = py-mPrec[1];
      const lung = Math.hypot(ddx, ddy);
      if(lung > 0.5 && lung < H*0.5){
        /* spinta proporzionale alla velocità (non ai frame al secondo), con un tetto:
           un colpo secco non sfonda la figura, un passaggio lento è solo una brezza */
        const vel = lung/Math.max(dt, 1/240);
        const A = MAXW*0.85*Math.min(1, vel/1300);
        const vx = ddx/lung*A, vy = -ddy/lung*A;
        const passi = Math.max(1, Math.ceil(lung/6));
        const rad = (tocco ? 0.10 : 0.085)*H, rad2 = rad*rad;
        const cw = W/GW, ch = H/GH, k = Math.min(1, (lung/passi)/(0.94*rad));
        for(let sI=1; sI<=passi; sI++){
          const t = sI/passi, cx = mPrec[0]+ddx*t, cy = mPrec[1]+ddy*t;
          const x0 = Math.max(0, Math.floor((cx-rad)/cw)), x1 = Math.min(GW-1, Math.ceil((cx+rad)/cw));
          const y0 = Math.max(0, Math.floor((H-cy-rad)/ch)), y1 = Math.min(GH-1, Math.ceil((H-cy+rad)/ch));
          for(let gy=y0; gy<=y1; gy++){
            const qy = H-(gy+.5)*ch;
            for(let gx=x0; gx<=x1; gx++){
              const qx = (gx+.5)*cw, d2 = (qx-cx)*(qx-cx)+(qy-cy)*(qy-cy);
              if(d2 > rad2) continue;
              /* il campo si piega verso il vento nuovo invece di sommarsi all'infinito */
              const g = Math.min(1, Math.exp(-d2/(rad2*0.28))*k), o = (gy*GW+gx)*2;
              let a = campo[o]+(vx-campo[o])*g, b = campo[o+1]+(vy-campo[o+1])*g;
              const m = Math.hypot(a,b); if(m > MAXW){ a *= MAXW/m; b *= MAXW/m; }
              campo[o] = a; campo[o+1] = b;
            }
          }
        }
        vivo = true;
      }
    }
    mPrec = px >= 0 ? [px, py] : null;
    ventoVivo = vivo;
  }

  /* ---------- particelle spazzate ----------
     Ogni particella ha uno spostamento e una velocità propri. Il vento le spinge (ognuna con
     forza e direzione un po' diverse, così la figura si spezza), l'attrito le rallenta e,
     dopo una breve quiete, rientrano morbide al loro posto. Ripassare col mouse le rilancia. */
  const vel = new Float32Array(N*2), quiete = new Float32Array(N).fill(9);
  const M4 = new THREE.Matrix4();
  const io = x=> x<.5 ? 4*x*x*x : 1-Math.pow(-2*x+2,3)/2;
  let mosse = false;
  function spazza(dt, uP, uIn){
    if(!ventoVivo && !mosse) return;
    M4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(cosmo.matrixWorld);
    const e = M4.elements;
    const attrito = Math.exp(-dt*2.4);
    let ancora = false;
    for(let i=0;i<N;i++){
      const i2 = i*2, i3 = i*3, i4 = i*4;
      let ox = aOff[i3], oy = aOff[i3+1], vx = vel[i2], vy = vel[i2+1];
      if(ventoVivo){
        /* dove si trova la particella sullo schermo, come nello shader (senza i piccoli ondeggiamenti) */
        const r = aR[i4];
        const k1 = io(clamp01((uP - r*.38)/.62)), k2 = io(clamp01((uP-1-r*.38)/.62)), kin = io(clamp01((uIn - aR[i4+1]*.45)/.55));
        let x = pA[i3]+(pB[i3]-pA[i3])*k1, y = pA[i3+1]+(pB[i3+1]-pA[i3+1])*k1, z = pA[i3+2]+(pB[i3+2]-pA[i3+2])*k1;
        x += (pC[i3]-x)*k2; y += (pC[i3+1]-y)*k2; z += (pC[i3+2]-z)*k2;
        x = pC[i3]+(x-pC[i3])*kin; y = pC[i3+1]+(y-pC[i3+1])*kin; z = pC[i3+2]+(z-pC[i3+2])*kin;
        const cw = e[3]*x+e[7]*y+e[11]*z+e[15];
        if(cw > 0.01){
          const sx = ((e[0]*x+e[4]*y+e[8]*z+e[12])/cw*.5+.5) + ox*H/W, sy = ((e[1]*x+e[5]*y+e[9]*z+e[13])/cw*.5+.5) + oy;
          const gx = sx*GW|0, gy = sy*GH|0;
          if(gx>=0 && gx<GW && gy>=0 && gy<GH){
            const o = (gy*GW+gx)*2, wx = campo[o], wy = campo[o+1];
            const wm = Math.abs(wx)+Math.abs(wy);
            if(wm > 0.003){
              /* raffica: ogni particella devia di qualche grado e ha una sua massa */
              const forza = (.35 + 1.3*aR[i4+3]) * 55 * dt, dev = (aR[i4+2]-.5)*0.9;
              const c = Math.cos(dev), sn = Math.sin(dev);
              vx += (wx*c - wy*sn)*forza; vy += (wx*sn + wy*c)*forza;
              quiete[i] = 0;
            }
          }
        }
      }
      if(ox===0 && oy===0 && vx===0 && vy===0){ continue; }
      vx *= attrito; vy *= attrito;
      ox += vx*dt; oy += vy*dt;
      quiete[i] += dt;
      /* ritorno: comincia dopo poco meno di un secondo di quiete, poi accelera dolcemente */
      const attesa = 0.65 + aR[i4+1]*0.5;
      if(quiete[i] > attesa){
        const kr = 1-Math.exp(-dt*2.6*Math.min(1, (quiete[i]-attesa)/0.5));
        ox -= ox*kr; oy -= oy*kr; vx *= 1-kr; vy *= 1-kr;
      }
      const lim = 0.9; if(ox>lim) ox=lim; else if(ox<-lim) ox=-lim; if(oy>lim) oy=lim; else if(oy<-lim) oy=-lim;
      if(Math.abs(ox)+Math.abs(oy) < 2e-4 && Math.abs(vx)+Math.abs(vy) < 2e-4){ ox=oy=vx=vy=0; }
      else ancora = true;
      aOff[i3] = ox; aOff[i3+1] = oy; aOff[i3+2] = Math.min(1, Math.hypot(vx,vy)*2.2);
      vel[i2] = vx; vel[i2+1] = vy;
    }
    mosse = ancora;
    offAttr.needsUpdate = true;
  }

  /* ---------- scorrimento ---------- */
  const clamp01 = x=> x<0?0:x>1?1:x;
  const tra = (x,a,b)=> clamp01((x-a)/(b-a));
  const morb = x=> x*x*(3-2*x);
  /* la traccia (tre.css) è di tre schermate: due di scorrimento coprono tutto il racconto, da 0 a 3,5 */
  const PASSO = 1.75;
  function progresso(){
    /* niente getBoundingClientRect a ogni frame: forzerebbe il ricalcolo del layout */
    return Math.max(0, scrollY - tracciaTop)/H*PASSO;
  }

  /* ---------- stato animato ---------- */
  const st = { p:0, yaw:0, pitch:0, ox:0, oy:0, tiltX:0, tiltY:0, lines:0, stars:0, ms:0, hk:0 };
  let hover = -1;
  const proiez = new THREE.Vector3();

  function trovaStella(){
    if(px < 0 || st.stars < .5){ return -1; }
    let best = -1, bd = tocco ? 34 : 26;
    for(let i=0;i<posStella.length;i++){
      proiez.copy(posStella[i]).applyMatrix4(cosmo.matrixWorld).project(camera);
      const sx = (proiez.x+1)/2*W, sy = (1-proiez.y)/2*H;
      /* la stella già accesa tiene l'etichetta in un raggio più largo: niente sfarfallio sul bordo */
      const d = Math.hypot(sx-px, sy-py) - (i===hover ? 16 : 0);
      if(d < bd){ bd = d; best = i; }
    }
    return best;
  }
  function mostraTip(i){
    if(i<0){ tip.classList.remove("on"); return; }
    const s = STELLE[i];
    tip.querySelector("b").textContent = s[0];
    tip.querySelector("span").textContent = [s[1], s[5] ? "circa "+s[5]+" anni luce" : ""].filter(Boolean).join(" · ");
    proiez.copy(posStella[i]).applyMatrix4(cosmo.matrixWorld).project(camera);
    const sx = (proiez.x+1)/2*W, sy = (1-proiez.y)/2*H;
    tip.style.transform = `translate(${Math.round(sx)}px,${Math.round(sy)}px)`;
    tip.classList.add("on");
  }

  /* ---------- ciclo ---------- */
  let t0 = performance.now(), ultimo = t0, attivo = true, raf = 0, frame = 0, congelato = false;
  const stili = new WeakMap();
  const metti = (el, k, v)=>{ let c = stili.get(el); if(!c){ c = {}; stili.set(el, c); } if(c[k] !== v){ c[k] = v; el.style[k] = v; } };
  const tempi = []; let verificato = false;
  const avvioIn = t0;

  /* la scena vive solo nella pagina Stagione: altrove si ferma del tutto */
  const suStagione = ()=> R.getAttribute("data-scheda")==="stagione";
  function ciclo(now){
    if(!suStagione()){ ferma(); return; }
    raf = requestAnimationFrame(ciclo);
    const dt = Math.min(.05, (now-ultimo)/1000); ultimo = now;
    const s = progresso();
    frame++;

    /* nei contenuti la scena è solo fondale: mezzo frame rate basta e lascia respirare le card in vetro.
       Su telefono, una volta assestata, si ferma del tutto: il vetro delle card non deve
       ricalcolare la sfocatura di un fondale che cambia a ogni frame mentre si scorre. */
    if(s > 3.55){
      if(congelato && (piccolo || touch) && now-ultimoMov > 300) return;
      if(frame % 2) return;
    } else congelato = false;

    /* verifica delle prestazioni nei primi secondi: se arranca si abbassa la risoluzione */
    /* controllo continuo: se per un paio di secondi arranca, scende di un gradino (mai sotto 1, per non sgranare il logo) */
    if(now-avvioIn > 1200 && s < 3.55){
      tempi.push(dt);
      if(tempi.length >= 90){
        const media = tempi.reduce((a,b)=>a+b,0)/tempi.length; tempi.length = 0;
        const pr = renderer.getPixelRatio();
        if(media > 0.022 && pr > 1.01){
          const nuovo = Math.max(1, Math.round((pr-0.25)*100)/100);
          renderer.setPixelRatio(nuovo); U.uPR.value = nuovo; W = 0; misura();
        }
      }
    }

    /* obiettivi dal punto di scorrimento */
    const pTgt = tra(s, .18, 1.1) + tra(s, 2.85, 3.45);
    const yawTgt = -0.82*morb(tra(s, 1.6, 2.35));
    const pitchTgt = 0.26*morb(tra(s, 1.6, 2.35));
    const verticale = camera.aspect < 0.9;
    const kA = 1-clamp01(pTgt), kC = clamp01(pTgt-1);
    const oxTgt = verticale ? 0 : (visW*0.19*kA + visW*0.165*(1-kA)*(1-kC));
    const oyTgt = verticale ? (visH*0.155*kA + visH*0.10*(1-kA)*(1-kC)) : 0;
    const linesTgt = clamp01(tra(s,.85,1.15)) * (1-tra(s, 2.8, 3.1));
    const starsTgt = linesTgt;

    const k = 1-Math.exp(-dt*5.5), kl = 1-Math.exp(-dt*3);
    st.p += (pTgt-st.p)*k;
    st.yaw += (yawTgt-st.yaw)*kl; st.pitch += (pitchTgt-st.pitch)*kl;
    st.ox += (oxTgt-st.ox)*kl; st.oy += (oyTgt-st.oy)*kl;
    st.lines += (linesTgt-st.lines)*k; st.stars += (starsTgt-st.stars)*k;

    /* puntatore: scia morbida, si spegne dopo un po' di immobilità */
    if(now-ultimoMov > 2200) msTgt = 0;
    mCur.lerp(mTgt, 1-Math.exp(-dt*7));
    st.ms += (msTgt-st.ms)*(1-Math.exp(-dt*(msTgt>st.ms?6:1.6)));
    const mx = mCur.x > 5 ? 0 : mCur.x, my = mCur.y > 5 ? 0 : mCur.y;
    /* sulla costellazione il puntatore inclina meno la scena, così le stelle restano sotto il cursore */
    const kt = 1 - 0.7*st.stars;
    st.tiltX += (-my*0.16*kt - st.tiltX)*kl; st.tiltY += (mx*0.24*kt - st.tiltY)*kl;

    const tempo = (now-t0)/1000;
    U.uTime.value = tempo;
    U.uP.value = st.p;
    U.uIn.value = Math.min(1, (now-avvioIn)/2600);
    soffia(dt);
    /* dietro ai contenuti resta solo un cielo appena accennato: il testo non deve avere puntini dietro */
    U.uFade.value = (1 - 0.35*clamp01(st.p-1)) * (1 - 0.8*tra(s, 3.1, 3.5));

    cosmo.scale.setScalar(scala);
    cosmo.position.set(st.ox, st.oy, 0);
    const deriva = Math.sin(tempo*.18)*.05;
    cosmo.rotation.set(st.pitch + st.tiltX*(1-kC*.5), st.yaw + st.tiltY + deriva*(1-kC) + tempo*.02*kC, 0);

    fondo.rotation.y = s*0.06 + tempo*0.004;
    fondo.rotation.x = -s*0.025;
    camera.position.x = mx*0.25; camera.position.y = my*0.15;
    camera.lookAt(st.ox*0.15, st.oy*0.15, 0);

    /* linee che si disegnano in ordine */
    const draw = st.lines;
    LINEE.forEach(([a,b],i)=>{
      const u = clamp01(draw*LINEE.length*1.15 - i*1.0);
      const A = posStella[a], B = posStella[b];
      posLinee.set([A.x,A.y,A.z, A.x+(B.x-A.x)*u, A.y+(B.y-A.y)*u, A.z+(B.z-A.z)*u], i*6);
    });
    gL.attributes.position.needsUpdate = true;
    const profVis = morb(clamp01(-st.yaw/0.5));
    linee.material.opacity = linee.material.userData.op * st.lines;
    grid.material.opacity = grid.material.userData.op * st.lines;
    drops.material.opacity = drops.material.userData.op * st.lines * profVis;
    piedi.material.opacity = piedi.material.userData.op * st.lines * profVis;
    US.uO.value = st.stars;

    /* stella sotto il cursore */
    cosmo.updateMatrixWorld();
    camera.updateMatrixWorld();
    spazza(dt, st.p, U.uIn.value);
    const h = trovaStella();
    if(h !== hover){ hover = h; if(h>=0) US.uHover.value = h; }
    st.hk += ((hover>=0?1:0)-st.hk)*k; US.uHk.value = st.hk;
    mostraTip(hover);

    /* testi del racconto */
    const fuori = x=> 1-x;
    const oHero = fuori(tra(s, .1, .45));
    metti(heroCard, "opacity", oHero.toFixed(3));
    metti(heroCard, "transform", `translate3d(0,${(-60*(1-oHero)).toFixed(1)}px,0)`);
    metti(heroCard, "visibility", oHero < .01 ? "hidden" : "");
    const o1 = tra(s, 1.0, 1.2)*fuori(tra(s, 1.6, 1.8));
    const o2 = tra(s, 2.15, 2.35)*fuori(tra(s, 2.85, 3.05));
    [[cap1,o1,s<1.4],[cap2,o2,s<2.6]].forEach(([el,o,primo])=>{
      metti(el, "opacity", o.toFixed(3));
      metti(el, "transform", `translate3d(0,${((primo?1:-1)*(1-o)*36).toFixed(1)}px,0)`);
      metti(el, "visibility", o < .01 ? "hidden" : "visible");
    });
    metti(scorri, "opacity", (1-tra(s, .02, .14)).toFixed(3));

    renderer.render(scene, camera);
    if(s > 3.55 && !ventoVivo && !mosse && hover < 0 && Math.abs(st.p-pTgt) < .003 && st.lines < .003 && Math.abs(st.yaw-yawTgt) < .003) congelato = true;
    if(frame === 2) R.classList.add("tre-pronto");
  }

  function riprendi(){
    if(attivo || document.hidden || !suStagione()) return;
    attivo = true; ultimo = performance.now(); mPrec = null; congelato = false; misuraTraccia(); raf = requestAnimationFrame(ciclo);
  }
  new MutationObserver(riprendi).observe(R, {attributes:true, attributeFilter:["data-scheda"]});
  function ferma(){ attivo = false; cancelAnimationFrame(raf); }
  document.addEventListener("visibilitychange", ()=> document.hidden ? ferma() : riprendi());
  renderer.domElement.addEventListener("webglcontextlost", e=>{ e.preventDefault(); ferma(); });
  renderer.domElement.addEventListener("webglcontextrestored", ()=>{ riprendi(); });
  raf = requestAnimationFrame(ciclo);
  if(!suStagione()) R.classList.add("tre-pronto");
}
