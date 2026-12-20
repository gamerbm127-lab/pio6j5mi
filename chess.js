// Same rules engine as the game page (extracted from index.html).
const G={K:'\u265A',Q:'\u265B',R:'\u265C',B:'\u265D',N:'\u265E',P:'\u265F'},VS='\uFE0E';
const KN=[[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
const KG=[[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]];
const RD=[[1,0],[-1,0],[0,1],[0,-1]],BD=[[1,1],[1,-1],[-1,1],[-1,-1]];
const isW=p=>p===p.toUpperCase(),col=p=>isW(p)?'w':'b',sqn=i=>'abcdefgh'[i&7]+(8-(i>>3));
const inb=(r,c)=>r>=0&&r<8&&c>=0&&c<8;
function start(){const rows=['rnbqkbnr','pppppppp','        ','        ','        ','        ','PPPPPPPP','RNBQKBNR'];
 return{b:rows.join('').split('').map(x=>x===' '?null:x),t:'w',c:'KQkq',ep:-1,h:0}}
function attacked(b,sq,by){const r=sq>>3,c=sq&7,pr=by==='w'?r+1:r-1,pp=by==='w'?'P':'p';
 for(const dc of[-1,1])if(inb(pr,c+dc)&&b[pr*8+c+dc]===pp)return true;
 const n=by==='w'?'N':'n',k=by==='w'?'K':'k';
 for(const[dr,dc]of KN)if(inb(r+dr,c+dc)&&b[(r+dr)*8+c+dc]===n)return true;
 for(const[dr,dc]of KG){let rr=r+dr,cc=c+dc,first=true;
  while(inb(rr,cc)){const p=b[rr*8+cc];
   if(p){if(col(p)===by){const u=p.toUpperCase();if((first&&u==='K')||u==='Q'||(u==='R'&&(!dr||!dc))||(u==='B'&&dr&&dc))return true}break}
   rr+=dr;cc+=dc;first=false}}
 return false}
function pseudo(s){const b=s.b,t=s.t,opp=t==='w'?'b':'w',out=[];
 for(let i=0;i<64;i++){const p=b[i];if(!p||col(p)!==t)continue;const r=i>>3,c=i&7,u=p.toUpperCase();
  if(u==='P'){const d=t==='w'?-1:1,st=t==='w'?6:1,pr=t==='w'?0:7,r1=r+d;
   const add=(to,x)=>{if(to>>3===pr)for(const q of'QRBN')out.push({f:i,t:to,p:q,...x});else out.push({f:i,t:to,...x})};
   if(inb(r1,c)&&!b[r1*8+c]){add(r1*8+c,{});if(r===st&&!b[(r+2*d)*8+c])out.push({f:i,t:(r+2*d)*8+c,dbl:1})}
   for(const dc of[-1,1]){if(!inb(r1,c+dc))continue;const to=r1*8+c+dc;
    if(b[to]&&col(b[to])!==t)add(to,{x:1});else if(to===s.ep)out.push({f:i,t:to,ep:1,x:1})}
  }else if(u==='N'||u==='K'){
   for(const[dr,dc]of(u==='N'?KN:KG)){if(!inb(r+dr,c+dc))continue;const to=(r+dr)*8+c+dc;
    if(!b[to]||col(b[to])!==t)out.push({f:i,t:to,x:b[to]?1:0})}
   if(u==='K'&&i===(t==='w'?60:4)&&!attacked(b,i,opp)){const R=t==='w'?'R':'r';
    if(s.c.includes(t==='w'?'K':'k')&&!b[i+1]&&!b[i+2]&&b[i+3]===R&&!attacked(b,i+1,opp)&&!attacked(b,i+2,opp))out.push({f:i,t:i+2,cs:'K'});
    if(s.c.includes(t==='w'?'Q':'q')&&!b[i-1]&&!b[i-2]&&!b[i-3]&&b[i-4]===R&&!attacked(b,i-1,opp)&&!attacked(b,i-2,opp))out.push({f:i,t:i-2,cs:'Q'})}
  }else{const D=u==='R'?RD:u==='B'?BD:RD.concat(BD);
   for(const[dr,dc]of D){let rr=r+dr,cc=c+dc;
    while(inb(rr,cc)){const to=rr*8+cc,q=b[to];
     if(!q)out.push({f:i,t:to,x:0});else{if(col(q)!==t)out.push({f:i,t:to,x:1});break}
     rr+=dr;cc+=dc}}}}
 return out}
const RM={60:'KQ',63:'K',56:'Q',4:'kq',7:'k',0:'q'};
function apply(s,m){const b=s.b.slice(),p=b[m.f],u=p.toUpperCase();
 b[m.t]=m.p?(s.t==='w'?m.p:m.p.toLowerCase()):p;b[m.f]=null;
 if(m.ep)b[m.t+(s.t==='w'?8:-8)]=null;
 if(m.cs){const rf=m.cs==='K'?m.f+3:m.f-4,rt=m.cs==='K'?m.f+1:m.f-1;b[rt]=b[rf];b[rf]=null}
 let c=s.c;for(const q of[m.f,m.t])if(RM[q])c=c.split('').filter(x=>!RM[q].includes(x)).join('');
 return{b,t:s.t==='w'?'b':'w',c,ep:m.dbl?(m.f+m.t)/2:-1,h:(u==='P'||m.x)?0:s.h+1}}
function kingSq(b,t){return b.indexOf(t==='w'?'K':'k')}
function inCheck(s,t){return attacked(s.b,kingSq(s.b,t),t==='w'?'b':'w')}
function legal(s){const opp=s.t==='w'?'b':'w';
 return pseudo(s).filter(m=>{const n=apply(s,m);return!attacked(n.b,kingSq(n.b,s.t),opp)})}
function san(s,m){const p=s.b[m.f].toUpperCase();let t;
 if(m.cs)t=m.cs==='K'?'O-O':'O-O-O';
 else t=(p==='P'?(m.x?'abcdefgh'[m.f&7]:''):p)+(m.x?'x':'')+sqn(m.t)+(m.p?'='+m.p:'');
 const n=apply(s,m);if(inCheck(n,n.t))t+=legal(n).length?'+':'#';return t}
function fromFen(f){const p=f.split(' '),b=[];for(const ch of p[0]){if(ch==='/')continue;if(/\d/.test(ch))for(let i=0;i<+ch;i++)b.push(null);else b.push(ch)}
 return{b,t:p[1],c:p[2]==='-'?'':p[2],ep:p[3]==='-'?-1:(8-+p[3][1])*8+'abcdefgh'.indexOf(p[3][0]),h:+p[4]||0}}

module.exports={start,legal,apply,inCheck,san,sqn,fromFen,kingSq};
