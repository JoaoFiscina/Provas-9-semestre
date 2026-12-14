# Auditoria das provas do 3º ao 7º semestre (14/12/2026)

Origem: pasta `PROVAS BAHIANA` (15 PDFs). Cópias de trabalho em `scratchpad/prov/pNN.pdf`. Manifesto do pipeline: `staging/outros/manifesto.json`.

## Inventário

| Id | Semestre / matéria | Arquivo | Pág. | Tipo | Gabarito | Situação |
|---|---|---|---|---|---|---|
| p01 | 3º Semiologia | semio 3 semestre | 8 | fotos de tela anotadas à mão (3 col./pág.) | ✓ verde visível | extrair (1 pág./lote) |
| p02 | 3º Anatomia regional (Topo) | ANATOMIA REGIONAL - QUESTÕES | 17 | slides com itens **V/F** por caso | ✓/✗ do aluno (V/F do gabarito = resposta ou oposto) | **decisão de formato** |
| p03 | 4º Biofunção | Avaliação integrada Fisio/Semio 2024.1 (revisão AVA) | 21 | texto, 30 questões | "A resposta correta é" em 30/30 | extrair |
| p04 | 4º Biofunção | mesma prova, outro PDF | 22 | texto idêntico ao p03 | — | **duplicata**, não extrair (usar só p/ conferir) |
| p05–p08 | 5º Clínica Integrada I | AV1, AV2, AV3, AV4 (2023–24) | 8/7/5/13 | fotos de tela, anotações | ✓ verde / "sua resposta está correta" | extrair (1 pág./lote) |
| p09 | 6º Clínica Integrada II | 2ª avaliação teórica (revisão AVA) | 11 | texto, 20 questões | "resposta correta" 19/20 | extrair |
| p10 | 6º Clínica Integrada II | Avaliação integrada – 2ª (grupo C1) | 10 | texto, 20 questões | **sem** "resposta correta"; 8 questões erradas pelo aluno | extrair; gabarito das 8 erradas fica pendente (humano) |
| p11 | 6º RCBE | Prova RCBE 2025.2 – gabarito comentado | 7 | texto, 14 questões, comentário embutido | só no comentário | **decisão de formato** |
| p12 | 6º SIS | Mini-teste 19/05 | 12 | texto, 10 questões (associação/ordem) | marcações de correção | **decisão de formato** |
| p13 | 7º Clínica Integrada III | Avaliação T1 2026 | 35 | texto, 25 questões | "resposta correta" 24/25 | extrair |
| p14 | 7º Clínica Integrada III | Avaliação 2026.2 | 22 | texto, ~37 itens (várias partes por caso) | "resposta correta" 20 | extrair (conferir questões em partes) |
| p15 | 7º ECG | Prova B 2026.2 | 22 | texto + ECGs (19 MB), 20 questões | **nenhuma** (status "Completo", nota 8,5) | extrair; sem gabarito (nota 8,5 = 17 certas, mas não diz quais) |

## Riscos e regras que valem para todas
- São revisões de tentativa do Moodle ou fotos de tela do aluno: o gabarito vem do "A resposta correta é", do ✓ verde ou de "Correto" + alternativa marcada. Onde a questão foi errada e não mostra a certa, **não há gabarito** → vai como "sem gabarito" (o app já suporta), nunca chute.
- Há dados do aluno nos cabeçalhos (nome, datas, nota): não entram no banco.
- Fotos com anotação manual: o pipeline lê o texto, ignora riscos; conferência visual por amostra (≥ max(10, 10 %), priorizando números, doses e unidades).
- Questões com imagem (ECG p15, raios-X p05 etc.): extrair o recorte com pdfjs (`scratchpad/render/v.mjs`) para `img/`.
- Repetidas entre provas da mesma matéria: o `adicionar_prova.js` agrupa sozinho.

## Decisões de formato pendentes (p02, p11, p12)
O app só entende questão com alternativas a–e. Opções: (a) cada item V/F vira uma questão de 2 alternativas (V/F); (b) o caso vira uma questão "assinale a sequência" com alternativas de combinações; (c) deixar de fora. Recomendação: (a) para p02 e p12; p11 extrair como múltipla escolha com a resposta tirada do comentário (conferência humana).

## Pipeline
`node pipeline/onda.mjs staging/outros/manifesto.json --paralelo 3` (84 lotes × 2 extrações + verificação cega). Retomável: estado em `staging/outros/estado.json`; lote com erro volta com `status:"error"` apagado.

## Resultado da 1ª subida (V. 1.9, 15/12/2026)
Duas leituras independentes (Gemini A + Haiku H), cruzadas por enunciado; gabarito só entra se confirmado (dupla leitura, ou leitura única do ✓/"sua resposta está correta" com amostra visual conferida). Subiram **215 questões**: Semiologia 18, Biofunção 24, CI I 123 (AV1 35, AV2 30, AV3 21, AV4 37), CI II 30, CI III 40.
Ficaram de fora (precisam de ação): questões com figura sem recorte (Biofunção 4, AV1 4, AV4 4, CI II-b 4, CI III 2026.2 2), sem gabarito visível (CI II-b 8, AV4 4, Semiologia 1, CI II-a Q12 com duas certas), alternativas divergentes entre as leituras (Semiologia 6, AV2 4, Biofunção 2, AV1 1), **ECG inteiro** (20 questões, sem gabarito, 17 com ECG), e as provas de formato especial (Anatomia regional V/F, SIS associação, RCBE). Os consolidados estão em `staging/outros/<prova>/consolidado_final.json`.
