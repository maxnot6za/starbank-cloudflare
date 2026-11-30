// ป๊อปอัป "🎅 ซานต้ามาแล้ว" ของลูก: ถ้าตอนถึงคิวมีหน้าต่างอื่นเปิดอยู่ ต้องรอแล้วขึ้นหลังหน้าต่างนั้นปิด (ไม่หายไปทั้งรอบ)
const { chromium } = require('playwright');
const { seedFamily, P2, C, FAM } = require('./lib/fixture.js');
const { start, sessionFor } = require('./lib/mf.js');
const routes = require(process.env.SB_ROUTES || './lib/routes.js');
let fails = 0;
const ok = (c, l, x) => { console.log(c ? '✓' : '✗', l, x === undefined ? '' : JSON.stringify(x).slice(0, 300)); if (!c) fails++; };
(async () => {
  const { mf, db } = await start({ port: 0 }); await seedFamily(db);
  const today = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
  const addD = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
  await db.prepare("UPDATE Members SET quest_seen = ?, news_seen = 99, tree_seen = '9999'").bind(today).run();
  await db.prepare("INSERT OR REPLACE INTO AppConfig (key, value) VALUES ('event_socks', ?)").bind(JSON.stringify({ enabled: true, season: 'T', start: addD(today, -3), end: addD(today, 5), santaHour: 0 })).run();
  // เมื่อวานบ้านได้ 100 คู่ (บ้าน 3 คน → ถุงกลาง) ลูกยังไม่ได้เปิด
  const y = addD(today, -1);
  await db.prepare("INSERT INTO SocksPlays (play_id,family_id,member_id,season,play_date,day,status,socks,started_at) VALUES (?,?,?,?,?,?,?,?,?)").bind(P2 + '|' + y, FAM, P2, 'T', y, y, 'done', 100, new Date().toISOString()).run();
  const base = String(await mf.ready).replace(/\/$/, ''); const br = await chromium.launch(), errors = [];
  const ctx = await br.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.addCookies([{ name: 'sb_s', value: await sessionFor(db, C), url: base }]);
  await ctx.addInitScript(() => { try { localStorage.setItem('sb_ui2', '1'); } catch (e) {} });
  const kid = await ctx.newPage(); kid.on('pageerror', e => errors.push(e.message)); await routes(kid); await kid.goto(base + '/');
  await kid.waitForSelector('#sx-card', { timeout: 15000 });
  // มีหน้าต่างอื่นเปิดอยู่ตอนป๊อปอัปซานต้าถึงคิว (เช่น ของขวัญ / ได้ดาวม่วง)
  await kid.evaluate(() => openModal('<p id="blocker">หน้าต่างอื่น</p>'));
  await kid.waitForTimeout(2600);
  ok(!/ซานต้ามาแล้ว/.test(await kid.textContent('#modal-overlay')), 'ระหว่างหน้าต่างอื่นเปิดอยู่ ไม่ขึ้นทับ');
  await kid.evaluate(() => closeModal());
  const shown = await kid.waitForSelector('#modal-overlay.show:has-text("ซานต้ามาแล้ว")', { timeout: 6000 }).then(() => true).catch(() => false);
  ok(shown, 'ปิดหน้าต่างอื่นแล้ว → ป๊อปอัปซานต้าขึ้นตามมา');
  // ขึ้นครั้งเดียวต่อรอบเปิดแอป
  if (shown) {
    await kid.evaluate(() => closeModal()); await kid.waitForTimeout(4000);
    ok(!/ซานต้ามาแล้ว/.test(await kid.textContent('#modal-overlay')) || !(await kid.$('#modal-overlay.show')), 'กด "ไว้ก่อน" แล้วไม่เด้งซ้ำในรอบนี้');
  }
  ok(!errors.length, 'ไม่มี JS error', errors);
  await br.close(); await mf.dispose(); console.log(fails ? fails + ' ไม่ผ่าน' : 'ผ่านทั้งหมด'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
