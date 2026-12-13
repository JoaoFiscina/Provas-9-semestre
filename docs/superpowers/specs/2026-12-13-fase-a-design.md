# Fase A — Desfazer, Flashcards por semestre/matéria, sequência, preparo para o 10º

Data: 13/12/2026. Versão alvo: V. 1.5. Seguem valendo `DESIGN.md` (tokens, movimento) e `CLAUDE.md` (publicação).

## Intenção
O Fiscina gostou do "Desfazer". Quer que os Flashcards sigam o mesmo caminho da tela inicial (semestre → matéria), um contador de respostas certas seguidas, e o app pronto para a prova do 10º semestre, que ele vai mandar. O que ele NÃO pediu nesta fase: modo simulado, revisão espaçada e painel de desempenho (Fases B e C).

## Metas / não-metas
- Meta: tudo funciona no iPhone, um passo por tela, sem poluir; nada do que existe quebra (progresso, códigos BQ1/BQ2, anotações, grifos).
- Não-meta: registro de todas as tentativas (Fase B), modo simulado (Fase C), carregamento por semestre (ver "Adiado").
- Anti-meta: Desfazer que deixa o usuário inseguro ("desfez mesmo?") ou aviso que cobre o botão Começar.

## Abordagens consideradas (escolhas minhas, o Fiscina corrige)
**Escopo dos Flashcards.** (1) Um escopo só para o app inteiro: escolhido na home, vale em Questões, Revisão, Caderno e Flashcards; o Flashcards mostra os mesmos cartões de passo enquanto não houver matéria. (2) Escopo próprio por aba. Escolho a 1: menos estado, menos confusão ("estou em qual semestre?"), reaproveita `ESC`/`setEsc`. Custo: trocar de matéria nos Flashcards troca na home também (é o comportamento desejado).

## Desenho
1. **Desfazer.** Componente `avisar(texto,{desfazer,ms})` — barra fixa embaixo, acima do Começar e da área segura do iPhone (`env(safe-area-inset-bottom)`), `role="status"`, entra com `translateY`+opacidade 220ms `cubic-bezier(.16,1,.3,1)` (só opacidade com reduced-motion), sai mais rápida; uma por vez; some sozinha (5 s; 8 s em ações grandes) e pausa com a aba oculta. Ações com Desfazer, guardando um instantâneo na memória: zerar histórico (some o 2º toque de confirmação), importar progresso, apagar anotação, apagar grifo, tirar "Ver depois". Sem Desfazer: o que já tem pulso de confirmação (copiar, exportar).
2. **Flashcards por etapa.** O construtor de cartões de passo de `escRender` vira função genérica `etapasHtml(esc, contar)`, usada pela home e pelos Flashcards (`contar` = nº de questões na home, nº de cartões nos Flashcards; cartão → questão via `c.q`, escopo via `idsDoEscopo`). Passos: Semestre → Matéria (com "Todas as matérias") → baralho (filtros de tipo, "só não vistos", misturar, o cartão). O filtro de área (`crdA`) só aparece quando a matéria é "Todas".
3. **Sequência.** Em `.q-hud`, depois de responder: "3 seguidas" a partir de 3 certas, `--mute`, `tabular-nums`; quebra ao errar; questão sem gabarito não conta nem quebra. Calculada a partir de `hist[id].t` das respostas da rodada (sem novo armazenamento). Tela de resultado mostra "Maior sequência: N".
4. **Preparo para o 10º.** (a) Botão Voltar do iPhone acompanha as etapas: `history.pushState` ao avançar na home e nos Flashcards, `popstate` volta um passo; fora das etapas, comportamento normal. (b) Revisão e Caderno respeitam o escopo, com uma faixa "9º semestre · Clínica Médica — Mudar" que leva à home. (c) Registro da prova do 10º pelo `tools/adicionar_prova.js` quando ele mandar (inclui `sw.js` FD e testes).

## Adiado (com gatilho)
- **Carregar provas por semestre.** Hoje as provas somam 708 KB (176 questões); com 2 semestres ~1,4 MB, aceitável no PWA em cache. Contagens dos cartões dependem de todas as questões estarem na memória. Gatilho: passar de ~3 MB ou o 3º semestre. Quando for, o pipeline precisa gravar `unicas` por matéria/semestre no catálogo.

## Teste e publicação
- Testes: `escopo.test.mjs` já cobre escopo; novos em `visual.test.mjs`/`ui_ids.test.mjs` para sequência (função pura em `nucleo.js`), ids novos e instantâneo/desfazer. Verificação no preview a 375px: fluxo dos Flashcards, Desfazer de cada ação, Voltar (history), faixa de escopo.
- Publicação: V. 1.5 (`APP_VERSION 2026-12-13.4`, `bq-shell-v31`, `BQB_V 1.5`, nota em `updates.json`), `checar_gabaritos`, push liberado para este app.
- Não verificável aqui: sensação real no iPhone (animação do aviso, gesto Voltar do Safari).
