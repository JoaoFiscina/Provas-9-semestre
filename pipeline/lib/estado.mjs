import { existsSync, readFileSync, writeFileSync, renameSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const vazio = () => ({ onda: '', retomar_apos: null, provas: {} });

export function lerEstado(caminho) {
  if (!existsSync(caminho)) return vazio();
  return JSON.parse(readFileSync(caminho, 'utf8'));
}

export function gravarEstado(caminho, estado) {
  mkdirSync(dirname(caminho), { recursive: true });
  const tmp = caminho + '.tmp';
  writeFileSync(tmp, JSON.stringify(estado, null, 2) + '\n', 'utf8');
  renameSync(tmp, caminho);
}

export function marcar(estado, provaId, etapa, lote, status, extra = {}) {
  const prova = estado.provas?.[provaId] ?? {};
  const et = prova[etapa] ?? {};
  return {
    ...estado,
    provas: {
      ...estado.provas,
      [provaId]: { ...prova, [etapa]: { ...et, [lote]: { status, ...extra } } },
    },
  };
}

export function pendentes(estado, provaId, etapa) {
  const lotes = estado.provas?.[provaId]?.[etapa] ?? {};
  return Object.keys(lotes).filter((k) => lotes[k].status !== 'done');
}
