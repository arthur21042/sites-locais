#!/usr/bin/env node
// Limpeza semanal de leads. Sem dependências.
// Uso: node empresa/gerente/limpar-leads.mjs [--simular]
// - Remove de leads.csv as linhas com data > 7 dias; contatados/nao_contatar vão para contatados.csv.
// - Apaga arquivos com mais de 7 dias em leads/rascunhos/ e leads/facebook/.
// - Só mexe dentro de empresa/dados/. Nunca imprime telefones.
import { existsSync, readFileSync, writeFileSync, readdirSync, statSync, unlinkSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const DIAS = 7;
const simular = process.argv.slice(2).includes('--simular');
const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const dados = resolve(raiz, 'empresa', 'dados');
const leads = join(dados, 'leads');
const arqLeads = join(leads, 'leads.csv');
const arqContatados = join(leads, 'contatados.csv');
const COLS_CONTATADOS = ['nome', 'cidade', 'fonte_url', 'status', 'data_contato'];

function garantirDentro(caminho) {
  const r = resolve(caminho);
  if (r !== dados && !r.startsWith(dados + sep)) {
    console.error(`Recusado: caminho fora de empresa/dados/: ${r}`);
    process.exit(1);
  }
  return r;
}

// CSV com campos entre aspas (vírgulas, aspas duplas "" e quebras de linha).
function lerCsv(texto) {
  const linhas = [];
  let campo = '', linha = [], aspas = false;
  texto = texto.replace(/^﻿/, '');
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (aspas) {
      if (c === '"') {
        if (texto[i + 1] === '"') { campo += '"'; i++; } else aspas = false;
      } else campo += c;
    } else if (c === '"') aspas = true;
    else if (c === ',') { linha.push(campo); campo = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && texto[i + 1] === '\n') i++;
      linha.push(campo); campo = '';
      if (linha.some((x) => x !== '')) linhas.push(linha);
      linha = [];
    } else campo += c;
  }
  linha.push(campo);
  if (linha.some((x) => x !== '')) linhas.push(linha);
  return linhas;
}

const esc = (v) => (/[",\r\n]/.test(v ?? '') ? `"${String(v).replace(/"/g, '""')}"` : (v ?? ''));
const paraCsv = (linhas) => linhas.map((l) => l.map(esc).join(',')).join('\n') + '\n';

const hoje = new Date();
const hojeUtc = Date.UTC(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
function idadeDias(dataIso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(dataIso ?? '');
  if (!m) return null;
  return Math.floor((hojeUtc - Date.UTC(+m[1], +m[2] - 1, +m[3])) / 86400000);
}

garantirDentro(leads);
let removidos = 0, movidos = 0, apagados = 0;

// 1) leads.csv
if (!existsSync(arqLeads)) {
  console.log('Nenhum leads.csv em empresa/dados/leads/; nada a limpar nos leads.');
} else {
  const tabela = lerCsv(readFileSync(garantirDentro(arqLeads), 'utf8'));
  const cab = tabela[0] ?? [];
  const idx = (n) => cab.indexOf(n);
  const [iData, iNome, iCidade, iUrl, iStatus] = ['data', 'nome', 'cidade', 'fonte_url', 'status'].map(idx);
  if (iData < 0 || iNome < 0 || iStatus < 0) {
    console.error('leads.csv sem as colunas esperadas (data, nome, status); nada foi alterado.');
    process.exit(1);
  }
  const manter = [cab], sair = [];
  for (const l of tabela.slice(1)) {
    const idade = idadeDias(l[iData]);
    (idade !== null && idade > DIAS ? sair : manter).push(l);
  }
  removidos = sair.length;

  const ehContatado = (s) => /^contatado/.test(s ?? '') || s === 'nao_contatar';
  const existentes = [];
  if (existsSync(arqContatados)) existentes.push(...lerCsv(readFileSync(garantirDentro(arqContatados), 'utf8')).slice(1));
  const chave = (n, c) => `${(n ?? '').trim().toLowerCase()}|${(c ?? '').trim().toLowerCase()}`;
  const vistos = new Set(existentes.map((l) => chave(l[0], l[1])));
  const novos = [];
  for (const l of sair) {
    if (!ehContatado(l[iStatus])) continue;
    const k = chave(l[iNome], iCidade >= 0 ? l[iCidade] : '');
    if (vistos.has(k)) continue;
    vistos.add(k);
    novos.push([l[iNome] ?? '', iCidade >= 0 ? l[iCidade] ?? '' : '', iUrl >= 0 ? l[iUrl] ?? '' : '', l[iStatus] ?? '', l[iData] ?? '']);
  }
  movidos = novos.length;

  if (simular) {
    for (const l of sair) console.log(`[simular] sairia: ${l[iNome]} (${l[iData]}, ${l[iStatus]})${novos.some((n) => n[0] === l[iNome] && n[4] === l[iData]) ? ' -> contatados' : ''}`);
  } else if (removidos) {
    if (novos.length) {
      const base = existsSync(arqContatados) ? lerCsv(readFileSync(arqContatados, 'utf8')) : [COLS_CONTATADOS];
      writeFileSync(garantirDentro(arqContatados), paraCsv([...base, ...novos]));
    }
    writeFileSync(garantirDentro(arqLeads), paraCsv(manter));
  }
}

// 2) rascunhos/ e facebook/
for (const sub of ['rascunhos', 'facebook']) {
  const dir = garantirDentro(join(leads, sub));
  if (!existsSync(dir)) continue;
  for (const nome of readdirSync(dir)) {
    const arq = garantirDentro(join(dir, nome));
    let st;
    try { st = statSync(arq); } catch { continue; }
    if (!st.isFile()) continue;
    const m = /(\d{4}-\d{2}-\d{2})/.exec(nome);
    const idade = m ? idadeDias(m[1]) : Math.floor((Date.now() - st.mtimeMs) / 86400000);
    if (idade === null || idade <= DIAS) continue;
    if (simular) console.log(`[simular] apagaria: leads/${sub}/${nome}`);
    else unlinkSync(arq);
    apagados++;
  }
}

const p = simular ? ' (simulação, nada alterado)' : '';
console.log(`${removidos} leads removidos, ${movidos} movidos para contatados, ${apagados} arquivos apagados${p}.`);
