import { execFile } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir, homedir } from 'node:os';
import { join } from 'node:path';

// Detector de erro de cota. O texto real da mensagem de cota é DESCONHECIDO:
// ajustar esta regex depois do piloto, com o que de fato aparecer.
export const REGEX_COTA = /quota|limit|cota|429|exhausted/i;

export class CotaEsgotada extends Error {
  constructor(msg) { super(msg); this.name = 'CotaEsgotada'; }
}

export class JsonInvalido extends Error {
  constructor(msg) { super(msg); this.name = 'JsonInvalido'; }
}

export function extrairJson(texto) {
  const limpo = String(texto).replace(/```[a-zA-Z]*/g, '');
  const ini = limpo.search(/[{[]/);
  const fim = Math.max(limpo.lastIndexOf('}'), limpo.lastIndexOf(']'));
  if (ini < 0 || fim < ini) throw new JsonInvalido('nenhum JSON encontrado na resposta');
  try {
    return JSON.parse(limpo.slice(ini, fim + 1));
  } catch (e) {
    throw new JsonInvalido(`JSON inválido: ${e.message}`);
  }
}

export function ultimaLinhaJson(stdout) {
  const linhas = String(stdout).split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  for (let i = linhas.length - 1; i >= 0; i--) {
    if (linhas[i].startsWith('{')) {
      try { return JSON.parse(linhas[i]); } catch { /* tenta a anterior */ }
    }
  }
  throw new Error('saída do agy.ps1 sem linha JSON');
}

// exec padrão: chama o agy.ps1 e devolve o objeto {status,resposta,segundos,tokens,erro}.
export function execPadrao({ pasta, pedidoArquivo, modelo, timeoutSeg }) {
  const script = join(process.env.USERPROFILE ?? homedir(), '.claude', 'skills', 'gemini', 'agy.ps1');
  const args = ['-NoProfile', '-File', script, '-Modo', 'leitura', '-Pasta', pasta,
    '-PedidoArquivo', pedidoArquivo, '-Modelo', modelo, '-TimeoutSeg', String(timeoutSeg)];
  return new Promise((resolve, reject) => {
    execFile('powershell', args, { maxBuffer: 64 * 1024 * 1024, timeout: (timeoutSeg + 30) * 1000 },
      (err, stdout) => {
        try { resolve(ultimaLinhaJson(stdout)); } catch (e) { reject(err ?? e); }
      });
  });
}

export async function rodarGemini({ pasta, pedido, modelo = 'gemini-4-neon-high', timeoutSeg = 300 }, exec = execPadrao) {
  const dir = mkdtempSync(join(tmpdir(), 'gemini-'));
  const pedidoArquivo = join(dir, 'pedido.txt');
  writeFileSync(pedidoArquivo, pedido, 'utf8');
  try {
    const r = await exec({ pasta, pedidoArquivo, modelo, timeoutSeg });
    if (r.status !== 'SUCESSO') {
      const msg = String(r.erro ?? `status ${r.status}`);
      throw REGEX_COTA.test(msg) ? new CotaEsgotada(msg) : new Error(`Gemini falhou: ${msg}`);
    }
    return r;
  } catch (e) {
    if (!(e instanceof CotaEsgotada) && REGEX_COTA.test(e.message)) throw new CotaEsgotada(e.message);
    throw e;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

export async function comRetentativa(fn, { tentativas = 3, esperaMs = 2000 } = {}) {
  let ultimo;
  for (let i = 1; i <= tentativas; i++) {
    try {
      return await fn(i);
    } catch (e) {
      if (e instanceof CotaEsgotada) throw e;
      ultimo = e;
      if (i < tentativas && esperaMs > 0) await new Promise((r) => setTimeout(r, esperaMs));
    }
  }
  throw ultimo;
}
