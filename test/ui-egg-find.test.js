// ของใหม่จากไข่ต้องหาเจอ: ป้าย "ใหม่"/เรียงก่อน (isNew จาก getShop) · ลูกกด "วางในห้องเลย" แล้ววางลงห้องทันที ·
// เปิดร้านไว้ก่อนฟัก → รายการไม่ค้าง · จุดแดงบนการ์ด 🎒 · สัตว์เลี้ยงจากไข่ → พาเข้าห้องเลย
const { chromium } = require('playwright');
const { seedFamily, FAM, P1, C } = require('./lib/fixture.js');
const { start, sessionFor, call } = require('./lib/mf.js');
const routes = require(process.env.SB_ROUTES || './lib/routes.js');
const OUT = require('os').tmpdir() + '/starbank-shots/'; require('fs').mkdirSync(OUT, { recursive: true });
let fails = 0;
const ok = (c, l, x) => { console.log(c ? '✓' : '✗', l, x === undefined ? '' : JSON.stringify(x).slice(0, 300)); if (!c) fails++; };
const own = (db, id, at) => db.prepare("INSERT INTO Inventory (inv_id,family_id,item_id,price,currency,bought_by,bought_at,assigned_to) VALUES (?,?,?,0,'egg',?,?,'')").bind('x' + id, FAM, id, C, at).run();
(async () => {
  const { mf, db } = await start({ port: 0 });
  await seedFamily(db);
  const today = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
  await db.prepare('UPDATE Members SET quest_seen = ?, tree_seen = ?, egg_seen = ?, news_seen = 99').bind(today, '9999', FAM + '|1:f').run();

  // API: isNew = ได้มาไม่เกิน 7 วัน + ยังไม่ได้วาง · ของเก่า/ของที่วางแล้ว = ไม่ใหม่
  const old = new Date(Date.now() - 10 * 864e5).toISOString();
  await own(db, 'decor_bear', old); await own(db, 'decor_drum', new Date().toISOString());
  let sh = (await call(mf, 'getShop', C)).value, it = id => sh.items.find(i => i.id === id);
  ok(it('decor_drum').isNew === true && it('decor_bear').isNew === false && it('decor_drum').got, 'getShop: ของเพิ่งได้ = ใหม่ · ได้มา 10 วันแล้ว = ไม่ใหม่', [it('decor_drum'), it('decor_bear').isNew]);
  ok(sh.items.filter(i => i.free).every(i => !i.isNew), 'ของฟรีไม่ขึ้นว่าใหม่');
  const r = await call(mf, 'saveRoom', C, JSON.stringify([{ id: 'decor_drum', x: .3, s: 1 }]));
  sh = (await call(mf, 'getShop', C)).value;
  ok(it('decor_drum').isNew === false, 'วางในห้องแล้ว → ไม่ใหม่');
  await db.prepare("DELETE FROM Inventory").run(); await db.prepare("UPDATE Families SET stage = NULL").run().catch(() => {});

  // ไข่พร้อมฟัก · มีของในไข่ครบทุกอย่างยกเว้นจรวด → ฟักแล้วได้จรวดแน่นอน
  await db.prepare("INSERT INTO Eggs (egg_id,family_id,status,warm,goal,day,day_warm,contrib,hugs,found_by,found_at,created_at,tier) VALUES (?,?,'ready',15,15,?,0,?,'{}',?,?,?,'normal')")
    .bind(FAM + '|1', FAM, today, JSON.stringify({ [C]: 5 }), C, today, today).run();
  const all = (await call(mf, 'getShop', C)).value.items.filter(i => i.egg && (i.tier || 'normal') === 'normal' && i.id !== 'decor_rocket');
  for (const x of all) await own(db, x.id, old);

  const base = String(await mf.ready).replace(/\/$/, '');
  const browser = await chromium.launch(), errors = [];
  const open = async (id) => { const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
    await ctx.addCookies([{ name: 'sb_s', value: await sessionFor(db, id), url: base }]);
    const p = await ctx.newPage(); await routes(p); p.on('pageerror', e => errors.push(e.message)); await p.goto(base + '/'); return p; };

  // ลูกเปิดร้านก่อน (แอปจำรายการของไว้) แล้วค่อยฟัก
  const kid = await open(C);
  await kid.waitForSelector('#avatar-strip .strip-egg.ready', { timeout: 15000 });
  await kid.click('#cnav-shop'); await kid.waitForSelector('#screen-child-shop .inv-card'); await kid.waitForTimeout(500);
  ok(!(await kid.locator('#screen-child-shop .inv-newb').count()), 'ก่อนฟัก: การ์ด 🎒 ไม่มีจุดของใหม่');
  await kid.click('#cnav-home').catch(() => {});
  await kid.click('#avatar-strip .strip-egg', { force: true }); await kid.click('#modal-content button:has-text("ฟักเลย")');
  await kid.waitForSelector('#egg-pop.on');
  for (let i = 0; i < 3; i++) { await kid.click('#ep-egg'); await kid.waitForTimeout(400); }
  await kid.waitForSelector('#egg-pop .ep-prize.on', { timeout: 8000 }); await kid.waitForTimeout(900);
  const place = kid.locator('#egg-pop button:has-text("วางในห้องเลย")');
  ok(await place.count() === 1, 'ลูกเห็นปุ่ม "วางในห้องเลย" ในหน้าฟักไข่');
  await kid.screenshot({ path: OUT + 'f1-hatch-place.png' });
  await place.click();
  await kid.waitForSelector('#room-ed .dc', { timeout: 8000 }); await kid.waitForTimeout(600);
  const st = await kid.evaluate(() => ({ list: ROOM.list.map(x => x.id), sel: ROOM.sel, dirty: ROOM.dirty, tab: SHOP.inv,
    first: document.querySelector('#room-pal button').textContent, firstNew: document.querySelector('#room-pal button').classList.contains('new') }));
  ok(st.tab === 'decor' && st.list.includes('decor_rocket') && st.list[st.sel] === 'decor_rocket' && st.dirty, 'กดแล้ว: เปิดแท็บตกแต่ง + จรวดวางในห้องแล้ว (เลือกไว้ · ยังไม่บันทึก)', st);
  ok(/จรวด/.test(st.first), 'ถาด: ของใหม่อยู่ช่องแรก', st.first);
  await kid.screenshot({ path: OUT + 'f2-room-placed.png' });
  await kid.click('#modal-content button:has-text("บันทึกห้อง")'); await kid.waitForTimeout(1200);
  const saved = JSON.parse((await db.prepare('SELECT stage FROM Families WHERE family_id = ?').bind(FAM).first()).stage || '{}');
  ok(JSON.stringify(saved).includes('decor_rocket'), 'บันทึกห้อง → จรวดอยู่ในห้องของครอบครัว');
  await kid.evaluate(() => { INV.open = false; closeModal(); });

  // กด "เย้!" ไปก่อน (ของใหม่ยังไม่ได้วาง) → การ์ด 🎒 มีจุดแดง · เปิดแล้วไปแท็บที่มีของใหม่ · ป้ายใหม่ช่องแรก
  await db.prepare("DELETE FROM Inventory WHERE item_id = 'decor_bear'").run();
  await own(db, 'decor_bear', new Date().toISOString());
  await kid.evaluate(() => { SHOP.data = null; }); await kid.click('#cnav-shop'); await kid.waitForSelector('#screen-child-shop .inv-newb', { timeout: 8000 });
  ok(/ของใหม่ 1 ชิ้น/.test(await kid.textContent('#screen-child-shop .inv-newb')), 'การ์ด 🎒: "ของใหม่ 1 ชิ้น ยังไม่ได้วาง"');
  await kid.screenshot({ path: OUT + 'f3-shop-new.png' });
  await kid.click('#screen-child-shop .inv-card'); await kid.waitForSelector('#room-pal button'); await kid.waitForTimeout(500);
  const p2 = await kid.evaluate(() => ({ tab: SHOP.inv, dot: !!document.querySelector('.shop-tabs button.on .inv-dot'), first: document.querySelector('#room-pal button').textContent, nw: document.querySelectorAll('#room-pal .nw').length }));
  ok(p2.tab === 'decor' && p2.dot && /ตุ๊กตาหมี/.test(p2.first) && /ใหม่/.test(p2.first) && p2.nw === 1, 'เปิดกระเป๋า → แท็บตกแต่ง (จุดแดง) · ตุ๊กตาหมีช่องแรก ป้ายใหม่ 1 ชิ้น', p2);
  await kid.screenshot({ path: OUT + 'f4-inv-new.png' });
  await kid.evaluate(() => { INV.open = false; closeModal(); });

  // สัตว์เลี้ยงจากไข่ → ปุ่ม "พาเข้าห้องเลย" พาเข้าห้องจริง
  const pet = (await call(mf, 'getShop', C)).value.items.find(i => i.kind === 'pet' && i.egg);
  if (pet) {
    await db.prepare("DELETE FROM Inventory WHERE item_id = ?").bind(pet.id).run(); await own(db, pet.id, new Date().toISOString());
    await kid.evaluate(p => { SHOP.data = null; eggPopClose(); eggPop('<span id="ep-egg"></span><span id="ep-rays"></span><span id="ep-tag"></span><span id="ep-prize"></span><div id="ep-msg"></div>'); eggReveal(p, 'ได้สัตว์เลี้ยง', '', null); }, { kind: 'pet', id: pet.id, name: pet.name, sprite: pet.sprite });
    await kid.waitForSelector('#egg-pop button:has-text("พาเข้าห้องเลย")', { timeout: 5000 });
    await kid.click('#egg-pop button:has-text("พาเข้าห้องเลย")'); await kid.waitForTimeout(1800);
    const s2 = JSON.parse((await db.prepare('SELECT stage FROM Families WHERE family_id = ?').bind(FAM).first()).stage || '{}');
    ok(JSON.stringify(s2.pets || []).includes(pet.id), 'สัตว์เลี้ยงจากไข่: กดแล้วพาเข้าห้อง', s2.pets);
  } else ok(false, 'ไม่พบสัตว์เลี้ยงในไข่');
  ok(!errors.length, 'ไม่มี JS error', errors);
  await browser.close(); await mf.dispose();
  console.log(fails ? fails + ' ไม่ผ่าน' : 'ผ่านทั้งหมด'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
