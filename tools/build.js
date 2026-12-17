// Builds a slim, self-contained deck from the exported HTML.
// usage: node build.js <input.html> <output.html>
const fs = require('fs');
const [, , inPath, outPath] = process.argv;
const L = fs.readFileSync(inPath, 'utf8').split('\n');

const idx = (re) => L.findIndex((l) => re.test(l));
const fontStart = idx(/^@font-face/);
const licEnd = L.findIndex((l, i) => i > fontStart && /^-->/.test(l));
const fontCss = L.slice(fontStart, L.findIndex((l, i) => i > fontStart && /^<\/style>/.test(l))).join('\n').trim();
const licStart = L.findIndex((l, i) => i > fontStart && /^<!--/.test(l));
const license = L.slice(licStart, licEnd + 1).join('\n');

const motion = JSON.parse(L[idx(/id="deck-motion"/)].replace(/^<script[^>]*>/, '').replace(/<\/script>$/, ''));
const sections = L.filter((l) => l.startsWith('<section class="deck-slide"'));
if (sections.length !== motion.slides.length) throw new Error('slide count mismatch');

const escAttr = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;');

const slides = sections.map((sec, i) => {
  let inner = sec.match(/<div style="([^"]*)" class="slide"[^>]*>([\s\S]*)<\/div><\/div><\/div><\/section>$/);
  if (!inner) throw new Error('slide ' + (i + 1) + ' unparsed');
  let style = inner[1], body = inner[2];
  const label = (sec.match(/data-label="([^"]*)"/) || [])[1] || '';
  for (const emb of motion.slides[i].embeds) {
    // keep only the drawing (style + svg + script), drop the host bridge runtime
    const parts = emb.srcdoc.split(/(<script[^>]*>[\s\S]*?<\/script>)/);
    const drawing = parts.slice(2, -1).join('').trim();
    if (!/<svg/.test(drawing)) throw new Error('embed ' + emb.id + ' has no svg');
    const doc = '<!doctype html><html><head><meta charset="utf-8"></head><body>' + drawing + '</body></html>';
    const re = new RegExp('(<div data-frame-id="' + emb.id + '" style="[^"]*">)([\\s\\S]*?)(</div>)(?=<div data-frame-id=|$)');
    const m = body.match(re);
    if (!m) throw new Error('frame ' + emb.id + ' not found');
    // m[2] is either <img ...> (snapshot) or <div ...>placeholder</div>; replace frame content wholesale
    body = body.replace(re, (_, open) => open + '<iframe class="anim" title="איור מונפש" tabindex="-1" data-doc="' + escAttr(doc) + '"></iframe></div>');
  }
  body = body
    .replace(/ data-(?:frame-id|node-path|text-path|img-path)="[^"]*"/g, '')
    .replace(/ draggable="false"/g, '');
  return '<section class="s" aria-roledescription="slide" aria-label="' + label.replace(/‏/g, '') + '"><div class="c" style="' + style + '">' + body + '</div></section>';
});

const html = `<!doctype html>
<html lang="he" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>קופסת מתנה בצורת סוכרייה</title>
<style>
${fontCss}
*{box-sizing:border-box;margin:0;padding:0}
html,body{height:100%;background:#111;overflow:hidden}
body{font-family:Rubik,Arial,sans-serif;-webkit-font-smoothing:antialiased}
#deck{position:fixed;inset:0}
.s{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;opacity:0;visibility:hidden;transition:opacity .3s,visibility 0s .3s}
.s.on{opacity:1;visibility:visible;transition:opacity .3s}
.f{direction:ltr;width:calc(1920px*var(--k));height:calc(1080px*var(--k));flex:none;overflow:hidden}
.c{transform:scale(var(--k));transform-origin:0 0;direction:ltr;font:16px/24px ui-sans-serif,system-ui,sans-serif;color:#0b0b0b}
.c img{display:block;vertical-align:middle;max-width:100%;height:auto}
.anim{display:block;width:100%;height:100%;border:0;pointer-events:none;background:transparent}
.nav{position:fixed;bottom:14px;left:14px;display:flex;align-items:center;gap:6px;z-index:5;direction:ltr;font:13px/1 system-ui,sans-serif;color:#fff}
.nav button{width:36px;height:36px;border:0;border-radius:50%;background:rgba(0,0,0,.55);color:#fff;font-size:18px;cursor:pointer}
.nav button:disabled{opacity:.3;cursor:default}
.nav span{background:rgba(0,0,0,.55);padding:6px 10px;border-radius:999px;font-variant-numeric:tabular-nums}
</style>
${license}
</head>
<body>
<main id="deck">
${slides.map((s) => s.replace('<div class="c"', '<div class="f"><div class="c"').replace(/<\/section>$/, '</div></section>')).join('\n')}
</main>
<nav class="nav" aria-label="ניווט">
<button id="prev" aria-label="השקף הקודם">&#8249;</button><span id="pg"></span><button id="next" aria-label="השקף הבא">&#8250;</button>
</nav>
<script>
(function(){
  var S=[].slice.call(document.querySelectorAll('.s')),n=S.length,cur=-1,root=document.documentElement;
  function fit(){var k=Math.min(innerWidth/1920,innerHeight/1080);root.style.setProperty('--k',k>0?k:1)}
  function go(i){
    i=Math.max(0,Math.min(n-1,i));if(i===cur)return;
    if(cur>=0){S[cur].classList.remove('on');S[cur].querySelectorAll('iframe.anim').forEach(function(f){f.removeAttribute('srcdoc')})}
    cur=i;S[i].classList.add('on');
    S[i].querySelectorAll('iframe.anim').forEach(function(f){f.srcdoc=f.dataset.doc});
    document.getElementById('pg').textContent=(i+1)+' / '+n;
    document.getElementById('prev').disabled=i===0;document.getElementById('next').disabled=i===n-1;
    if(location.hash!=='#'+(i+1))history.replaceState(null,'','#'+(i+1));
  }
  function fromHash(){var m=/^#(\\d+)$/.exec(location.hash);return m?Number(m[1])-1:0}
  addEventListener('resize',fit);fit();
  addEventListener('hashchange',function(){go(fromHash())});
  addEventListener('keydown',function(e){
    if(e.metaKey||e.ctrlKey||e.altKey)return;var k=e.key;
    if(k==='ArrowRight'||k==='ArrowDown'||k==='PageDown'||(k===' '&&!e.shiftKey)){e.preventDefault();go(cur+1)}
    else if(k==='ArrowLeft'||k==='ArrowUp'||k==='PageUp'||(k===' '&&e.shiftKey)){e.preventDefault();go(cur-1)}
    else if(k==='Home'){e.preventDefault();go(0)}
    else if(k==='End'){e.preventDefault();go(n-1)}
    else if(k==='f'||k==='F'){if(document.fullscreenElement)document.exitFullscreen();else if(root.requestFullscreen)root.requestFullscreen()}
  });
  document.getElementById('prev').onclick=function(){go(cur-1)};
  document.getElementById('next').onclick=function(){go(cur+1)};
  var x0=null,y0=0;
  addEventListener('touchstart',function(e){x0=e.touches[0].clientX;y0=e.touches[0].clientY},{passive:true});
  addEventListener('touchend',function(e){if(x0===null)return;var dx=e.changedTouches[0].clientX-x0,dy=e.changedTouches[0].clientY-y0;x0=null;
    if(Math.abs(dx)>40&&Math.abs(dx)>Math.abs(dy)*1.2)go(cur+(dx<0?1:-1))},{passive:true});
  go(fromHash());
})();
</script>
</body>
</html>
`;
fs.writeFileSync(outPath, html);
console.log('slides', slides.length, 'bytes', Buffer.byteLength(html));
