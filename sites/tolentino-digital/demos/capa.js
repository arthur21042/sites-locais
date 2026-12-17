/* Capa e rolagem das demonstrações: o mesmo movimento do site da Tolentino Digital, em JS puro.
 * Título que sobe palavra por palavra (SplitText do GSAP / BlurText do React Bits), brilho que segue o mouse,
 * profundidade na arte da capa, rolagem suave (Lenis), barra de progresso e botões com ímã (Magnet).
 * Dentro do carrossel do site principal ("embutido"), a barra da demonstração some e os links abrem fora do quadro.
 * Quem pediu menos movimento vê a página parada; sem script, tudo aparece normalmente. */
(function () {
  var raiz = document.documentElement;
  var embutido = false;
  try { embutido = window.self !== window.top; } catch (e) { embutido = true; }
  if (embutido) raiz.classList.add('embutido');
  var calmo = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!calmo) raiz.classList.add('capa-pre');
  // segurança: se algo falhar, a capa aparece mesmo assim
  var seguro = setTimeout(function () { raiz.classList.add('capa-ok'); }, 2500);
  function limita(v, a, b) { return Math.min(b, Math.max(a, v)); }
  function expo(t) { return Math.min(1, 1.001 - Math.pow(2, -10 * t)); }

  document.addEventListener('DOMContentLoaded', function () {
    if (embutido) {
      [].forEach.call(document.querySelectorAll('a[href]'), function (a) {
        var h = a.getAttribute('href');
        if (/^(https?:|mailto:|tel:)/.test(h)) { a.target = '_blank'; a.rel = 'noopener'; }
        else if (h.indexOf('index.html') > -1) a.target = '_top';
      });
    }
    var hero = document.querySelector('.hero');
    if (calmo || !hero) { clearTimeout(seguro); raiz.classList.add('capa-ok'); return; }

    /* ---------- título palavra por palavra ---------- */
    var h1 = hero.querySelector('h1'), n = 0;
    function parte(el) {
      [].slice.call(el.childNodes).forEach(function (no) {
        if (no.nodeType === 3) {
          var frag = document.createDocumentFragment();
          no.textContent.split(/(\s+)/).forEach(function (p) {
            if (!p) return;
            if (/^\s+$/.test(p)) { frag.appendChild(document.createTextNode(p)); return; }
            var w = document.createElement('span'), i = document.createElement('span');
            w.className = 'cw'; i.className = 'cw-i'; i.textContent = p;
            i.style.setProperty('--d', (120 + n++ * 75) + 'ms');
            w.appendChild(i); frag.appendChild(w);
          });
          no.parentNode.replaceChild(frag, no);
        } else if (no.nodeType === 1) parte(no);
      });
    }
    if (h1) { h1.setAttribute('aria-label', h1.textContent.replace(/\s+/g, ' ').trim()); parte(h1); }

    /* ---------- o resto da capa entra em sequência depois do título ---------- */
    var base = 220 + n * 75;
    var arte = [].filter.call(hero.querySelectorAll('[aria-hidden="true"]'), function (el) {
      return !el.parentElement.closest('[aria-hidden="true"]');
    });
    arte.forEach(function (el) { el.classList.add('ca'); el.style.setProperty('--d', '150ms'); });
    var k = 0;
    [].forEach.call(hero.querySelectorAll('.eyebrow, p, .chip, .btn, .hero-card > ul, .hero-card > div'), function (el) {
      if (el.closest('.ca') || el.closest('h1') || el.classList.contains('cs')) return;
      if (el.parentElement.closest('.cs')) return;
      el.classList.add('cs');
      el.style.setProperty('--d', (el.classList.contains('eyebrow') ? 60 : base + k++ * 90) + 'ms');
    });

    /* ---------- seta de "role para baixo" e barra de progresso ---------- */
    var desce = document.createElement('div');
    desce.className = 'capa-desce'; desce.setAttribute('aria-hidden', 'true');
    desce.appendChild(document.createElement('i'));
    hero.appendChild(desce);
    var barra = document.createElement('div');
    barra.className = 'capa-barra'; barra.setAttribute('aria-hidden', 'true');
    document.body.appendChild(barra);

    function entra() {
      raiz.classList.remove('capa-ok');
      void hero.offsetWidth;
      requestAnimationFrame(function () { requestAnimationFrame(function () { raiz.classList.add('capa-ok'); }); });
    }
    clearTimeout(seguro);
    entra();
    // o carrossel do site principal pede para repetir a entrada quando esta amostra vai para a frente
    addEventListener('message', function (e) {
      if (e.origin === location.origin && e.data === 'tolentino:capa' && scrollY < 40) entra();
    });

    /* ---------- rolagem: capa sobe e some aos poucos, barra enche ---------- */
    var pedido = false;
    function aoRolar() {
      if (pedido) return;
      pedido = true;
      requestAnimationFrame(function () {
        pedido = false;
        var max = Math.max(1, raiz.scrollHeight - innerHeight);
        hero.style.setProperty('--h', limita(scrollY / Math.max(1, hero.offsetHeight), 0, 1).toFixed(3));
        barra.style.setProperty('--b', (scrollY / max).toFixed(4));
      });
    }
    addEventListener('scroll', aoRolar, { passive: true });
    addEventListener('resize', aoRolar);
    aoRolar();

    var fino = matchMedia('(pointer: fine)').matches;

    /* ---------- brilho que segue o mouse e profundidade da arte ---------- */
    if (fino) {
      var px = 0, py = 0, tx = 0, ty = 0, anda = false;
      function segue() {
        px += (tx - px) * 0.08; py += (ty - py) * 0.08;
        hero.style.setProperty('--px', px.toFixed(3));
        hero.style.setProperty('--py', py.toFixed(3));
        if (Math.abs(tx - px) > 0.001 || Math.abs(ty - py) > 0.001) requestAnimationFrame(segue); else anda = false;
      }
      hero.addEventListener('pointermove', function (e) {
        var r = hero.getBoundingClientRect();
        hero.style.setProperty('--mx', (e.clientX - r.left).toFixed(0) + 'px');
        hero.style.setProperty('--my', (e.clientY - r.top).toFixed(0) + 'px');
        tx = ((e.clientX - r.left) / r.width - 0.5) * 2;
        ty = ((e.clientY - r.top) / r.height - 0.5) * 2;
        if (!anda) { anda = true; requestAnimationFrame(segue); }
      });
      hero.addEventListener('pointerleave', function () { tx = ty = 0; if (!anda) { anda = true; requestAnimationFrame(segue); } });
    }

    /* ---------- botões com ímã ---------- */
    if (fino) {
      [].forEach.call(document.querySelectorAll('.hero .btn, .wa-float'), function (b) {
        var mx = 0, my = 0, gx = 0, gy = 0, vivo = false;
        function puxa() {
          mx += (gx - mx) * 0.18; my += (gy - my) * 0.18;
          b.style.setProperty('--gx', mx.toFixed(2) + 'px');
          b.style.setProperty('--gy', my.toFixed(2) + 'px');
          if (Math.abs(gx - mx) > 0.1 || Math.abs(gy - my) > 0.1) requestAnimationFrame(puxa); else vivo = false;
        }
        addEventListener('pointermove', function (e) {
          var r = b.getBoundingClientRect();
          var dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
          var perto = Math.abs(dx) < r.width / 2 + 50 && Math.abs(dy) < r.height / 2 + 50;
          gx = perto ? dx * 0.25 : 0; gy = perto ? dy * 0.3 : 0;
          if (!vivo) { vivo = true; requestAnimationFrame(puxa); }
        }, { passive: true });
      });
    }

    /* ---------- rolagem suave da roda do mouse (Lenis) ---------- */
    var maxY = function () { return raiz.scrollHeight - innerHeight; };
    var alvo = scrollY, atual = scrollY, rodando = false, anim = null, tAnt = 0;
    function passo(t) {
      var dt = tAnt ? Math.min(64, t - tAnt) : 16.7;
      tAnt = t;
      if (anim) {
        var p = limita((t - anim.t0) / anim.dur, 0, 1);
        atual = anim.de + (anim.para - anim.de) * expo(p);
        if (p >= 1) { atual = alvo = anim.para; anim = null; }
      } else {
        atual += (alvo - atual) * (1 - Math.pow(0.9, dt / 16.7));
        if (Math.abs(alvo - atual) < 0.5) atual = alvo;
      }
      scrollTo(0, atual);
      if (anim || atual !== alvo) requestAnimationFrame(passo);
      else { rodando = false; tAnt = 0; }
    }
    function liga() { if (!rodando) { rodando = true; tAnt = 0; requestAnimationFrame(passo); } }
    function solta() { anim = null; alvo = atual = scrollY; }
    addEventListener('scroll', function () { if (!rodando) alvo = atual = scrollY; }, { passive: true });
    function rolavelPorDentro(el, dy) {
      for (; el && el !== document.body && el !== raiz; el = el.parentElement) {
        if (el.scrollHeight <= el.clientHeight + 1) continue;
        if (!/(auto|scroll)/.test(getComputedStyle(el).overflowY)) continue;
        if (dy < 0 ? el.scrollTop > 0 : el.scrollTop + el.clientHeight < el.scrollHeight - 1) return true;
      }
      return false;
    }
    if (fino) {
      addEventListener('wheel', function (e) {
        if (e.ctrlKey || e.defaultPrevented) return;
        var dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerHeight : 1);
        if (Math.abs(e.deltaX) > Math.abs(dy) || rolavelPorDentro(e.target, dy)) return;
        // no carrossel, chegando no topo ou no fim da amostra, a página de fora volta a rolar
        if (embutido && !rodando && ((dy < 0 && scrollY <= 0) || (dy > 0 && scrollY >= maxY() - 1))) return;
        e.preventDefault();
        if (anim) { anim = null; alvo = atual; } else if (!rodando) alvo = atual = scrollY;
        alvo = limita(alvo + dy, 0, maxY());
        liga();
      }, { passive: false });
    }
    addEventListener('keydown', function (e) { if (rodando && !(e.target.closest && e.target.closest('input, textarea, select'))) solta(); });
    addEventListener('touchstart', function () { if (rodando) solta(); }, { passive: true });
    document.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a[href^="#"]');
      if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
      var id = a.getAttribute('href').slice(1), destino = id && document.getElementById(id);
      if (!destino) return;
      e.preventDefault();
      var folga = parseFloat(getComputedStyle(raiz).scrollPaddingTop) || 0;
      var y = limita(destino.getBoundingClientRect().top + scrollY - folga, 0, maxY());
      anim = { de: scrollY, para: y, t0: performance.now(), dur: Math.min(1800, 700 + Math.abs(y - scrollY) * 0.25) };
      atual = scrollY; alvo = y;
      liga();
    });
  });
})();
