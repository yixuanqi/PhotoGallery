// Offline only. Emit individual DDL statements for the original Valley schema.
// Use solely for a new empty database. Never resend the whole sequence blindly.
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join,resolve } from 'node:path';
import { createHash } from 'node:crypto';

const source = await readFile(new URL('../db/schema.sql',import.meta.url),'utf8');
const sql = source.replace(/^\uFEFF/,'').replace(/\r\n/g,'\n').replace(/^[ \t]*--[^\n]*\n/gm,'');
const chunks = [];
let tag = '', start = 0;
for (const m of sql.matchAll(/\$(?:read|write)\$|;/g)) {
  if (tag) {
    if (tag === m[0]) tag = '';
  } else if (m[0] === ';') {
    chunks.push(sql.slice(start,m.index+1).trim());
    start = m.index + 1;
  } else {
    tag = m[0];
  }
}
const expected = ['CREATE TABLE', 'ALTER TABLE', 'REVOKE ALL ON TABLE',
  'CREATE FUNCTION public.valley_read_state','REVOKE ALL ON FUNCTION','GRANT EXECUTE',
  'CREATE FUNCTION public.valley_write_state','REVOKE ALL ON FUNCTION','GRANT EXECUTE'];
if (tag || sql.slice(start).trim() || chunks.length !== expected.length ||
    chunks.some((s,i)=>!s.startsWith(expected[i]))) {
  throw Error('Schema changed. Check statement order and SQL quoting before use.');
}
if (!process.argv[2]) throw Error('Supply a new, non-existent output directory outside this project.');
const out = resolve(process.argv[2]);
const root = fileURLToPath(new URL('../',import.meta.url));
if ((out+'/').toLowerCase().replaceAll('\\','/').startsWith(root.toLowerCase().replaceAll('\\','/'))) {
  throw Error('Choose a directory outside this project.');
}
await mkdir(out);
for (const [i,statement] of chunks.entries()) {
  const name = String(i+1).padStart(2,'0')+'.sql';
  const text = statement+'\n';
  await writeFile(join(out,name),text,{flag:'wx'});
  console.log(name,createHash('sha256').update(text).digest('hex'));
}
