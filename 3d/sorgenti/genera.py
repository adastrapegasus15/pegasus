#!/usr/bin/env python3
"""Genera 3d/index.html partendo dall'index.html principale.

Il sito 3D usa gli stessi dati e lo stesso codice del sito normale: quando
l'index principale viene aggiornato (nuove partite, nuova Gazzetta), basta
rilanciare questo script dalla radice del repository:

    python3 3d/sorgenti/genera.py

Aggiunge la scena 3D (tre.css, tre.js), i dati del logo in particelle
(logo-particelle.b64) e corregge i percorsi di immagini e foto, che dalla
cartella 3d/ stanno un livello più su.
"""
import pathlib, re, sys

QUI = pathlib.Path(__file__).resolve().parent
RADICE = QUI.parent.parent
src = (RADICE / "index.html").read_text(encoding="utf-8")
css = (QUI / "tre.css").read_text(encoding="utf-8")
js = (QUI / "tre.js").read_text(encoding="utf-8")
logo = (QUI / "logo-particelle.b64").read_text(encoding="utf-8").strip()

def sostituisci(testo, vecchio, nuovo, conta=1):
    n = testo.count(vecchio)
    if n != conta:
        sys.exit(f"Atteso {conta} volte, trovato {n}: {vecchio[:70]!r}")
    return testo.replace(vecchio, nuovo)

out = src

# 1 · percorsi: le immagini stanno nella radice del sito
for cartella in ("img/", "foto/", "Giocatori WEBP/", "Giocatori PNG/"):
    out = re.sub(r'(["\'`(])' + re.escape(cartella), lambda m: m.group(1) + "../" + cartella, out)

# 2 · head: titolo, rilevamento WebGL prima del primo disegno, stile 3D
out = sostituisci(out, "<title>Ad Astra Pegasus</title>", "<title>Ad Astra Pegasus · 3D</title>")
rileva = """<script>
/* versione 3D: si accende solo con WebGL e senza richiesta di movimento ridotto */
(function(){try{
  if(matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  var c=document.createElement("canvas"), g=c.getContext("webgl2")||c.getContext("webgl");
  if(!g) return;
  var x=g.getExtension("WEBGL_lose_context"); if(x) x.loseContext();
  document.documentElement.classList.add("tre");
}catch(e){}})();
</script>
<link rel="modulepreload" href="three.min.js">
"""
out = sostituisci(out, "<style>\n", rileva + "<style>\n")
out = sostituisci(out, "</style>\n</head>", css + "</style>\n</head>")

# 3 · tela WebGL sopra il fondale colorato, sotto i contenuti
out = sostituisci(out, '<div id="grain" aria-hidden="true"></div>',
    '<div id="grain" aria-hidden="true"></div>\n<canvas id="cielo" aria-hidden="true"></canvas>\n'
    '<div class="stella-tip" id="stellaTip" aria-hidden="true"><div><b></b><span></span></div></div>')

# 4 · la hero diventa il palco fisso di una traccia lunga, con i capitoli del racconto
out = sostituisci(out, '<section class="hero" aria-labelledby="hero-h">',
    '<div id="traccia">\n<section class="hero" aria-labelledby="hero-h">')
capitoli = """
  <div class="glass cap" id="cap1">
    <span class="eyebrow">Ad astra · verso le stelle</span>
    <h2 class="cap-t">Il nome viene dal cielo.</h2>
    <p>Pegaso è una delle costellazioni più grandi del cielo boreale. Quattro stelle formano il Grande Quadrato,
       facile da trovare a occhio nudo nelle sere d'autunno: Markab, Scheat, Algenib e Alpheratz, che Pegaso divide con Andromeda.</p>
    <span class="nota cap-tocca">Passa il cursore su una stella per leggerne il nome</span>
  </div>
  <div class="glass cap" id="cap2">
    <span class="eyebrow">Profondità</span>
    <h2 class="cap-t">Vicine solo in apparenza.</h2>
    <p>Vista di lato, la figura del cavallo si scompone. Biham dista circa 92 anni luce da noi, Enif quasi 700:
       ogni asta misura quanto una stella è lontana dalla carta del cielo.</p>
    <span class="nota">Distanze reali, profondità in scala compressa</span>
  </div>
  <div class="scorri" aria-hidden="true"><span>Scorri</span><i></i></div>
</section>
</div>
"""
i = out.index('<section class="hero" aria-labelledby="hero-h">')
j = out.index("</section>", i)
out = out[:j] + capitoli.lstrip("\n").replace("</section>\n</div>\n", "") + "</section>\n</div>" + out[j+len("</section>"):]

# 5 · le schede si aprono all'inizio dei contenuti, non in cima al racconto
inizio = """function inizioContenuti(){
  const t = document.getElementById("traccia");
  const r = document.documentElement;
  if(!r.classList.contains("tre") || r.getAttribute("data-scheda")!=="stagione" || !t) return 0;
  return Math.max(0, Math.round(t.getBoundingClientRect().bottom + scrollY - 70));
}
function apriScheda(id, animato){"""
out = sostituisci(out, "function apriScheda(id, animato){", inizio)
out = sostituisci(out, "if(id===schedaAperta){ if(animato) window.scrollTo({top:0,behavior:liscio()}); return; }",
                       "if(id===schedaAperta){ if(animato) window.scrollTo({top:inizioContenuti(),behavior:liscio()}); return; }")
out = sostituisci(out, "  segnalaScorrimento();\n  if(animato) window.scrollTo({top:0,behavior:liscio()});",
                       "  segnalaScorrimento();\n  if(animato) window.scrollTo({top:inizioContenuti(),behavior:liscio()});")
# chi arriva con l'indirizzo di una scheda (#rosa, #partite...) salta il racconto
out = sostituisci(out, "apriScheda(location.hash.slice(1), false);\nfinestraDaIndirizzo();",
    "apriScheda(location.hash.slice(1), false);\nfinestraDaIndirizzo();\n"
    "if(location.hash.length > 1){ if(\"scrollRestoration\" in history) history.scrollRestoration = \"manual\"; window.scrollTo(0, inizioContenuti()); }")

# 6 · sui touch il suggerimento dice "tocca"
out = sostituisci(out, '<span class="nota cap-tocca">Passa il cursore su una stella per leggerne il nome</span>',
    '<span class="nota cap-tocca">Passa il cursore su una stella per leggerne il nome</span>\n'
    '    <script>if(matchMedia("(hover:none)").matches){document.currentScript.previousElementSibling.textContent="Tocca una stella per leggerne il nome";}</script>')

# 7 · dati del logo e scena, in fondo alla pagina
out = sostituisci(out, "</body>\n</html>",
    '<script type="text/plain" id="logoDati">' + logo + "</script>\n"
    '<script type="module">\n' + js + "</script>\n</body>\n</html>")

(RADICE / "3d" / "index.html").write_text(out, encoding="utf-8")
print("3d/index.html:", len(out.encode("utf-8")) // 1024, "KB")
