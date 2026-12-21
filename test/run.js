// รันทดสอบทั้งหมด: node run.js (3 ไฟล์พร้อมกัน · --jobs=N ปรับได้) ·  ข้ามเทสต์ที่ช้า (นาฬิกาปลุก ~65 วิ, UI สองเครื่อง): node run.js --quick
const { spawn } = require('child_process');
const quick = process.argv.includes('--quick');
const files = ['api.test.js', 'page.test.js', 'password.test.js', 'sprites.test.js', 'shop.test.js', 'egg.test.js', 'dinoroom.test.js', ...(quick ? [] : ['urgent.test.js', 'ui-urgent.test.js', 'ui-shop.test.js', 'ui-tree.test.js', 'theme.test.js', 'ui-stage.test.js', 'ui-egg.test.js', 'presence.test.js', 'pet.test.js', 'ui-egg-rare.test.js', 'ui-egg-jackpot.test.js', 'kidroom.test.js', 'ui-kidroom.test.js', 'purple.test.js', 'ui-purple.test.js', 'ui-news.test.js', 'ui-reload.test.js', 'ui-weekly.test.js', 'ui-nest.test.js', 'ui-popups.test.js', 'ui-sfx.test.js', 'ui-kid2.test.js', 'ui-pettap.test.js', 'ui-eggpity.test.js', 'deduct.test.js', 'ui-deduct.test.js', 'ui-tour.test.js', 'ui-reward.test.js', 'socks.test.js', 'ui-socks.test.js', 'ui-santa-pop.test.js', 'ui-xfx.test.js', 'ui-soon.test.js', 'profile.test.js', 'ui-egg-find.test.js', 'line-off.test.js', 'delete-account.test.js', 'ui-ux-pass.test.js', 'ui-ux-pass2.test.js', 'ui-ux-pass3.test.js', 'ui-header.test.js'])];
// รันพร้อมกันทีละ JOBS ไฟล์ (แต่ละไฟล์มี Worker จำลอง + DB ในหน่วยความจำของตัวเอง ไม่แชร์กัน) · --jobs=1 = ทีละไฟล์แบบเดิม
// ผลของแต่ละไฟล์พิมพ์รวดเดียวตอนไฟล์นั้นจบ (ไม่ปนกัน) · เรียงไฟล์ช้าไว้ก่อนให้จบพร้อม ๆ กัน
const JOBS = Math.max(1, Number((process.argv.find(a => a.startsWith('--jobs=')) || '').split('=')[1]) || 3);
const SLOW = ['sprites.test.js', 'urgent.test.js', 'ui-socks.test.js', 'ui-tour.test.js', 'ui-kid2.test.js'];
const queue = files.slice().sort((a, b) => (SLOW.includes(b) ? 1 : 0) - (SLOW.includes(a) ? 1 : 0));
const failed = [], times = {}, t0 = Date.now();
let running = 0;
function next() {
  if (!queue.length) { if (!running) done(); return; }
  const f = queue.shift(); running++;
  const st = Date.now(), ch = spawn(process.execPath, [__dirname + '/' + f], { stdio: ['ignore', 'pipe', 'pipe'] });
  let out = ''; ch.stdout.on('data', d => out += d); ch.stderr.on('data', d => out += d);
  ch.on('close', code => {
    times[f] = Math.round((Date.now() - st) / 1000);
    process.stdout.write('\n=== ' + f + ' (' + times[f] + ' วิ) ===\n' + out);
    if (code !== 0) failed.push(f);
    running--; next();
  });
}
function done() {
  const mins = ((Date.now() - t0) / 60000).toFixed(1);
  console.log('\nใช้เวลา ' + mins + ' นาที (' + JOBS + ' ไฟล์พร้อมกัน) · ช้าสุด: ' + Object.entries(times).sort((a, b) => b[1] - a[1]).slice(0, 5).map(x => x[0] + ' ' + x[1] + 'วิ').join(', '));
  console.log('\n' + (failed.length ? '✗ ไม่ผ่าน: ' + failed.join(', ') : '✓ ผ่านทุกไฟล์'));
  process.exit(failed.length ? 1 : 0);
}
for (let i = 0; i < JOBS; i++) next();
