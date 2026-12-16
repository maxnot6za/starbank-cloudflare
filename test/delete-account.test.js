// ลบบัญชี (App Store): พิมพ์ "ลบ" · ลบเฉพาะตัวเอง (ต้องมีผู้ปกครองอีกคน) · ลบทั้งครอบครัว
// ข้อสำคัญที่สุด: ครอบครัวอื่นต้องอยู่ครบทุกแถว ทุกตาราง (เทียบข้อมูลก่อน/หลังทีละแถว)
const { chromium } = require('playwright');
const { seedFamily, FAM, FAM2, P1, P2, P3, C } = require('./lib/fixture.js');
const { start, sessionFor, call } = require('./lib/mf.js');
const routes = require(process.env.SB_ROUTES || './lib/routes.js');
let fails = 0;
const ok = (c, l, x) => { console.log(c ? '✓' : '✗', l, x === undefined ? '' : JSON.stringify(x).slice(0, 300)); if (!c) fails++; };
const C2 = 'c2c2c2c2c2c2';
(async () => {
  const { mf, db } = await start({ port: 0 });
  await seedFamily(db);
  const auth = async (who, fn, ...args) => (await mf.dispatchFetch('http://local/auth/api/' + fn, { method: 'POST', headers: { cookie: 'sb_s=' + await sessionFor(db, who) }, body: JSON.stringify({ args }) })).json();

  // ทุกตารางที่มี family_id ต้องอยู่ในรายการลบทั้งครอบครัว (กันลืมตอนเพิ่มตารางใหม่)
  const tables = (await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf%'").all()).results.map(r => r.name);
  const withFam = [];
  for (const t of tables) if ((await db.prepare(`PRAGMA table_info(${t})`).all()).results.some(c => c.name === 'family_id')) withFam.push(t);
  const src = require('fs').readFileSync(__dirname + '/../src/auth.js', 'utf8');
  const listed = JSON.parse(src.match(/FAMILY_TABLES = (\[[^\]]*\])/)[1].replace(/'/g, '"'));
  const missing = withFam.filter(t => !['Members', 'Families'].includes(t) && !listed.includes(t));
  ok(!missing.length, 'FAMILY_TABLES ครบทุกตารางที่มี family_id', missing);

  // ให้ทั้งสองบ้านมีข้อมูลหลายตาราง
  await db.prepare("INSERT INTO Members (member_id, family_id, name, role, avatar, created_at) VALUES (?,?,?,?,?,?)").bind(C2, FAM2, 'ลูกบ้านอื่น', 'child', '👧', new Date().toISOString()).run();
  for (const [kid, fam, mis, par] of [[C, FAM, 'm1', P2], [C2, FAM2, 'mx', P3]]) {
    const s = await call(mf, 'submitMission', mis, kid, fam); await call(mf, 'reviewSubmission', s.value, 'approved', par);
    await call(mf, 'getChildDashboard', kid); await call(mf, 'getParentDashboard', par); await call(mf, 'getShop', par);
  }
  for (const [ep, m, f] of [['https://push.example/p2', P2, FAM], ['https://push.example/p3', P3, FAM2]])
    await db.prepare("INSERT INTO PushSubs (endpoint, member_id, family_id, p256dh, auth, device, created_at) VALUES (?,?,?,'k','a','t',?)").bind(ep, m, f, new Date().toISOString()).run();
  await sessionFor(db, C); await sessionFor(db, C2); await sessionFor(db, P3);

  const dump = async (fid) => {
    const out = {};
    for (const t of withFam) out[t] = (await db.prepare(`SELECT * FROM ${t} WHERE family_id = ? ORDER BY rowid`).bind(fid).all()).results;
    const ids = out.Members.map(m => m.member_id);
    for (const [t, col] of [['PushLog', 'member_id'], ['ChildStats', 'child_id']])
      out[t] = (await db.prepare(`SELECT * FROM ${t} WHERE ${col} IN (${ids.map(() => '?').join(',')}) ORDER BY rowid`).bind(...ids).all()).results;
    return JSON.stringify(out);
  };
  const other0 = await dump(FAM2);
  const count = async (fid) => { let n = 0; for (const t of withFam) n += (await db.prepare(`SELECT COUNT(*) AS n FROM ${t} WHERE family_id = ?`).bind(fid).first()).n; return n; };
  ok(await count(FAM) > 10 && await count(FAM2) > 5, 'ก่อนลบ: สองบ้านมีข้อมูล', [await count(FAM), await count(FAM2)]);

  // กันพลาด
  const fam0 = await dump(FAM);
  ok(!(await auth(P2, 'deleteAccount', 'family', 'ลบบ')).ok && !(await auth(P2, 'deleteAccount', 'family', '')).ok, 'ไม่พิมพ์ "ลบ" ให้ตรง → ไม่ลบ');
  ok(!(await auth(C, 'deleteAccount', 'family', 'ลบ')).ok, 'ลูกลบบัญชีไม่ได้');
  ok(!(await auth(P2, 'deleteAccount', 'xx', 'ลบ')).ok, 'ตัวเลือกผิด → ไม่ลบ');
  ok(await dump(FAM) === fam0, 'ยังไม่มีอะไรเปลี่ยน');

  // ลบเฉพาะบัญชีแม่ (P2)
  const info = await auth(P2, 'deleteAccountInfo');
  ok(info.ok && info.value.otherParent === true && info.value.members.length === 3, 'ข้อมูลก่อนลบ: มีผู้ปกครองอีกคน · สมาชิก 3 คน', info.value);
  let r = await auth(P2, 'deleteAccount', 'me', ' ลบ ');
  ok(r.ok, 'แม่ลบบัญชีตัวเอง');
  const p2 = await db.prepare('SELECT * FROM Members WHERE member_id = ?').bind(P2).first();
  ok(p2 && p2.role === 'gone' && !p2.line_user_id && !p2.username && !p2.pw_hash && p2.name === 'ผู้ปกครอง (ลบบัญชีแล้ว)', 'แถวแม่เหลือแค่ชื่อกลาง ไม่มี LINE/รหัส', p2);
  ok(!(await db.prepare('SELECT COUNT(*) AS n FROM Sessions WHERE member_id = ?').bind(P2).first()).n && !(await db.prepare('SELECT COUNT(*) AS n FROM PushSubs WHERE member_id = ?').bind(P2).first()).n, 'ออกจากระบบทุกเครื่อง + ลบเครื่องแจ้งเตือน');
  ok(!(await call(mf, 'getParentDashboard', P2)).ok, 'แม่ใช้แอปไม่ได้แล้ว');
  const pd = await call(mf, 'getParentDashboard', P1);
  ok(pd.ok && !pd.value.members.some(m => m.member_id === P2) && pd.value.members.length === 2, 'พ่อใช้ต่อได้ · สมาชิกในบ้านไม่มีแม่แล้ว', pd.value && pd.value.members.map(m => m.name));
  const cd = await call(mf, 'getChildDashboard', C);
  ok(cd.ok && cd.value.stats.balance > 0, 'ลูกยังมีดาวอยู่ครบ', cd.value && cd.value.stats);
  ok(await dump(FAM2) === other0, 'บ้านอื่นไม่เปลี่ยนเลย (หลังลบเฉพาะตัว)');
  ok(!(await auth(P1, 'deleteAccount', 'me', 'ลบ')).ok, 'พ่อเหลือเป็นผู้ปกครองคนเดียว → ลบเฉพาะตัวไม่ได้');
  ok((await auth(P1, 'deleteAccountInfo')).value.otherParent === false, 'หน้าจอบอกว่าเหลือแค่ "ลบทั้งครอบครัว"');

  // หน้าจอ: ผู้ปกครองเปิดตั้งค่า → ลบบัญชี → ต้องพิมพ์ "ลบ" ปุ่มถึงกดได้ (ไม่กดลบจริงในหน้าจอ)
  const base = String(await mf.ready).replace(/\/$/, '');
  const br = await chromium.launch(), errors = [];
  const ctx = await br.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.addCookies([{ name: 'sb_s', value: await sessionFor(db, P1), url: base }]);
  const pg = await ctx.newPage(); pg.on('pageerror', e => errors.push(e.message)); await routes(pg); await pg.goto(base + '/');
  await pg.waitForFunction(() => typeof dashboardData !== 'undefined' && dashboardData && dashboardData.family, null, { timeout: 15000 });
  await pg.evaluate(() => { while (MODAL.stack && MODAL.stack.length) MODAL.stack.pop(); closeModal(); showSettings(); setsGo('me'); });
  await pg.click('.del-link'); await pg.waitForSelector('.del-opt.dz');
  ok(await pg.locator('.del-opt').count() === 1, 'หน้าจอ: ผู้ปกครองคนเดียว → มีแค่ "ลบทั้งครอบครัว"');
  await pg.click('.del-opt.dz'); await pg.waitForSelector('#del-go');
  ok(await pg.isDisabled('#del-go'), 'ปุ่มลบถาวรกดไม่ได้จนกว่าจะพิมพ์');
  await pg.fill('#del-word', 'ลบ');
  ok(await pg.isEnabled('#del-go'), 'พิมพ์ "ลบ" → ปุ่มกดได้');
  ok(!errors.length, 'ไม่มี JS error', errors);
  await br.close();

  // ลบทั้งครอบครัว
  r = await auth(P1, 'deleteAccount', 'family', 'ลบ');
  ok(r.ok, 'พ่อลบทั้งครอบครัว');
  ok(await count(FAM) === 0, 'ทุกตารางไม่เหลือแถวของบ้านนี้', await count(FAM));
  ok(!(await db.prepare('SELECT COUNT(*) AS n FROM Families WHERE family_id = ?').bind(FAM).first()).n && !(await db.prepare('SELECT COUNT(*) AS n FROM ChildStats WHERE child_id = ?').bind(C).first()).n, 'ครอบครัว + สถิติลูกถูกลบ');
  ok(!(await call(mf, 'getChildDashboard', C)).ok, 'ลูกออกจากระบบแล้ว');
  ok(await dump(FAM2) === other0, 'บ้านอื่นอยู่ครบทุกแถว ทุกตาราง (หลังลบทั้งครอบครัว)');
  ok((await call(mf, 'getParentDashboard', P3)).ok && (await call(mf, 'getChildDashboard', C2)).ok, 'บ้านอื่นยังใช้แอปได้ปกติ');
  await mf.dispose();
  console.log(fails ? fails + ' ไม่ผ่าน' : 'ผ่านทั้งหมด'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
