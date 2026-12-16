#!/usr/bin/env node
// Procura chaves/segredos em arquivos versionados. Sem dependências.
// Uso: node empresa/gerente/verificar-segredos.mjs [--staged] [--tudo]
import { execFileSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const args = new Set(process.argv.slice(2));
const raiz = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();

const comando = args.has('--staged')
  ? ['diff', '--cached', '--name-only', '--diff-filter=ACMR', '-z']
  : ['ls-files', '-z'];
let arquivos = execFileSync('git', comando, { cwd: raiz, encoding: 'utf8', maxBuffer: 1 << 28 })
  .split('\0').filter(Boolean);
if (!args.has('--tudo')) arquivos = arquivos.filter((f) => !f.startsWith('.claude/skills/'));

const padroes = [
  ['Anthropic', /sk-ant-[A-Za-z0-9_-]{20,}/g],
  ['OpenAI', /sk-proj-[A-Za-z0-9_-]{20,}/g],
  ['OpenAI', /sk-[A-Za-z0-9]{32,}/g],
  ['ElevenLabs', /sk_[a-f0-9]{40,}/g],
  ['GitHub', /gh[po]_[A-Za-z0-9]{20,}/g],
  ['GitHub', /github_pat_[A-Za-z0-9_]{20,}/g],
  ['AWS', /AKIA[0-9A-Z]{16}/g],
  ['Google', /AIza[0-9A-Za-z_-]{35}/g],
  ['Slack', /xox[abposr]-[A-Za-z0-9-]{10,}/g],
  ['Meta/WhatsApp', /EAA[A-Za-z0-9]{50,}/g],
  ['Stripe', /(?:sk|rk)_live_[A-Za-z0-9]{10,}/g],
  ['Chave privada', /-----BEGIN [A-Z ]*PRIVATE KEY-----/g],
  ['Atribuição genérica', /(api[_-]?key|secret|token|password|senha)\s*[:=]\s*["'][^"'\s]{16,}["']/gi],
];
const placeholders = /sk-ant-fake|\.\.\.|xxxx|SUA_CHAVE|sua-chave|</i;

const mascarar = (v) => v.slice(0, 4) + '…';
const achados = [];

for (const rel of arquivos) {
  const caminho = join(raiz, rel);
  let buf;
  try {
    if (statSync(caminho).size > 2 * 1024 * 1024) continue;
    buf = readFileSync(caminho);
  } catch { continue; }
  if (buf.includes(0)) continue; // binário
  const linhas = buf.toString('utf8').split(/\r?\n/);
  linhas.forEach((linha, i) => {
    const vistos = new Set();
    for (const [nome, re] of padroes) {
      re.lastIndex = 0;
      for (const m of linha.matchAll(re)) {
        if (placeholders.test(m[0])) continue;
        if (vistos.has(m[0])) continue;
        vistos.add(m[0]);
        achados.push(`${rel}:${i + 1}  ${nome}  ${mascarar(m[0])}`);
      }
    }
  });
}

if (achados.length) {
  console.error(`Possíveis segredos encontrados (${achados.length}):`);
  for (const a of achados) console.error('  ' + a);
  console.error('Remova do arquivo, use variável de ambiente e REVOGUE a chave no provedor.');
  process.exit(1);
}
console.log(`Nenhum segredo encontrado em ${arquivos.length} arquivos.`);
