/**
 * 数据库一键重置工具
 * 当你在实验过程中改乱了数据，运行 `npm run db:reset` 即可恢复出厂演示数据
 */
const fs = require('node:fs');
const env = require('../src/config/env');
const { getDb, closeDb } = require('../src/config/db');

closeDb();

for (const suffix of ['', '-wal', '-shm', '-journal']) {
  const target = `${env.DB_PATH}${suffix}`;
  if (fs.existsSync(target)) {
    fs.unlinkSync(target);
  }
}

getDb();
closeDb();
console.log(`✅ 数据库已成功重置并重新写入教学演示数据：${env.DB_PATH}`);
