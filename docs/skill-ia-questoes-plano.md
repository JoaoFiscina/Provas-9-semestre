# Skill `bq-ia`: gerar, verificar gabarito e escrever a explicação por IA

Versão 2 (15/12/2026), já com a revisão do conselheiro. Nada construído.

## Objetivo
Para qualquer prova do catálogo (ou nova), produzir em lote e com conferência:
1. a **explicação por alternativa por IA** (campo `ia`) das questões **com** gabarito;
2. a **resposta provável por IA** das questões **sem** gabarito, que hoje ficam fora do app;
3. uma **verificação independente do gabarito** das que já têm. A skill sinaliza divergência; nunca troca o `g` sozinha.

Risco central: um LLM obrigado a justificar um gabarito errado escreve uma defesa convincente do erro. O desenho abaixo existe para isso não chegar ao aluno.

## Situação hoje
| Semestre | Questões | Com `ia` | Sem `g` |
|---|---|---|---|
| s03 | 24 | 0 | 0 |
| s04 | 29 | 0 | 0 |
| s05 | 136 | 0 | 0 |
| s06 | 49 | 0 | 0 (13 RCBE têm comentário em `c`) |
| s07 | 42 | 0 | 0 |
| s09 | 176 | 176 | 4 |
| s10 | 60 | 0 | 0 |

Faltam 340 explicações. Fora do app, sem gabarito: cerca de 15 (AV4, CI II) e a prova de ECG (20).

## Mudança necessária no app
O app hoje não tem onde mostrar divergência. Adicionar o campo **`ia.alerta`** (texto curto) e uma linha em `iaBlock` (`index.html`) que o exibe no topo do bloco: "A resolução por IA chegou a C. Motivo: … Gabarito oficial mantido." O `g` oficial continua valendo na pontuação.

## Fluxo
1. **Preparar** (`tools/ia/lote.js`): lista as questões sem `ia`, separa em lotes de 6 a 8 e gera `entrada.json` com enunciado, alternativas, `img`/`imgd`, e, para o agente B, `c`, `k` e `gt`. O `g` só entra para o B.
2. **Resolver às cegas** (solucionador A, **outra família de modelo**: Gemini pela cota Claude/GPT do Antigravity, ou Sonnet quando o Gemini estiver sem cota): devolve `{n, resp, raciocinio_curto}`. Lê a imagem quando houver; sem imagem legível, devolve `FALTA`.
3. **Comparar** (script): `resp == g`. Divergência vai para a fila humana.
4. **Explicar** (agente B, Sonnet): recebe a questão com o `g` oficial e escreve `ia` no formato existente (`r`, `a{letra:{ok,t}}`, `p`, `f`). **Pode devolver `CONTESTA: <motivo>`** em vez de explicar; isso vira `ia.alerta` e a explicação discute as duas alternativas. Deve ser coerente com `c`, `k` e `gt`.
5. **Crítico adversarial** (agente C, separado do B): recebe só o `ia` final mais `c`/`k`/`gt` e lista afirmações falsas uma a uma (doses, cortes, critérios, condutas) com gravidade. Qualquer número ou ano de diretriz vai automaticamente para a fila humana.
6. **Validar e mesclar** (`tools/ia/validar.js`, `tools/ia/mesclar.js`): schema, uma única `ok:true` coerente com `g`, todas as letras presentes, tamanho, sem URL inventada. Grava `ia.meta {modelo, data, hash do enunciado}`. Agentes nunca gravam no repositório.
7. **Duplicadas entre provas** (`dupTags`): gerar uma vez e copiar para o grupo.

## Questões sem gabarito
Entram só se dois solucionadores de famílias diferentes concordarem e o Fiscina confirmar. Aparecem como "Resposta provável" e não contam na pontuação. A prova de ECG (20, imagens e alto risco) fica de fora por ora.

## Revisão humana (a verificação que pega erro médico)
- **Calibração:** o Fiscina confere 100% do s10 (60 questões) para medir a taxa de erro. Se passar de cerca de 5% de erro grave, parar e redesenhar (limiar arbitrário, a rever após o s10).
- **Depois:** todas as divergências, os alertas do crítico, os números sinalizados e as sem `g`, mais 10% aleatório.
- **Fontes:** `f` só com diretriz, sociedade ou documento oficial. Ano só quando o crítico conseguir conferir; o s09 já tem alguns com ano (2013, 2014).

## Onde mora
Skill pessoal em `~/.claude/skills/bq-ia/SKILL.md`. Prompts, rubricas e scripts vão para `tools/ia/` do repo, para dar para reproduzir.

## Ordem
s10 (calibração, com revisão total) → s07 → s06 → s05 → s04 → s03. Publicar por semestre (V. +0,1; bump de `APP_VERSION`, `BQB_V` e `updates.json`).

## Não verificado
Não li `mergeia.js` (do s09) a fundo e não sei a taxa real de erro do Sonnet nestas provas; a calibração no s10 mede isso.
