// ลูกจัดห้อง/เลือกตัวละครเอง (KC 2 ธ.ค. 2026)
// ห้อง: ทุกคนในบ้านแก้ได้ (ของที่บ้านมี) + จำว่าใครจัดล่าสุด · ตัวละคร: ลูกใช้ได้เฉพาะตัวที่ว่าง — ตัวเด็กใส่ให้ตัวเอง ตัวผู้ปกครองใส่ให้พ่อแม่ ถอดได้เฉพาะของตัวเอง
const { seedFamily, FAM, P1, P2, C, P3 } = require('./lib/fixture.js');
const { start, call } = require('./lib/mf.js');
let fails = 0;
const ok = (c, l, x) => { console.log(c ? '✓' : '✗', l, x === undefined ? '' : JSON.stringify(x).slice(0, 250)); if (!c) fails++; };
const C2 = '556677889900';
(async () => {
  const { mf, db } = await start({ port: 0 });
  await seedFamily(db);
  await db.prepare("INSERT INTO Members (member_id, family_id, name, role, avatar, created_at) VALUES (?,?,?,?,?,?)").bind(C2, FAM, 'พี่ต้น', 'child', '👦', new Date().toISOString()).run();
  const own = async (id, to) => db.prepare("INSERT INTO Inventory (inv_id,family_id,item_id,price,currency,bought_by,bought_at,assigned_to) VALUES (?,?,?,0,'purple',?,'',?)").bind('i' + id, FAM, id, P1, to || '').run();
  for (const [id, to] of [['dino_dad', P1], ['bear_dad', ''], ['bear_mom', ''], ['dino_kid', C2], ['bear_girl', ''], ['kimono_girl', ''], ['decor_bear'], ['decor_lamp'], ['pet_dino'], ['nest_crown']]) await own(id, to);
  const who = async (id) => String((await db.prepare('SELECT assigned_to AS a FROM Inventory WHERE family_id = ? AND item_id = ?').bind(FAM, id).first()).a || '');

  // ---- ห้อง ----
  let sh = (await call(mf, 'getShop', C)).value;
  ok(sh.canDecor === true && sh.canBuy === false, 'ลูก: จัดห้องได้ แต่ยังซื้อไม่ได้');
  let r = await call(mf, 'saveRoom', C, JSON.stringify([{ id: 'decor_bear', x: .3, s: 1.2 }, { id: 'decor_lamp', x: .7, s: 1 }]), JSON.stringify({ x: .5 }));
  ok(r.ok && r.value.stage.decor.length === 2 && r.value.stage.nest.x === .5, 'ลูกจัดของตกแต่ง + ย้ายไข่ได้', r.error);
  ok(r.ok && r.value.stage.by && r.value.stage.by.member_id === C && r.value.stage.by.name === 'ลูก' && !!r.value.stage.by.at, 'จำว่าลูกจัดล่าสุด', r.value && r.value.stage.by);
  r = await call(mf, 'saveRoom', C, JSON.stringify([{ id: 'decor_plant', x: .3, s: 1 }]));
  ok(!r.ok, 'ลูกวางของที่บ้านยังไม่มีไม่ได้');
  r = await call(mf, 'setWall', C, 'wall_cream'); ok(r.ok, 'ลูกเปลี่ยนผนังได้ (ของที่มี)', r.error);
  r = await call(mf, 'setFloor', C, 'floor_grass'); ok(!r.ok, 'ลูกใช้พื้นที่ยังไม่ได้ซื้อไม่ได้');
  r = await call(mf, 'setNest', C, 'nest_crown'); ok(r.ok && r.value.stage.nest.skin === 'nest_crown', 'ลูกเปลี่ยนฐานไข่ได้', r.error);
  r = await call(mf, 'setPets', C, '[]'); ok(r.ok && r.value.stage.pets.length === 0, 'ลูกพาสัตว์เลี้ยงออก', r.error);
  r = await call(mf, 'setPets', C, '["pet_dino"]'); ok(r.ok && r.value.stage.pets.length === 1, 'ลูกพาสัตว์เลี้ยงเข้าห้อง', r.error);
  r = await call(mf, 'saveRoom', P2, JSON.stringify([{ id: 'decor_bear', x: .5, s: 1 }]));
  ok(r.ok && r.value.stage.by.member_id === P2 && r.value.stage.decor.length === 1, 'แม่บันทึกทีหลัง → ห้องเป็นของแม่ + ชื่อแม่');
  ok((await call(mf, 'getChildDashboard', C2)).value.stage.by.name === 'แม่', 'พี่น้องเห็นว่าใครจัดล่าสุด');
  r = await call(mf, 'saveRoom', P3, '[]'); ok(r.ok && !(await call(mf, 'getShop', C)).value.stage.by.member_id.startsWith('9f'), 'บ้านอื่นแก้ห้องบ้านนี้ไม่ได้');

  // ---- ตัวละคร ----
  r = await call(mf, 'assignAvatar', C, 'bear_girl', C); ok(r.ok && await who('bear_girl') === C, 'ลูกใส่ตัวละครเด็กที่ว่างให้ตัวเอง', r.error);
  r = await call(mf, 'assignAvatar', C, 'kimono_girl', C); ok(r.ok && await who('kimono_girl') === C && await who('bear_girl') === '', 'เปลี่ยนตัวใหม่ → ตัวเดิมกลับไปว่าง', r.error);
  r = await call(mf, 'assignAvatar', C, 'dino_kid', C); ok(!r.ok && await who('dino_kid') === C2, 'แย่งตัวที่พี่ใส่อยู่ไม่ได้', r.error);
  r = await call(mf, 'assignAvatar', C, 'dino_kid', ''); ok(!r.ok && await who('dino_kid') === C2, 'ถอดตัวละครของพี่ไม่ได้');
  r = await call(mf, 'assignAvatar', C, 'bear_girl', C2); ok(!r.ok && await who('bear_girl') === '', 'ใส่ตัวละครให้พี่น้องไม่ได้');
  r = await call(mf, 'assignAvatar', C, 'bear_mom', C); ok(!r.ok, 'ตัวละครผู้ปกครองใส่ให้ตัวเองไม่ได้');
  r = await call(mf, 'assignAvatar', C, 'bear_mom', P2); ok(r.ok && await who('bear_mom') === P2, 'ใส่ตัวละครที่ว่างให้แม่ได้', r.error);
  r = await call(mf, 'assignAvatar', C, 'bear_dad', P1); ok(r.ok && await who('bear_dad') === P1 && await who('dino_dad') === '', 'แต่งให้พ่อเป็นตัวที่ว่าง → ตัวเดิมของพ่อกลับไปว่าง', r.error);
  r = await call(mf, 'assignAvatar', C, 'bear_dad', ''); ok(!r.ok && await who('bear_dad') === P1, 'ถอดตัวละครของพ่อไม่ได้');
  r = await call(mf, 'assignAvatar', C, 'kimono_girl', ''); ok(r.ok && await who('kimono_girl') === '', 'ถอดตัวที่ตัวเองใส่ได้', r.error);
  r = await call(mf, 'assignAvatar', C, 'kimono_boy', C); ok(!r.ok, 'ตัวที่บ้านยังไม่มีใส่ไม่ได้');
  r = await call(mf, 'assignAvatar', P1, 'dino_kid', C); ok(r.ok && await who('dino_kid') === C, 'ผู้ปกครองยังย้ายตัวละครได้ทุกตัวเหมือนเดิม', r.error);
  r = await call(mf, 'buyItem', C, 'decor_plant', ''); ok(!r.ok, 'ลูกยังซื้อของไม่ได้');

  await mf.dispose();
  console.log(fails ? fails + ' ไม่ผ่าน' : 'ผ่านทั้งหมด'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
