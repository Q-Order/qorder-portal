import { test, expect, request, type Page, type Browser } from '@playwright/test';
const SHOTS = '/home/azamat/.cache/claude-tmp/claude-1000/s/900325505780/scratchpad/shots';
const ROZA = '01a0f62c-c48a-7ca0-af35-51cc4a66f510';
const GRUSHI = '6ee43ace-a670-4599-b7ad-958d801f86e1';
test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

async function audit(page: Page, tag: string, shots = 4) {
  await page.waitForTimeout(1500);
  const r = await page.evaluate(() => {
    const W = document.documentElement.clientWidth;
    const wide: string[] = []; const small: string[] = [];
    for (const el of Array.from(document.querySelectorAll<HTMLElement>('body *'))) {
      const b = el.getBoundingClientRect();
      if (!b.width || !b.height) continue;
      if (getComputedStyle(el).visibility === 'hidden') continue;
      if (b.right > W + 1 && !el.closest('.overflow-x-auto,.overflow-x-scroll,.overflow-hidden')) wide.push(`${el.tagName}.${(el.className+'').slice(0,50)} ${Math.round(b.right)}`);
      if (!el.matches('a,button,[role=button],[role=tab],[role=switch],[role=checkbox],[role=radio],input,select,textarea,summary')) continue;
      if (el.closest('.qo-hit') || el.closest('[data-testid=phone-bar]') || el.classList.contains('sr-only')) continue;
      if (el.matches('input') && el.closest('label') && el.closest('label')!.getBoundingClientRect().height >= 40) continue;
      const bf = getComputedStyle(el, '::before');
      if (bf.content !== 'none' && bf.position === 'absolute') continue;
      const af = getComputedStyle(el, '::after');
      let h = b.height, w = b.width;
      if (af.content !== 'none' && af.position === 'absolute') {
        h = Math.max(h, b.height - parseFloat(af.top||'0') - parseFloat(af.bottom||'0'));
        w = Math.max(w, b.width - parseFloat(af.left||'0') - parseFloat(af.right||'0'));
      }
      if (h < 32 || w < 32) small.push(`${(el.innerText||el.getAttribute('aria-label')||el.getAttribute('placeholder')||el.tagName).trim().replace(/\s+/g,' ').slice(0,30)} ${Math.round(w)}x${Math.round(h)} [${(el.className+'').slice(0,60)}]`);
    }
    return { wide: [...new Set(wide)].slice(0,10), small: [...new Set(small)].slice(0,30) };
  });
  console.log(`#${tag} ${page.url().replace(/^https?:\/\/[^/]+/,'')} ${JSON.stringify(r)}`);
  const H = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0, i = 0; y < H && i < shots; y += 760, i++) { await page.evaluate((v) => scrollTo(0, v), y); await page.waitForTimeout(300); await page.screenshot({ path: `${SHOTS}/${tag}${i}.png` }); }
  await page.evaluate(() => scrollTo(0, 0));
}
function grab(page: Page) {
  return new Promise<string>((res) => page.on('request', (q) => { const a = q.headers().authorization; if (a?.startsWith('Bearer ') && q.url().includes('/api/')) res(a.slice(7)); }));
}
async function adminToken(browser: Browser) {
  const ctx = await browser.newContext(); const page = await ctx.newPage(); const tok = grab(page);
  await page.goto('http://localhost:5173/');
  await page.getByPlaceholder('701 000 00 00').fill('7762731342', { timeout: 30000 });
  await page.locator('input[type=password]').fill('Roza2026!');
  await page.locator('button[type=submit], input[type=submit]').first().click();
  const t = await tok; await ctx.close(); return t;
}
const log = async (tag: string, r: any) => console.log(tag, r.status(), (await r.text()).slice(0, 220));

test('заявка в долг на телефоне', async ({ page, browser }) => {
  const errs: string[] = [];
  page.on('response', (r) => { if (r.url().includes('/api/') && r.status() >= 400) errs.push(`${r.status()} ${r.url().replace(/^https?:\/\/[^/]+/,'')}`); });
  const ctok = grab(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Войти по номеру и паролю' }).click({ timeout: 30000 });
  await expect(page.locator('input[type=password]')).toBeVisible({ timeout: 30000 });
  const phone = page.getByRole('textbox', { name: 'Номер телефона' });
  if (await phone.count()) await phone.fill('7010000011'); else await page.getByPlaceholder('701 000 00 00').fill('7010000011');
  await page.locator('input[type=password]').fill('Client2026!');
  await page.locator('button[type=submit], input[type=submit]').first().click();
  await page.waitForURL(/localhost:5174\/(?!callback)/, { timeout: 45000 });
  await page.evaluate((s) => localStorage.setItem('qo.portal.supplier', s), ROZA);
  const client = await request.newContext({ baseURL: 'http://localhost:5000', extraHTTPHeaders: { Authorization: `Bearer ${await ctok}`, 'X-Supplier-Id': ROZA, 'Accept-Language': 'ru' } });
  let r = await client.put(`/api/portal/cart/lines/${GRUSHI}`, { data: { quantity: 3 } }); await log('#cart', r);
  if (r.status() === 422) { const m = /кратность (\d+)/.exec(await r.text()); await log('#cart2', await client.put(`/api/portal/cart/lines/${GRUSHI}`, { data: { quantity: Number(m?.[1] ?? 1) } })); }
  r = await client.post('/api/portal/orders', { data: { itemIds: [GRUSHI], credit: true, note: 'Проверка долга (тест)' } });
  const created = await r.json(); console.log('#order', r.status(), JSON.stringify(created));
  const id = created.draftId;

  const admin = await request.newContext({ baseURL: 'http://localhost:5000', extraHTTPHeaders: { Authorization: `Bearer ${await adminToken(browser)}`, 'Accept-Language': 'ru' } });
  await log('#take', await admin.post(`/api/drafts/${id}/assignment`, { data: {} }));
  const draft = await (await admin.get(`/api/drafts/${id}`)).json();
  const lines = draft.lines.map((l: any) => ({ lineNo: l.lineNo, name: l.name, quantity: l.quantity, unit: l.unit, catalogItemId: l.catalogItemId, price: l.price }));
  await log('#put', await admin.put(`/api/drafts/${id}`, { data: { customerName: draft.customerName, lines,
    delivery: { methodId: '6280129d-3974-41bb-baf1-dfee69eeae26', pickupPointId: 'a764d136-4656-40f0-a435-47479b450412' } } }));
  const sr = await (await admin.post(`/api/drafts/${id}/stock-request`, { data: { note: 'тест: долг' } })).json();
  await log('#claim', await admin.post(`/api/stock-requests/${sr.id}/claim`, { data: {} }));
  const fresh = await (await admin.get(`/api/drafts/${id}`)).json();
  await log('#respond', await admin.post(`/api/stock-requests/${sr.id}/respond`, { data: { lines: fresh.lines.map((l: any) => ({ lineId: l.id, answer: 'IN_STOCK' })) } }));
  await log('#credit', await admin.post(`/api/drafts/${id}/credit-decision`, { data: { approve: true } }));
  r = await admin.post(`/api/drafts/${id}/accept`); await log('#accept', r);
  if (r.status() >= 400) {
    await log('#reneg', await admin.post(`/api/drafts/${id}/renegotiate`));
    const mine = await (await client.get(`/api/portal/orders/${id}`)).json();
    await log('#confirm', await client.post(`/api/portal/orders/${id}/confirm`, { data: { offerId: mine.offerId } }));
  }
  await log('#picked', await admin.post(`/api/drafts/${id}/picked`));
  await log('#issued', await admin.post(`/api/drafts/${id}/issued`));
  console.log('#id', id);

  await page.goto('/debt'); await page.waitForURL(/localhost:5174\/debt/, { timeout: 45000 }); await page.waitForTimeout(4000);
  await audit(page, 'debt', 2);
  console.log('#buttons', JSON.stringify((await page.locator('main button, main a').allInnerTexts()).map((b) => b.replace(/\s+/g, ' ').trim()).filter(Boolean).slice(0, 20)));
  console.log('#errors', JSON.stringify([...new Set(errs)]));
});
