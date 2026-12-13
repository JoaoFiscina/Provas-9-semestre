# Visual, menu em etapas e Ajustes — design (V. 1.2)

Status: aguardando aprovação do Fiscina.

## Intenção
Fazer o app parecer mais vivo e mais simples de começar: confirmações que se veem, elástico ao puxar a tela e uma home que mostra só o próximo passo.

## Metas
1. **Pulse de confirmação**: toda ação que confirma algo (copiar, importar, salvar, marcar, zerar) mostra que foi feita, em ≤ 450 ms, sem mover o layout.
2. **Rubberband próprio** nos limites de rolagem, igual em todas as telas, inclusive as curtas (o iOS só faz elástico nativo quando a página rola).
3. **Home em etapas**: semestre → matéria → (prova, filtro, Começar). Cada etapa só aparece depois da anterior.
4. **Ajustes**: botão na home abre uma tela com as opções gerais.

## Não-metas
- Vibração (iOS Safari não tem `navigator.vibrate`).
- Botão Voltar do Safari acompanhando as etapas (continua pendência conhecida).
- Mexer nas outras abas além do pulse e do elástico.

## Abordagens consideradas
- Rubberband A (só nativo, forçando rolagem): descartada, inconsistente e sem ajuste. **B (elástico próprio por JS): escolhida pelo Fiscina.**
- Ajustes como folha por baixo × tela própria: **tela própria** (minha escolha; cabem quatro blocos longos, e o Voltar fica óbvio).

## Design

### 1. Pulse (`confirmar(el, rotulo)`)
- Pressionar: `scale(0.97)` em `:active`, 140 ms, ease-out `cubic-bezier(.23,1,.32,1)`.
- Confirmar: rótulo troca por "✓ <rótulo>" (blur 2 px na troca), ✓ desenhado por `stroke-dashoffset` (280 ms), halo verde via pseudo-elemento (`transform` 1→1.2 e `opacity` .35→0, 450 ms, uma vez). Volta ao rótulo original após 1,6 s. Chamar de novo reinicia. Só anima `transform`/`opacity`.
- Onde: Copiar código, Importar, Zerar histórico (passo final), Copiar caderno/relatório, Grifar copiado, "Salvo." da anotação, Marcar questão.
- Texto de apoio (`.msg`) continua; o pulse é adicional.
- `prefers-reduced-motion`: sem halo nem desenho; fica ✓ estático e cor (a regra global já zera animações).

### 2. Rubberband (`elastico`)
- `html{overscroll-behavior-y:none}` para o nativo não brigar.
- Em `touchstart/move/end` no documento. Engata só se a rolagem está no topo e o dedo desce, ou no fim e o dedo sobe. Ignora multitoque, toques em `textarea`/`input`, seleção de texto/grifo e áreas roláveis internas.
- Deslocamento com atrito crescente: `d = max·(1 − 1/(dedo·0.55/max + 1))`, `max = 110 px`. Aplicado como `transform: translateY` no contêiner principal (`main` + abas), nunca na barra superior fixa nem no rodapé.
- Soltar: transição 450 ms `cubic-bezier(.32,.72,0,1)` de volta a 0. Se o dedo volta antes de soltar, o elástico segue o dedo (interrompível).
- Escuta `touchmove` como não passiva só enquanto engatado (para não custar rolagem normal).
- Desligado com reduzir movimento.

### 3. Home em etapas
- `etapa(ESC)` (função pura em `js/nucleo.js`): 0 sem semestre, 1 com semestre, 2 com matéria. Provas só aparecem na etapa 2.
- Etapa 0: só a lista de semestres (+ nota "Ainda sem provas…"). Etapa 1: caminho + matérias. Etapa 2: caminho + provas ("Todas" por padrão), "Quais questões", estatísticas e **Começar**.
- Entrada de cada bloco novo: 220 ms ease-out, `translateY(8px)`→0 e opacidade, escalonada 40 ms. Ao abrir o app com escopo salvo, aparece direto, sem animação.
- Card "continuar sessão" e avisos continuam no topo.
- Minha escolha: "Esconder questões repetidas" fica em Ajustes (global), com a nota de contagem continuando na etapa 2.

### 4. Ajustes
- Botão ⚙ no canto superior direito do cabeçalho da home (alvo ≥ 44 px, `aria-label="Ajustes"`).
- Nova seção `#aju` (como as abas, mas fora da barra de abas): título, botão "‹ Voltar", e os blocos que hoje são acordeões: **Opções do treino**, **Aparência**, **Seu progresso** (barras, exportar, importar, zerar). Abertos, sem acordeão.
- Só a home tem o botão.

## Restrições
- Versão: `APP_VERSION` + `updates.json`, `bq-shell-v28`, `BQB_V='1.2'`, nota "Mais vivo e mais simples".
- Sem regressão: progresso, importação/exportação e ids intactos; testes existentes passam; `checar_gabaritos` 0 erros.
- Contraste e alvos de toque ≥ 44 px; foco visível no ⚙ e no Voltar.

## Verificação
- Testes unitários: `etapa()`, fórmula do elástico (monotônica, ≤ max), `confirmar` reinicia sem acumular timers.
- Navegador a 375 px: etapas aparecem em ordem, Ajustes abre/fecha, pulse em Copiar código, console limpo, reduzir movimento.
- Elástico: só confirmável de verdade no iPhone; no preview, emulação de toque. Limite declarado.

## Fica com quem constrói
Tons exatos do halo, tamanho do ⚙, microtextos dos rótulos.
