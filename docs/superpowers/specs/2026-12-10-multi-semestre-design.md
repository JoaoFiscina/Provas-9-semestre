# Banco de Questões multi-semestre — design (2026-12-10)

Estado: **rascunho para aprovação do Fiscina**. Nada deste documento foi construído. Base: app V. 0.9 (sw bq-v25).
Origem: 4 análises paralelas do Gemini (referências de navegação, modelo de dados, pipeline, únicas/repetidas), conferidas contra o código por Claude.

## Intenção
Reunir as provas de todos os semestres num só app de estudo, navegável por **semestre → matéria → prova**, onde o padrão é treinar só as questões **únicas** e a prova nunca parece "incompleta" por causa das repetidas. As provas entram em ondas por um pipeline orquestrado (Claude coordena, Gemini executa), com extração dupla e conferência.

## Metas
- Navegação semestre → matéria → prova; a **matéria pertence à prova**.
- Repetidas: contam como única na prova mais antiga da matéria; nas outras ficam num bloco à parte, opcional.
- Progresso e código de importação por prova, matéria ou tudo (BQ3), sem quebrar BQ1/BQ2.
- Nada do que existe se perde: 176 questões, 135 flashcards, histórico, notas, grifos, marcadas.
- Entrada de provas por ondas, retomável quando a cota do Gemini acabar.

## Não-metas
- Sem backend, sem build obrigatório, sem bibliotecas externas.
- Sem divisão universal por grande área: só onde a matéria for a grande área (9º semestre).
- Sem gamificação pesada nem efeitos pesados (direção da V. 0.9 mantida).

## Restrições
Offline-first (iPhone/Safari), repositório público, Windows, Node 24 sem Python, `qpdf` disponível para fatiar PDF. Hoje ~3,4 KB por questão: 1 prova de 30 ≈ 100 KB; ~7.000 questões ≈ 24 MB (sem imagens).

## Abordagens consideradas
1. **Orquestrador em script + coordenador Claude por onda (escolhida).** Script Node roda os estágios com estado em arquivo (retomável); subagente Claude cuida só de divergências e devolve relatório curto.
2. Claude chamando Gemini direto, passo a passo: gasta contexto e não retoma sozinho. Descartada.
3. Gemini de ponta a ponta com leitura única: não cruza nada. Descartada.
Dados: um arquivo por prova + índice leve (escolhida) × arquivo único por semestre (pesado) × banco externo (fora das restrições).

## Modelo de dados
```
dados/catalogo.json                      índice leve (semestres → matérias → provas + contagens)
dados/provas/<semestre>/<materia>/<prova>.json   questões da prova
dados/flashcards/<semestre>/<materia>.json
img/provas/<provaId>/...
```
- **catalogo.json**: `{versao, semestres:[{n, nome, materias:[{id, nome, tipo:"disciplina"|"area", provas:[{id, titulo, periodo, ordem, arquivo, filtroArea?, total, unicas, repetidas, semGabarito, v}]}]}]}`. Matéria sem provas existe com `provas:[]` (aparece recolhida).
- **Prova**: `{id, semestre, materia, titulo, periodo, questoes:[...]}`. Questão = campos atuais (`id,n,s,o,g,gt,c,x,img,a,tm,k,ia`) + `dup` (grupo de repetida, opcional).
- **9º semestre (legado)**: as 3 provas integradas viram 3 arquivos, **sem mudar nenhum campo**. As 5 áreas viram 5 matérias do tipo `area`; cada matéria lista as provas 1–3 com `filtroArea` apontando para o mesmo arquivo. *(Minha escolha, conforme o Fiscina: nos últimos semestres a matéria pode ser a grande área.)*

## Identificadores
- **Legado preservado**: ids `1-1…3-116` e grupos `d0…d56` ficam como estão. `nkey(q) = q.dup ?? (q.d!=null ? 'd'+q.d : q.id)`. **Zero migração de localStorage.** *(Minha escolha; simplifica a proposta do Gemini, que reescrevia todas as chaves.)*
- **Provas novas**: questão `<provaId>.q<seq>` (seq fixo na ingestão; o número impresso pode vir vazio). Grupo `dup` = `g_` + 8 hex do hash do enunciado normalizado da questão fundadora **+ id da matéria** (não muda depois de publicado).

## Únicas × repetidas
- Escopo do grupo: **a matéria**. A mesma questão em matérias diferentes não se funde (cada matéria tem seu dono); pode haver "também caiu em…" informativo depois. *(Minha escolha.)*
- **Dono derivado em execução**, não gravado: dentro da matéria, ordena as provas por `ordem` (período crescente) e o dono é a primeira ocorrência. Prova mais antiga que chega depois muda só o rótulo; progresso é por grupo, então nada se perde.
- `ordem` vem do período informado pelo Fiscina (ex.: 2024.2); sem período, usa a ordem de cadastro.
- Anulada/sem gabarito: segue a regra do dono, conta como feita para fechar 100%, fica fora do % de acerto.
- Quase igual com alternativa/gabarito diferente: não funde.
- **Contagem à vista**: "30 questões = 18 únicas + 12 repetidas (10 já feitas em provas anteriores)". Barra por prova: feitas/total, onde repetida conta como feita se qualquer cópia do grupo na matéria foi feita; subtítulo explica. Selo "Completa" a 100%.
- Refazer repetida grava na questão tentada; vale o registro mais recente do grupo, conta uma vez na matéria.
- Progresso da matéria/semestre = grupos únicos feitos / grupos únicos.

## Progresso e código
- Armazenamento atual mantido (`hist` por id; notas/marcadas por `nkey`).
- **BQ3**: `{v:3, s:{t:"all|sem|mat|prv", id}, h, n, g, c, k}`; exporta só o escopo; mescla sem apagar o que está fora do escopo ("vale a mais recente"); marcadas com marca de remoção para poder desmarcar. BQ1/BQ2 importam como `all`; export passa a ser BQ3.
- **Correção obrigatória**: hoje `decode` descarta respostas cujo id não está carregado (`index.html:424`, `:426`). Com carga sob demanda isso apagaria progresso: passar a validar o id pelo formato/catálogo, não por `byId`.

## Navegação e telas (referências: Apple Books/Podcasts, AnkiMobile, Khan Academy, Notion/Linear, AMBOSS/Osler)
- **Pilha de 3 telas** (proposta A do Gemini): Semestres (grade 2 colunas) → Matérias do semestre (lista) → Provas da matéria (lista). Rotas em `location.hash` (`#/s9/pediatria/p1`) para o Voltar do Safari.
- "Continuar" fixo no topo; migalha clicável; matérias/semestres sem prova agrupados em `<details>` esmaecido, sem parecer erro.
- Cartão de prova: título/período, `feitas/total`, barra 4px, `18 únicas + 12 repetidas`. Botões: **Fazer únicas (N)**; bloco recolhível **Repetidas de provas anteriores** com **Incluir repetidas** e **Só as pendentes**.
- A configuração atual de treino (Quais questões, ordem aleatória, etc.) passa a viver dentro da matéria/prova; Aparência e Progresso vão para "Mais". Abas Revisão, Caderno e Flashcards ganham escopo (matéria atual por padrão, com seletor para semestre ou tudo).
- Visual: tokens e regras do `ESTETICA.md`; alvos ≥ 44px; contadores com `tabular-nums`.

## Pipeline de ondas
Ondas = lotes de provas de um semestre. Orquestrador `pipeline/onda.mjs` com estado em `staging/<onda>/estado.json` (gravação atômica, retomável, 3 tentativas por lote, pausa e `retomar_apos` quando a cota de 5 h acabar).
1. **Preparação** (script + `qpdf`): fatia em lotes de 3–5 páginas com 1 de sobreposição; `.docx` por XML. Metadados (semestre, matéria, período) vêm do Fiscina.
2. **Dupla extração A/B** (Gemini, leitura, 3–4 em paralelo): leituras independentes, ordem de campos trocada no prompt; saída JSON com `g_letra`, `g_evidencia`, `g_confianca`.
3. **Cruzamento** (script): alinha por página + similaridade; diverge qualquer diferença em gabarito, nº de alternativas, figura/tabela, números/negações ou > 2% de texto. Claude resolve ruído trivial; o Fiscina olha a página nos casos clínicos/gabarito.
4. **Gabarito cego** (Gemini verificador, só vê a página): 3 votos (A, B, verificador); só passa com 3/3 e confiança alta; o resto vai para conferência humana na imagem. A correção por IA nunca altera `g`: se discordar, grava `alerta_gabarito`.
5. **Repetidas**: normaliza, 3-gramas de palavras; ≥ 0,92 repetida (alerta se `g` diverge); 0,75–0,91 faixa cinzenta decidida pelo coordenador; < 0,75 nova. Fixa `dup`; nunca altera `dup` já publicado.
6. **Enriquecimento** (só únicas novas): `ia`, `a`, flashcards.
7. **Codificação/publicação**: gera `catalogo.json`, provas, flashcards, `updates.json`, `sw.js` e roda `tools/checar_gabaritos.js` (estendido) e testes.
Coordenador devolve `relatorio.json` curto: `{onda, status, provas, questoes, pendencias_humano, cota, staging_pronto}`.
Orquestração: gestor (Claude) → coordenador (subagente Claude por onda) → workers Gemini via `agy.ps1`. Edição de arquivos só em staging, conferida por diff antes de copiar.

## Fases
- **F0 Piloto**: 1 prova real do Fiscina passa pelo pipeline inteiro, sem tocar no site. Valida leitura do gabarito marcado e numeração (hoje não testados).
- **F1 Dados**: dividir as 176 questões em arquivos, criar `catalogo.json`, `sw.js` em duas camadas (`bq-shell`, `bq-data`), testes de paridade. UI inalterada.
- **F2 Navegação**: 3 telas, tela da prova, únicas/repetidas.
- **F3 Progresso**: BQ3, escopo nas demais abas, correção do `decode`, "Baixar offline" por matéria/semestre.
- **F4 Escala**: ondas semestre a semestre.
F0/F4 (pipeline) é independente de F1–F3 (app) e pode andar em paralelo.

## Testes que provam que nada se perdeu
1. Paridade: 176 questões e 135 flashcards idênticos aos de hoje, 57 grupos, cada um com exatamente 1 dono; ids `1-13`, `1-26`, `3-26` (correções de gabarito) intactos.
2. Round-trip BQ1/BQ2/BQ3 com nenhuma prova carregada: nenhuma resposta, nota, grifo, marcada ou flashcard se perde.
3. Prova sintética mais antiga entra depois: nenhum `id`/`dup` muda; só o dono muda; progresso e notas preservados.
4. Contagens: P1 30 feitas + P2 18 únicas feitas ⇒ P2 mostra 30/30 (100%) e matéria 48/48.
5. Offline no iPhone/Chrome emulado: prova aberta uma vez abre sem rede; atualização do app preserva o cache de dados.

## Riscos
- Cache do iOS (~50 MB por origem): limitar "baixar offline" e avisar tamanho.
- Marcação do gabarito nas imagens pode ser ambígua (círculo, cor): decidir no piloto.
- Repositório público: todas as provas ficam públicas (decisão do Fiscina; já é assim com as 3 atuais).
- Cota do Gemini: ~33 mil tokens por chamada de leitura; planejar ondas e retomar.

## Pendências do Fiscina
1. Período/ordem das provas 1, 2 e 3 do 9º (updates cita 2024.2 e 2025.1, sem dizer qual é qual).
2. Primeira prova para o piloto (F0) e, de preferência, uma de matéria simples.
3. Confirmar: 9º semestre com as 5 áreas como matérias; escopo das repetidas = matéria.
