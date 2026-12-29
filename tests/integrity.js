'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const dir=path.join(__dirname,'..');
const rows=fs.readFileSync(path.join(dir,'SHA256SUMS.txt'),'utf8').trim().split('\n');
const seen=new Set();
for(const row of rows){
  const m=row.match(/^([0-9a-f]{64})  ([a-zA-Z0-9._/-]+)$/);
  assert.ok(m&&!m[2].startsWith('/')&&!m[2].includes('..')&&!seen.has(m[2]),'清单格式有误');
  const bytes=fs.readFileSync(path.join(dir,m[2]));
  assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),m[1],'文件已改变 '+m[2]);seen.add(m[2]);
}
for(const file of ['index.html','model/echo.js','model/step-1200.json','model/vocab.json','train.js','tests/numeric.js','preview.png'])assert.ok(seen.has(file),file);
console.log('PASS · SHA-256 ·',seen.size,'files');
