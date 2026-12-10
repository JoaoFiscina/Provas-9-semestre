import { execFile, execFileSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { promisify } from 'node:util';

const execFileP = promisify(execFile);
const QPDF_RTOOLS = 'C:\\R\\Rtools\\bin\\qpdf.exe';

function qpdfBin() {
  if (process.env.QPDF) return process.env.QPDF;
  try {
    execFileSync('qpdf', ['--version'], { stdio: 'ignore' });
    return 'qpdf';
  } catch {
    if (existsSync(QPDF_RTOOLS)) return QPDF_RTOOLS;
  }
  throw new Error('qpdf não encontrado (defina QPDF, ponha no PATH ou instale Rtools)');
}

export function contarPaginas(pdf) {
  const out = execFileSync(qpdfBin(), ['--show-npages', pdf], { encoding: 'utf8' });
  const n = parseInt(out.trim(), 10);
  if (!Number.isInteger(n) || n < 1) throw new Error(`qpdf devolveu contagem inválida: ${out}`);
  return n;
}

export function planejarLotes(n, tamanho = 4, sobreposicao = 1) {
  if (!Number.isInteger(n) || n < 1) throw new Error(`n inválido: ${n}`);
  if (tamanho <= sobreposicao) throw new Error('tamanho deve ser maior que sobreposicao');
  const lotes = [];
  let ini = 1;
  while (true) {
    const fim = Math.min(ini + tamanho - 1, n);
    lotes.push({ pagIni: ini, pagFim: fim });
    if (fim >= n) break;
    ini = fim - sobreposicao + 1;
  }
  return lotes;
}

export async function fatiarPdf(pdf, pastaSaida, lotes) {
  mkdirSync(pastaSaida, { recursive: true });
  const bin = qpdfBin();
  const saida = [];
  for (const { pagIni, pagFim } of lotes) {
    const arquivo = join(pastaSaida, `lote_${pagIni}-${pagFim}.pdf`);
    await execFileP(bin, [pdf, '--pages', pdf, `${pagIni}-${pagFim}`, '--', arquivo]);
    saida.push({ arquivo, pagIni, pagFim });
  }
  return saida;
}
