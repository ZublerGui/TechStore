// Dono: lead. Teammates pedem mudanças por mensagem.
import { defineConfig, fontProviders } from 'astro/config';

// Publicação (README, "Como publicar"): o GitHub Pages builda com BASE_PATH=/TechStore; local e túnel ficam na raiz.
// SITE_URL é o endereço canônico com a subpasta (canonical e og:url/og:image), o mesmo nos dois builds: o GitHub Pages.
const SITE_URL = process.env.SITE_URL || 'https://zublergui.github.io/TechStore';
const BASE_PATH = process.env.BASE_PATH || '/';

export default defineConfig({
  site: SITE_URL,
  base: BASE_PATH,
  trailingSlash: 'ignore',
  build: { inlineStylesheets: 'auto' },
  // Shiki usa style inline, incompatível com CSP. Não há blocos de código no site.
  markdown: { syntaxHighlight: false },
  // Fontes self-hosted (seção 7). Display: Anybody (wght 100–900, wdth 50–150). Mono: Martian Mono.
  // Preload só da display, feito no BaseLayout: <Font cssVariable="--font-display" preload />.
  fonts: [
    {
      provider: fontProviders.google(),
      name: 'Anybody',
      cssVariable: '--font-display',
      weights: ['100 900'],
      styles: ['normal'],
      subsets: ['latin'],
      fallbacks: ['sans-serif'],
      options: { experimental: { variableAxis: { wdth: [[50, 150]] } } },
    },
    {
      provider: fontProviders.google(),
      name: 'Martian Mono',
      cssVariable: '--font-mono',
      weights: ['100 800'],
      styles: ['normal'],
      subsets: ['latin'],
      fallbacks: ['monospace'],
      options: { experimental: { variableAxis: { wdth: [[75, 112.5]] } } },
    },
  ],
  // CSP (seção 3): testado na QA. Se GSAP/Three quebrarem, desligar com justificativa no PLAN.md.
  // 'wasm-unsafe-eval': o decoder meshopt do GLB (gltfpack) compila WebAssembly. Libera só WASM,
  // não eval()/new Function (risco 4 do PLAN, 05/12/2026).
  security: {
    csp: {
      scriptDirective: { resources: ["'self'", "'wasm-unsafe-eval'"] },
    },
  },
});
