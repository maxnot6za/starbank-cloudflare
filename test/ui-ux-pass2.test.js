// รีวิว UX ชุด B (16 ธ.ค. 2026): หน้าแรกเลือก ผู้ปกครอง|เด็ก · แถบชื่อลูกแบบแอปธนาคาร · แถบห้องเฉพาะหน้าหลัก
// · ภารกิจด่วน: ปุ่มเวลา + ตั้งค่าเพิ่มเติม · การ์ดอธิบายดาวม่วง · ตั้งค่าแบ่งหมวด · ภารกิจเด็กอยู่ใต้การ์ดดาว
// · "ทำแล้ว ✓" ยกเลิกได้ 5 วิ · ไม่อนุมัติพร้อมเหตุผล → ลูกเห็นในประวัติ
const { chromium, devices } = require('playwright');
const { seedFamily, FAM, P1, C } = require('./lib/fixture.js');
const { start, sessionFor, call } = require('./lib/mf.js');
const routes = require(process.env.SB_ROUTES || './lib/routes.js');
let fails = 0;
const ok = (c, l, x) => { console.log(c ? '✓' : '✗', l, x === undefined ? '' : JSON.stringify(x).slice(0, 300)); if (!c) fails++; };
const C2 = 'kid2kid2kid2';
(async () => {
  const { mf, db } = await start({ port: 0 }); await seedFamily(db);
  const today = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
  await db.prepare("INSERT INTO Members (member_id, family_id, name, role, avatar, created_at) VALUES (?,?,'น้องภู','child','🦖',?)").bind(C2, FAM, new Date().toISOString()).run();
  await db.prepare("UPDATE Members SET quest_seen = ?, tree_seen = '9999'").bind(today).run();
  await call(mf, 'sendGift', P1, { childIds: [C], stars: 2, reason: 'great', message: '' });
  const base = String(await mf.ready).replace(/\/$/, '');
  const br = await chromium.launch(), errors = [];
  const open = async (id, ui2) => {
    const ctx = await br.newContext({ ...devices['iPhone 13'] });
    if (id) await ctx.addCookies([{ name: 'sb_s', value: await sessionFor(db, id), url: base }]);
    if (ui2) await ctx.addInitScript(() => { try { localStorage.setItem('sb_ui2', '1'); } catch (e) {} });
    const p = await ctx.newPage(); p.on('pageerror', e => errors.push(e.message)); await routes(p); await p.goto(base + '/'); return p; };
  const closeAll = p => p.evaluate(() => { while (MODAL.stack && MODAL.stack.length) MODAL.stack.pop(); closeModal(); });

  // 2: หน้าแรก
  const w = await open(null); await w.waitForSelector('#wl-tab-k');
  ok(await w.isVisible('#wl-p') && !(await w.isVisible('#wl-k')), 'หน้าแรก: เริ่มที่ผู้ปกครอง ช่องเด็กซ่อน');
  await w.click('#wl-tab-k'); await w.waitForTimeout(300);
  ok(await w.isVisible('#join-code-input') && !(await w.isVisible('#wl-p')), 'กด "เด็ก" → เห็นช่องรหัสครอบครัว');
  await w.reload(); await w.waitForSelector('#wl-tab-k'); await w.waitForTimeout(300);
  ok(await w.isVisible('#join-code-input'), 'เปิดใหม่ เครื่องนี้จำว่าเลือก "เด็ก"');

  // ผู้ปกครอง
  const p = await open(P1, true);
  await p.waitForSelector('#u2-tabs button', { timeout: 15000 }); await closeAll(p); await p.waitForTimeout(800);
  ok(await p.locator('#u2-tabs button').count() === 3, '9: แถบชื่อ = ลูก 2 + ดาวม่วง');
  await p.click('#u2-tabs button:nth-child(2)'); await p.waitForTimeout(1200);
  ok(await p.evaluate(() => U2.i) === 1 && /น้องภู/.test(await p.textContent('#u2-tabs button.on')), '9: แตะชื่อน้องภู → การ์ดเลื่อนไป + แท็บเปลี่ยน');
  await p.evaluate(() => { var el = document.getElementById('u2-car'); el.scrollTo({ left: ui2Left(el, 2) }); }); await p.waitForTimeout(800);
  ok(/ดาวม่วง/.test(await p.textContent('#u2-tabs button.on')), '9: ปัดการ์ดไปใบดาวม่วง → แท็บเปลี่ยนตาม');
  ok(await p.evaluate(() => { var s = document.querySelector('#u2-car .u2-slide'); return s.offsetWidth < document.getElementById('u2-car').clientWidth - 10; }), '9: การ์ดไม่เต็มความกว้าง (เห็นขอบใบถัดไป)');

  // 11: แถบห้องเฉพาะหน้าหลัก
  ok(!(await p.evaluate(() => document.body.classList.contains('strip-away'))), '11: หน้าหลักมีแถบห้อง');
  await p.click('#pnav-rewards'); await p.waitForTimeout(400);
  ok(await p.evaluate(() => document.body.classList.contains('strip-away')), '11: หน้ารางวัลไม่มีแถบห้อง');
  await p.click('#pnav-home'); await p.waitForTimeout(400);

  // 14: ภารกิจด่วน
  await p.evaluate(() => showCreateUrgent()); await p.waitForSelector('#u-durs');
  ok(await p.evaluate(() => document.getElementById('u-custom').hidden) && /30 นาที/.test(await p.textContent('#u-durs .on')), '14: เริ่มที่ 30 นาที ช่องกำหนดเองซ่อน');
  await p.click('#u-durs .u-chip:has-text("กำหนดเอง")');
  ok(await p.isVisible('#u-h'), '14: กดกำหนดเอง → เห็นช่อง วัน/ชม./นาที');
  await p.click('#u-durs .u-chip:has-text("1 ชม.")');
  ok(!(await p.isVisible('#u-h')) && await p.inputValue('#u-h') === '1' && await p.inputValue('#u-m') === '0', '14: ปุ่ม 1 ชม. ตั้งค่า + ซ่อนช่อง');
  ok(!(await p.isVisible('.u-seg')), '14: ตั้งค่าเพิ่มเติมพับไว้ก่อน');
  await p.click('.u-more summary'); await p.click('.u-seg button:has-text("6 ชม.")');
  ok(await p.inputValue('#u-open') === '6' && /6 ชม/.test(await p.textContent('#u-open-v')), '14: เลือก 6 ชม. → ค่าเปลี่ยน + ป้ายบนแถว');
  await p.fill('#u-title', 'เก็บผ้า'); await p.click('#u-kids .u-chip:first-child'); await p.click('#u-create-btn'); await p.waitForTimeout(1500);
  const u = await db.prepare("SELECT duration_sec, open_until, created_at FROM Urgent WHERE title = 'เก็บผ้า'").first();
  ok(u && u.duration_sec === 3600 && Math.round((Date.parse(u.open_until) - Date.parse(u.created_at)) / 3600000) === 6, '14: สร้างจริง 1 ชม. · ปิดรับ 6 ชม.', u);

  // 18: ร้าน
  await closeAll(p); await p.click('#pnav-shop'); await p.waitForSelector('#shop-intro');
  ok(/ดาวม่วงคืออะไร/.test(await p.textContent('#shop-intro')), '18: ร้านมีการ์ดอธิบายดาวม่วง');
  await p.click('#shop-intro .si-ok'); await p.click('#pnav-home'); await p.click('#pnav-shop'); await p.waitForTimeout(600);
  ok(!(await p.locator('#shop-intro').count()), '18: กดเข้าใจแล้ว → ไม่ขึ้นอีก');

  // 19: ตั้งค่า
  await p.click('#pnav-home'); await p.evaluate(() => showSettings()); await p.waitForSelector('.sg-row');
  ok(await p.locator('.sg-row').count() === 9 && !(await p.isVisible('#theme-slot')), '19: ตั้งค่าเปิดมาเป็นเมนู 9 หมวด (แยก ลูกเข้าระบบ ออกมาในรีวิว UX รอบ 3)');
  await p.click('.sg-row:has-text("หน้าตาและกิจกรรม")'); await p.waitForTimeout(300);
  ok(await p.isVisible('#theme-slot') && !(await p.isVisible('.sg-menu')) && /หน้าตา/.test(await p.textContent('#sg-title')), '19: เข้าหมวด → เห็นเฉพาะหมวดนั้น');
  await p.click('.sg-back'); await p.waitForTimeout(200);
  ok(await p.isVisible('.sg-menu'), '19: ปุ่มย้อนกลับ → เมนู');
  await closeAll(p);

  // เด็ก: ลำดับ + ทำแล้ว/ยกเลิก
  const k = await open(C, true);
  await k.waitForSelector('#child-missions-list .k2-m button', { timeout: 15000 }); await closeAll(k); await k.waitForTimeout(500);
  ok(await k.evaluate(() => { var a = document.getElementById('child-missions-list'), b = document.getElementById('child-gifts'), h = document.getElementById('k2-hero');
    return !!(h.compareDocumentPosition(a) & 4) && !!(a.compareDocumentPosition(b) & 4); }), '21: ภารกิจวันนี้อยู่ใต้การ์ดดาว ก่อนกล่องของขวัญ');
  ok(/ทำแล้ว/.test(await k.textContent('#child-missions-list .k2-m button')), '22: ปุ่มเขียนว่า "ทำแล้ว ✓"');
  const n0 = (await db.prepare("SELECT COUNT(*) AS n FROM Submissions WHERE child_id = ?").bind(C).first()).n;
  await k.click('#child-missions-list .k2-m button'); await k.waitForSelector('#sub-undo.on');
  await k.click('#sub-undo button'); await k.waitForTimeout(5800);
  ok((await db.prepare("SELECT COUNT(*) AS n FROM Submissions WHERE child_id = ?").bind(C).first()).n === n0, '22: กดยกเลิกใน 5 วิ → ไม่ส่ง');
  await k.click('#child-missions-list .k2-m button'); await k.waitForTimeout(800);
  ok((await db.prepare("SELECT COUNT(*) AS n FROM Submissions WHERE child_id = ?").bind(C).first()).n === n0, '22: ยังไม่ส่งระหว่างนับ');
  await k.waitForTimeout(5200);
  const sub = await db.prepare("SELECT submission_id FROM Submissions WHERE child_id = ? AND status = 'pending' ORDER BY submitted_at DESC").bind(C).first();
  ok((await db.prepare("SELECT COUNT(*) AS n FROM Submissions WHERE child_id = ?").bind(C).first()).n === n0 + 1, '22: ครบ 5 วิ → ส่งจริง');

  // 25: ไม่อนุมัติพร้อมเหตุผล
  await p.evaluate(() => loadParentDashboard()); await p.waitForTimeout(1500); await closeAll(p);
  await p.evaluate(id => doReview(id, 'rejected'), sub.submission_id); await p.waitForSelector('#rj-chips');
  await p.click('#rj-chips .u-chip:has-text("ทำไม่เรียบร้อย")'); await p.click('#modal-content .btn-danger'); await p.waitForTimeout(1500);
  const r = await db.prepare('SELECT status, reject_reason FROM Submissions WHERE submission_id = ?').bind(sub.submission_id).first();
  ok(r.status === 'rejected' && r.reject_reason === 'ทำไม่เรียบร้อย', '25: บันทึกเหตุผล', r);
  await k.evaluate(() => loadChildDashboard()); await k.waitForTimeout(1200); await closeAll(k); await k.click('#cnav-history'); await k.waitForTimeout(600);
  ok(/ทำไม่เรียบร้อย/.test(await k.textContent('#screen-child-history')), '25: ลูกเห็นเหตุผลในประวัติ');
  const old = await db.prepare("SELECT reject_reason FROM Submissions WHERE submission_id = 's2'").first();
  ok(old && old.reject_reason === null, '25: ของเก่าไม่มีเหตุผล (ไม่ถูกแตะ)');
  ok(!errors.length, 'ไม่มี JS error', errors);
  await br.close(); await mf.dispose();
  console.log(fails ? fails + ' ไม่ผ่าน' : 'ผ่านทั้งหมด'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
