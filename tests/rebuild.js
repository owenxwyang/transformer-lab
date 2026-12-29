'use strict';
// source-only 构建，在新目录内从随机初始化复建可直接双击的运行目录。
const fs=require('node:fs'),path=require('node:path'),{spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');
if(!process.argv[2])throw Error('用法 node tests/rebuild.js 新目录');
const target=path.resolve(process.argv[2]);
fs.mkdirSync(target,{recursive:false});
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
fs.writeFileSync(path.join(target,'index.html'),html,{flag:'wx'});
fs.mkdirSync(path.join(target,'src'));
for(const [,name] of html.matchAll(/(?:src|href)="(src\/[\w-]+\.(?:js|css))"/g)){
  fs.copyFileSync(path.join(root,name),path.join(target,name),fs.constants.COPYFILE_EXCL);
}
fs.copyFileSync(path.join(root,'train.js'),path.join(target,'train.js'));
const child=spawnSync(process.execPath,['train.js','model'],{cwd:target,encoding:'utf8',timeout:155000});
if(child.error)throw child.error;
if(child.status!==0)throw Error('训练程序返回错误 '+child.stderr.slice(-500));
const {verify}=require('./verify-model');
console.log(JSON.stringify({status:'PASS',node:process.version,rebuilt:verify(path.join(target,'model'))}));
