// เลิกใช้แจ้งเตือน LINE (16 ธ.ค. 2026): ไม่ยิง api.line.me · ผู้ปกครองที่เคยตั้ง "LINE" ได้แจ้งเตือนในแอปแทน · /line ตอบ OK เฉย ๆ
const { seedFamily, FAM, P1, P2, C } = require('./lib/fixture.js');
const { start, sessionFor, call } = require('./lib/mf.js');
let fails = 0;
const ok = (c, l, x) => { console.log(c ? '✓' : '✗', l, x === undefined ? '' : JSON.stringify(x).slice(0, 300)); if (!c) fails++; };
(async () => {
  const hosts = [];
  const { mf, db } = await start({ outbound: async (req) => { const u = new URL(req.url); hosts.push(u.host + u.pathname); return new Response('', { status: 201 }); } });
  await seedFamily(db);
  const key = ['BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM', 'tBHItJI5svbpez7KI4CCXg'];
  for (const [ep, m] of [['https://push.example/dad', P1], ['https://push.example/mom', P2]])
    await db.prepare("INSERT INTO PushSubs (endpoint, member_id, family_id, p256dh, auth, device, created_at) VALUES (?,?,?,?,?,?,?)").bind(ep, m, FAM, key[0], key[1], 'test', new Date().toISOString()).run();
  // ค่าเก่าในฐานข้อมูล: พ่อ = 'line' (ไม่ตั้ง = LINE เหมือนกัน) · แม่ = ปิดแจ้งเตือนส่งภารกิจ
  await db.prepare("UPDATE Members SET notify_channel = 'line' WHERE member_id = ?").bind(P1).run();
  await db.prepare("UPDATE Members SET notify_channel = NULL, notify_submission = 0 WHERE member_id = ?").bind(P2).run();

  const r = await call(mf, 'submitMission', 'm1', C, FAM);
  ok(r.ok, 'ลูกส่งภารกิจได้');
  await new Promise(res => setTimeout(res, 800));
  ok(hosts.includes('push.example/dad'), 'พ่อ (เดิมตั้ง LINE) ได้แจ้งเตือนในแอปแทน', hosts);
  ok(!hosts.includes('push.example/mom'), 'แม่ปิดแจ้งเตือนส่งภารกิจ → ไม่ส่ง (ยังเคารพสวิตช์เดิม)');
  ok(!hosts.some(h => /line\.me/.test(h)), 'ไม่เรียก api.line.me เลย', hosts);

  hosts.length = 0;
  await call(mf, 'redeemReward', 'r1', C, FAM).catch(() => {});
  await new Promise(res => setTimeout(res, 500));
  ok(!hosts.some(h => /line\.me/.test(h)), 'แลกรางวัล: ไม่เรียก LINE', hosts);

  const res = await mf.dispatchFetch('http://local/line', { method: 'POST', body: JSON.stringify({ events: [{ type: 'message', source: { userId: 'Utest1' }, replyToken: 'x', message: { type: 'text', text: 'เว็บ' } }] }) });
  ok(res.status === 200 && (await res.text()) === 'OK', '/line ตอบ OK (ไม่ประมวลผลแชตแล้ว)');
  ok(!hosts.some(h => /line\.me/.test(h)), 'แชตเข้ามา: ไม่ตอบกลับทาง LINE');

  const pi = await (await mf.dispatchFetch('http://local/auth/api/pushInfo', { method: 'POST', headers: { cookie: 'sb_s=' + await sessionFor(db, P1) }, body: JSON.stringify({ args: [] }) })).json();
  ok(pi.ok && pi.value.devices === 1 && !('channel' in pi.value), 'pushInfo ไม่มีตัวเลือกช่องทางแล้ว', pi);
  const sc = await (await mf.dispatchFetch('http://local/auth/api/setNotifyChannel', { method: 'POST', headers: { cookie: 'sb_s=' + await sessionFor(db, P1) }, body: JSON.stringify({ args: ['line'] }) })).json();
  ok(!sc.ok, 'setNotifyChannel ใช้ไม่ได้แล้ว');
  await mf.dispose();
  console.log(fails ? fails + ' ไม่ผ่าน' : 'ผ่านทั้งหมด'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
