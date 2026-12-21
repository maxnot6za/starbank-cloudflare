// รีวิว UX (16 ธ.ค. 2026): หน้าโหลดไม่ค้างตอนยังไม่เข้าระบบ · ปุ่มเพลงเป็นลำโพง · ไม่มีปุ่มรีเฟรชบนหัว · ป้ายดาวม่วง
// · ชื่อปุ่มกลมมีป้าย · การ์ดรออนุมัติบอกดาว · ปุ่มแลกบอกขาดกี่ดาว · ไม่มีเหรียญทองตอนยอด 0 · ภารกิจไม่โชว์ "ไม่มีรายละเอียด"
const { chromium, devices } = require('playwright');
const { seedFamily, FAM, P1, C } = require('./lib/fixture.js');
const { start, sessionFor, call } = require('./lib/mf.js');
const routes = require(process.env.SB_ROUTES || './lib/routes.js');
let fails = 0;
const ok = (c, l, x) => { console.log(c ? '✓' : '✗', l, x === undefined ? '' : JSON.stringify(x).slice(0, 300)); if (!c) fails++; };
(async () => {
  const { mf, db } = await start({ port: 0 }); await seedFamily(db);
  const today = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
  await db.prepare("UPDATE Members SET quest_seen = ?, tree_seen = '9999'").bind(today).run();
  await call(mf, 'webSaveReward', FAM, P1, { title: 'สวนสนุก', stars_cost: 40, icon: '🎡', type: 'physical', quantity: 3 });
  const base = String(await mf.ready).replace(/\/$/, '');
  const br = await chromium.launch(), errors = [];
  const open = async (id, ui2) => {
    const ctx = await br.newContext({ ...devices['iPhone 13'] });
    if (id) await ctx.addCookies([{ name: 'sb_s', value: await sessionFor(db, id), url: base }]);
    if (ui2) await ctx.addInitScript(() => { try { localStorage.setItem('sb_ui2', '1'); } catch (e) {} });
    const p = await ctx.newPage(); p.on('pageerror', e => errors.push(e.message)); await routes(p); await p.goto(base + '/'); return p; };

  // 1: ยังไม่เข้าระบบ → หน้าแรกขึ้นภายใน 3 วิ (เดิมค้าง "กำลังนับดาว..." 15 วิ)
  const w = await open(null); const t0 = Date.now();
  await w.waitForFunction(() => !document.body.classList.contains('booting'), null, { timeout: 5000 }).catch(() => {});
  ok(Date.now() - t0 < 3500 && await w.isVisible('#screen-welcome .btn-line'), 'ยังไม่เข้าระบบ: หน้าแรกขึ้นเร็ว ไม่ค้างหน้าโหลด', Date.now() - t0);
  ok(/<svg/.test(await w.innerHTML('.music-btn.music-float')), 'ปุ่มเพลงเป็นรูปลำโพง (ไม่ใช่กระดิ่ง)');
  ok(await w.evaluate(() => getComputedStyle(document.getElementById('snowfall')).zIndex === '0' && getComputedStyle(document.querySelector('.screen.active')).position === 'relative'), 'หิมะอยู่หลังเนื้อหา');

  const p = await open(P1, true);
  await p.waitForSelector('.u2-act .u2-lb', { timeout: 15000 }); await p.waitForTimeout(800);
  ok(!(await p.locator('.top-strip [title="รีเฟรช"]').count()), 'ผู้ปกครอง: ไม่มีปุ่มรีเฟรชบนหัว');
  ok(/ดาวม่วง/.test(await p.textContent('#u2-pp')), 'ป้ายหัวจอเขียน "ดาวม่วง"', await p.textContent('#u2-pp'));
  ok(await p.locator('.u2-act .u2-lb').count() === 4, 'ชื่อปุ่มกลม 4 ปุ่มอยู่บนป้าย');
  ok(/หักดาว/.test(await p.textContent('.u2-more')), 'การ์ดลูกบอกว่าแตะแล้วหักดาวได้');
  ok(/\+3/.test(await p.textContent('.u2-pr')), 'รออนุมัติบอกดาวที่จะได้', await p.textContent('.u2-pr'));
  await p.click('#pnav-missions'); await p.waitForTimeout(600);
  ok(!/ไม่มีรายละเอียด/.test(await p.textContent('#screen-parent-missions')), 'ภารกิจ: ไม่โชว์ "ไม่มีรายละเอียด"');
  await p.click('#pnav-shop'); await p.waitForSelector('.shop-top'); await p.waitForTimeout(500);
  ok(!(await p.locator('.shop-top .coin').count()) && /ดาวม่วง/.test(await p.textContent('.shop-top')), 'ร้าน: ไม่โชว์เหรียญทองตอนยอด 0 · ป้ายดาวม่วง');
  ok(!(await p.locator('.top-strip .music-btn svg.li').count()) || /M155\.51|M53\.92/.test(await p.innerHTML('#screen-parent-home .music-btn')), 'ปุ่มเพลงในหัวจอเป็นลำโพง');
  await p.evaluate(() => { closeModal(); openSummary(); }); await p.waitForTimeout(1500);
  const sm = await p.textContent('#screen-parent-summary');
  ok(!/\d{4}-\d{2}-\d{2}/.test(sm), 'สรุปรายวัน: ไม่มีวันที่แบบ 2026-12-16', sm.slice(0, 120));

  const k = await open(C);
  await k.waitForSelector('#child-missions-list', { state: 'attached', timeout: 15000 }); await k.waitForTimeout(2500);
  ok(!(await k.locator('.dq-pop').count()), 'เด็ก: ไม่มีป๊อปอัปภารกิจประจำวัน');
  ok(!(await k.locator('[title="รีเฟรช"]').count()), 'เด็ก: ไม่มีปุ่มรีเฟรช');
  await k.evaluate(() => { while (MODAL.stack.length) MODAL.stack.pop(); closeModal(); }); await k.click('#cnav-rewards'); await k.waitForTimeout(700);
  ok(/อีก \d+/.test(await k.textContent('#screen-child-rewards')), 'รางวัลที่ดาวไม่พอ บอกว่าขาดกี่ดาว');
  ok(!errors.length, 'ไม่มี JS error', errors);
  await br.close(); await mf.dispose();
  console.log(fails ? fails + ' ไม่ผ่าน' : 'ผ่านทั้งหมด'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
