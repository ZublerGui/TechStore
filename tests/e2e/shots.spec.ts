// Screenshots do marco (QA_SHOTS=m2). Não roda no `test:e2e` normal. Saída: docs/qa/<marco>/*.jpg
import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const MARCO = process.env.QA_SHOTS;
test.skip(!MARCO, 'defina QA_SHOTS=<marco> (ex.: m2)');
test.skip(({ browserName }) => browserName !== 'chromium', 'screenshots só no Chromium');

const dir = `docs/qa/${MARCO}`;
const T = [[390, 844], [768, 1024], [1440, 900]] as const;
const foto = (page: Page, nome: string) => page.screenshot({ path: `${dir}/${nome}.jpg`, type: 'jpeg', quality: 80 });

test.beforeAll(() => mkdirSync(dir, { recursive: true }));

for (const [w, h] of T) {
  test(`home ${w}`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: w, height: h });
    await page.goto(w >= 600 ? '/?motion=completo' : '/');
    await page.waitForTimeout(2500);
    await foto(page, `home-topo-${w}`);
    for (const [cap, nome] of [['explosao', '01-explosao'], ['montagem', '02-montagem'], ['camadas', '03-camadas'], ['menor-preco', '05-menor-preco']] as const) {
      const el = page.locator(`[data-capitulo="${cap}"]`).first();
      await el.scrollIntoViewIfNeeded();
      const box = await el.boundingBox();
      const y = await page.evaluate((b) => window.scrollY + (b?.y ?? 0), box);
      await page.evaluate((yy) => window.scrollTo(0, yy + 200), y);
      await page.waitForTimeout(1500);
      await foto(page, `home-${nome}-${w}`);
    }
  });
  test(`loja ${w}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto('/placas-de-video'); await page.waitForLoadState('networkidle'); await foto(page, `placas-de-video-${w}`);
    await page.goto('/produto/amd-ryzen-5-5500'); await page.waitForLoadState('networkidle');
    await page.locator('table.pcmp__tabela').scrollIntoViewIfNeeded(); await foto(page, `produto-precos-${w}`);
    await page.addInitScript(() => localStorage.setItem('techstore:cart:v1', JSON.stringify({ v: 1, itens: [{ id: 'amd-ryzen-5-5500', qtd: 1 }, { id: 'msi-pro-a620m-b-evo', qtd: 1 }, { id: 'kingston-nv3-1tb', qtd: 1 }] })));
    await page.goto('/carrinho'); await page.locator('cart-page table').waitFor(); await foto(page, `carrinho-${w}`);
    await page.goto('/busca?q=ryzen'); await page.locator('.bsc__item').first().waitFor(); await foto(page, `busca-ryzen-${w}`);
  });
  test(`estados ${w}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto('/processadores?marca=AMD&socket=LGA1700'); await page.waitForLoadState('networkidle'); await foto(page, `listagem-vazia-${w}`);
    await page.goto('/produto/gigabyte-rx-9060-xt-gaming-oc-16g'); await page.waitForLoadState('networkidle');
    await page.locator('table.pcmp__tabela').scrollIntoViewIfNeeded(); await foto(page, `produto-esgotado-${w}`);
    await page.goto('/carrinho'); await page.waitForLoadState('networkidle'); await foto(page, `carrinho-vazio-${w}`);
    await page.goto('/busca?q=zzzxyz'); await page.waitForLoadState('networkidle'); await foto(page, `busca-sem-resultado-${w}`);
    await page.goto('/nao-existe-xyz'); await foto(page, `404-${w}`);
  });
}

test('home 650 com mouse (modo completo)', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 650, height: 900 });
  await page.goto('/?motion=completo');
  await page.waitForTimeout(2500);
  await foto(page, 'home-topo-650');
  for (const [cap, nome] of [['explosao', '01-explosao'], ['montagem', '02-montagem'], ['camadas', '03-camadas'], ['menor-preco', '05-menor-preco']] as const) {
    const el = page.locator(`[data-capitulo="${cap}"]`).first();
    await el.scrollIntoViewIfNeeded();
    const y = await page.evaluate((c) => scrollY + (document.querySelector(`[data-capitulo="${c}"]`)?.getBoundingClientRect().top ?? 0), cap);
    await page.evaluate((yy) => scrollTo(0, yy + 200), y);
    await page.waitForTimeout(1500);
    await foto(page, `home-${nome}-650`);
  }
});
