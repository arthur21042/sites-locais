/* Movimento do site, em JS puro (sem bibliotecas).
 * Inspirado no Lenis (rolagem suave e âncoras), no GSAP ScrollTrigger (revelação em sequência e progresso ligado à rolagem)
 * e no React Bits (Magnet, ScrollReveal, CountUp, SpotlightCard, ClickSpark).
 * Quem pediu menos movimento no sistema recebe a página parada; sem script, tudo aparece normalmente. */
(() => {
  const raiz = document.documentElement;
  const calmo = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fino = matchMedia('(pointer: fine)').matches;
  const limita = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const expo = (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)); // curva padrão do Lenis
  const maxY = () => raiz.scrollHeight - innerHeight;

  raiz.classList.add('mov-js');

  /* ---------- barra de progresso e navegação que some ao descer ---------- */
  const nav = document.querySelector('.nav');
  const barra = document.createElement('div');
  barra.className = 'progresso';
  barra.setAttribute('aria-hidden', 'true');
  document.body.prepend(barra);
  nav.addEventListener('focusin', () => nav.classList.remove('escondida'));

  let ultimoY = scrollY, pedido = false, extraRolagem = () => {};
  function aoRolar() {
    if (pedido) return;
    pedido = true;
    requestAnimationFrame(() => {
      pedido = false;
      const y = scrollY;
      nav.classList.toggle('rolou', y > 40);
      if (y > innerHeight * 0.6 && y > ultimoY + 4) nav.classList.add('escondida');
      else if (y < ultimoY - 4 || y <= innerHeight * 0.6) nav.classList.remove('escondida');
      ultimoY = y;
      barra.style.transform = `scaleX(${(y / Math.max(1, maxY())).toFixed(4)})`;
      extraRolagem();
    });
  }
  addEventListener('scroll', aoRolar, { passive: true });
  addEventListener('resize', aoRolar);
  aoRolar();

  if (calmo) return;
  raiz.classList.add('mov-on');

  /* ---------- rolagem suave da roda do mouse (como o Lenis: lerp 0,1; toque fica nativo) ---------- */
  let alvo = scrollY, atual = scrollY, rodando = false, anim = null, tAnt = 0;
  function passo(t) {
    const dt = tAnt ? Math.min(64, t - tAnt) : 16.7;
    tAnt = t;
    if (anim) {
      const p = limita((t - anim.t0) / anim.dur);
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
  addEventListener('scroll', () => { if (!rodando) alvo = atual = scrollY; }, { passive: true });

  // deixa rolar por dentro de caixas que têm rolagem própria (tabela, campos de texto)
  function rolavelPorDentro(el, dy) {
    for (; el && el !== document.body && el !== raiz; el = el.parentElement) {
      if (el.scrollHeight <= el.clientHeight + 1) continue;
      if (!/(auto|scroll)/.test(getComputedStyle(el).overflowY)) continue;
      if (dy < 0 ? el.scrollTop > 0 : el.scrollTop + el.clientHeight < el.scrollHeight - 1) return true;
    }
    return false;
  }
  if (fino) {
    addEventListener('wheel', (e) => {
      if (e.ctrlKey || e.defaultPrevented) return;
      const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerHeight : 1);
      if (Math.abs(e.deltaX) > Math.abs(dy) || rolavelPorDentro(e.target, dy)) return;
      e.preventDefault();
      if (anim) { anim = null; alvo = atual; } else if (!rodando) alvo = atual = scrollY;
      alvo = limita(alvo + dy, 0, maxY());
      liga();
    }, { passive: false });
  }
  addEventListener('keydown', (e) => { if (rodando && !e.target.closest('input, textarea, select')) solta(); });
  addEventListener('touchstart', () => { if (rodando) solta(); }, { passive: true });

  // links internos (#modelos, #preco...) deslizam com a curva do Lenis
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
    const id = a.getAttribute('href').slice(1);
    const destino = id && document.getElementById(id);
    if (!destino) return;
    e.preventDefault();
    const folga = parseFloat(getComputedStyle(raiz).scrollPaddingTop) || 0;
    const y = id === 'topo' ? 0 : limita(destino.getBoundingClientRect().top + scrollY - folga, 0, maxY());
    anim = { de: scrollY, para: y, t0: performance.now(), dur: Math.min(1800, 700 + Math.abs(y - scrollY) * 0.25) };
    atual = scrollY; alvo = y;
    liga();
    history.pushState(null, '', `#${id}`);
    if (!destino.hasAttribute('tabindex')) destino.setAttribute('tabindex', '-1');
    destino.focus({ preventScroll: true });
  });

  /* ---------- revelação em sequência (como o ScrollTrigger.batch) ---------- */
  const grupos = ['.secao-frase', '.modelos-outros', '.tabela-rolo', '.chat', '.passos > li', '.duvidas-lista > details',
    '.extra', '.form > label', '.form-nota', '.comparar tbody tr'];
  const revelar = new IntersectionObserver((ens) => ens.forEach((en) => {
    if (en.isIntersecting || en.boundingClientRect.top < 0) { en.target.classList.add('visto'); revelar.unobserve(en.target); }
  }), { rootMargin: '0px 0px -10% 0px' });
  grupos.forEach((sel) => document.querySelectorAll(sel).forEach((el) => {
    const irmaos = [...el.parentElement.children].filter((k) => k.matches(sel));
    el.style.setProperty('--atraso', `${Math.min(irmaos.indexOf(el), 8) * 80}ms`);
    el.setAttribute('data-revela', '');
    revelar.observe(el);
  }));

  /* ---------- títulos que acendem palavra por palavra (como o ScrollReveal) ---------- */
  const titulos = [...document.querySelectorAll('#modelos-titulo, #como-titulo, #preco-titulo, #duvidas-titulo, #pedido-titulo')];
  titulos.forEach((h) => {
    const palavras = h.textContent.trim().split(/\s+/);
    h.textContent = '';
    palavras.forEach((w, i) => {
      const s = document.createElement('span');
      s.className = 'palavra';
      s.style.setProperty('--k', (i / palavras.length).toFixed(3));
      s.textContent = w;
      h.append(s, ' ');
    });
    h.classList.add('palavras');
  });
  extraRolagem = () => titulos.forEach((h) => {
    const r = h.getBoundingClientRect();
    if (r.bottom < -100 || r.top > innerHeight + 100) return;
    h.style.setProperty('--q', limita((innerHeight * 0.92 - r.top) / (innerHeight * 0.5)).toFixed(3));
  });
  aoRolar();

  /* ---------- preço que conta até o valor (como o CountUp) ---------- */
  const preco = document.querySelector('.preco-valor');
  if (preco) {
    const texto = preco.textContent.trim();
    const valor = parseInt(texto.replace(/\D/g, ''), 10);
    preco.setAttribute('aria-label', texto);
    preco.textContent = 'R$ 0';
    const contar = new IntersectionObserver(([en]) => {
      if (!en.isIntersecting) return;
      contar.disconnect();
      const t0 = performance.now();
      const conta = (t) => {
        const p = limita((t - t0) / 1600);
        preco.textContent = `R$ ${Math.round(valor * expo(p))}`;
        if (p < 1) requestAnimationFrame(conta); else preco.textContent = texto;
      };
      requestAnimationFrame(conta);
    }, { rootMargin: '0px 0px -15% 0px' });
    contar.observe(preco);
  }

  /* ---------- brilho que segue o mouse nos cartões de modelo (como o SpotlightCard) ---------- */
  if (fino) {
    document.addEventListener('pointermove', (e) => {
      const m = e.target.closest && e.target.closest('.modelo');
      if (!m) return;
      const r = m.getBoundingClientRect();
      m.style.setProperty('--mx', `${(e.clientX - r.left).toFixed(0)}px`);
      m.style.setProperty('--my', `${(e.clientY - r.top).toFixed(0)}px`);
    }, { passive: true });
  }

  /* ---------- botão de WhatsApp: ímã (como o Magnet) e rótulo que aparece ---------- */
  const whats = document.querySelector('.whats-flutua');
  if (whats) {
    let mx = 0, my = 0, tx = 0, ty = 0, ima = false;
    const puxa = () => {
      mx += (tx - mx) * 0.18; my += (ty - my) * 0.18;
      whats.style.setProperty('--mx', `${mx.toFixed(2)}px`);
      whats.style.setProperty('--my', `${my.toFixed(2)}px`);
      if (Math.abs(tx - mx) > 0.1 || Math.abs(ty - my) > 0.1) requestAnimationFrame(puxa); else ima = false;
    };
    if (fino) {
      addEventListener('pointermove', (e) => {
        const r = whats.getBoundingClientRect();
        const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
        const perto = Math.hypot(dx, dy) < r.width / 2 + 70;
        tx = perto ? dx * 0.35 : 0; ty = perto ? dy * 0.35 : 0;
        if (!ima) { ima = true; requestAnimationFrame(puxa); }
      }, { passive: true });
    }
    // depois que a pessoa passa do topo, o rótulo aparece sozinho uma vez
    let mostrou = false;
    addEventListener('scroll', () => {
      if (mostrou || scrollY < innerHeight * 1.2) return;
      mostrou = true;
      whats.classList.add('aberto');
      setTimeout(() => whats.classList.remove('aberto'), 4500);
    }, { passive: true });
  }

  /* ---------- faíscas ao clicar nos botões de ação (como o ClickSpark) ---------- */
  const cores = ['accent', 'ciano', 'royal'];
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.botao, .whats-flutua') || !e.clientX) return;
    for (let i = 0; i < 8; i++) {
      const f = document.createElement('span');
      f.className = 'faisca';
      f.style.left = `${e.clientX}px`;
      f.style.top = `${e.clientY}px`;
      f.style.background = `var(--color-${cores[i % 3]})`;
      document.body.append(f);
      const ang = (i / 8) * 360;
      f.animate([
        { transform: `translate(-50%, -50%) rotate(${ang}deg) translateY(-6px) scaleY(1)`, opacity: 1 },
        { transform: `translate(-50%, -50%) rotate(${ang}deg) translateY(-30px) scaleY(0.2)`, opacity: 0 },
      ], { duration: 480, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }).onfinish = () => f.remove();
    }
  });
})();
