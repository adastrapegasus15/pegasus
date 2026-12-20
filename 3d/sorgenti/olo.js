
/* ============================================================
   OLOGRAMMI — la foto del giocatore proiettata da una base luminosa
   Un piccolo canvas WebGL per ologramma, tutto disegnato in un solo shader:
   base con anelli, fascio di luce, particelle che salgono, figura con
   linee di scansione, bordo luminoso e comparsa a scansione dal basso.
   ============================================================ */
(function(){
  if(!R.classList.contains("tre")) return;

  /* foto scontornate, incluse nella pagina (funzionano anche aprendo il file dal disco) */
  let RITAGLI = {};
  try{ RITAGLI = JSON.parse(document.getElementById("ologrammiDati").textContent); }catch(e){}
  const norm = s => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
  const RIT_N = {}; Object.keys(RITAGLI).forEach(k=> RIT_N[norm(k)] = RITAGLI[k]);
  const ritaglioDi = src => { if(!src) return null; const b = decodeURIComponent(String(src).split("/").pop()); return RIT_N[norm(b)] || null; };

  const VS = "attribute vec2 p; void main(){ gl_Position = vec4(p,0.,1.); }";
  const FS = `
    precision highp float;
    uniform vec2 uRes; uniform float uDpr, uT, uTilt, uReveal, uSlide, uAsp, uMask, uGlitch;
    uniform vec3 uTint;
    uniform sampler2D uTex;
    float h1(float n){ return fract(sin(n*127.1)*43758.5453); }
    float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
    float anello(float r, float R0, float w){ float d=(r-R0)/w; return exp(-d*d); }
    vec4 foto(vec2 uv){
      vec4 c = texture2D(uTex, vec2(uv.x, 1.-uv.y));
      /* senza ritaglio: ovale morbido attorno alla figura */
      float ov = 1. - smoothstep(.36, .5, length((uv-vec2(.5,.55))*vec2(1.,.78)));
      c.a = mix(ov, c.a, uMask);
      return c;
    }
    void main(){
      vec2 st = (gl_FragCoord.xy - .5*uRes)/uRes.y;
      /* palco stretto (telefono): la scena si rimpicciolisce per restare tutta dentro */
      st /= min(1., uRes.x/uRes.y/.9);
      vec3 col = vec3(0.);
      float t = uT;

      /* ---- base del proiettore: ellisse in prospettiva ---- */
      vec2 q = vec2(st.x/.31, (st.y+.36)/.074);
      float r = length(q), ang = atan(q.y, q.x);
      float giro = ang/6.28318;
      float base = 0.;
      base += anello(r, 1.0, .018)*.75;
      base += anello(r, .86, .02) * step(.42, fract(giro*48. + t*.035)) * .55;
      base += anello(r, .72, .035) * smoothstep(.55, .62, sin(ang*3. - t*.7)) * .8;
      base += anello(r, .58, .016) * .45;
      base += anello(r, .93, .03) * step(.82, fract(giro*36.)) * .5;
      base += anello(r, .42, .025) * smoothstep(.2, .3, sin(ang*2. + t*1.1)) * .5;
      float nucleo = exp(-r*r*7.) * (.85 + .15*sin(t*2.3));
      col += uTint*base + mix(uTint, vec3(1.), .55)*nucleo*.9;

      /* ---- fascio di luce verso l'alto ---- */
      float hb = (st.y+.36)/.82;
      if(hb > 0. && hb < 1.){
        float w = mix(.12, .30, hb);
        float bx = abs(st.x - uSlide*.4)/w;
        float fascio = (1.-smoothstep(.0, 1., bx)) * pow(1.-hb, 1.5) * .26;
        fascio *= .82 + .18*sin(st.x*140. + t*.6);
        col += uTint*fascio;
      }

      /* ---- particelle che salgono nel fascio ---- */
      float part = 0.;
      for(int i=0;i<26;i++){
        float fi = float(i);
        float hy = fract(h1(fi+3.1) + t*(.05 + .07*h1(fi+7.7)));
        float wy = mix(.12, .28, hy);
        vec2 pp = vec2((h1(fi)-.5)*2.*wy*.85 + sin(t*.7+fi)*.01, -.36 + hy*.8);
        float d = length(st-pp)*uRes.y/uDpr;
        part += exp(-d*d/3.2) * sin(hy*3.1416) * (.5+.5*h1(fi+1.3));
      }
      col += mix(uTint, vec3(1.), .5)*part*.9;

      /* ---- figura: piano verticale che ruota sull'asse, con prospettiva ---- */
      float ph = .78, pw = ph*uAsp;
      vec2 s = vec2(st.x - uSlide, st.y - .055 - sin(t*1.2)*.006);
      float th = uTilt, D = 2.4;
      float k = D*cos(th)/(s.x*sin(th) + D*cos(th));
      vec3 P = vec3(k*s.x, k*s.y, -D + k*D);
      float u = P.x*cos(th) - P.z*sin(th);
      vec2 uv = vec2(u/pw + .5, P.y/ph + .5);

      /* disturbo: ogni tanto una fascia di righe slitta di lato */
      float riga = floor(uv.y*30.);
      float slitta = uGlitch * step(.7, h2(vec2(riga, floor(t*24.)))) * (h2(vec2(riga, 9.)+t)-.5)*.06;
      uv.x += slitta;

      /* alone morbido attorno alla sagoma, anche appena fuori dalla foto */
      float alone = 0.;
      for(int j=0;j<8;j++){
        float aj = float(j)*.7854;
        vec2 dj = vec2(cos(aj)*12./320., sin(aj)*12./480.);
        vec2 uj = uv + dj;
        if(uj.x > 0. && uj.x < 1. && uj.y > 0. && uj.y < 1.) alone += foto(uj).a;
      }
      alone *= .125;
      if(uv.x > -.05 && uv.x < 1.05 && uv.y > 0. && uv.y < 1.){
        vec4 c = (uv.x > 0. && uv.x < 1.) ? foto(uv) : vec4(0.);
        float aberr = .004 + uGlitch*.01;
        float cr = foto(uv+vec2(aberr,0.)).r, cb = foto(uv-vec2(aberr,0.)).b;
        vec3 rgb = vec3(cr, c.g, cb);
        /* bordo: differenza fra l'alfa e la sua media vicina */
        vec2 o = vec2(1.6/320., 1.6/480.);
        float am = (foto(uv+vec2(o.x,0.)).a + foto(uv-vec2(o.x,0.)).a + foto(uv+vec2(0.,o.y)).a + foto(uv-vec2(0.,o.y)).a)*.25;
        float bordo = clamp(abs(c.a-am)*5., 0., 1.);
        float lum = pow(dot(rgb, vec3(.3,.59,.11)), .85);

        vec3 holo = uTint*(.10 + 1.45*lum) + vec3(1.)*pow(lum, 2.2)*.6;
        /* le zone scure diventano quasi trasparenti: la luce c'è solo dove la foto è chiara */
        float a = c.a*(.10 + .9*lum);
        /* i lati della foto (spalle tagliate dall'inquadratura) sfumano invece di finire netti */
        float lati = smoothstep(0., .1, uv.x)*smoothstep(1., .9, uv.x);
        a *= lati;

        float righe = .62 + .38*pow(.5+.5*sin(gl_FragCoord.y/uDpr*2.1 - t*5.), 1.5);
        float onda = exp(-pow((uv.y - fract(t*.2))*12., 2.))*.45;
        float trem = .94 + .06*sin(t*41.)*sin(t*13.7);
        float piedi = smoothstep(.0, .3, uv.y);

        /* comparsa: la figura si accende a scansione dal basso, a quadretti */
        float n = h2(floor(uv*vec2(46.,70.)));
        float soglia = uv.y*.78 + n*.22;
        float vis = step(soglia, uReveal);
        float fronte = exp(-pow((soglia-uReveal)*34., 2.)) * c.a * step(.001, uReveal) * step(uReveal, .999);

        vec3 f = (holo*a*righe*trem + uTint*onda*c.a*lati*.5 + mix(uTint, vec3(1.), .6)*bordo*c.a*lati*.9
                 + uTint*alone*(1.-c.a)*lati*.32*trem) * piedi * vis;
        f += mix(uTint, vec3(1.), .7)*fronte*1.4;
        col += f;
      }

      float al = clamp(max(col.r, max(col.g, col.b)), 0., 1.);
      gl_FragColor = vec4(min(col, vec3(1.)), al);
    }`;

  function compila(gl){
    const sh = (tipo, src)=>{ const s = gl.createShader(tipo); gl.shaderSource(s, src); gl.compileShader(s);
      if(!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    const pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(pr);
    if(!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
    return pr;
  }

  /* immagine col solo numero di maglia, per chi non ha ancora una foto */
  function immagineNumero(num){
    const c = document.createElement("canvas"); c.width = 320; c.height = 480;
    const x = c.getContext("2d");
    x.fillStyle = "#fff"; x.textAlign = "center"; x.textBaseline = "middle";
    x.font = '700 230px "Archivo","Bahnschrift",system-ui,sans-serif';
    x.fillText(String(num||"?"), 160, 250);
    return c;
  }

  const istanze = new Set();
  const ease = x=> x<.5 ? 4*x*x*x : 1-Math.pow(-2*x+2,3)/2;

  class Ologramma{
    constructor(box, tinta){
      this.box = box;
      this.tinta = tinta;
      this.canvas = document.createElement("canvas");
      this.canvas.className = "olo-tela";
      this.canvas.setAttribute("aria-hidden","true");
      box.appendChild(this.canvas);
      const gl = this.gl = this.canvas.getContext("webgl", {premultipliedAlpha:true, alpha:true, antialias:false});
      if(!gl) throw new Error("niente WebGL");
      this.pr = compila(gl);
      gl.useProgram(this.pr);
      const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 3,-1, -1,3]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(this.pr, "p");
      gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      this.u = {};
      ["uRes","uDpr","uT","uTilt","uReveal","uSlide","uAsp","uMask","uGlitch","uTint","uTex"].forEach(n=> this.u[n] = gl.getUniformLocation(this.pr, n));
      this.tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, this.tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0,0,0,0]));
      this.asp = 2/3; this.mask = 1;
      this.reveal = 0; this.slide = 0; this.tilt = 0; this.tiltTgt = 0; this.mouse = false;
      this.anim = null; this.coda = null; this.chiave = null;
      this.t0 = performance.now() - Math.random()*5000;
      this.glitch = 0; this.prossimoGlitch = 2 + Math.random()*5;
      this.visibile = true;
      this.io = new IntersectionObserver(([e])=>{ this.visibile = e.isIntersecting; }, {rootMargin:"60px"});
      this.io.observe(box);
      box.addEventListener("pointermove", e=>{
        if(e.pointerType !== "mouse") return;
        const r = box.getBoundingClientRect();
        this.tiltTgt = ((e.clientX - r.left)/r.width - .5)*.9;
        this.mouse = true;
      }, {passive:true});
      box.addEventListener("pointerleave", ()=>{ this.mouse = false; }, {passive:true});
      this.misura();
      istanze.add(this);
      avviaCiclo();
    }
    misura(){
      const dpr = Math.min(devicePixelRatio||1, matchMedia("(pointer:coarse)").matches ? 1.5 : 2);
      const w = Math.max(1, Math.round(this.box.clientWidth*dpr)), h = Math.max(1, Math.round(this.box.clientHeight*dpr));
      if(this.canvas.width !== w || this.canvas.height !== h){ this.canvas.width = w; this.canvas.height = h; }
      this.dpr = dpr;
    }
    carica(img, mask){
      const gl = this.gl;
      gl.bindTexture(gl.TEXTURE_2D, this.tex);
      try{ gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); this.mask = mask; }
      catch(e){ /* immagine non utilizzabile (per esempio aperta dal disco): resta il numero */
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, immagineNumero(this.numero)); this.mask = 1; }
      this.asp = (img.naturalWidth||img.width)/(img.naturalHeight||img.height) || 2/3;
    }
    /* sorgente: ritaglio incluso, altrimenti foto originale con ovale, altrimenti numero */
    prepara(p, foto){
      this.numero = p.numero;
      return new Promise(ok=>{
        const rit = ritaglioDi(foto);
        const src = rit || foto;
        if(!src){ ok([immagineNumero(p.numero), 1]); return; }
        const im = new Image();
        im.decoding = "async";
        im.onload = ()=> ok([im, rit ? 1 : 0]);
        im.onerror = ()=> ok([immagineNumero(p.numero), 1]);
        im.src = src;
      });
    }
    /* mostra un giocatore; dir = -1/1 fa scorrere come una rotella, 0 compare sul posto */
    mostra(p, foto, dir){
      const chiave = p.nome;
      if(chiave === this.chiave) return;
      this.chiave = chiave;
      const pronto = this.prepara(p, foto);
      const entra = ()=> pronto.then(([img, mask])=>{
        if(this.chiave !== chiave) return;
        this.carica(img, mask);
        this.anima({da:{reveal:0, slide:dir*.32}, a:{reveal:1, slide:0}, durata: dir ? 760 : 1250});
      });
      if(this.reveal > .02 && dir){
        this.anima({da:{reveal:this.reveal, slide:this.slide}, a:{reveal:0, slide:-dir*.32}, durata:330, poi:entra});
      }else if(this.reveal > .02){
        this.anima({da:{reveal:this.reveal, slide:this.slide}, a:{reveal:0, slide:0}, durata:260, poi:entra});
      }else entra();
    }
    anima(o){ o.t0 = performance.now(); this.anim = o; }
    disegna(now){
      if(this.anim){
        const a = this.anim, k = Math.min(1, (now-a.t0)/a.durata), e = ease(k);
        this.reveal = a.da.reveal + (a.a.reveal-a.da.reveal)*e;
        this.slide = a.da.slide + (a.a.slide-a.da.slide)*e;
        if(k >= 1){ this.anim = null; if(a.poi) a.poi(); }
      }
      if(!this.visibile || !this.box.isConnected) return;
      this.misura();
      const t = (now - this.t0)/1000;
      /* senza mouse l'ologramma ruota piano da solo */
      const tgt = this.mouse ? this.tiltTgt : Math.sin(t*.45)*.22;
      this.tilt += (tgt - this.tilt)*.06;
      if(t > this.prossimoGlitch){ this.glitch = 1; this.prossimoGlitch = t + 4 + Math.random()*6; }
      this.glitch *= .86;
      const gl = this.gl, u = this.u;
      gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      gl.clearColor(0,0,0,0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(this.pr);
      gl.uniform2f(u.uRes, this.canvas.width, this.canvas.height);
      gl.uniform1f(u.uDpr, this.dpr); gl.uniform1f(u.uT, t);
      gl.uniform1f(u.uTilt, this.tilt); gl.uniform1f(u.uReveal, this.reveal);
      gl.uniform1f(u.uSlide, this.slide); gl.uniform1f(u.uAsp, this.asp);
      gl.uniform1f(u.uMask, this.mask); gl.uniform1f(u.uGlitch, this.glitch > .05 ? this.glitch : 0);
      gl.uniform3fv(u.uTint, this.tinta);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex); gl.uniform1i(u.uTex, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    distruggi(){ istanze.delete(this); this.io.disconnect(); const x = this.gl.getExtension("WEBGL_lose_context"); if(x) x.loseContext(); this.canvas.remove(); }
  }

  let rafO = 0;
  function avviaCiclo(){ if(!rafO) rafO = requestAnimationFrame(cicloO); }
  function cicloO(now){
    rafO = 0;
    if(document.hidden || !istanze.size) return;
    istanze.forEach(o=>{ if(!o.box.isConnected && !o.persistente){ o.distruggi(); return; } o.disegna(now); });
    rafO = requestAnimationFrame(cicloO);
  }
  document.addEventListener("visibilitychange", ()=>{ if(!document.hidden) avviaCiclo(); });

  /* colori: azzurro per la scheda, rosso e blu del club per i due lati del confronto */
  const AZZURRO = [.42,.70,1.0], ROSSO = [1.0,.42,.44], BLU = [.45,.66,1.0];

  /* ---------- scheda giocatore (Rosa) ---------- */
  let oloScheda = null;
  function scheda(p, foto){
    const shot = document.querySelector("#modal .ply-shot, dialog.modal .ply-shot");
    if(!shot) return;
    const hero = shot.closest(".ply-hero");
    const box = document.createElement("div");
    box.className = "olo olo-scheda";
    box.innerHTML = '<span class="olo-num" aria-hidden="true">#'+p.numero+'</span>';
    const img = shot.querySelector("img");
    if(img){ img.classList.add("sr-only"); box.appendChild(img); }   /* resta il testo alternativo per gli screen reader */
    shot.replaceWith(box);
    if(hero) hero.classList.add("con-olo");
    try{
      if(oloScheda) oloScheda.distruggi();
      oloScheda = new Ologramma(box, AZZURRO);
      oloScheda.mostra(p, foto, 0);
    }catch(e){ console.warn(e); }
  }

  /* ---------- confronto ---------- */
  let oA = null, oB = null, ultimoA = null, ultimoB = null;
  function confronto(A, B){
    const P = window.__pegaso; if(!P) return;
    const stage = document.getElementById("cfOlo"); if(!stage) return;
    stage.hidden = false;
    try{
      if(!oA){ oA = new Ologramma(document.getElementById("oloA"), ROSSO); oA.persistente = true; }
      if(!oB){ oB = new Ologramma(document.getElementById("oloB"), BLU); oB.persistente = true; }
    }catch(e){ console.warn(e); stage.hidden = true; return; }
    const lista = P.giocatori;
    const verso = (prima, dopo)=>{
      if(!prima) return 0;
      const i = lista.indexOf(prima), j = lista.indexOf(dopo), n = lista.length;
      const avanti = (j - i + n) % n;
      return avanti <= n/2 ? 1 : -1;
    };
    if(A !== ultimoA){ oA.mostra(A, P.fotoDi(A), verso(ultimoA, A)); etichetta("A", A); ultimoA = A; }
    if(B !== ultimoB){ oB.mostra(B, P.fotoDi(B), verso(ultimoB, B)); etichetta("B", B); ultimoB = B; }
  }
  function etichetta(lato, p){
    const el = document.getElementById("oloNome"+lato); if(!el) return;
    el.classList.remove("in"); void el.offsetWidth;
    el.innerHTML = '<b></b><span></span>';
    el.querySelector("b").textContent = p.nome;
    el.querySelector("span").textContent = p.ruoloLabel+" · n. "+p.numero;
    el.classList.add("in");
  }
  /* frecce a rotella: scorrono la lista saltando il giocatore dell'altro lato */
  document.addEventListener("click", e=>{
    const b = e.target.closest(".olo-freccia"); if(!b) return;
    const P = window.__pegaso; if(!P) return;
    const lista = P.giocatori, lato = b.dataset.lato, dir = +b.dataset.dir;
    const qui = lato==="a" ? P.A() : P.B(), altro = lato==="a" ? P.B() : P.A();
    let i = lista.indexOf(qui);
    do{ i = (i + dir + lista.length) % lista.length; } while(lista[i] === altro);
    if(lato==="a") P.cfImposta(lista[i], null); else P.cfImposta(null, lista[i]);
  });

  window.__olo = { scheda, confronto };
  R.classList.add("olo-ok");
  /* se una scheda o il confronto erano già aperti prima che arrivasse questo codice */
  if(window.__pegaso){
    const P = window.__pegaso;
    if(P.A() && P.B()) confronto(P.A(), P.B());
    const m = document.querySelector("dialog.modal[open] .ply-shot");
    if(m && P.aperto()) scheda(P.aperto(), P.fotoDi(P.aperto()));
  }
})();
