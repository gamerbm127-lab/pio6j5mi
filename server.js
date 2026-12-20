// Chessly server: accounts, live games, tournaments. Node 18+, no npm packages.
const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto'),C=require('./chess');
const PORT=process.env.PORT||3000,ADMIN=(process.env.ADMIN_USER||'').toLowerCase();
const DB=path.join(process.env.DATA_DIR||__dirname,'data.json');
let db={users:{},tours:{},sess:{}};try{db=JSON.parse(fs.readFileSync(DB,'utf8'))}catch(_){}
let st=0;const save=()=>{clearTimeout(st);st=setTimeout(()=>fs.writeFile(DB+'.tmp',JSON.stringify(db),e=>{if(!e)fs.rename(DB+'.tmp',DB,()=>{})}),300)};
const games={},queue=[],streams={},fails={};
const rid=()=>crypto.randomBytes(6).toString('hex'),sha=s=>crypto.createHash('sha256').update(s).digest('hex');
const send=(u,ev,d)=>{for(const r of streams[u]||[])r.write(`event: ${ev}\ndata: ${JSON.stringify(d)}\n\n`)};
const all=(ev,d)=>{for(const u in streams)send(u,ev,d)};
const reply=(res,c,o,h={})=>{res.writeHead(c,{'Content-Type':'application/json','Cache-Control':'no-store',...h});res.end(JSON.stringify(o))};
const cookie=r=>(/(?:^|; )sid=([a-f0-9]+)/.exec(r.headers.cookie||'')||[])[1];
const who=r=>{const t=cookie(r),s=t&&db.sess[sha(t)];return s&&db.users[s.u]?s.u:null};
const isAdmin=k=>k===ADMIN||(!ADMIN&&db.users[k]&&db.users[k].admin);
const body=r=>new Promise((ok,no)=>{let b='';r.on('data',c=>{b+=c;if(b.length>1e4){r.destroy();no()}});r.on('end',()=>{try{ok(JSON.parse(b||'{}'))}catch(_){ok({})}})});
const hash=(p,salt)=>crypto.scryptSync(p,salt,32).toString('hex');
function login(req,res,k){const t=crypto.randomBytes(24).toString('hex');db.sess[sha(t)]={u:k,t:Date.now()};save();
 const sec=req.headers['x-forwarded-proto']==='https'?'; Secure':'';
 reply(res,200,{name:db.users[k].name,admin:!!isAdmin(k)},{'Set-Cookie':`sid=${t}; HttpOnly; SameSite=Lax; Path=/; Max-Age=2592000${sec}`})}
// ---- games ----
const view=g=>({id:g.id,w:g.wn,b:g.bn,st:{b:g.S.b,t:g.S.t,c:g.S.c,ep:g.S.ep,h:g.S.h},moves:g.moves,clk:g.clk,over:g.over,msg:g.msg,res:g.res,tid:g.tid,ts:Date.now()});
const push=g=>{const v=view(g);send(g.w,'game',v);send(g.b,'game',v)};
function newGame(w,b,mins,tid){const g={id:rid(),w,b,wn:db.users[w].name,bn:db.users[b].name,S:C.start(),moves:[],clk:{w:mins*60,b:mins*60},inc:0,last:Date.now(),over:false,tid};games[g.id]=g;push(g);return g}
function finish(g,res,msg){if(g.over)return;g.over=true;g.res=res;g.msg=msg;push(g);
 for(const[k,c]of[[g.w,'w'],[g.b,'b']]){const u=db.users[k];u.g=(u.g||0)+1;if(res==='d')u.d=(u.d||0)+1;else if(res===c)u.wn=(u.wn||0)+1;else u.l=(u.l||0)+1}
 if(g.tid)tourEnd(g);save();setTimeout(()=>delete games[g.id],3600e3)}
function applyMove(g,k,f,t,p){const S=g.S,c=S.t,pl=c==='w'?g.w:g.b;if(g.over||pl!==k)throw Error('Not your turn');
 const now=Date.now();g.clk[c]-=(now-g.last)/1000;g.last=now;if(g.clk[c]<=0){g.clk[c]=0;return finish(g,c==='w'?'b':'w',(c==='w'?'Black':'White')+' wins on time.')}
 const m=C.legal(S).find(q=>q.f===f&&q.t===t&&(!q.p||q.p===(p||'Q')));if(!m)throw Error('Illegal move');
 const sn=C.san(S,m);g.S=C.apply(S,m);g.moves.push({f:m.f,t:m.t,x:m.x?1:0,san:sn});
 const n=g.S,mv=C.legal(n),mats=n.b.filter(q=>q&&q.toUpperCase()!=='K').map(q=>q.toUpperCase());
 if(!mv.length){if(C.inCheck(n,n.t))return finish(g,c,'Checkmate. '+(c==='w'?'White':'Black')+' wins.');return finish(g,'d','Stalemate. The game is a draw.')}
 if(n.h>=100)return finish(g,'d','Draw by the fifty-move rule.');
 if(!mats.length||(mats.length===1&&'NB'.includes(mats[0])))return finish(g,'d','Draw. Not enough pieces to checkmate.');
 g.msg=(n.t==='w'?'White':'Black')+' to move'+(C.inCheck(n,n.t)?'. Check!':'');push(g)}
setInterval(()=>{const now=Date.now();for(const g of Object.values(games)){if(g.over)continue;const c=g.S.t;
 if(g.clk[c]-(now-g.last)/1000<=0){g.clk[c]=0;finish(g,c==='w'?'b':'w',(c==='w'?'Black':'White')+' wins on time.')}}},1000);
// ---- tournaments (Swiss) ----
const tview=t=>({id:t.id,name:t.name,mins:t.mins,rounds:t.rounds,round:t.round,status:t.status,
 players:t.players.map(k=>({n:db.users[k].name,p:t.pts[k]||0})).sort((a,b)=>b.p-a.p)});
function pairRound(t){t.round++;t.cur=[];const o=[...t.players].sort(()=>Math.random()-.5).sort((a,b)=>(t.pts[b]||0)-(t.pts[a]||0)),used=new Set();
 for(const a of o){if(used.has(a))continue;used.add(a);let b=o.find(x=>!used.has(x)&&!(t.met[a]||[]).includes(x))||o.find(x=>!used.has(x));
  if(!b){t.pts[a]=(t.pts[a]||0)+1;continue}used.add(b);(t.met[a]=t.met[a]||[]).push(b);(t.met[b]=t.met[b]||[]).push(a);
  const w=Math.random()<.5?[a,b]:[b,a];t.cur.push(newGame(w[0],w[1],t.mins,t.id).id)}
 all('t',{});save()}
function tourEnd(g){const t=db.tours[g.tid];if(!t||t.status!=='running')return;
 if(g.res==='d'){t.pts[g.w]=(t.pts[g.w]||0)+.5;t.pts[g.b]=(t.pts[g.b]||0)+.5}else{const k=g.res==='w'?g.w:g.b;t.pts[k]=(t.pts[k]||0)+1}
 if(t.cur.every(id=>games[id]&&games[id].over)){if(t.round>=t.rounds){t.status='done';all('t',{})}else setTimeout(()=>pairRound(t),8000)}else all('t',{})}
// ---- http ----
const IDX=path.join(__dirname,'public','index.html');
http.createServer(async(req,res)=>{try{const u=new URL(req.url,'http://x'),p=u.pathname;
 res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('X-Frame-Options','DENY');res.setHeader('Referrer-Policy','same-origin');
 if(!p.startsWith('/api/')){if(p!=='/'&&p!=='/index.html')return reply(res,404,{error:'Not found'});
  return fs.readFile(IDX,(e,d)=>{if(e)return reply(res,500,{error:'index.html missing'});res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-cache'});res.end(d)})}
 const k=who(req),ip=req.socket.remoteAddress;
 if(req.method==='POST'&&(p==='/api/signup'||p==='/api/login')){const b=await body(req),n=String(b.name||'').trim(),pw=String(b.password||''),key=n.toLowerCase(),f=fails[ip]||(fails[ip]={n:0,t:Date.now()});
  if(Date.now()-f.t>6e5){f.n=0;f.t=Date.now()}if(f.n>=15)return reply(res,429,{error:'Too many attempts. Try again in 10 minutes.'});f.n++;
  if(p==='/api/signup'){if(!/^[A-Za-z0-9_]{3,16}$/.test(n))return reply(res,400,{error:'Username: 3-16 letters, numbers or _.'});
   if(pw.length<8||pw.length>100)return reply(res,400,{error:'Password must be at least 8 characters.'});if(db.users[key])return reply(res,409,{error:'That username is taken.'});
   const salt=crypto.randomBytes(16).toString('hex');db.users[key]={name:n,salt,h:hash(pw,salt),admin:!Object.keys(db.users).length,created:Date.now()};return login(req,res,key)}
  const U=db.users[key];if(!U||!crypto.timingSafeEqual(Buffer.from(U.h,'hex'),Buffer.from(hash(pw,U.salt),'hex')))return reply(res,401,{error:'Wrong username or password.'});return login(req,res,key)}
 if(p==='/api/logout'&&req.method==='POST'){const t=cookie(req);if(t){delete db.sess[sha(t)];save()}return reply(res,200,{ok:1},{'Set-Cookie':'sid=; HttpOnly; Path=/; Max-Age=0'})}
 if(!k)return reply(res,401,{error:'Please log in.'});
 if(p==='/api/me')return reply(res,200,{name:db.users[k].name,admin:!!isAdmin(k)});
 if(p==='/api/events'){res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache',Connection:'keep-alive','X-Accel-Buffering':'no'});res.write(':ok\n\n');
  (streams[k]=streams[k]||new Set()).add(res);const hb=setInterval(()=>res.write(':\n\n'),25000);
  req.on('close',()=>{clearInterval(hb);streams[k].delete(res);const i=queue.findIndex(q=>q.k===k);if(i>=0&&!streams[k].size)queue.splice(i,1)});
  const g=Object.values(games).find(x=>!x.over&&(x.w===k||x.b===k));if(g)res.write(`event: game\ndata: ${JSON.stringify(view(g))}\n\n`);return}
 if(p==='/api/t'&&req.method==='GET')return reply(res,200,Object.values(db.tours).sort((a,b)=>b.created-a.created).slice(0,20).map(t=>({...tview(t),joined:t.players.includes(k)})));
 if(req.method!=='POST')return reply(res,405,{error:'Method not allowed'});
 const b=await body(req);
 if(p==='/api/queue'){if(b.cancel){const i=queue.findIndex(q=>q.k===k);if(i>=0)queue.splice(i,1);return reply(res,200,{ok:1})}
  if(Object.values(games).some(x=>!x.over&&(x.w===k||x.b===k)))return reply(res,409,{error:'You are already in a game.'});
  const m=[3,5,10].includes(+b.mins)?+b.mins:5,i=queue.findIndex(q=>q.k!==k&&q.m===m);
  if(i>=0){const o=queue.splice(i,1)[0],w=Math.random()<.5?[o.k,k]:[k,o.k];newGame(w[0],w[1],m);return reply(res,200,{matched:1})}
  if(!queue.some(q=>q.k===k))queue.push({k,m});return reply(res,200,{waiting:1})}
 if(p==='/api/move'){const g=games[b.id];if(!g)return reply(res,404,{error:'Game not found'});try{applyMove(g,k,+b.f,+b.t,b.p)}catch(e){return reply(res,400,{error:e.message})}return reply(res,200,{ok:1})}
 if(p==='/api/resign'){const g=games[b.id];if(!g||g.over||(g.w!==k&&g.b!==k))return reply(res,404,{error:'Game not found'});finish(g,g.w===k?'b':'w',(g.w===k?'White':'Black')+' resigned.');return reply(res,200,{ok:1})}
 if(p==='/api/t'){if(!isAdmin(k))return reply(res,403,{error:'Only the admin can create tournaments.'});const n=String(b.name||'').trim().slice(0,40);if(n.length<3)return reply(res,400,{error:'Give the tournament a name.'});
  const t={id:rid(),name:n,mins:Math.min(60,Math.max(1,+b.mins||5)),rounds:Math.min(9,Math.max(1,+b.rounds||3)),round:0,status:'open',players:[],pts:{},met:{},cur:[],created:Date.now()};db.tours[t.id]=t;save();all('t',{});return reply(res,200,tview(t))}
 const m=/^\/api\/t\/([a-f0-9]+)\/(join|start)$/.exec(p),t=m&&db.tours[m[1]];if(!t)return reply(res,404,{error:'Not found'});
 if(m[2]==='join'){if(t.status!=='open')return reply(res,400,{error:'Registration is closed.'});if(!t.players.includes(k))t.players.push(k);save();all('t',{});return reply(res,200,{ok:1})}
 if(!isAdmin(k))return reply(res,403,{error:'Admin only.'});if(t.status!=='open'||t.players.length<2)return reply(res,400,{error:'Need 2+ players and an open tournament.'});
 t.status='running';pairRound(t);return reply(res,200,{ok:1})
}catch(e){console.error(e);try{reply(res,500,{error:'Server error'})}catch(_){}}}).listen(PORT,()=>console.log('Chessly running on http://localhost:'+PORT));
