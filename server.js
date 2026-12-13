const express=require('express'),http=require('http'),crypto=require('crypto'),fs=require('fs'),path=require('path');
const {WebSocketServer}=require('ws'),Database=require('better-sqlite3');
const DATA=process.env.DATA_DIR||'./data';fs.mkdirSync(DATA,{recursive:true});
const db=new Database(path.join(DATA,'app.db'));db.pragma('journal_mode=WAL');db.pragma('foreign_keys=ON');
db.exec(fs.readFileSync(path.join(__dirname,'sql/schema.sql'),'utf8'));
const cols=t=>db.prepare(`PRAGMA table_info(${t})`).all().map(c=>c.name);
const NEWC=[['category',"TEXT DEFAULT ''"],['priority',"TEXT DEFAULT 'Medium'"],['rot','REAL DEFAULT 0'],['z','INTEGER DEFAULT 0'],['locked','INTEGER DEFAULT 0'],['kind',"TEXT DEFAULT 'note'"],['asset_id','INTEGER']];
if(NEWC.some(([c])=>!cols('notes').includes(c))){const bk=path.join(DATA,'app.db.pre-migration-'+Date.now()).replace(/'/g,"''");db.exec(`VACUUM INTO '${bk}'`);for(const[c,d]of NEWC)if(!cols('notes').includes(c))db.exec(`ALTER TABLE notes ADD COLUMN ${c} ${d}`)}
if(!cols('boards').includes('thumbnail_asset_id'))db.exec('ALTER TABLE boards ADD COLUMN thumbnail_asset_id INTEGER');
// v0.5: additive canvas artwork storage. Existing notes and images are unchanged.
db.exec(`CREATE TABLE IF NOT EXISTS canvas_marks (id TEXT PRIMARY KEY, board_id INTEGER NOT NULL, kind TEXT NOT NULL, color TEXT NOT NULL, points TEXT NOT NULL, from_id TEXT, to_id TEXT, created INTEGER NOT NULL)`);
fs.mkdirSync(path.join(DATA,'assets'),{recursive:true});
const now=()=>Date.now(),H=s=>crypto.createHash('sha256').update(s).digest('hex'),rnd=()=>crypto.randomBytes(32).toString('base64url');
const hashPw=p=>{const s=crypto.randomBytes(16);return s.toString('hex')+':'+crypto.scryptSync(p,s,64).toString('hex')};
const checkPw=(p,st)=>{const[s,h]=st.split(':');return crypto.timingSafeEqual(crypto.scryptSync(p,Buffer.from(s,'hex'),64),Buffer.from(h,'hex'))};
const kv=k=>(db.prepare('SELECT v FROM kv WHERE k=?').get(k)||{}).v,setKv=(k,v)=>db.prepare('INSERT OR REPLACE INTO kv VALUES(?,?)').run(k,v);
const app=express();app.use(express.json({limit:'100kb'}));app.disable('x-powered-by');
app.use((q,r,n)=>{r.set({'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; connect-src 'self' ws: wss:"});n()});
const cookie=q=>Object.fromEntries((q.headers.cookie||'').split(';').filter(Boolean).map(c=>c.trim().split('=')));
const userOf=q=>{const t=cookie(q).sid;if(!t)return null;return db.prepare('SELECT u.id,u.username,u.display,u.role FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires>? AND u.active=1').get(H(t),now())};
const auth=(q,r,n)=>{const u=userOf(q);if(!u)return r.status(401).json({error:'Not signed in'});
  if(q.method!=='GET'&&q.headers['x-requested-with']!=='bal')return r.status(403).json({error:'CSRF check failed'});
  if(q.method!=='GET'&&kv('maintenance')==='1'&&!q.path.startsWith('/maintenance'))return r.status(423).json({error:'Read-only maintenance mode'});
  q.user=u;n()};
const admin=(q,r,n)=>q.user.role==='admin'?n():r.status(403).json({error:'Admin only'});
function login(r,uid,remember){const t=rnd();db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(H(t),uid,now()+(remember?30:1)*864e5);
  r.set('Set-Cookie',`sid=${t}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${(remember?30:1)*86400}${process.env.NODE_ENV==='production'?'; Secure':''}`)}
const pwOk=p=>typeof p==='string'&&p.length>=10&&p.length<=200,unOk=u=>typeof u==='string'&&/^[A-Za-z0-9_.-]{3,24}$/.test(u);
app.get('/api/state',(q,r)=>r.json({setup:!!kv('setup_done'),me:userOf(q)}));
app.post('/api/setup',(q,r)=>{const{secret,username,password}=q.body;
  const a=Buffer.from(H(String(secret||''))),b=Buffer.from(H(process.env.SETUP_SECRET||'\0unset'));
  if(!process.env.SETUP_SECRET||!crypto.timingSafeEqual(a,b))return r.status(403).json({error:'Invalid setup secret'});
  if(!unOk(username)||!pwOk(password))return r.status(400).json({error:'Username 3-24 chars; password min 10 chars'});
  try{db.transaction(()=>{if(kv('setup_done'))throw 1;const id=db.prepare("INSERT INTO users(username,display,pw,role,created) VALUES(?,?,?,'admin',?)").run(username,username,hashPw(password),now()).lastInsertRowid;setKv('setup_done','1');login(r,id,true)})()}catch(e){return r.status(403).json({error:'Setup already completed'})}
  r.json({ok:1})});
app.post('/api/login',(q,r)=>{const ip=q.ip,t=now();db.prepare('DELETE FROM attempts WHERE t<?').run(t-9e5);
  if(db.prepare('SELECT COUNT(*) c FROM attempts WHERE ip=?').get(ip).c>=10)return r.status(429).json({error:'Too many attempts. Try again in a few minutes.'});
  const{username,password,remember}=q.body;const u=db.prepare('SELECT * FROM users WHERE username=? AND active=1').get(String(username||''));
  let ok=false;try{ok=u&&checkPw(String(password||''),u.pw)}catch{}
  if(!ok){db.prepare('INSERT INTO attempts VALUES(?,?)').run(ip,t);return r.status(401).json({error:'Invalid username or password'})}
  login(r,u.id,!!remember);r.json({ok:1})});
app.post('/api/logout',auth,(q,r)=>{db.prepare('DELETE FROM sessions WHERE token_hash=?').run(H(cookie(q).sid));r.set('Set-Cookie','sid=; Max-Age=0; Path=/');r.json({ok:1})});
// invitations
app.post('/api/invites',auth,admin,(q,r)=>{const t=rnd();db.prepare('INSERT INTO invites(token_hash,created,expires) VALUES(?,?,?)').run(H(t),now(),now()+7*864e5);r.json({link:`/#invite=${t}`})});
app.get('/api/invites',auth,admin,(q,r)=>r.json(db.prepare('SELECT id,created,expires,CASE WHEN status=\'pending\' AND expires<? THEN \'expired\' ELSE status END status FROM invites ORDER BY id DESC').all(now())));
app.post('/api/invites/:id/revoke',auth,admin,(q,r)=>{db.prepare("UPDATE invites SET status='revoked' WHERE id=? AND status='pending'").run(q.params.id);r.json({ok:1})});
app.post('/api/join',(q,r)=>{const{token,username,password}=q.body;if(!unOk(username)||!pwOk(password))return r.status(400).json({error:'Username 3-24 chars; password min 10 chars'});
  try{db.transaction(()=>{const i=db.prepare("SELECT id FROM invites WHERE token_hash=? AND status='pending' AND expires>?").get(H(String(token||'')),now());if(!i)throw'Invitation invalid or expired';
    if(db.prepare('SELECT COUNT(*) c FROM users WHERE active=1').get().c>=5)throw'Workspace is full (5 active members)';
    const id=db.prepare("INSERT INTO users(username,display,pw,created) VALUES(?,?,?,?)").run(username,username,hashPw(password),now()).lastInsertRowid;
    db.prepare("UPDATE invites SET status='accepted' WHERE id=?").run(i.id);login(r,id,true)})()}catch(e){return r.status(400).json({error:typeof e==='string'?e:'Username already taken'})}
  r.json({ok:1})});
app.get('/api/members',auth,(q,r)=>r.json(db.prepare('SELECT id,username,display,role,active FROM users').all()));
app.post('/api/members/:id/remove',auth,admin,(q,r)=>{if(+q.params.id===q.user.id)return r.status(400).json({error:'Cannot remove yourself'});
  db.prepare('UPDATE users SET active=0 WHERE id=?').run(q.params.id);db.prepare('DELETE FROM sessions WHERE user_id=?').run(q.params.id);
  for(const c of wss.clients)if(c.uid==+q.params.id)c.close();r.json({ok:1})});
// maintenance
app.get('/api/maintenance',auth,(q,r)=>r.json({on:kv('maintenance')==='1'}));
app.post('/api/maintenance',auth,admin,(q,r)=>{setKv('maintenance',q.body.on?'1':'0');bc({t:'maintenance',on:!!q.body.on});r.json({ok:1})});
// boards
app.get('/api/boards',auth,(q,r)=>r.json(db.prepare('SELECT id,name,color,version,created,thumbnail_asset_id FROM boards WHERE deleted IS NULL ORDER BY name').all()));
app.post('/api/boards',auth,(q,r)=>{const n=String(q.body.name||'').trim().slice(0,80);if(!n)return r.status(400).json({error:'Name required'});
  const id=db.prepare('INSERT INTO boards(name,color,created) VALUES(?,?,?)').run(n,/^#[0-9a-f]{6}$/i.test(q.body.color)?q.body.color:'#3b82f6',now()).lastInsertRowid;r.json({id})});
app.patch('/api/boards/:id',auth,(q,r)=>{const b=db.prepare('SELECT * FROM boards WHERE id=? AND deleted IS NULL').get(q.params.id);if(!b)return r.sendStatus(404);
  if(q.body.version!==b.version)return r.status(409).json({error:'Board changed by someone else',current:b});
  const n=q.body.name!==undefined?String(q.body.name).trim().slice(0,80):b.name;if(!n)return r.status(400).json({error:'Name required'});const aid=q.body.thumbnail_asset_id===undefined?b.thumbnail_asset_id:q.body.thumbnail_asset_id===null?null:Number(q.body.thumbnail_asset_id);if(aid!==null&&(!Number.isSafeInteger(aid)||!db.prepare('SELECT 1 FROM assets WHERE id=?').get(aid)))return r.status(400).json({error:'Unknown thumbnail image'});db.prepare('UPDATE boards SET name=?,thumbnail_asset_id=?,version=version+1 WHERE id=?').run(n,aid,b.id);r.json({ok:1})});
app.post('/api/boards/:id/delete-request',auth,admin,(q,r)=>{const b=db.prepare('SELECT id FROM boards WHERE id=? AND deleted IS NULL').get(q.params.id);if(!b)return r.sendStatus(404);db.prepare('UPDATE boards SET deleted=? WHERE id=?').run(now(),b.id);r.json({ok:1})});
app.get('/api/boards-trash',auth,(q,r)=>r.json(db.prepare('SELECT id,name,deleted FROM boards WHERE deleted IS NOT NULL ORDER BY deleted DESC').all()));
app.post('/api/boards/:id/restore',auth,admin,(q,r)=>{const b=db.prepare('UPDATE boards SET deleted=NULL WHERE id=? AND deleted IS NOT NULL').run(q.params.id);if(!b.changes)return r.sendStatus(404);r.json({ok:1})});
const NOTE='id,board_id,title,body,status,color,x,y,w,h,version,author_id,created,edited,category,priority,rot,z,locked,kind,asset_id';
app.get('/api/boards/:id/marks',auth,(q,r)=>{if(!db.prepare('SELECT 1 FROM boards WHERE id=? AND deleted IS NULL').get(q.params.id))return r.sendStatus(404);r.json(db.prepare('SELECT * FROM canvas_marks WHERE board_id=? ORDER BY created').all(q.params.id).map(m=>({...m,points:JSON.parse(m.points)})))});
app.post('/api/boards/:id/marks',auth,(q,r)=>{if(!db.prepare('SELECT 1 FROM boards WHERE id=? AND deleted IS NULL').get(q.params.id))return r.sendStatus(404);const {kind,color,points,from_id,to_id}=q.body;
 if(!['pen','connection'].includes(kind)||!/^#[0-9a-f]{6}$/i.test(color)||!Array.isArray(points)||points.length<2||points.length>2000||!points.every(p=>Array.isArray(p)&&p.length===2&&p.every(v=>typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<100000)))return r.status(400).json({error:'Invalid drawing'});
 if(kind==='connection'&&(!from_id||!to_id||from_id===to_id||![from_id,to_id].every(id=>db.prepare('SELECT 1 FROM notes WHERE id=? AND board_id=? AND deleted IS NULL').get(id,q.params.id))))return r.status(400).json({error:'Choose two objects on this board'});
 const m={id:crypto.randomUUID(),board_id:+q.params.id,kind,color,points,from_id:kind==='connection'?from_id:null,to_id:kind==='connection'?to_id:null,created:Date.now()};db.prepare('INSERT INTO canvas_marks VALUES(?,?,?,?,?,?,?,?)').run(m.id,m.board_id,m.kind,m.color,JSON.stringify(m.points),m.from_id,m.to_id,m.created);bc({t:'mark',board:m.board_id,mark:m});r.json(m)});
app.delete('/api/boards/:id/marks/:mark',auth,(q,r)=>{const result=db.prepare('DELETE FROM canvas_marks WHERE id=? AND board_id=?').run(q.params.mark,q.params.id);if(!result.changes)return r.sendStatus(404);bc({t:'mark-del',board:+q.params.id,id:q.params.mark});r.json({ok:1})});
app.get('/api/boards/:id/notes',auth,(q,r)=>r.json(db.prepare(`SELECT ${NOTE} FROM notes WHERE board_id=? AND deleted IS NULL`).all(q.params.id)));
const STAT=['New','In Progress','Approved','Rejected'],esc=s=>String(s).slice(0,5000);
app.post('/api/boards/:id/notes',auth,(q,r)=>{const id=String(q.body.id||crypto.randomUUID()).slice(0,64);
  if(db.prepare('SELECT 1 FROM notes WHERE id=?').get(id))return r.json({id,dup:1}); // idempotent retry
  const im=q.body.kind==='image';if(im&&!db.prepare('SELECT 1 FROM assets WHERE id=?').get(q.body.asset_id))return r.status(400).json({error:'Unknown image'});
  db.prepare('INSERT INTO notes(id,board_id,x,y,w,h,kind,asset_id,author_id,created,edited,color) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)').run(id,q.params.id,+q.body.x||0,+q.body.y||0,im?Math.min(4000,Math.max(40,+q.body.w||200)):200,im?Math.min(4000,Math.max(40,+q.body.h||160)):160,im?'image':'note',im?q.body.asset_id:null,q.user.id,now(),now(),/^#[0-9a-f]{6}$/i.test(q.body.color)?q.body.color:'#fde047');
  const n=db.prepare(`SELECT ${NOTE} FROM notes WHERE id=?`).get(id);bc({t:'note',board:+q.params.id,note:n});r.json(n)});
app.patch('/api/notes/:id',auth,(q,r)=>{const n=db.prepare('SELECT * FROM notes WHERE id=? AND deleted IS NULL').get(q.params.id);if(!n)return r.sendStatus(404);
  const f=q.body.fields||{},changed={};const ok={title:esc,body:esc,status:v=>STAT.includes(v)?v:n.status,color:v=>/^#[0-9a-f]{6}$/i.test(v)?v:n.color,x:Number,y:Number,w:v=>Math.max(40,+v),h:v=>Math.max(40,+v),category:v=>String(v).slice(0,40),priority:v=>['Low','Medium','High'].includes(v)?v:n.priority,rot:v=>+v||0,z:v=>Math.trunc(+v)||0,locked:v=>v?1:0};
  if(n.locked&&Object.keys(f).some(k=>k!=='locked'))return r.status(423).json({error:'Object is locked. Unlock it first.'});
  // field-level merge: only conflicts if same field changed since client's base version
  const base=q.body.base_fields||{};for(const k in f)if(ok[k]){const nv=ok[k](f[k]);if(n.version!==q.body.version&&k in base&&n[k]!==base[k]&&n[k]!==nv)return r.status(409).json({error:`"${k}" was changed by someone else`,current:n});changed[k]=nv}
  const ks=Object.keys(changed);if(ks.length)db.prepare(`UPDATE notes SET ${ks.map(k=>k+'=?').join(',')},version=version+1,edited=? WHERE id=?`).run(...ks.map(k=>changed[k]),now(),n.id);
  const m=db.prepare(`SELECT ${NOTE} FROM notes WHERE id=?`).get(n.id);bc({t:'note',board:n.board_id,note:m});r.json(m)});
app.delete('/api/notes/:id',auth,(q,r)=>{const n=db.prepare('SELECT board_id,locked FROM notes WHERE id=? AND deleted IS NULL').get(q.params.id);if(!n)return r.sendStatus(404);if(n.locked)return r.status(423).json({error:'Locked objects cannot be deleted. Unlock first.'});
  db.prepare('UPDATE notes SET deleted=? WHERE id=?').run(now(),q.params.id);bc({t:'del',board:n.board_id,id:q.params.id});r.json({ok:1})});
app.get('/api/chat',auth,(q,r)=>r.json(db.prepare('SELECT c.id,c.text,c.created,u.display name FROM chat c JOIN users u ON u.id=c.user_id ORDER BY c.id DESC LIMIT 100').all().reverse()));
app.post('/api/chat',auth,(q,r)=>{const t=String(q.body.text||'').trim().slice(0,2000);if(!t)return r.sendStatus(400);
  const id=db.prepare('INSERT INTO chat(user_id,text,created) VALUES(?,?,?)').run(q.user.id,t,now()).lastInsertRowid;bc({t:'chat',m:{id,text:t,created:now(),name:q.user.display}});r.json({ok:1})});
// recycle bin
app.get('/api/trash',auth,(q,r)=>r.json(db.prepare('SELECT n.id,n.title,n.kind,n.asset_id,n.deleted,b.name board FROM notes n JOIN boards b ON b.id=n.board_id WHERE n.deleted IS NOT NULL ORDER BY n.deleted DESC').all()));
app.post('/api/notes/:id/restore',auth,(q,r)=>{const i=db.prepare('UPDATE notes SET deleted=NULL,version=version+1 WHERE id=? AND deleted IS NOT NULL').run(q.params.id);if(!i.changes)return r.sendStatus(404);
  const m=db.prepare(`SELECT ${NOTE} FROM notes WHERE id=?`).get(q.params.id);bc({t:'note',board:m.board_id,note:m});r.json(m)});
app.delete('/api/trash/:id',auth,(q,r)=>{db.prepare('DELETE FROM notes WHERE id=? AND deleted IS NOT NULL').run(q.params.id);r.json({ok:1})});
// shared image library
const sniff=b=>b.length<12?null:b[0]===0x89&&b.toString('latin1',1,4)==='PNG'?'image/png':b[0]===0xff&&b[1]===0xd8?'image/jpeg':b.toString('latin1',0,4)==='RIFF'&&b.toString('latin1',8,12)==='WEBP'?'image/webp':b.toString('latin1',0,3)==='GIF'?'image/gif':null;
app.post('/api/assets',auth,express.raw({type:()=>true,limit:'15mb'}),(q,r)=>{const b=q.body;if(!Buffer.isBuffer(b)||!b.length)return r.status(400).json({error:'Empty upload'});
  const mime=sniff(b);if(!mime)return r.status(415).json({error:'Unsupported file. Use PNG, JPEG, WebP or GIF.'});
  const sha=crypto.createHash('sha256').update(b).digest('hex'),ex=db.prepare('SELECT id FROM assets WHERE sha=?').get(sha);if(ex)return r.json({id:ex.id,dup:1});
  const f=path.join(DATA,'assets',sha);fs.writeFileSync(f,b);let name='image';try{name=decodeURIComponent(q.headers['x-filename']||'image').slice(0,120)}catch{}
  r.json({id:db.prepare('INSERT INTO assets(sha,mime,size,name,uploader,created) VALUES(?,?,?,?,?,?)').run(sha,mime,b.length,name,q.user.id,now()).lastInsertRowid})});
app.get('/api/assets',auth,(q,r)=>r.json(db.prepare('SELECT a.id,a.name,a.mime,a.size,(SELECT COUNT(*) FROM notes WHERE asset_id=a.id) uses FROM assets a WHERE a.name LIKE ? ORDER BY a.id DESC').all('%'+String(q.query.q||'')+'%')));
app.get('/api/assets/:id/file',auth,(q,r)=>{const a=db.prepare('SELECT sha,mime FROM assets WHERE id=?').get(q.params.id);if(!a)return r.sendStatus(404);r.set({'Content-Type':a.mime,'Cache-Control':'private, max-age=86400'});r.sendFile(path.resolve(DATA,'assets',a.sha))});
app.delete('/api/assets/:id',auth,(q,r)=>{const a=db.prepare('SELECT sha FROM assets WHERE id=?').get(q.params.id);if(!a)return r.sendStatus(404);
  const u=db.prepare('SELECT COUNT(*) c FROM notes WHERE asset_id=?').get(q.params.id).c;if(u)return r.status(409).json({error:`Image is used ${u} time(s) (including the Recycle Bin). Remove or permanently delete those objects first.`});
  db.prepare('DELETE FROM assets WHERE id=?').run(q.params.id);try{fs.unlinkSync(path.join(DATA,'assets',a.sha))}catch{}r.json({ok:1})});
app.use((e,q,r,n)=>r.status(e.status||500).json({error:e.status===413?'File exceeds the 15 MB limit':'Server error'}));
app.use(express.static(path.join(__dirname,'public')));
const server=http.createServer(app),wss=new WebSocketServer({noServer:true});
server.on('upgrade',(q,s,h)=>{const u=userOf(q);if(!u){s.destroy();return}wss.handleUpgrade(q,s,h,w=>{w.uid=u.id;w.name=u.display;w.board=null;wss.emit('connection',w)})});
function bc(m,except){const s=JSON.stringify(m);for(const c of wss.clients)if(c.readyState===1&&c!==except&&(m.board===undefined||c.board===m.board))c.send(s)}
function presence(){const on=[...new Set([...wss.clients].map(c=>c.name))];const s=JSON.stringify({t:'presence',online:on});for(const c of wss.clients)c.send(s)}
wss.on('connection',w=>{presence();w.on('close',presence);w.on('message',d=>{let m;try{m=JSON.parse(d)}catch{return}
  if(m.t==='join'){w.board=+m.board}else if(m.t==='cursor'&&w.board!==null){bc({t:'cursor',board:w.board,name:w.name,x:+m.x,y:+m.y},w)}})});
setInterval(()=>{const t=now();db.prepare('DELETE FROM notes WHERE deleted IS NOT NULL AND deleted<?').run(t-30*864e5);db.prepare('DELETE FROM boards WHERE deleted IS NOT NULL AND deleted<? AND NOT EXISTS (SELECT 1 FROM notes WHERE notes.board_id=boards.id)').run(t-30*864e5);db.prepare('DELETE FROM sessions WHERE expires<?').run(t);db.prepare('DELETE FROM attempts WHERE t<?').run(t-864e5);
  db.prepare("UPDATE invites SET status='expired' WHERE status='pending' AND expires<?").run(t)},36e5);
if (require.main === module) {
  const port = Number(process.env.PORT || 3000);

  server.listen(port, '0.0.0.0', () => {
    console.log(`BAL KAN Idea Board listening on port ${port}`);
  });
}
