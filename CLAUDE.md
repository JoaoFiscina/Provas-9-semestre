# Banco de Questões 9º semestre (PWA)

- **Design:** leia `DESIGN.md` antes de mexer em CSS, tela ou animação. Valores vêm do `:root` de `index.html`; o DESIGN.md só cita nomes de token.
- **Testar:** `node --test "tools/testes/**/*.test.mjs" "pipeline/test/**/*.test.mjs"` (a forma com pasta não funciona) e `node tools/checar_gabaritos.js` (0 erros).
- **Publicar** (cada publicação sobe tudo junto): `APP_VERSION` (= `version` do `updates.json`), nome do cache do shell em `sw.js` (`bq-shell-vN`), `BQB_V` (+0,1) e uma nota em `updates.json`. Push liberado neste app pelo Fiscina; verificar no site no ar depois.
- **Dados:** provas novas entram por `node tools/adicionar_prova.js` (ver README); `questoes.json` é legado e deve igualar as questões legadas de `dados/`.
- **Armadilhas:** o SW só registra em https; arquivos têm fim de linha CRLF (edições por regex precisam tratar `\r?\n`); nunca incluir dado identificável de paciente.
- **Specs e planos:** `docs/superpowers/` (design multi-semestre e design visual de 13/12/2026).
