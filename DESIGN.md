# DESIGN.md — guia de design do Banco de Questões

Leia antes de mexer em CSS, em tela nova ou em animação. Ele vale para **código novo**; o código antigo tem exceções aceitas (seção 8).

## 0. Precedência
- **Valores** (cores, tamanhos, tempos): o `:root` e o CSS de `index.html` mandam. Este arquivo cita **nomes de token**, nunca hex, para não sair de sincronia.
- **Regras**: este arquivo vence o `ESTETICA.md` (que passou a ser histórico).
- **Spec aprovada** (`docs/superpowers/specs/`): vence este arquivo no escopo dela até ser implementada; depois este arquivo é atualizado.
- Conflito entre CSS e regra = bug a registrar, não correção silenciosa.

## 1. Intenção
"Folha de prova do internato": calma, clínica, a questão ocupa a tela. Referências (visitadas em 13/12/2026): bencho.dev, 60fps.design, boardui.com, affectui.com, horizonx.so, inspora.design, footer.design (CSS real lido); land-book.com e saaspo.com (só texto).
O que elas têm em comum e adotamos: hierarquia por tom de cinza e não por cor; um acento raro; borda de 1px quase invisível; pílulas para chips e botões; transições de 150–200 ms com ease-out forte; títulos com tracking levemente negativo; faixa de chips para filtro; fluxo passo a passo (boardui "Questionário", affectui Stepper).

## 2. O que NÃO fazer
- Vidro, shaders, 3D, som, WebGL (horizonx): tiram contraste e pesam na bateria.
- Bounce/overshoot e confete (bencho, 60fps): gamificam o que é estudo sério.
- Hover que abre algo em toque; tudo de `:hover` dentro de `@media (hover:hover) and (pointer:fine)`.
- Tracking negativo fora de Source Serif ≥ 18px; nunca no corpo.
- Raios de 28px ou mais em cartão; corpo de UI < 14px ou texto fixo em px sem `--fz`.
- `#000`/`#fff` puros em área de leitura; `transition:all`; animar `width/height/margin`.

## 3. Tokens (só nomes; valores no `:root`)
| Papel | Token |
|---|---|
| Fundo da tela / bloco / camada fixa | `--bg` → `--card` → `--elev` |
| Texto / texto secundário | `--ink` / `--mute` (secundário nunca em placeholder desativado) |
| Borda | `--line` (1px) |
| Marca (único acento) | `--brand`, fundo suave `--brandbg`, texto sobre marca `--onbrand` |
| Acertou / errou (só depois de corrigir) | `--ok`/`--okbg`, `--bad`/`--badbg` |
| Marcada / alerta | `--warn` só como **borda/ícone ≥ 3:1 com fundo grande**; texto de alerta sempre `--warnink` sobre `--warnbg` |
| Sombra | `--sh`, só em camada que flutua (sheet, toast, indicador do segmentado) |
| Tamanho de texto do usuário | `--fz` multiplica **todo** tamanho de texto |
- Acento 90/10: `--brand` só em CTA, selecionado (`aria-pressed`, `aria-selected`), progresso e foco.
- Contraste medido (claro): `--brand`/`--card` 6,8:1; `--mute`/`--bg` 5,3:1; `--ok` 4,9:1; `--bad` 5,4:1; `--warnink`/`--warnbg` 6,3:1; **`--warn`/`--card` 2,9:1 (só decoração)**. Todo texto precisa de ≥ 4,5:1 nos dois temas.

## 4. Tipografia
- Títulos e valores em destaque: **Source Serif 4**. Todo o resto: **Atkinson Hyperlegible** (só pesos 400/700).
- Tamanhos reais: corpo e enunciado 17px, h1 `clamp(30px,6vw,44px)`, h2 22px, rótulos 14px, miúdos 12,5px — **sempre `calc(Npx*var(--fz))`**.
- Tracking: `-.02em` só em h1/h2/`.area`. `tabular-nums` em contadores, tempo, números de questão e notas.
- Enunciado alinhado à esquerda, sem hifenização automática.

## 5. Superfícies e estados
- Cartão: `--card`, borda `1px --line`, raio 16, `--sh` só se flutuar. Tela: um nível por vez (`--bg` → `--card` → `--elev`).
- Selecionado: `--brand` cheio com `--onbrand` (chip/botão) ou halo `0 0 0 3px` a 22% de `--brand` (alternativa).
- `.opt.dim` nunca abaixo de opacidade .55. Desativado = `opacity:.5` + sem ação, nunca só cinza claro.
- Foco: `:focus-visible{outline:3px solid var(--brand);outline-offset:2px}` (já global). Alvo de toque ≥ 44×44px.
- `:active` = `scale(.97)` em botões e chips; `scale(.985)` em cartões e linhas clicáveis.

## 6. Movimento
Regra: animar só `transform`, `opacity`, cor e `box-shadow`; nada em ação de teclado; `prefers-reduced-motion` já zera tudo (o ✓ fica estático).
Curvas: `--ease-out` = `cubic-bezier(.16,1,.3,1)` (padrão) · `(.23,1,.32,1)` no toque · `(.32,.72,0,1)` só na solta do elástico.
| Interação | Duração | Curva | Anima |
|---|---|---|---|
| Toque em botão/chip | 140ms | `.23,1,.32,1` | `transform` |
| Mudança de estado (cor, selecionado) | 180ms | `.16,1,.3,1` | cor, borda, `box-shadow` |
| Entrada de etapa do menu | 220ms, escalonada 30ms | `.16,1,.3,1` | `opacity` + `translateX(16px→0)` ao avançar, `-16px→0` ao voltar; blocos de baixo (filtro, Começar) `translateY(8px→0)`; sem animar ao restaurar sessão |
| Pulse de confirmação | ✓ 280ms + halo 450ms (uma vez); volta ao rótulo em 1,6s | `.16,1,.3,1` | `stroke-dashoffset`, `transform` 1→1.2, `opacity` .35→0 |
| Solta do elástico | 450ms | `.32,.72,0,1` | `translateY` |
| Barra superior recolhe | 180ms | `.16,1,.3,1` | `transform` |
- Elástico (spec 2026-12-13): atrito `d=max·(1−1/(dedo·.55/max+1))`, `max=110px`; segue o dedo; só no topo/fim.
- Exceção: UI com duração > 300ms só para sheet/tela de Ajustes (até 450ms).

## 7. Componentes (estados: repouso · toque · selecionado · desativado · foco)
- **Chip/segmento**: pílula (raio 999), `min-height:44px`, `--card` + `--line`; selecionado `--brand`/`--onbrand`.
- **Botão primário**: `.btn.pri`, `--brand`; secundário `--card` + `--line`; confirma com o pulse; rótulo nunca muda de largura (reserve espaço).
- **Cartão de etapa do menu** (`.opc`, uma tela por passo: semestre → matéria → provas): largura total, `min-height:68px`, raio 16, título Source Serif 19px/600, subtítulo `--mute` 14px com `tabular-nums`, chevron nos que avançam; toque `scale(.985)`; selecionado (provas) borda `--brand` + fundo `--brandbg`. Cada tela tem título grande ("Qual semestre?") e botão "‹ voltar" ≥ 44px; nada além do passo atual na tela.
- **Aviso com Desfazer** (`#aviso`): barra fixa embaixo (acima do Começar e da área segura), `--elev` + borda `--line` + `--sh`, raio 14, texto 15px, botão "Desfazer" ≥ 44px em `--brand`; entra `translateY(12px→0)` + opacidade 220ms `cubic-bezier(.16,1,.3,1)`, sai em 160ms; um por vez (o novo descarta o anterior); 5 s, 8 s nas ações grandes (zerar, importar). Usar em toda ação que apaga ou sobrescreve, no lugar de "toque de novo para confirmar".
- **Faixa de escopo** (`.faixa`): linha `--mute` 14px com o escopo atual e o botão "Mudar" (≥ 44px, `--brand`); aparece em Revisão e Caderno quando há semestre escolhido.
- **Selo/tag**: raio 8, 12,5px, fundo suave da cor semântica, texto na cor forte (`--warnink` para alerta).
- **Nota/apoio** (`.sub`, `.msg`): `--mute`, 14px, sempre acompanha o pulse, nunca o substitui.
- Futuro, **não aprovado**: toast com "Desfazer", skeleton atrasado (250ms), paleta de comandos.

## 8. Exceções aceitas no código antigo
O CSS atual tem raios de 5/10/14, espaços de 6/10/14/18 e durações .15/.2/.25/.32s. Não "arrume" por arrumar: alinhe ao tocar naquele trecho. Em código novo: espaços em múltiplos de 4, raios 8/12/16/999, durações da seção 6.

## 9. Checklist antes de publicar
1. Nenhum valor solto novo: cor, sombra, raio e tempo vêm de token ou da tabela.
2. Dois temas conferidos; texto ≥ 4,5:1; `--warn` nunca como cor de texto.
3. 375px sem rolagem horizontal; `--fz` no máximo sem quebrar rótulo.
4. Reduzir movimento ligado: nada se move, o estado continua claro.
5. Sem `transition:all`; só propriedades da seção 6.
6. Testes e `node tools/checar_gabaritos.js` passam; versão e nota de atualização subidas.
