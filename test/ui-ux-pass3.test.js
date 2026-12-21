// รีวิว UX รอบ 3 (21 ธ.ค. 2026): คอนทราสต์ปุ่ม · ซูมได้ · เพลงปิดเป็นค่าเริ่มต้น · หน้าแรกปุ่มเข้าระบบอยู่จอแรก
// · หน้าหลักผู้ปกครอง: รออนุมัติอยู่ใต้การ์ดดาว · ห้องย่อเป็นแถบ · ไม่เด้ง popup ภารกิจประจำวันเมื่อมีงานค้าง
// · ฟอร์ม: ปุ่ม − + · ไอคอนแถวเดียว · บันทึกติดล่าง · ลบแล้ว "เลิกทำ" ได้ 5 วิ · ชื่อที่มี " ไม่ถูกตัด
// · ประวัติ/สรุป/ตั้งค่า · ร้านค้า (แท็บติดบน · ลูกกด 🤍 บนการ์ด) · ลูก: ยอดดาวใหญ่ · ประวัติแบ่งแท็บ
const { chromium, devices } = require('playwright');
const { seedFamily, FAM, P1, C } = require('./lib/fixture.js');
const { start, sessionFor, call } = require('./lib/mf.js');
const routes = require(process.env.SB_ROUTES || './lib/routes.js');
let fails = 0;
const ok = (c, l, x) => { console.log(c ? '✓' : '✗', l, x === undefined ? '' : JSON.stringify(x).slice(0, 300)); if (!c) fails++; };
const lum = c => { const m = c.match(/[\d.]+/g).map(Number), f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(m[0]) + 0.7152 * f(m[1]) + 0.0722 * f(m[2]); };
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
(async () => {
  const { mf, db } = await start({ port: 0 }); await seedFamily(db);
  await db.prepare("UPDATE Members SET quest_seen = '', news_seen = 99, tree_seen = '9999'").run();
  const base = String(await mf.ready).replace(/\/$/, '');
  const br = await chromium.launch(), errors = [];
  const open = async (id, init) => {
    const ctx = await br.newContext({ ...devices['iPhone 13'] });
    if (id) await ctx.addCookies([{ name: 'sb_s', value: await sessionFor(db, id), url: base }]);
    if (init) await ctx.addInitScript(init);
    const p = await ctx.newPage(); p.on('pageerror', e => errors.push(e.message)); await routes(p); await p.goto(base + '/'); return p; };
  const closeAll = p => p.evaluate(() => { while (MODAL.stack && MODAL.stack.length) MODAL.stack.pop(); closeModal(); });
  const ready = p => p.waitForFunction(() => typeof dashboardData !== 'undefined' && dashboardData && dashboardData.daily, null, { timeout: 15000 });

  // ---- ทั่วไป
  const w = await open(null); await w.waitForSelector('#wl-tab-k');
  ok(!/user-scalable=no|maximum-scale/.test(await w.getAttribute('meta[name=viewport]', 'content')), 'ซูมหน้าจอได้ (ไม่ล็อก user-scalable)');
  ok(await w.evaluate(() => musicMuted()), 'เพลงพื้นหลังปิดเป็นค่าเริ่มต้น');
  ok(await w.evaluate(() => { localStorage.setItem('starbank_music_muted', '0'); return !musicMuted(); }), 'เปิดเพลงแล้ว เครื่องนี้จำไว้');
  const btn = await w.evaluate(() => { const b = document.createElement('button'); b.className = 'btn btn-success'; document.body.appendChild(b); const s = getComputedStyle(b); const r = [s.backgroundColor, s.color]; b.className = 'btn btn-primary'; const s2 = getComputedStyle(b); r.push(s2.backgroundColor, s2.color); b.remove(); return r; });
  ok(ratio(btn[0], btn[1]) >= 4.5 && ratio(btn[2], btn[3]) >= 4.5, 'ปุ่มอนุมัติ/ปุ่มหลัก ตัวขาวผ่าน 4.5:1', btn.concat([ratio(btn[0], btn[1]).toFixed(2), ratio(btn[2], btn[3]).toFixed(2)]));
  await w.click('#wl-tab-k'); await w.waitForTimeout(300);
  ok(await w.evaluate(() => getComputedStyle(document.getElementById('join-code-input')).letterSpacing) === 'normal', 'ช่องรหัสเด็กว่าง: placeholder ไม่เว้นตัวอักษร');

  // ---- ผู้ปกครอง: หน้าหลัก
  const p = await open(P1, () => { try { localStorage.setItem('sb_ui2', '1'); } catch (e) {} }); await ready(p); await p.waitForTimeout(2500);
  ok(!(await p.isVisible('#modal-overlay.show .dq-pop')), 'มีงานรออนุมัติ → ไม่เด้ง popup ภารกิจประจำวัน');
  const order = await p.evaluate(() => { const y = id => { const e = document.getElementById(id); return e && e.offsetHeight ? Math.round(e.getBoundingClientRect().top) : -1; };
    return { pend: y('pend-box'), more: y('parent-daily-more'), red: y('redemption-alert-box'), acts: (document.querySelector('#parent-daily-more .u2-acts') || {}).offsetHeight || 0 }; });
  ok(order.pend > 0 && order.red > 0 && order.pend < order.more && order.red < order.more && order.acts > 0, 'รออนุมัติ + ลูกแลกรางวัล อยู่เหนือปุ่มลัด', order);
  ok(/✓ อนุมัติ/.test(await p.textContent('#parent-pending-home .u2-pr .ok')), 'ปุ่มอนุมัติในหน้าหลักมีคำ');
  const room = await p.evaluate(() => ({ mini: document.body.classList.contains('strip-mini'), bar: getComputedStyle(document.getElementById('room-bar')).display, h: getComputedStyle(document.body).getPropertyValue('--strip-h').trim() }));
  ok(!room.mini || (room.bar === 'flex' && room.h === '50px'), 'ห้องย่อเป็นแถบ 50px (ถ้ามีห้อง)', room);
  if (room.mini) {
    await p.click('#room-bar'); await p.waitForTimeout(400);
    ok(await p.evaluate(() => !document.body.classList.contains('strip-mini') && localStorage.getItem('sb_room_open') === '1'), 'แตะแถบ → เปิดห้องเต็ม จำไว้');
    await p.click('#room-min'); await p.waitForTimeout(300);
    ok(await p.evaluate(() => document.body.classList.contains('strip-mini')), 'กด ▼ → ย่อกลับ');
  }

  // ---- ฟอร์มเพิ่มภารกิจ: − + · ไอคอนแถวเดียว · ปุ่มบันทึกอยู่ในจอ
  await p.evaluate(() => showAddMission()); await p.waitForTimeout(500);
  await p.click('#modal-content .num-step button[aria-label="เพิ่ม"]'); await p.click('#modal-content .num-step button[aria-label="เพิ่ม"]');
  ok(await p.inputValue('#m-stars') === '3', 'ปุ่ม + เพิ่มดาว');
  const f = await p.evaluate(() => { const s = document.querySelector('#modal-content .btn-save').getBoundingClientRect(); const tops = new Set([...document.querySelectorAll('#m-icon-pick button')].map(b => Math.round(b.getBoundingClientRect().top))); return { inView: s.bottom <= innerHeight, rows: tops.size }; });
  ok(f.inView && f.rows === 1, 'ไอคอนแถวเดียว · ปุ่มบันทึกอยู่ในจอ', f);
  await closeAll(p);

  // ---- ชื่อที่มี " ไม่ถูกตัดในช่องแก้ไข + ลบแล้วเลิกทำได้
  // ใช้ภารกิจที่ไม่มีงานรออนุมัติ (ภารกิจที่รออยู่ใช้ทดสอบฝั่งลูกตอนท้าย)
  const mid = await p.evaluate(() => { const busy = dashboardData.pending.map(x => String(x.mission_id)); return dashboardData.missions.find(m => busy.indexOf(String(m.mission_id)) < 0).mission_id; });
  await call(mf, 'webSaveMission', FAM, P1, { mission_id: mid, title: 'อ่าน "แฮร์รี่" 10 หน้า', base_stars: 2, icon: '📚' }).catch(() => {});
  await p.evaluate(() => loadParentDashboard()); await p.waitForTimeout(1500);
  await p.evaluate(id => showEditMission(id), mid); await p.waitForTimeout(400);
  ok(await p.inputValue('#em-title') === 'อ่าน "แฮร์รี่" 10 หน้า', 'ชื่อที่มีเครื่องหมาย " แสดงครบในช่องแก้ไข', await p.inputValue('#em-title'));
  ok(/โบนัสช่วงอีเวนต์/.test(await p.textContent('#modal-content')) && await p.isVisible('#modal-content .form-del'), 'ช่องโบนัสอีเวนต์ + ลิงก์ลบท้ายฟอร์ม');
  await p.click('#modal-content .form-del'); await p.waitForTimeout(300);
  ok(await p.isVisible('#sub-undo.on >> text=เลิกทำ'), 'ลบแล้วขึ้นแถบ เลิกทำ');
  ok((await db.prepare('SELECT is_active FROM Missions WHERE mission_id = ?').bind(mid).first()).is_active, 'ยังไม่ลบจริงระหว่างรอ 5 วิ');
  await p.click('#sub-undo button'); await p.waitForTimeout(6000);
  ok((await db.prepare('SELECT is_active FROM Missions WHERE mission_id = ?').bind(mid).first()).is_active, 'กดเลิกทำ → ภารกิจยังอยู่');
  await p.evaluate(id => showEditMission(id), mid); await p.waitForTimeout(300);
  await p.click('#modal-content .form-del'); await p.waitForTimeout(6500);
  ok(!(await db.prepare('SELECT is_active FROM Missions WHERE mission_id = ?').bind(mid).first()).is_active, 'ไม่กดเลิกทำ → ลบจริงหลัง 5 วิ');

  // ---- ประวัติอนุมัติ: ลูกคนเดียวไม่ขึ้นชื่อ · ประวัติแลกรางวัลมีปุ่มมอบ
  await p.evaluate(() => parentNav('approvals')); await p.waitForTimeout(500);
  ok(!/^\s*ลูก —/.test(await p.textContent('#review-history-list .rh-row div div')), 'ประวัติอนุมัติ: ลูกคนเดียว ไม่ขึ้นชื่อซ้ำ');
  await p.evaluate(() => parentNav('rewards')); await p.waitForTimeout(500);
  ok(await p.locator('#parent-redemption-history .rd-give').count() >= 1, 'ประวัติแลกรางวัล: ยังไม่ได้มอบ → มีปุ่ม ✓ มอบแล้ว');

  // ---- สรุปรายวัน: วันว่างติดกันรวมเป็นการ์ดเดียว
  await p.evaluate(() => openSummary()); await p.waitForSelector('#daily-summary-list .card', { timeout: 8000 }); await p.waitForTimeout(400);
  ok(await p.locator('#daily-summary-list .sum-empty').count() >= 1 && await p.locator('#daily-summary-list > .card').count() < 7, 'สรุปรายวัน: วันว่างรวมกัน', await p.locator('#daily-summary-list > .card').count());

  // ---- ตั้งค่า: หัวการ์ดอ่านออก · แยก ลูกเข้าระบบ
  await p.evaluate(() => showSettings()); await p.waitForTimeout(800);
  const h3 = await p.evaluate(() => { const h = document.querySelector('#set-root .card h3'); return [getComputedStyle(h).color, getComputedStyle(h.closest('.card')).backgroundColor]; });
  ok(ratio(h3[0], h3[1]) >= 4.5, 'ตั้งค่า: หัวการ์ดครอบครัวอ่านออก', h3);
  await p.evaluate(() => setsGo('kid')); await p.waitForSelector('#access-kid-slot .acc-row', { timeout: 8000 });
  ok(/เพิ่มเด็ก/.test(await p.textContent('#access-kid-slot')) && !/เพิ่มเด็ก/.test(await p.textContent('#access-slot')), 'ตั้งค่า: หน้า ลูกเข้าระบบ แยกจากบัญชีผู้ปกครอง');
  await closeAll(p);

  // ---- ร้านค้า: แท็บติดบน
  await p.click('#pnav-shop'); await p.waitForSelector('#screen-parent-shop .shop-item');
  await p.evaluate(() => window.scrollTo(0, 900)); await p.waitForTimeout(300);
  const tabTop = await p.evaluate(() => Math.round(document.querySelector('#screen-parent-shop .shop-tabs').getBoundingClientRect().top));
  ok(tabTop >= 0 && tabTop < 10, 'ร้านค้า: เลื่อนลงแล้วแท็บหมวดติดด้านบน', tabTop);

  // ---- ลูก
  const k = await open(C, () => { try { localStorage.setItem('sb_ui2', '1'); } catch (e) {} }); await ready(k); await k.waitForTimeout(1500); await closeAll(k);
  await k.click('#cnav-shop').catch(() => k.evaluate(() => childNav('shop'))); await k.waitForSelector('#screen-child-shop .shop-item');
  ok(await k.locator('#screen-child-shop .shop-want').count() > 0, 'ร้านค้า (ลูก): มีปุ่ม 🤍 บนการ์ด');
  await k.locator('#screen-child-shop .shop-want').first().click(); await k.waitForTimeout(1200);
  ok(await k.locator('#screen-child-shop .shop-want.on').count() === 1, 'แตะ 🤍 → อยากได้ชิ้นนั้น (💜)');
  await k.evaluate(() => childNav('rewards')); await k.waitForTimeout(400);
  ok(parseFloat(await k.evaluate(() => getComputedStyle(document.getElementById('reward-balance')).fontSize)) >= 28, 'แลกรางวัล: ยอดดาวตัวใหญ่');
  await k.evaluate(() => childNav('history')); await k.waitForTimeout(400);
  ok(await k.isVisible('#child-history-list') && !(await k.isVisible('#child-redemption-list')), 'ประวัติ: เริ่มที่แท็บภารกิจ');
  await k.click('.hist-seg button:nth-child(2)'); await k.waitForTimeout(200);
  ok(await k.isVisible('#child-redemption-list') && !(await k.isVisible('#child-history-list')), 'กด แลกรางวัล → เห็นประวัติแลกรางวัล');
  ok(/ถ้าผ่าน/.test(await k.textContent('#child-history-list')), 'ภารกิจที่รอ บอกดาวที่จะได้');

  ok(!errors.length, 'ไม่มี JS error', errors);
  await br.close(); await mf.dispose(); console.log(fails ? fails + ' ไม่ผ่าน' : 'ผ่านทั้งหมด'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
