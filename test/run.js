// รันทดสอบทั้งหมด: node run.js  ·  ข้ามเทสต์ที่ช้า (นาฬิกาปลุก ~65 วิ, UI สองเครื่อง): node run.js --quick
const { spawnSync } = require('child_process');
const quick = process.argv.includes('--quick');
const files = ['api.test.js', 'page.test.js', 'password.test.js', 'sprites.test.js', 'shop.test.js', 'egg.test.js', 'dinoroom.test.js', ...(quick ? [] : ['urgent.test.js', 'ui-urgent.test.js', 'ui-shop.test.js', 'ui-tree.test.js', 'theme.test.js', 'ui-stage.test.js', 'ui-egg.test.js', 'presence.test.js', 'pet.test.js', 'ui-egg-rare.test.js', 'ui-egg-jackpot.test.js', 'kidroom.test.js', 'ui-kidroom.test.js', 'purple.test.js', 'ui-purple.test.js', 'ui-news.test.js', 'ui-reload.test.js', 'ui-weekly.test.js', 'ui-nest.test.js', 'ui-popups.test.js', 'ui-sfx.test.js', 'ui-kid2.test.js', 'ui-pettap.test.js', 'ui-eggpity.test.js', 'deduct.test.js', 'ui-deduct.test.js', 'ui-tour.test.js', 'ui-reward.test.js', 'socks.test.js', 'ui-socks.test.js', 'ui-santa-pop.test.js', 'ui-xfx.test.js', 'ui-soon.test.js', 'profile.test.js'])];
const failed = [];
for (const f of files) {
  console.log('\n=== ' + f + ' ===');
  const r = spawnSync(process.execPath, [__dirname + '/' + f], { stdio: 'inherit' });
  if (r.status !== 0) failed.push(f);
}
console.log('\n' + (failed.length ? '✗ ไม่ผ่าน: ' + failed.join(', ') : '✓ ผ่านทุกไฟล์'));
process.exit(failed.length ? 1 : 0);
