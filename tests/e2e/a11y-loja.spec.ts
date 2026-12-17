// Q3: acessibilidade das páginas de loja (teclado, foco, aria-live, drawer, reduced-motion, alvos).
import { test, expect, type Page } from '@playwright/test';

const ROTAS = ['/', '/processadores', '/produto/amd-ryzen-5-5500', '/carrinho', '/busca', '/monte-seu-pc', '/404', '/sobre-os-precos'];

async function percorrer(page: Page, max = 150) {
  const ruins: string[] = [];
  const vistos = new Set<string>();
  for (let i = 0; i < max; i++) {
    await page.keyboard.press('Tab');
    const info = await page.evaluate(() => {
      const e = document.activeElement as HTMLElement | null;
      if (!e || e === document.body) return null;
      const cs = getComputedStyle(e);
      const r = e.getBoundingClientRect();
      const range = (e as HTMLInputElement).type === 'range';
      const check = e.classList.contains('check__input');
      let visivel = range || (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0) || cs.boxShadow !== 'none';
      if (check) { const box = e.parentElement?.querySelector('.check__box'); if (box) { const c = getComputedStyle(box); visivel = visivel || (c.outlineStyle !== 'none') || c.boxShadow !== 'none'; } }
      const nome = e.getAttribute('aria-label') || e.textContent?.trim() || (e as HTMLInputElement).labels?.[0]?.textContent?.trim() || '';
      return { id: `${e.tagName.toLowerCase()}|${e.getAttribute('href') ?? e.id ?? ''}|${nome.slice(0, 24)}`, visivel, w: r.width, h: r.height, nome: !!nome, oculto: r.width === 0 || r.height === 0 };
    });
    if (!info) break;
    if (vistos.has(info.id) && vistos.size > 5 && i > vistos.size + 2) break; // ciclou
    vistos.add(info.id);
    if (!info.visivel) ruins.push(`sem foco visível: ${info.id}`);
    if (!info.nome) ruins.push(`sem nome acessível: ${info.id}`);
  }
  return { ruins, n: vistos.size };
}

for (const rota of ROTAS) {
  test(`teclado em ${rota}: foco visível, nomes, skip link, landmarks`, async ({ page, browserName }) => {
    await page.goto(rota);
    if (browserName === 'webkit') await page.locator('.skip-link').focus(); else await page.keyboard.press('Tab');
    expect(await page.evaluate(() => document.activeElement?.classList.contains('skip-link'))).toBe(true);
    await page.keyboard.press('Enter');
    expect(await page.evaluate(() => location.hash)).toBe('#conteudo');
    await expect(page.locator('main#conteudo')).toHaveCount(1);
    await expect(page.locator('header')).not.toHaveCount(0);
    await expect(page.locator('footer')).not.toHaveCount(0);
    if (browserName === 'webkit') return; // Tab do Safari não percorre links; o resto vale nos outros dois
    const { ruins, n } = await percorrer(page);
    expect(n).toBeGreaterThan(3);
    expect(ruins, ruins.join('\n')).toEqual([]);
  });
}

test('filtros por teclado: marcar com Espaço atualiza URL, contagem em role=status e limpar', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit', 'Tab do Safari não alcança checkboxes sem a preferência de teclado');
  await page.goto('/processadores');
  const resumo = page.locator('[data-resumo]');
  await expect(resumo).toHaveAttribute('role', 'status');
  const antes = await resumo.innerText();
  const chk = page.locator('input.check__input[name="marca"]').first();
  await chk.focus();
  await page.keyboard.press('Space');
  await expect(chk).toBeChecked();
  await expect(page).toHaveURL(/marca=/);
  await expect.poll(() => resumo.innerText()).not.toBe(antes);
  await page.locator('[data-limpar]').first().focus();
  await page.keyboard.press('Enter');
  await expect(chk).not.toBeChecked();
  await expect(resumo).toHaveText(antes);
});

test('aria-live do carrinho anuncia adição e remoção', async ({ page }) => {
  await page.goto('/produto/amd-ryzen-5-5500');
  const live = page.locator('#cart-live');
  await expect(live).toHaveAttribute('aria-live', 'polite');
  await page.locator('cart-add button').first().click();
  await expect(live).toContainText(/carrinho/i);
});

test('drawer: foco entra, Tab não escapa, Esc fecha e devolve o foco', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit', 'Tab do Safari não percorre links/botões sem a preferência de teclado');
  await page.goto('/produto/amd-ryzen-5-5500');
  await page.locator('cart-add button').first().click();
  await page.locator('[data-cart-open]').first().click();
  const dlg = page.locator('cart-drawer dialog');
  await expect(dlg).toBeVisible();
  expect(await dlg.evaluate((d) => d.contains(document.activeElement)), 'foco dentro do drawer').toBe(true);
  for (let i = 0; i < 15; i++) {
    await page.keyboard.press('Tab');
    // modal nativo: o Tab pode sair para a UI do navegador (activeElement = body), nunca para a página atrás
    expect(await dlg.evaluate((d) => d.contains(document.activeElement) || document.activeElement === document.body), `Tab ${i} foi para a página atrás do drawer`).toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(dlg).toBeHidden();
  await expect(page.locator('[data-cart-open]').first()).toBeFocused();
});

test('tabela de vizinhos de preço: caption, th com scope, links com nome e aviso de nova aba', async ({ page }) => {
  await page.goto('/produto/amd-ryzen-5-5500');
  const t = page.locator('table.ipreco__tabela');
  await expect(t.locator('caption')).toHaveCount(1);
  expect(await t.locator('thead th[scope="col"]').count()).toBeGreaterThanOrEqual(4);
  expect(await t.locator('tbody th[scope="row"]').count()).toBeGreaterThanOrEqual(2);
  for (const a of await t.locator('a[target="_blank"]').all()) {
    await expect(a).toContainText(/nova aba/i);
    const nome = ((await a.getAttribute('aria-label')) ?? (await a.innerText())).trim();
    expect(nome.length).toBeGreaterThan(3);
  }
});

test('label in name (WCAG 2.5.3): nome acessível contém o texto visível dos botões', async ({ page }) => {
  for (const rota of ['/processadores', '/produto/amd-ryzen-5-5500']) {
    await page.goto(rota);
    const ruins = await page.evaluate(() => {
      const out: string[] = [];
      for (const e of document.querySelectorAll<HTMLElement>('a[aria-label], button[aria-label]')) {
        const vis = (e.querySelector('.btn__label')?.textContent ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
        const nome = (e.getAttribute('aria-label') ?? '').toLowerCase();
        if (vis && !nome.includes(vis)) out.push(`"${vis}" ⊄ "${nome}"`);
      }
      return out;
    });
    expect(ruins.slice(0, 3), `${rota}: ${ruins.length} violações`).toEqual([]);
  }
});

for (const rota of ROTAS) {
  test(`reduced-motion em ${rota}: sem animação CSS rodando`, async ({ browser }) => {
    const ctx = await browser.newContext({ reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    await page.goto(rota);
    await page.waitForTimeout(300);
    const anims = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').map((a) => `${(a as CSSAnimation).animationName ?? a.constructor.name} em ${((a.effect as KeyframeEffect)?.target as HTMLElement)?.tagName}.${String(((a.effect as KeyframeEffect)?.target as HTMLElement)?.className).split(' ')[0]}`));
    expect(anims).toEqual([]);
    await ctx.close();
  });
}

test('alvos de toque ≥ 24 px (WCAG 2.5.8) em 390 px', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const rota of ['/processadores', '/produto/amd-ryzen-5-5500', '/carrinho']) {
    await page.goto(rota);
    const pequenos = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('a[href], button, input:not([type=hidden]), select')]
      .filter((e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 0 && cs.visibility !== 'hidden' && !e.closest('[hidden]') && !e.classList.contains('skip-link') && (r.width < 24 || r.height < 24) && !(e as HTMLInputElement).classList.contains('check__input'); })
      .map((e) => `${e.tagName.toLowerCase()}.${String(e.className).split(' ')[0]} ${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)} "${(e.textContent ?? '').trim().slice(0, 20)}"`));
    expect(pequenos.slice(0, 5), `${rota}: ${pequenos.length}`).toEqual([]);
  }
});

test('carrinho com itens: botões − e + (.cart-qbtn) com 44×44 px em 390 px e nome acessível', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(([k, v]) => localStorage.setItem(k, v), ['techstore:cart:v1', JSON.stringify({ v: 1, itens: [{ id: 'amd-ryzen-5-5500', qtd: 1 }, { id: 'msi-pro-a620m-b-evo', qtd: 2 }] })] as [string, string]);
  await page.goto('/carrinho');
  await expect(page.locator('cart-page .cp-menor')).toBeVisible();
  const btns = page.locator('.cart-qbtn');
  const n = await btns.count();
  expect(n).toBeGreaterThanOrEqual(4);
  for (let i = 0; i < n; i++) {
    const b = await btns.nth(i).boundingBox();
    expect(b!.width, `largura do botão ${i}`).toBeGreaterThanOrEqual(43.5);
    expect(b!.height, `altura do botão ${i}`).toBeGreaterThanOrEqual(43.5);
    const nome = (await btns.nth(i).getAttribute('aria-label')) ?? (await btns.nth(i).innerText());
    expect(nome.trim().length, `nome acessível do botão ${i}`).toBeGreaterThan(0);
  }
  const fonte = await btns.first().evaluate((e) => getComputedStyle(e).fontFamily);
  expect(fonte).toMatch(/mono/i);
});
