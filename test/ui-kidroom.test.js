// หน้าจอ: ลูกจัดห้อง/เลือกตัวละครเอง (KC 2 ธ.ค. 2026)
const { chromium, devices } = require('playwright');
const { seedFamily, FAM, P1, P2, C } = require('./lib/fixture.js');
const { start, sessionFor } = require('./lib/mf.js');
const routes = require(process.env.SB_ROUTES || './lib/routes.js');
const OUT = require('os').tmpdir() + '/starbank-shots/'; require('fs').mkdirSync(OUT, { recursive: true });
let fails = 0;
const ok = (c, l, x) => { console.log(c ? '✓' : '✗', l, x === undefined ? '' : JSON.stringify(x).slice(0, 250)); if (!c) fails++; };
const C2 = '556677889900';
(async () => {
  const { mf, db } = await start({ port: 0 });
  await seedFamily(db);
  const today = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
  await db.prepare("INSERT INTO Members (member_id, family_id, name, role, avatar, created_at) VALUES (?,?,?,?,?,?)").bind(C2, FAM, 'พี่ต้น', 'child', '👦', new Date().toISOString()).run();
  await db.prepare('UPDATE Members SET quest_seen = ?, tree_seen = ?').bind(today, '9999').run();
  for (const [id, to] of [['dino_dad', P1], ['bear_mom', ''], ['dino_mom', P2], ['dino_kid', C2], ['bear_girl', ''], ['decor_bear', ''], ['decor_lamp', ''], ['decor_tent', ''], ['floor_dino', ''], ['pet_dino', '']])
    await db.prepare("INSERT INTO Inventory (inv_id,family_id,item_id,price,currency,bought_by,bought_at,assigned_to) VALUES (?,?,?,0,'purple',?,'',?)").bind('i' + id, FAM, id, P1, to).run();
  await db.prepare('UPDATE Families SET stage = ? WHERE family_id = ?').bind(JSON.stringify({ decor: [{ id: 'decor_tent', x: .82, s: 1 }], pets: [] }), FAM).run();
  const base = String(await mf.ready).replace(/\/$/, '');
  const browser = await chromium.launch(), errors = [];
  const open = async (id) => { const ctx = await browser.newContext({ ...devices['iPhone 13'] });
    await ctx.addCookies([{ name: 'sb_s', value: await sessionFor(db, id), url: base }]);
    const p = await ctx.newPage(); await routes(p); p.on('pageerror', e => errors.push(e.message)); await p.goto(base + '/'); return p; };
  const kid = await open(C);
  await kid.waitForSelector('#cnav-shop', { timeout: 15000 }); await kid.waitForTimeout(800);
  await kid.click('#cnav-shop'); await kid.waitForSelector('#screen-child-shop .inv-card');
  ok(/จัดห้อง/.test(await kid.textContent('#screen-child-shop .inv-card .inv-go')), 'ลูก: การ์ดหัวร้านเป็น "จัดห้อง ›"');

  // ตกแต่ง: แก้ได้ + บันทึก
  await kid.click('#screen-child-shop .inv-card'); await kid.waitForSelector('#modal-content .shop-tabs');
  await kid.click('#modal-content .shop-tabs button:has-text("ตกแต่ง")'); await kid.waitForSelector('#room-pal');
  ok(await kid.locator('#modal-content button:has-text("บันทึกห้อง")').count() === 1 && !/ดูได้อย่างเดียว/.test(await kid.textContent('#modal-content')), 'ลูก: หน้าตกแต่งมีชุดของ + ปุ่มบันทึก (ไม่ใช่ดูอย่างเดียว)');
  await kid.locator('#room-pal > *:has-text("ตุ๊กตาหมี")').first().click(); await kid.waitForTimeout(300);
  await kid.click('#modal-content button:has-text("บันทึกห้อง")'); await kid.waitForTimeout(1200);
  let st = JSON.parse((await db.prepare('SELECT stage FROM Families WHERE family_id = ?').bind(FAM).first()).stage);
  ok(st.decor.some(d => d.id === 'decor_bear') && st.by && st.by.id === C, 'ลูกวางตุ๊กตาหมีแล้วบันทึก → เข้าห้องจริง + จำว่าลูกจัด', st);
  await kid.waitForSelector('#modal-content .st-by');
  ok(/จัดห้องล่าสุดโดย เรา/.test(await kid.textContent('#modal-content .st-by')), 'แถบบอก "จัดห้องล่าสุดโดย เรา"');
  await kid.screenshot({ path: OUT + 'kr1-kid-decor.png' });

  // พื้น: ปุ่มใช้พื้นนี้
  await kid.click('#modal-content .shop-tabs button:has-text("พื้น")'); await kid.waitForTimeout(400);
  ok(await kid.locator('#modal-content .inv-btn:has-text("ใช้พื้นนี้")').count() === 1, 'ลูก: แท็บพื้นมีปุ่ม "ใช้พื้นนี้"');
  await kid.click('#modal-content .inv-btn:has-text("ใช้พื้นนี้")'); await kid.waitForTimeout(1000);
  st = JSON.parse((await db.prepare('SELECT stage FROM Families WHERE family_id = ?').bind(FAM).first()).stage);
  ok(st.floor === 'floor_dino', 'ลูกเปลี่ยนพื้นได้', st.floor);

  // ตัวละคร
  await kid.click('#modal-content .shop-tabs button:has-text("ตัวละคร")'); await kid.waitForTimeout(600);
  const rows = await kid.$$eval('#modal-content .inv-row', rs => rs.map(r => [r.querySelector('.inv-t').firstChild.textContent.trim(), r.querySelector('small').textContent, [...r.querySelectorAll('button')].map(b => b.textContent).join('|')]));
  const row = n => rows.find(r => r[0] === n) || [];
  ok(/พี่ต้นใส่อยู่/.test(row('ลูกไดโน')[1]) && !row('ลูกไดโน')[2], 'ตัวที่พี่ใส่อยู่: บอกชื่อ ไม่มีปุ่ม', row('ลูกไดโน'));
  ok(row('น้องหมีชมพู')[2] === 'ใส่ให้หนู', 'ตัวเด็กที่ว่าง: ปุ่ม "ใส่ให้หนู"', row('น้องหมีชมพู'));
  ok(row('แม่หมี')[2] === 'ให้พ่อ|ให้แม่', 'ตัวผู้ปกครองที่ว่าง: ปุ่ม "ให้พ่อ" "ให้แม่"', row('แม่หมี'));
  ok(!row('พ่อไดโน')[2], 'ตัวที่พ่อใส่อยู่: ไม่มีปุ่ม', row('พ่อไดโน'));
  await kid.screenshot({ path: OUT + 'kr2-kid-avatar.png' });
  await kid.click('#modal-content .inv-row:has-text("น้องหมีชมพู") button'); await kid.waitForTimeout(1200);
  let a = await db.prepare("SELECT assigned_to AS a FROM Inventory WHERE item_id = 'bear_girl'").first();
  ok(a.a === C, 'กด "ใส่ให้หนู" → ใส่จริง', a);
  ok(await kid.locator('#modal-content .inv-row:has-text("น้องหมีชมพู") button:has-text("ถอดออก")').count() === 1 && /หนูใส่อยู่/.test(await kid.textContent('#modal-content .inv-row:has-text("น้องหมีชมพู")')), 'แถวเปลี่ยนเป็น "หนูใส่อยู่ · ถอดออก"');
  await kid.click('#modal-content .inv-row:has-text("แม่หมี") button:has-text("ให้แม่")'); await kid.waitForTimeout(1200);
  a = await db.prepare("SELECT assigned_to AS a FROM Inventory WHERE item_id = 'bear_mom'").first();
  ok(a.a === P2, 'ลูกแต่งตัวให้แม่ด้วยตัวที่ว่าง', a);
  await kid.screenshot({ path: OUT + 'kr3-kid-avatar-after.png' });
  await kid.click('#modal-content .dq-btn.g');

  // ป๊อปอัปของในร้าน: ของที่บ้านมี → ลูกกดใช้ได้
  await kid.click('#screen-child-shop .shop-tabs button:has-text("พื้น")'); await kid.waitForTimeout(500);
  await kid.click('#screen-child-shop .shop-item:has-text("พื้นไม้")');
  await kid.waitForSelector('#modal-content h2');
  ok(await kid.locator('#modal-content button:has-text("ใช้พื้นนี้")').count() === 1, 'ป๊อปอัปพื้นในร้าน: ลูกกด "ใช้พื้นนี้" ได้');
  await kid.click('#modal-content .dq-btn.g');

  // ผู้ปกครองเห็นว่าลูกจัดห้อง
  const dad = await open(P1);
  await dad.waitForSelector('#pnav-shop', { timeout: 15000 }); await dad.waitForTimeout(800);
  await dad.click('#pnav-shop'); await dad.waitForSelector('#screen-parent-shop .inv-card');
  ok(/จัดการ/.test(await dad.textContent('#screen-parent-shop .inv-card .inv-go')), 'ผู้ปกครอง: การ์ดยังเป็น "จัดการ ›"');
  await dad.click('#screen-parent-shop .inv-card'); await dad.waitForSelector('#modal-content .shop-tabs');
  await dad.click('#modal-content .shop-tabs button:has-text("ตกแต่ง")'); await dad.waitForSelector('#modal-content .st-by');
  ok(/จัดห้องล่าสุดโดย ลูก/.test(await dad.textContent('#modal-content .st-by')), 'ผู้ปกครองเห็น "จัดห้องล่าสุดโดย ลูก"');
  await dad.screenshot({ path: OUT + 'kr4-parent-decor.png' });
  ok(!errors.length, 'ไม่มี JS error', errors);
  await browser.close(); await mf.dispose();
  console.log(fails ? fails + ' ไม่ผ่าน' : 'ผ่านทั้งหมด'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
