#!/usr/bin/env node
// Servidor local do painel. Só 127.0.0.1, só GET, rotas em lista fixa.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { calcularTudo } from './dados.mjs';

const aqui = dirname(fileURLToPath(import.meta.url));
const painel = join(aqui, 'painel');
const porta = Number(process.env.EMPRESA_PORTA) || 3838;
const HTML = [join(painel, 'pagina.html'), 'text/html; charset=utf-8'];

const rotas = {
  '/': HTML, '/clientes': HTML, '/vendas': HTML, '/lucro': HTML, '/tokens': HTML, '/abordagens': HTML,
  '/app.js': [join(painel, 'app.js'), 'text/javascript; charset=utf-8'],
  '/estilo.css': [join(painel, 'estilo.css'), 'text/css; charset=utf-8'],
  '/logo-td.svg': [join(painel, 'logo-td.svg'), 'image/svg+xml'],
};

const CABECALHOS = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'DENY',
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
};
const texto = (res, codigo, msg) => { res.writeHead(codigo, { ...CABECALHOS, 'Content-Type': 'text/plain; charset=utf-8' }); res.end(msg); };

// Coleta de tokens em segundo plano: ao abrir e a cada 5 minutos, sem travar o servidor.
let coletando = false;
function coletar() {
  if (coletando) return;
  coletando = true;
  execFile(process.execPath, [join(aqui, 'coletar-tokens.mjs')], { timeout: 120000, windowsHide: true }, (erro) => {
    coletando = false;
    if (erro) console.log(`Coleta de tokens falhou: ${erro.message.split('\n')[0]}`);
  });
}

const hostOk = (h) => h === `127.0.0.1:${porta}` || h === `localhost:${porta}`;

createServer(async (req, res) => {
  if (!hostOk(req.headers.host)) return texto(res, 403, 'Acesso negado');
  const caminho = (req.url || '/').split('?')[0];
  if (req.method !== 'GET') return texto(res, 405, 'Só GET');
  if (caminho === '/dados.json') {
    try {
      res.writeHead(200, { ...CABECALHOS, 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify(calcularTudo()));
    } catch (e) { return texto(res, 500, 'Erro ao calcular os dados'); }
  }
  const rota = Object.hasOwn(rotas, caminho) ? rotas[caminho] : undefined;
  if (!rota) return texto(res, 404, 'Não encontrado');
  try {
    const corpo = await readFile(rota[0]);
    res.writeHead(200, { ...CABECALHOS, 'Content-Type': rota[1] });
    res.end(corpo);
  } catch { texto(res, 404, 'Não encontrado'); }
}).listen(porta, '127.0.0.1', () => {
  console.log(`Painel em http://127.0.0.1:${porta} (Ctrl+C para parar)`);
  coletar();
  setInterval(coletar, 5 * 60 * 1000).unref();
});
