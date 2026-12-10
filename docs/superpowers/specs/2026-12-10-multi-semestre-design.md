# Banco de Questões multi-semestre — design (2026-12-10)

Estado: **rascunho para aprovação do Fiscina**. Nada deste documento foi construído. Base: app V. 0.9 (sw bq-v25).
Revisado pelo conselheiro em 10/12/2026; os pontos dele foram conferidos no código e incorporados abaixo. Recomendação dele (e minha): **começar pela F0**, que não arrisca o progresso de ninguém e pode mudar o modelo.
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
- **catalogo.json**: `{versao, semestres:[{n, nome, materias:[{id, nome, tipo:"disciplina"|"area", provas:[{id, titulo, periodo, ordem, arquivo, filtroArea?, total, unicas, repetidas, semGabarito, v}]}]}]}`. Matéria sem provas existe com `provas:[]` (aparece recolhida). Cada matéria leva também `grupos:{<gk>:[ids das cópias]}`: é o que permite saber que uma repetida já foi feita sem carregar as outras provas (o catálogo só com contagens não bastaria).
- **Prova**: `{id, semestre, materia, titulo, periodo, questoes:[...]}`. Questão = campos atuais (`id,n,s,o,g,gt,c,x,img,a,tm,k,ia`) + `dup` (grupo de repetida, opcional). **`a` (área) é obrigatório na ingestão**: o relatório "O que errei" ordena por `q.a` e travaria sem ele. **`p` (nº da prova) sai do formato novo**: os rótulos ("Prova 1 · Questão 3", "Também na Prova…") passam a vir de uma função de rótulo alimentada pelo catálogo; hoje `q.p` é usado em 17 pontos do `index.html`.
- **9º semestre (legado)**: as 3 provas integradas viram 3 arquivos, **sem mudar nenhum campo**. As 5 áreas viram 5 matérias do tipo `area`; cada matéria lista as provas 1–3 com `filtroArea` apontando para o mesmo arquivo. *(Minha escolha, conforme o Fiscina: nos últimos semestres a matéria pode ser a grande área.)*

## Identificadores
- **Legado preservado**: ids `1-1…3-116` e grupos `d0…d56` ficam como estão. **Zero migração de localStorage** (nenhuma chave salva depende da prova). Uma **única função `gk(q)`** (`q.dup ?? (q.d!=null ? 'd'+q.d : q.id)`) passa a ser a chave de grupo em todo o app. Hoje `q.d` é lido direto em 7 lugares (`grp` 389, filtro de repetidas 396/399, Revisão 503 com chave diferente, `nkey` 567, `dupTags` 707, 727); sem trocar todos, questões novas com `dup` ficariam soltas e duplicadas. Teste que falha se `q.d` aparecer fora de `gk`. *(Minha escolha; simplifica a proposta do Gemini, que reescrevia todas as chaves.)*
- **Provas novas**: questão `<provaId>.q<seq>` (seq fixo na ingestão; o número impresso pode vir vazio). Grupo `dup` = `g_` + 8 hex do hash do enunciado normalizado da questão fundadora **+ id da matéria** (não muda depois de publicado).

## Únicas × repetidas
- Escopo do grupo: **a matéria**. A mesma questão em matérias diferentes não se funde (cada matéria tem seu dono); pode haver "também caiu em…" informativo depois. *(Minha escolha.)*
- **Dono derivado em execução**, não gravado: dentro da matéria, ordena as provas por `ordem` (período crescente) e o dono é a primeira ocorrência. Prova mais antiga que chega depois muda só o rótulo; progresso é por grupo, então nada se perde.
- `ordem` vem do período informado pelo Fiscina (ex.: 2024.2); sem período, usa a ordem de cadastro. **Caso real**: a Prova 3 (116 questões) contém todas as 30 da P1 e 29 das 30 da P2 (conferido nos dados). Com P1 < P2 < P3, a P3 vira quase só repetidas, o que é o esperado; se a P3 fosse tratada como a mais antiga, a P1 apareceria com zero únicas. Por isso o período é dado obrigatório.
- Escopo por matéria conferido: os 57 grupos atuais ficam todos dentro de uma única área, então nenhum se divide.
- Anulada/sem gabarito: segue a regra do dono, conta como feita para fechar 100%, fica fora do % de acerto.
- Quase igual com alternativa/gabarito diferente: não funde.
- **Contagem à vista**: "30 questões = 18 únicas + 12 repetidas (10 já feitas em provas anteriores)". Barra por prova: feitas/total, onde repetida conta como feita se qualquer cópia do grupo na matéria foi feita; subtítulo explica. Selo "Completa" a 100%.
- Refazer repetida grava na questão tentada; vale o registro mais recente do grupo, conta uma vez na matéria.
- Progresso da matéria/semestre = grupos únicos feitos / grupos únicos.

## Progresso e código
- Armazenamento atual mantido (`hist` por id; notas/marcadas por `nkey`).
- **BQ3**: `{v:3, s:{t:"all|sem|mat|prv", id}, h, n, g, c, k}`; exporta só o escopo; mescla sem apagar o que está fora do escopo ("vale a mais recente"); marcadas com marca de remoção para poder desmarcar. BQ1/BQ2 importam como `all`; export passa a ser BQ3.
- **Correção obrigatória**: hoje `decode` descarta respostas, **anotações** e grifos cujo id não está carregado (`index.html:424`, `:425`, `:426`). Com carga sob demanda isso apagaria progresso: validar o id pelo catálogo nas três linhas. Outros pontos que ficam "cegos" sem as provas carregadas (retomar rodada 528/532, Caderno 635–636, O que errei 657, Revisão 503, "Ver a questão" do flashcard 491, Atualizações 696) entram no escopo da F3.
- Correção de texto: o **histórico é gravado por id** de questão (419, 760), não por grupo. "Progresso por grupo" é leitura via `lastOf`/`gk` usando `grupos` do catálogo.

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
4. **Gabarito cego** (Gemini verificador, só vê a página): 3 votos (A, B, verificador); só passa com 3/3 e confiança alta; o resto vai para conferência humana na imagem. **Ressalva do conselheiro**: os 3 votos vêm do mesmo modelo lendo a mesma imagem, então não são independentes e 3/3 não prova nada sozinho. Por isso, no piloto, o Fiscina confere 100% dos gabaritos para medir o erro real antes de confiar no 3/3. Se o gabarito vier numa folha separada, o verificador precisa recebê-la. A correção por IA nunca altera `g`: se discordar, grava `alerta_gabarito`.
5. **Repetidas**: normaliza, 3-gramas de palavras; ≥ 0,92 repetida (alerta se `g` diverge); 0,75–0,91 faixa cinzenta decidida pelo coordenador; < 0,75 nova. **Só vale como repetida se as alternativas, os números e as negações ("não", "exceto") forem idênticos**: o corte de 0,92 olhando só o enunciado deixaria passar um caso clínico com um valor trocado. Fixa `dup`; nunca altera `dup` já publicado. **Numerar as questões e deduplicar a página de sobreposição entre lotes antes desta etapa**, senão a sobreposição gera duplicatas falsas.
6. **Enriquecimento** (só únicas novas): `ia`, `a`, flashcards.
7. **Codificação/publicação**: gera `catalogo.json`, provas, flashcards, `updates.json`, `sw.js` e roda `tools/checar_gabaritos.js` (estendido) e testes.
Coordenador devolve `relatorio.json` curto: `{onda, status, provas, questoes, pendencias_humano, cota, staging_pronto}`.
Orquestração: gestor (Claude) → coordenador (subagente Claude por onda) → workers Gemini via `agy.ps1`. Edição de arquivos só em staging, conferida por diff antes de copiar.

## Fases
- **F0 Piloto**: 1 prova real do Fiscina passa pelo pipeline inteiro, sem tocar no site. Valida leitura do gabarito marcado e numeração (hoje não testados).
- **F1 Dados (refatoração, sem mudar o que o usuário vê)**: função `gk()` única, função de rótulo no lugar de `q.p`, `decode` validando pelo catálogo, as 3 provas carregadas no início (a carga sob demanda só entra quando o índice `grupos` existir), `catalogo.json`, `sw.js` em duas camadas (`bq-shell`, `bq-data`; o `sw.js` atual apaga todo cache com outro nome), testes de paridade.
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

### Resultado do piloto F0 (10/12/2026)
Provas 1 (30 q, 2025.1), 2 (30 q, 2024.2) e 3 (116 q, só imagens) do 9º, extraídas com Gemini (A/B + verificação) e medidas contra o `questoes.json` verificado.
- **Gabarito: os PDFs são capturas de revisão de tentativa do Moodle.** A alternativa marcada com visto verde é a escolha do ALUNO, não a chave. A chave só aparece como texto "A resposta correta é: …". Regra adotada nos prompts: (a) texto de resposta correta → letra pela alternativa citada; (b) gabarito impresso; (c) null; visto verde sozinho = dica fraca (confiança no máximo "media", vai para revisão humana). Piloto v2: regra (a)/(b) 53/53 certas (alta); dica verde 82/86 certas (todas em pendencias_humano); sem marca 6/116 (null). Todo gabarito errado ou null caiu em pendencias_humano.
- **Números v1 → v2 (P1 / P3):** enunciado exato 96,7 → 96,7 / 81,9 → 81,9; alternativas 96,7 → 96,7 / 87,9 → 86,2; gabarito certo 96,7 → 96,7 / 97,4 → 94,8 (v1 já contava null=null como certo); P2 (v1) 100/100/100. P1 só errou a Q29 (alternativas do feedback do Moodle lidas como alternativas). P3 (imagens) erra dígitos (95→85, 93cc→53cc), "corrige" erros de digitação do PDF e vaza "Escolha uma opção:"; não chega a 98% exato com dois leitores.
- **Taxa de captura (a métrica que importa):** erros de texto/alternativa de P3 em que A e B discordam: v1 49%; v2 com comparador enxuto de números (com sinal, número e unidade) 22/37 = 59% (ortografia 8/18, dígito 5/9). Os outros 16 têm A e B concordando e errados (silenciosos). Divergências de texto/números agora viram `pendencias_humano` (P3: 22 texto + 16 números; antes só gabarito). Um comparador mais solto dava 84%, mas por ruído.
- **Questões duplicadas (118 vs 116):** causa era a sobreposição de 1 página entre lotes: a mesma página lida duas vezes com dígito diferente virava duas questões. Corrigido (funde leituras de lotes diferentes e registra divergência).
- **Status real do agy:** `agy.ps1` devolve `status: "SUCCESS"` (não "SUCESSO"); campos `resposta`, `segundos`, `tokens`, `erro`.
- **Texto do erro de cota: ainda DESCONHECIDO.** Nenhum erro de cota ocorreu em ~110 chamadas (a regex em `lib/gemini.mjs` continua um palpite); registrar na primeira ocorrência.
- **Custo:** v2 (P1+P3, 38 chamadas) = 864 mil tokens e ~70 min de agy acumulados (31 min de relógio, paralelo 3); ~23 mil tokens por chamada, ~42 mil nas imagens de P3. Ondas grandes precisam de planejamento de cota.

## Pendências do Fiscina
1. Período/ordem das provas 1, 2 e 3 do 9º (updates cita 2024.2 e 2025.1, sem dizer qual é qual).
2. Primeira prova para o piloto (F0) e, de preferência, uma de matéria simples.
3. Confirmar: 9º semestre com as 5 áreas como matérias; escopo das repetidas = matéria.
