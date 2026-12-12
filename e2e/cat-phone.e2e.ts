import { test, expect, type Page } from '@playwright/test';
const SHOTS = '/home/azamat/.cache/claude-tmp/claude-1000/s/900325505780/scratchpad/shots';
test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

async function audit(page: Page, tag: string) {
  await page.waitForTimeout(1500);
  const r = await page.evaluate(() => {
    const W = document.documentElement.clientWidth;
    const wide: string[] = []; const small: string[] = [];
    for (const el of Array.from(document.querySelectorAll<HTMLElement>('body *'))) {
      const b = el.getBoundingClientRect();
      if (!b.width || !b.height) continue;
      const cs = getComputedStyle(el);
      if (cs.visibility === 'hidden') continue;
      if (b.right > W + 1 && !el.closest('[data-scroll-x],.overflow-x-auto,.overflow-x-scroll,.overflow-hidden')) wide.push(`${el.tagName}.${(el.className+'').slice(0,40)} ${Math.round(b.right)}`);
      const click = el.matches('a,button,[role=button],[role=tab],[role=switch],[role=checkbox],input[type=checkbox],input[type=radio],select,summary');
      if (!click || b.top > innerHeight * 4) continue;
      const af = getComputedStyle(el, '::after');
      let h = b.height, w = b.width;
      if (af.content !== 'none' && af.position === 'absolute') {
        h = Math.max(h, b.height - parseFloat(af.top||'0') - parseFloat(af.bottom||'0'));
        w = Math.max(w, b.width - parseFloat(af.left||'0') - parseFloat(af.right||'0'));
      }
      if (h < 32 || w < 32) small.push(`${(el.innerText||el.getAttribute('aria-label')||el.tagName).trim().slice(0,30)} ${Math.round(w)}x${Math.round(h)}`);
    }
    return { wide: [...new Set(wide)].slice(0,10), small: [...new Set(small)].slice(0,25) };
  });
  console.log(`#${tag} ${page.url().replace(/^https?:\/\/[^/]+/,'')} ${JSON.stringify(r)}`);
  await page.screenshot({ path: `${SHOTS}/${tag}.png`, fullPage: true });
}

test('каталог клиента на телефоне', async ({ page }) => {
  const errs: string[] = [];
  page.on('response', (r) => { if (r.url().includes('/api/') && r.status() >= 400) errs.push(`${r.status()} ${r.url().replace(/^https?:\/\/[^/]+/,'')}`); });
  await page.goto('/');
  const phone = page.getByRole('textbox', { name: 'Номер телефона' });
  await page.getByRole('button', { name: 'Войти по номеру и паролю' }).click({ timeout: 30000 });
  await expect(page.locator('input[type=password]')).toBeVisible({ timeout: 30000 });
  if (await phone.count()) await phone.fill('7010000012'); else await page.getByPlaceholder('701 000 00 00').fill('7010000012');
  await page.locator('input[type=password]').fill('Client2026!');
  await page.locator('button[type=submit], input[type=submit]').first().click();
  await page.waitForURL(/localhost:5174\/(?!callback)/, { timeout: 45000 });
  await page.evaluate(() => localStorage.setItem('qo.portal.supplier', '01a08c35-454f-7ff0-a3f6-f599dc61aba2'));
  await page.goto('/catalog');
  await expect(page.getByRole('searchbox').or(page.getByPlaceholder(/Поиск|Найти/)).first()).toBeVisible({ timeout: 30000 });
  await audit(page, 'catalog');
  const card = page.locator('a[href^="/catalog/"]').first();
  await card.click();
  await page.waitForURL(/\/catalog\/.+/);
  await audit(page, 'item');
  await page.goto('/catalog?novelty=1'); await audit(page, 'novelty');
  await page.goto('/promotions'); await audit(page, 'promotions');
  await page.goto('/favorites'); await audit(page, 'favorites');
  console.log('#errors', JSON.stringify([...new Set(errs)]));
});
