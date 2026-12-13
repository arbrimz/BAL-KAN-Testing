// No bundler: "build" verifies sources parse and the schema applies.
const fs=require('fs');new Function(fs.readFileSync('server.js','utf8').replace(/^#!.*/,'').replace(/require\(/g,'(()=>({}))('));
const D=require('better-sqlite3')(':memory:');D.exec(fs.readFileSync('sql/schema.sql','utf8'));console.log('build ok');
