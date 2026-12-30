/** 每条线每种分法的起点、终点：模拟几批单子真跑一遍，挑总路程最短的那一对。起点在 1 区、终点在最后一区。
 *  先跑 build.py。--check 只比新旧、不写文件。 */
const fs=require('fs'),path=require('path'),{fork}=require('child_process'),here=__dirname,root=path.join(here,'../..'),read=f=>JSON.parse(fs.readFileSync(f,'utf8'));
const A=new Function(fs.readFileSync(path.join(root,'helper/plan.js'),'utf8')+';return NBPlan')();
const D=read(path.join(here,'work.json')),N=read(path.join(root,'src/data/zones.json')),LF=path.join(root,'src/data/lines.json');
/** 平常一晚大概多少单，只用来定模拟撒多少点 */
const VOL={33014:447,33017:255,33018:387,33019:221,33020:174,33022:454,33024:188,33025:155,33026:260,33029:256,33030:129,33034:223},DEP=[-75.60588*78.1,45.3845*111.2];
const part=process.argv[2]===undefined?-1:+process.argv[2],of=4;
if(part<0){const out={};let left=of;for(let i=0;i<of;i++){const c=fork(__filename,[i]);c.on('message',m=>Object.assign(out,m));c.on('exit',code=>{if(code)process.exit(code);if(--left)return;
 const L=read(LF);for(const k of Object.keys(out).sort()){const r=out[k];L[k]={share:r.share,start:r.start,end:r.end};console.log(k,JSON.stringify(r))}
 fs.writeFileSync(LF,JSON.stringify(Object.fromEntries(Object.entries(L).sort(([a],[b])=>a<b?-1:1))));})}return}
let seed=5;const rnd=()=>(seed=seed*16807%2147483647)/2147483647;
const inR=(x,y,r)=>{let c=false;for(let i=0,j=r.length-1;i<r.length;j=i++){const[a,b]=r[i],[p,q]=r[j];if((b>y)!==(q>y)&&x<(p-a)*(y-b)/(q-b)+a)c=!c}return c};
const sample=(d,n)=>{const c=[];let s=0;d.w.forEach(w=>c.push(s+=w));return Array.from({length:n},()=>{const v=rnd()*s;let i=c.findIndex(x=>x>=v);return{x:d.pts[i][0]+(rnd()-.5)*.0012,y:d.pts[i][1]+(rnd()-.5)*.0009}})};
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
// 固定两头的最短路：最近邻起步 + 2-opt + or-opt
function tour(P,s,e){const n=P.length,Q=[s,...P,e],near=P.map((p,i)=>P.map((q,j)=>[dist(p,q),j]).sort((a,b)=>a[0]-b[0]).slice(1,9).map(z=>z[1]+1));
 const left=new Set(P.map((_,i)=>i+1));let T=[0],c=0;while(left.size){let b=-1,bd=1e9;for(const j of left){const v=dist(Q[c],Q[j]);if(v<bd){bd=v;b=j}}left.delete(b);T.push(b);c=b}T.push(n+1);
 let imp=true,g=0;const d=(i,j)=>dist(Q[i],Q[j]);
 while(imp&&g++<60){imp=false;const pos=[];T.forEach((v,i)=>pos[v]=i);
  for(let i=0;i<n;i++){for(const nb of near[T[i]-1]||P.map((_,q)=>q+1)){const j=pos[nb];if(j>i+1&&j<=n){if(d(T[i],T[j])+d(T[i+1],T[j+1])+1e-9<d(T[i],T[i+1])+d(T[j],T[j+1])){for(let a=i+1,b=j;a<b;a++,b--){[T[a],T[b]]=[T[b],T[a]]}for(let q=i+1;q<=j;q++)pos[T[q]]=q;imp=true}}else if(j<i&&j>=1){if(i<n+1&&d(T[j-1],T[i-1])+d(T[j],T[i])+1e-9<d(T[j-1],T[j])+d(T[i-1],T[i])){for(let a=j,b=i-1;a<b;a++,b--){[T[a],T[b]]=[T[b],T[a]]}for(let q=j;q<i;q++)pos[T[q]]=q;imp=true}}}}
  for(let L=1;L<=3;L++)for(let i=1;i+L<=n+1;i++){const a=T[i-1],b=T[i],c2=T[i+L-1],e2=T[i+L],gain=d(a,b)+d(c2,e2)-d(a,e2);if(gain<1e-6)continue;let best=1e-6,bj=-1;for(const v of near[b-1]){const j=pos[v];if(j>=i-1&&j<i+L)continue;if(j>n)continue;const x=T[j],y=T[j+1];const ad=d(x,b)+d(c2,y)-d(x,y);if(gain-ad>best){best=gain-ad;bj=j}}if(bj>=0){const sg=T.splice(i,L);T.splice(bj>i?bj-L+1:bj+1,0,...sg);T.forEach((v,q)=>pos[v]=q);imp=true}}}
 return T.slice(1,-1).map(i=>i-1)}
const xy=p=>[p.x*78.1,p.y*111.2];
const cost=(P,lab,k,s,e)=>{const T=tour(P,s,e);let km=0,jump=0;for(let z=1;z<=k;z++){const q=T.filter(i=>lab[i]===z);if(!q.length)continue;km+=dist(DEP,P[q[0]]);for(let i=1;i<q.length;i++){const v=dist(P[q[i-1]],P[q[i]]);km+=v;jump=Math.max(jump,v)}}return{km,jump}};
const out={},keys=Object.keys(D).filter((k,i)=>i%of===part);
for(const key of keys){const d=D[key],no=key.slice(0,5),k=+key[6],n=Math.min(260,VOL[no]),sets=[0,1,2,3,4,5].map(()=>{const p=sample(d,n);return{p,P:p.map(xy),lab:A.split(p,k,N.templates[key],inR)}});
 const cand=[],pp=d.pts.map(p=>[p[0]*78.1,p[1]*111.2]),w=d.w,L=d.lab;
 const mk=(dir,ids)=>{const u=[Math.cos(dir),Math.sin(dir)],s=ids.map(i=>[pp[i][0]*u[0]+pp[i][1]*u[1],i]).sort((a,b)=>a[0]-b[0]),m=s.slice(0,Math.max(3,Math.round(s.length*.04)));/* 最靠外那一撮里挑中间那个真的邮编 */const c=[0,1].map(q=>m.reduce((t,x)=>t+pp[x[1]][q],0)/m.length);return m.map(x=>pp[x[1]]).sort((a,b)=>dist(a,c)-dist(b,c))[0]};
 const all=pp.map((_,i)=>i),z1=all.filter(i=>L[i]===0),zk=all.filter(i=>L[i]===k-1);
 for(let q=0;q<12;q++)cand.push({s:mk(q*Math.PI/6,all),e:mk(q*Math.PI/6+Math.PI,all)});
 for(let a=0;a<8;a++)for(let b=0;b<8;b++)cand.push({s:mk(a*Math.PI/4,z1),e:mk(b*Math.PI/4,zk),in:true});
 // 先用小样本筛，再用大样本定
 const S=sample(d,90),SP=S.map(xy),SL=A.split(S,k,N.templates[key],inR).zone;cand.forEach(c=>{c.q=cost(SP,SL,k,c.s,c.e).km});
 const top=[...cand.filter(c=>c.in).sort((a,b)=>a.q-b.q).slice(0,12),...cand.filter(c=>!c.in).sort((a,b)=>a.q-b.q).slice(0,4)];
 top.forEach(c=>{const r=sets.map(s=>cost(s.P,s.lab.zone,k,c.s,c.e));c.km=r.reduce((t,x)=>t+x.km,0)/r.length;c.jump=Math.max(...r.map(x=>x.jump))});
 const g=top.filter(c=>c.in).sort((a,b)=>a.km-b.km)[0],any=top.sort((a,b)=>a.km-b.km)[0];
 const ll=p=>[+(p[1]/111.2).toFixed(5),+(p[0]/78.1).toFixed(5)];
 out[key]={start:ll(g.s),end:ll(g.e),share:d.share,km:+g.km.toFixed(1),any:+any.km.toFixed(1),jump:+g.jump.toFixed(1),mode:sets[0].lab.mode,counts:sets[0].lab.counts,n};}
process.send(out);
