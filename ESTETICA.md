> **Histórico.** Substituído por `DESIGN.md` (13/12/2026). Mantido só como registro das ondas 1–3; em conflito, vale o DESIGN.md.

# Estética do Banco de Questões — plano e regras (2026-12-09)

Base: V. 0.4 (75b159b). Referências: landonorris.com, messenger.abeto.co, igloo.inc, linear.app, stripe.com
(análise feita pelo Gemini a partir de fontes secundárias; ele não abriu os sites ao vivo).
Direção mantida: "folha de prova do internato", calma e clínica; Source Serif 4 + Atkinson Hyperlegible.

## O que pegamos de cada referência
- **Linear**: escada de superfícies (fundo → cartão → camada fixa), bordas de 1px, um acento só, feedback curto e seco.
- **Stripe**: tinta azul-marinho em vez de preto, `tabular-nums` em todo número, transição de 180ms com curva `cubic-bezier(.16,1,.3,1)`.
- **Lando Norris**: tracking fechado **só nos títulos** e respiro entre blocos densos.
- **Igloo**: dados de navegação na periferia (HUD discreto), centro limpo para o enunciado, halo contido na seleção.
- **Messenger**: interface silenciosa (barra que se recolhe ao ler), borda de "tinta" nos cartões.
- **Não copiar de nenhum**: WebGL/3D, scroll-jacking, neon, blur pesado, áudio, tracking negativo no texto corrido.

## Linha de mudanças

### Onda 1 — Higiene e tipografia (só CSS, risco quase nulo)
1. Títulos editoriais: `h1,h2,.area{letter-spacing:-.02em}`; números estáveis: `.topin #toptxt{font-variant-numeric:tabular-nums}`.
2. Enunciado sem buracos: `.stem{text-align:left;hyphens:manual}` (justificado + `--fz` alto abre buracos no celular).
3. Corrigir conflitos: apagar `.opt:hover` da linha 92 (o de `@media (hover:hover)` já cobre, e o solto prende o hover no toque);
   tirar o `transition` duplicado de `.opt`; **fundir** os dois `@media (max-width:420px)` de `.tabs` (126 e 215) — não apagar só um.
4. Foco completo: `:is(button,input,select,textarea,summary,[tabindex]):focus-visible{outline:3px solid var(--brand);outline-offset:2px}`.
5. Marcadas no sistema de tokens: trocar os hex fixos de `.tag.mktog[aria-pressed=true]` por `--warn/--warnbg/--warnink` e apagar as duas regras manuais de tema escuro.
6. Alvos ≥ 44px: `.upd`, `.btn.mini`, `.nb .nbh button`, `.kc .src button`, `details.imgd summary`, `.tag.mktog`, `.tag.hltog`.

### Onda 2 — Superfícies e feedback (só CSS)
7. Escada de 3 degraus: token `--elev` para `.foot` e `.hlbar`; `--sh` com `light-dark()` (hoje a sombra é marrom-clara também no escuro).
8. Borda levemente azulada: `--line:color-mix(in srgb,var(--brand) 14%,light-dark(#e4dfd7,#373d47))`.
9. Seleção com halo: `.opt.sel{box-shadow:0 0 0 3px color-mix(in srgb,var(--brand) 22%,transparent)}`; `.opt.dim{opacity:.56}` (não menos que .55).
10. Toque seco: `.x:active,.li:active,.crd:active{transform:scale(.985)}` (já zerado pelo `prefers-reduced-motion`).
11. Respiro fluido: `.opts{gap:clamp(10px,2.2vw,14px)}`, `.fb{margin-top:clamp(18px,4vw,24px)}`.

### Onda 3 — HUD e leitura silenciosa (CSS + pouco JS)
12. Cabeçalho da questão como HUD: envolver as tags do topo de `#quiz` em `.q-hud` (NOVA), metadados em `--mute`, menores, `tabular-nums`.
    Cuidado: maiúsculas + `--fz` alto alargam as tags; manter `flex-wrap`.
13. Barra superior que se recolhe ao rolar para baixo no enunciado e volta ao subir:
    `.top.is-hidden:not(:focus-within){transform:translateY(calc(-100% + 4px))}` — a `.bar` de progresso fica sempre visível;
    listener de scroll `passive:true`, só com `#quiz` ativo, desligado em `prefers-reduced-motion`.

## Como programar a estética (regras do sistema)
- **Nunca valor solto**: cor, sombra, raio, espaço, tamanho e duração saem de token. Cor sempre com `light-dark()`.
- **Espaço**: grade de 4px (`--sp-1..6`); entre blocos grandes, `clamp()`.
- **Tipo**: 7 graus (`--fs-xs..2xl`), todos × `--fz`. Tracking negativo só em Source Serif; texto corrido nunca.
- **Superfícies**: `--bg` (tela) → `--card` (blocos) → `--elev` (fixos/flutuantes). Sem #000/#fff em área de leitura.
- **Acento 90/10**: `--brand` só em CTA (`.btn.pri`), selecionado (`.opt.sel`, `aria-pressed`, `aria-selected`), progresso e foco.
  `--ok/--bad` só depois de corrigir.
- **Movimento**: 3 durações (120 toque, 180 estado, 280 entrada), 1 curva; animar só `transform`, `opacity`, cores e `box-shadow`.
- **Estados**: `:hover` só dentro de `@media (hover:hover)`; `:active` = `scale(.985)`; foco só por `:focus-visible`.

```css
:root{
--elev:light-dark(#ffffff,#303642);
--line:color-mix(in srgb,var(--brand) 14%,light-dark(#e4dfd7,#373d47));
--warn:light-dark(#b87d00,#d4a644);--warnbg:light-dark(#fff4d6,#3a2e10);--warnink:light-dark(#7a5200,#ffd277);
--sh:0 1px 2px light-dark(rgba(31,41,51,.06),rgba(0,0,0,.28)),0 8px 24px -12px light-dark(rgba(31,41,51,.14),rgba(0,0,0,.45));
--sp-1:4px;--sp-2:8px;--sp-3:12px;--sp-4:16px;--sp-5:20px;--sp-6:24px;
--r-sm:8px;--r-md:12px;--r-lg:16px;--r-pill:999px;
--fs-xs:calc(12.5px*var(--fz));--fs-sm:calc(14px*var(--fz));--fs-md:calc(15.5px*var(--fz));--fs-body:calc(17px*var(--fz));
--fs-lg:calc(19px*var(--fz));--fs-xl:calc(22px*var(--fz));--fs-2xl:calc(clamp(30px,6vw,44px)*var(--fz));
--t-snap:120ms;--t-fast:180ms;--t-base:280ms;--ease:cubic-bezier(.16,1,.3,1)}
```
(Acrescentar ao `:root` atual; os tokens de cor existentes ficam como estão.)

## Conferência a cada onda
Claro e escuro · `--fz` no máximo · celular 375px · teclado (Tab) · contraste ≥ 4,5:1 em `--mute` e `--warnink` ·
`node tools/checar_gabaritos.js` · regra de publicação do README (APP_VERSION, sw, BQB_V +0.1).
