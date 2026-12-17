#!/usr/bin/env node
// Servidor local do painel. Só 127.0.0.1; serve apenas 3 rotas GET.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const aqui = dirname(fileURLToPath(import.meta.url));
const dados = join(aqui, '..', 'dados');
const porta = Number(process.env.EMPRESA_PORTA) || 3838;

const rotas = {
  '/': [join(aqui, 'painel', 'index.html'), 'text/html; charset=utf-8'],
  '/index.html': [join(aqui, 'painel', 'index.html'), 'text/html; charset=utf-8'],
  '/dados/tokens.json': [join(dados, 'tokens.json'), 'application/json; charset=utf-8'],
  '/dados/vendas.csv': [join(dados, 'vendas.csv'), 'text/csv; charset=utf-8'],
};

createServer(async (req, res) => {
  const cab = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
  const caminho = (req.url || '/').split('?')[0];
  const rota = req.method === 'GET' ? rotas[caminho] : undefined;
  if (!rota) { res.writeHead(404, { ...cab, 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Não encontrado'); }
  try {
    const corpo = await readFile(rota[0]);
    res.writeHead(200, { ...cab, 'Content-Type': rota[1] });
    res.end(corpo);
  } catch {
    res.writeHead(404, { ...cab, 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Não encontrado');
  }
}).listen(porta, '127.0.0.1', () => {
  console.log(`Painel em http://127.0.0.1:${porta} (Ctrl+C para parar)`);
});
