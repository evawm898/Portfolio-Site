import * as G from './build/bug-geometry.js'; import fs from 'node:fs';
const st=process.argv[2]; const out={};
const D=G.defaultParams(), lib=id=>{if(!id)return G.defaultParams();const r=G.applyWingShape(D,G.WING_LIBRARY.find(s=>s.id===id));return JSON.parse(JSON.stringify(r.params||r));};
const sd=(p,a,b)=>{const dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy||1e-12)));return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy);};
const den=L=>L.flatMap((a,i)=>{const b=L[(i+1)%L.length],n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/0.15);return Array.from({length:n},(_,k)=>[a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n]);});
const lo=(A,B)=>{let m=1e9;for(const p of den(A))for(let i=0;i<B.length;i++)m=Math.min(m,sd(p,B[i],B[(i+1)%B.length]));return m;};
for(const [id,sc] of [[0,1],[9,1],[58,1],[0,1.46]]){const p=lib(id);p.venation=st;p.wings.first.length*=sc;p.wings.last.length*=sc; const m=G.buildBug(p); const span=G.wingspanOf(p); let hh=9,ho=9,mn=9,n=0;const open=[];
 for(const w of m.parts.filter(q=>/^wing\d$/.test(q.kind)&&q.side==='R')){const pl=w.meta.venation,H=pl.cells[0].holes,O=pl.outline;n+=H.length;open.push(Math.round(100*pl.stats.open));for(let i=0;i<H.length;i++){ho=Math.min(ho,lo(H[i],O));for(let j=i+1;j<H.length;j++)hh=Math.min(hh,lo(H[i],H[j]));
   let r=0;const xs=H[i].map(q=>q[0]),ys=H[i].map(q=>q[1]);for(let a=0;a<=24;a++)for(let b=0;b<=24;b++){const q=[Math.min(...xs)+(Math.max(...xs)-Math.min(...xs))*a/24,Math.min(...ys)+(Math.max(...ys)-Math.min(...ys))*b/24];let c=false;for(let u=0,v=H[i].length-1;u<H[i].length;v=u++){const A=H[i][u],B=H[i][v];if((A[1]>q[1])!==(B[1]>q[1])&&q[0]<((B[0]-A[0])*(q[1]-A[1]))/(B[1]-A[1])+A[0])c=!c;}if(!c)continue;let d=1e9;for(let u=0;u<H[i].length;u++)d=Math.min(d,sd(q,H[i][u],H[i][(u+1)%H[i].length]));r=Math.max(r,d);}mn=Math.min(mn,2*r);}}
 const e=G.exportSvg(m);if(sc!==1)fs.writeFileSync(`build/out-${st}-big.svg`,e.svg);
 console.log(st,'#'+id,'span',span.toFixed(0),'holes/side',n,'open%',open.join('/'),'wall hole-hole',hh.toFixed(2),'hole-edge',ho.toFixed(2),'smallest hole',mn.toFixed(2),'tris',m.triangleCount);}
