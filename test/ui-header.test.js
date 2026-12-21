// แถบหัวหน้าหลักผู้ปกครอง (21 ธ.ค. 2026): ปุ่มตั้งค่าต้องอยู่ในแถบทุกขนาดจอ · ชื่อครอบครัวยาวหดแทนปุ่ม
// · ป้ายดาวม่วงสองบรรทัด (คำ "ดาวม่วง" บน ตัวเลขล่าง) · หน้าไม่กว้างเกินจอ (เลื่อนซ้ายขวาไม่ได้)
const { chromium, devices } = require('playwright');
const { seedFamily, P1 } = require('./lib/fixture.js');
const { start, sessionFor } = require('./lib/mf.js');
const routes = require(process.env.SB_ROUTES || './lib/routes.js');
let fails = 0;
const ok = (c, l, x) => { console.log(c ? '✓' : '✗', l, x === undefined ? '' : JSON.stringify(x).slice(0, 300)); if (!c) fails++; };
(async () => {
  const { mf, db } = await start({ port: 0 }); await seedFamily(db);
  await db.prepare("UPDATE Members SET quest_seen = '', news_seen = 99, tree_seen = '9999'").run();
  await db.prepare("UPDATE Families SET family_name = 'ครอบครัวชื่อยาวมากสะสมดาวทุกวันเลยนะ'").run();
  const base = String(await mf.ready).replace(/\/$/, '');
  const br = await chromium.launch(), errors = [];
  for (const dev of ['iPhone SE', 'iPhone 13', 'iPhone 14 Pro Max']) {
    const ctx = await br.newContext({ ...devices[dev] });
    await ctx.addCookies([{ name: 'sb_s', value: await sessionFor(db, P1), url: base }]);
    await ctx.addInitScript(() => { try { localStorage.setItem('sb_ui2', '1'); } catch (e) {} });
    const p = await ctx.newPage(); p.on('pageerror', e => errors.push(e.message)); await routes(p); await p.goto(base + '/');
    await p.waitForFunction(() => typeof dashboardData !== 'undefined' && dashboardData && dashboardData.daily && document.getElementById('u2-pp'), null, { timeout: 15000 });
    await p.waitForTimeout(800);
    const r = await p.evaluate(() => {
      const box = s => document.querySelector(s).getBoundingClientRect();
      const t = box('#screen-parent-home .top-strip'), g = box('#screen-parent-home .top-strip .hdr-btn'), m = box('#screen-parent-home .top-strip .music-btn'), c = box('#u2-pp');
      const n = document.getElementById('parent-family-name');
      return { vw: innerWidth, docW: document.documentElement.scrollWidth, gearR: Math.round(g.right), stripR: Math.round(t.right), musicL: Math.round(m.left), chipR: Math.round(c.right),
        chipLines: document.querySelectorAll('#u2-pp > *').length, chipTx: document.getElementById('u2-pp').textContent.trim(), cut: n.scrollWidth > n.clientWidth };
    });
    ok(r.gearR <= r.stripR, dev + ': ปุ่มตั้งค่าอยู่ในแถบหัว', r);
    ok(r.docW <= r.vw, dev + ': หน้าไม่กว้างเกินจอ', [r.docW, r.vw]);
    ok(r.chipR <= r.musicL, dev + ': ป้ายดาวม่วงไม่ทับปุ่มเพลง', [r.chipR, r.musicL]);
    if (dev === 'iPhone SE') {
      const big = await p.evaluate(() => { ui2Chip(12345); const t = document.querySelector('#screen-parent-home .top-strip').getBoundingClientRect(), g = document.querySelector('#screen-parent-home .top-strip .hdr-btn').getBoundingClientRect();
        return { gearR: Math.round(g.right), stripR: Math.round(t.right), docW: document.documentElement.scrollWidth }; });
      ok(big.gearR <= big.stripR && big.docW <= 320, 'iPhone SE: ดาวม่วง 5 หลัก ปุ่มตั้งค่ายังอยู่ในแถบ', big);
    }
    if (dev === 'iPhone 13') {
      ok(r.chipLines === 2 && /ดาวม่วง/.test(r.chipTx), 'ป้ายดาวม่วงสองบรรทัด มีคำว่า ดาวม่วง', r.chipTx);
      ok(r.cut, 'ชื่อครอบครัวยาว → ตัดด้วย … แทนการดันปุ่ม');
    }
    await ctx.close();
  }
  ok(errors.length === 0, 'ไม่มี JS error', errors);
  await br.close(); await mf.dispose();
  console.log(fails ? fails + ' ข้อไม่ผ่าน' : 'ผ่านทั้งหมด'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
