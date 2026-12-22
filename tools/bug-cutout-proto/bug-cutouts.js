/* PROTOTYPE — hole plans for a wing: organic venation, ground plan, hybrid.
   Works in planform mm. Returns the same record shape planVenation(holes) does:
   one cell (the outline) with many holes. */
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)), lerp=(a,b,t)=>a+(b-a)*t, L2=(a,b,t)=>[lerp(a[0],b[0],t),lerp(a[1],b[1],t)];
const D=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]), sub=(a,b)=>[a[0]-b[0],a[1]-b[1]], add=(a,b,s=1)=>[a[0]+b[0]*s,a[1]+b[1]*s];
const unit=(a)=>{const l=Math.hypot(a[0],a[1])||1;return[a[0]/l,a[1]/l];};
const area=(P)=>{let s=0;for(let i=0;i<P.length;i++){const p=P[i],q=P[(i+1)%P.length];s+=p[0]*q[1]-q[0]*p[1];}return s/2;};
const inP=(p,P)=>{let c=false;for(let i=0,j=P.length-1;i<P.length;j=i++){const a=P[i],b=P[j];if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<((b[0]-a[0])*(p[1]-a[1]))/(b[1]-a[1])+a[0])c=!c;}return c;};
const bez=(a,b,c,d,n=22)=>Array.from({length:n+1},(_,i)=>{const t=i/n,m=1-t;return[0,1].map(k=>m*m*m*a[k]+3*m*m*t*b[k]+3*m*t*t*c[k]+t*t*t*d[k]);});
const cum=(P)=>{const c=[0];for(let i=1;i<P.length;i++)c.push(c[i-1]+D(P[i-1],P[i]));return c;};
const at=(P,c,s)=>{s=clamp(s,0,c[c.length-1]);let j=0;while(j<c.length-2&&c[j+1]<s)j++;return L2(P[j],P[j+1],(s-c[j])/((c[j+1]-c[j])||1));};
const resample=(P,step)=>{const c=cum(P),L=c[c.length-1],n=Math.max(2,Math.round(L/step));return Array.from({length:n+1},(_,i)=>at(P,c,L*i/n));};
const h01=(...k)=>{let h=2166136261>>>0;for(const v of k){h^=(v*2654435761)>>>0;h=Math.imul(h,16777619)>>>0;h^=h>>>13;}return(h>>>0)/4294967296;};

export function planCutouts(style, outline, tailFlags, spec, o) {
  const floor=o.floor, minHole=o.minCellMm, k=spec.index, P=outline.slice().reverse();   // CCW, root trail first
  const step=0.4, M0=resample(outline,step), n=M0.length;                                // lead -> apex -> trail
  const c0=cum(outline); const isTail=(()=>{ if(!tailFlags) return ()=>false; const pts=outline.filter((_,i)=>tailFlags[i]); return (q)=>pts.some(t=>D(t,q)<0.8); })();
  // the margin smoothed (scallops ironed out) for normals and rows
  const sg=7, M=M0.map((_,i)=>{let x=0,y=0,w=0;for(let j=-3*sg;j<=3*sg;j++){const m=clamp(i+j,0,n-1),g=Math.exp(-j*j/(2*sg*sg));x+=M0[m][0]*g;y+=M0[m][1]*g;w+=g;}return[x/w,y/w];});
  const tailAt=M0.map(isTail);
  const R=[0,(outline[0][1]+outline[outline.length-1][1])/2];
  const rad=M0.map(q=>D(q,R)); let ap=0; for(let i=0;i<n;i++) if(!tailAt[i]&&rad[i]>rad[ap]) ap=i; const rmax=rad[ap], apex=M[ap];
  const T=M.map((_,i)=>unit(sub(M[Math.min(n-1,i+1)],M[Math.max(0,i-1)]))), N=T.map(t=>[t[1],-t[0]]).map((q,i)=>q); // outline runs clockwise: inward normal = right of travel... fixed below
  const inward=(i)=>{const a=add(M[i],N[i],0.6);return inP(a,P)?N[i]:[-N[i][0],-N[i][1]];};
  const In=M.map((_,i)=>inward(i));
  // how much a margin point faces away from the root: 1 on the outer margin, 0 on costa and inner margin
  const face=M.map((q,i)=>{const d=unit(sub(q,R));return -(In[i][0]*d[0]+In[i][1]*d[1]);});
  const outer=face.map((f,i)=>tailAt[i]?0:clamp((f-0.35)/0.3,0,1)*clamp((rad[i]/rmax-0.45)/0.15,0,1));
  // centroid = the wing's axis
  let cx=0,cy=0; {const A=area(P);for(let i=0;i<P.length;i++){const p=P[i],q=P[(i+1)%P.length],w=p[0]*q[1]-q[0]*p[1];cx+=(p[0]+q[0])*w;cy+=(p[1]+q[1])*w;}cx/=6*A;cy/=6*A;}
  const axis=unit(sub([cx,cy],R));
  const size=Math.sqrt(area(P));                       // mm: one length for the wing
  /* ---- the fan ---- */
  let sA=0; while(sA<n&&rad[sA]<(style==='ground'?0.72:0.80)*rmax) sA++; let sB=n-1; while(sB>0&&(rad[sB]<0.6*rmax||tailAt[sB])) sB--;
  const arc=(sB-sA)*step;
  const wRoot=Math.max(floor*1.12,size*0.055), wTip=Math.max(floor,size*0.036);
  const pitch=Math.max(minHole*1.35+wTip,size*0.15);
  // the wing's height across its axis 38% of the way out decides how many stems fit there
  const gap0=Math.max(floor*1.1,size*0.036);
  const midF=style==='ground'?0.58:0.38;
  const perp=[-axis[1],axis[0]]; let hi=0,lo=0; {const C=add(R,axis,midF*rmax); for(const s of [1,-1]){let d=0;while(d<rmax&&inP(add(C,perp,s*(d+0.3)),P))d+=0.3; if(s>0)hi=d;else lo=d;}}
  const streaks=clamp(Math.floor((hi+lo-floor)/(minHole*1.7+gap0*1.1)),2,6);
  const mains=style==='ground'?streaks:clamp(Math.floor((hi+lo-2*floor)/(2.35+wRoot))-1,1,4);
  const K=style==='ground'?streaks:clamp(Math.round(arc/pitch),mains,3*mains);
  const targets=Array.from({length:K},(_,j)=>Math.round(lerp(sA,sB,style==='ground'?(j+0.6)/(K+0.2):(j+0.42+0.14*(h01(j,k,3)-0.5))/(K-0.16))));
  const chordHalf=Math.abs(outline[0][1]-outline[outline.length-1][1])/2;
  const paths=[], polys=[]; const w=(d)=>lerp(wRoot,wTip,clamp(d/(0.8*rmax),0,1));
  const cutAt=Array.from({length:mains+1},(_,m)=>Math.round(m*K/mains));
  for(let m=0;m<mains;m++){
    const kids=targets.slice(cutAt[m],cutAt[m+1]); const mid=Math.round(kids.reduce((x,y)=>x+y,0)/kids.length), Tm=M[mid];
    const S=add(R,[0,chordHalf*0.8*(1-2*(m+0.5)/mains)*Math.sign(outline[0][1]-outline[outline.length-1][1])]);
    // the stems leave the root spread evenly across the wing's height, not bunched on its axis
    const C=add(add(R,axis,midF*rmax),perp,lerp(hi,-lo,(m+1)/(mains+1))*(((hi+lo)>0)?1:1));
    const upper=(outline[0][1]>outline[outline.length-1][1]); const Cq=upper?C:add(add(R,axis,midF*rmax),perp,lerp(-lo,hi,(m+1)/(mains+1)));
    const L=D(S,Tm), d1=unit(sub(Cq,S)); const e1=unit(add(In[mid],unit(sub(Tm,Cq)),-1.2));
    const stem=bez(S,add(S,d1,0.45*L),add(Tm,e1,0.36*L),Tm,40), cs=cum(stem), Ls=cs[40];
    const tf=kids.length>1?0.55+0.05*(h01(m,k,7)-0.5)+0.045*((m%2)?1:-1):1, F=at(stem,cs,tf*Ls), Td=unit(sub(at(stem,cs,tf*Ls),at(stem,cs,tf*Ls-0.8)));
    const head=resample(stem.filter((_,i)=>cs[i]<tf*Ls-0.05).concat([F]),0.6);
    if(kids.length===1){const Q=M0[kids[0]];const full=resample(stem.slice(0,-1).concat([Q]),0.6);paths.push({pts:full,c:cum(full),main:m,tf:0});continue;}
    for(const ti of kids){const Q=M0[ti],d=D(F,Q),br=bez(F,add(F,Td,0.34*d),add(Q,unit(add(In[ti],unit(sub(Q,F)),-1)),0.3*d),Q,24); const full=[...head,...resample(br,0.6).slice(1)]; paths.push({pts:full,c:cum(full),main:m,tf:cum(head)[head.length-1]});}
  }
  for(const p of paths) polys.push({pts:p.pts,w:p.pts.map(q=>w(D(q,R)))});
  const pAt=(p,t)=>at(p.pts,p.c,t*p.c[p.c.length-1]);
  /* ---- the solid zones ---- */
  const spotR=Math.max(minHole/2+0.05,size*0.034), gap=Math.max(floor*1.1,size*0.036);
  const spotted=style!=='organic', border=Math.max(floor,size*(style==='organic'?0.05:0.045));
  const bandB=spotted?gap*2+2*spotR+0.1:border;           // the outer margin's band, wide enough for the row
  const bAt=outer.map(f=>lerp(border,Math.max(border,bandB),f));
  const rootSolid=o.rootSolid;
  const apR=spotted&&k===0?0.23*rmax:0;
  /* ---- cross-veins (organic, hybrid) ---- */
  const cross=[];
  if(style!=='ground') for(let i=0;i+1<paths.length;i++){
    const A=paths[i],B=paths[i+1],sib=A.main===B.main;
    const L0=Math.min(A.c[A.c.length-1],B.c[B.c.length-1]); const ts= sib?(spotted?[]:[0.83]):(L0>9*minHole?[0.46,0.76]:[0.6]);
    ts.forEach((t0,j)=>{
      const t=t0+(i%2?0.035:-0.035)*(sib?0:1)+0.05*(h01(i,j,k,1)-0.5), sk=0.07*(h01(i,j,k,2)-0.5)*2;
      const a=pAt(A,clamp(t+sk,0,0.97)),b=pAt(B,clamp(t-sk,0,0.97)),wd=D(a,b);
      if(wd<minHole+0.9*w(D(a,R))) return;
      const m=L2(a,b,0.5),out=unit(sub(m,R)); const ctl=add(m,out,wd*0.3);
      // no cross-vein so close to the band that it leaves no cell behind it
      let dm=1e9; for(let q=0;q<n;q++) dm=Math.min(dm,D(M0[q],m)-bAt[q]); if(dm<minHole+w(D(m,R))*0.5+0.4) return;
      const cv=Array.from({length:13},(_,q)=>{const s=q/12;return L2(L2(a,ctl,s),L2(ctl,b,s),s);}); cross.push(cv); polys.push({pts:cv,w:cv.map(q=>w(D(q,R))*0.95)});
    });
  }
  /* ---- the field: f > 0 is hole, f = distance to the nearest solid ---- */
  const px=0.1; let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9; for(const q of P){x0=Math.min(x0,q[0]);x1=Math.max(x1,q[0]);y0=Math.min(y0,q[1]);y1=Math.max(y1,q[1]);}
  x0-=0.3;y0-=0.3; const nx=Math.ceil((x1-x0)/px)+4, ny=Math.ceil((y1-y0)/px)+4, XY=(i,j)=>[x0+i*px,y0+j*px];
  const inside=new Uint8Array(nx*ny); for(let j=0;j<ny;j++){const y=y0+j*px,xs=[];for(let i=0;i<P.length;i++){const a=P[i],b=P[(i+1)%P.length];if((a[1]<=y)!==(b[1]<=y))xs.push(a[0]+((y-a[1])/(b[1]-a[1]))*(b[0]-a[0]));}xs.sort((a,b)=>a-b);for(let q=0;q+1<xs.length;q+=2)for(let i=Math.max(0,Math.ceil((xs[q]-x0)/px));i<=Math.min(nx-1,Math.floor((xs[q+1]-x0)/px));i++)inside[j*nx+i]=1;}
  const segs=(P,w)=>P.slice(0,-1).map((a,i)=>[a[0],a[1],P[i+1][0]-a[0],P[i+1][1]-a[1],w[i],w[i+1]]);
  const mSeg=segs(M0,bAt), CAP=7;
  // paint f = min(f, d - w) in a CAP-wide window round each segment
  const paint=(F,S,mode)=>{for(const [ax,ay,dx,dy,wa,wb] of S){const l=dx*dx+dy*dy||1e-12,r=CAP;
    const i0=Math.max(0,Math.floor((Math.min(ax,ax+dx)-r-x0)/px)),i1=Math.min(nx-1,Math.ceil((Math.max(ax,ax+dx)+r-x0)/px)),j0=Math.max(0,Math.floor((Math.min(ay,ay+dy)-r-y0)/px)),j1=Math.min(ny-1,Math.ceil((Math.max(ay,ay+dy)+r-y0)/px));
    for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){const id=j*nx+i;if(!inside[id])continue;const x=x0+i*px-ax,y=y0+j*px-ay;let t=(x*dx+y*dy)/l;t=t<0?0:t>1?1:t;const ex=x-t*dx,ey=y-t*dy,d=Math.sqrt(ex*ex+ey*ey),v=wa+(wb-wa)*t;
      if(mode==='solid'){const f=d-v;if(f<F[id])F[id]=f;}else{const f=v-d;if(f>F[id])F[id]=f;}}}};
  const F=new Float32Array(nx*ny).fill(-1); for(let i=0;i<F.length;i++) if(inside[i]) F[i]=CAP;
  if(style==='ground'){
    // slots: one streak down the middle of each strip between main veins, a teardrop
    for(let i=0;i<F.length;i++) if(inside[i]) F[i]=-CAP;
    // a streak down each vein line, as wide as its neighbours leave room for, widest two thirds out
    const wall=gap*1.02; for(let i=0;i<paths.length;i++){ const A=paths[i],LA=A.c[A.c.length-1],pts=[],hw=[];
      for(let q=0;q<=44;q++){const t=lerp(0.1,1,q/44),a=pAt(A,t); if(t*LA<A.tf+0.3&&i>0&&paths[i-1].main===A.main) continue; let dn=1e9; for(let z=0;z<paths.length;z++){ if(z===i)continue; const B=paths[z]; if(t*LA<A.tf&&B.main===A.main)continue; for(const v of B.pts) dn=Math.min(dn,D(v,a));}
        const s=(t-0.1)/0.9,env=size*0.07*Math.pow(Math.max(0,Math.sin(Math.PI*Math.pow(s,1.7))),0.35); const h=Math.min(env,dn/2-wall/2); pts.push(a); hw.push(Math.max(-1,h)); }
      if(pts.length>2) paint(F,segs(pts,hw),'hole'); }
    const G=new Float32Array(nx*ny).fill(CAP); paint(G,mSeg,'solid'); for(let i=0;i<F.length;i++) if(inside[i]) F[i]=Math.min(F[i],G[i]-gap*0.25);
  } else { paint(F,mSeg,'solid'); paint(F,polys.flatMap(p=>segs(p.pts,p.w.map(v=>v/2))),'solid'); }
  {const q=5,mx=Math.ceil(nx/q)+2,my=Math.ceil(ny/q)+2,C=new Float32Array(mx*my);for(let j=0;j<my;j++)for(let i=0;i<mx;i++)C[j*mx+i]=rootSolid(XY(i*q,j*q));
   for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){const id=j*nx+i;if(!inside[id])continue;const a=i/q,b=j/q,i0=a|0,j0=b|0,u=a-i0,v=b-j0,g=(1-v)*((1-u)*C[j0*mx+i0]+u*C[j0*mx+i0+1])+v*((1-u)*C[(j0+1)*mx+i0]+u*C[(j0+1)*mx+i0+1]);if(g<F[id])F[id]=g;if(apR){const e=D(XY(i,j),apex)-apR;if(e<F[id])F[id]=e;}}}
  /* ---- holes: the opening by the smallest hole's disc (one radius: every hole
     holds that disc and no corner is sharper than it), then each hole opened
     again by a radius that grows with it ---- */
  const rMin=minHole/2, holes=[];
  const opened=(F,nx,ny,XY,r)=>{const cores=contours(F,nx,ny,r,XY).filter(l=>area(l)>0);if(!cores.length)return[];const G=new Float32Array(nx*ny).fill(9);const rr=r+3*px,o=XY(0,0);
    for(const core of cores)for(let i=0;i<core.length;i++){const p=core[i],q=core[(i+1)%core.length],dx=q[0]-p[0],dy=q[1]-p[1],l=dx*dx+dy*dy||1e-12;const i0=Math.max(0,Math.floor((Math.min(p[0],q[0])-rr-o[0])/px)),i1=Math.min(nx-1,Math.ceil((Math.max(p[0],q[0])+rr-o[0])/px)),j0=Math.max(0,Math.floor((Math.min(p[1],q[1])-rr-o[1])/px)),j1=Math.min(ny-1,Math.ceil((Math.max(p[1],q[1])+rr-o[1])/px));
      for(let jj=j0;jj<=j1;jj++)for(let ii=i0;ii<=i1;ii++){const x=o[0]+ii*px-p[0],y=o[1]+jj*px-p[1];let t=(x*dx+y*dy)/l;t=t<0?0:t>1?1:t;const ex=x-t*dx,ey=y-t*dy,e=Math.sqrt(ex*ex+ey*ey),id=jj*nx+ii;if(e<G[id])G[id]=e;}}
    const H=new Float32Array(nx*ny);for(let i=0;i<H.length;i++)H[i]=F[i]>r?r+Math.min(G[i],1):r-G[i];
    return contours(H,nx,ny,0,XY).filter(l=>area(l)>0);};
  for(const L of opened(F,nx,ny,XY,rMin)){
    let a=1e9,b=1e9,c=-1e9,d=-1e9;for(const q of L){a=Math.min(a,q[0]);b=Math.min(b,q[1]);c=Math.max(c,q[0]);d=Math.max(d,q[1]);} a-=0.4;b-=0.4;
    const mx=Math.ceil((c-a+0.4)/px)+2,my=Math.ceil((d-b+0.4)/px)+2,XYl=(i,j)=>[a+i*px,b+j*px],E=new Float32Array(mx*my).fill(-1);
    for(let j=0;j<my;j++){const y=b+j*px,xs=[];for(let i=0;i<L.length;i++){const p=L[i],q=L[(i+1)%L.length];if((p[1]<=y)!==(q[1]<=y))xs.push(p[0]+((y-p[1])/(q[1]-p[1]))*(q[0]-p[0]));}xs.sort((p,q)=>p-q);for(let q=0;q+1<xs.length;q+=2)for(let i=Math.max(0,Math.ceil((xs[q]-a)/px));i<=Math.min(mx-1,Math.floor((xs[q+1]-a)/px));i++)E[j*mx+i]=9;}
    const S=L.filter((_,i)=>i%2===0);let fm=0;for(let j=0;j<my;j++)for(let i=0;i<mx;i++){const id=j*mx+i;if(E[id]<0)continue;const x=a+i*px,y=b+j*px;let m=81;for(let q=0;q<S.length;q++){const p=S[q],r=S[(q+1)%S.length],dx=r[0]-p[0],dy=r[1]-p[1],l=dx*dx+dy*dy||1e-12;let t=((x-p[0])*dx+(y-p[1])*dy)/l;t=t<0?0:t>1?1:t;const ex=x-p[0]-t*dx,ey=y-p[1]-t*dy,e=ex*ex+ey*ey;if(e<m)m=e;}E[id]=Math.sqrt(m);if(E[id]>fm)fm=E[id];}
    if(fm<rMin*0.97) continue;
    const r=clamp(0.62*fm,rMin*0.98,2.6), ls=opened(E,mx,my,XYl,r); if(!ls.length)continue; const H=ls.reduce((a,l)=>area(l)>area(a)?l:a); if(area(H)<2.1*Math.PI*rMin*rMin){const g=H.reduce((a,q)=>add(a,q,1/H.length),[0,0]);let dm=1e9;for(let i=0;i<n;i++)if(outer[i]>0.3)dm=Math.min(dm,D(M0[i],g));if(dm>3.2*minHole||spotted)continue;} holes.push(loopFit(H));
  }
  /* ---- spots ---- */
  const spots=[]; const clear=(q,r)=>{let dm=1e9;for(const m of M0)dm=Math.min(dm,D(m,q));return dm-r>=floor*0.98&&rootSolid(q)>r&&inP(q,P)&&spots.every(s=>D(s.q,q)-s.r-r>=floor*1.02)&&holes.every(h=>!inP(q,h)&&h.every(v=>D(v,q)-r>=floor*1.0));};
  if(spotted){
    const inset=gap*1.02+spotR, idx=[...Array(n).keys()].filter(i=>outer[i]>0.6);
    if(idx.length>4){ const push=(i)=>{let q=add(M[i],In[i],inset);for(let it=0;it<6;it++){let dm=1e9,b=null;for(const m of M0){const d=D(m,q);if(d<dm){dm=d;b=m;}}q=add(q,In[i],inset-dm);if(Math.abs(inset-dm)<0.02)break;}return q;};
      const run=[];for(let i=idx[0];i<=idx[idx.length-1];i++)if(!tailAt[i])run.push(i); let line=run.map(push); line=line.map((_,i)=>{let x=0,y=0,w=0;for(let j=-6;j<=6;j++){const q=line[clamp(i+j,0,line.length-1)],g=Math.exp(-j*j/18);x+=q[0]*g;y+=q[1]*g;w+=g;}return[x/w,y/w];});
      const cl=cum(line),L=cl[cl.length-1],m=Math.floor(L/(2*spotR+gap*1.3)),p=L/Math.max(1,m); for(let j=0;j<=m;j++){const q=at(line,cl,j*p); const e=Math.abs(2*j/m-1), rr=Math.max(minHole/2,spotR*(1.12-0.2*e*e)); if(clear(q,rr))spots.push({q,r:rr}); else if(clear(q,minHole/2))spots.push({q,r:minHole/2});} } 
    if(apR){ // subapical spots: a short arc of three ovals
      const dir=unit(sub(R,apex)),perp=[-dir[1],dir[0]]; const big=Math.max(minHole/2+0.1,size*0.046);
      for(const [a,f,s] of [[0,0.74,1.15],[-0.75,0.86,1],[0.75,0.86,1],[-0.42,0.8,0.9],[0.42,0.8,0.9],[-1.05,0.95,.8],[1.05,0.95,.8]]){const q=add(add(apex,dir,apR*f*Math.cos(a)*0.92),perp,apR*f*Math.sin(a)*1.05); const el=[big*1.55*s,big*0.85*s]; if(el[1]<minHole/2)el[1]=minHole/2; const loop=Array.from({length:30},(_,i)=>{const t=2*Math.PI*i/30,d2=unit(sub(q,R)),e2=[-d2[1],d2[0]];return add(add(q,d2,el[0]*Math.cos(t)),e2,el[1]*Math.sin(t));});
        let ok=loop.every(v=>{let dm=1e9;for(const m of M0)dm=Math.min(dm,D(m,v));return dm>=floor&&inP(v,P)&&spots.every(s=>D(s.q,v)-s.r>=floor)&&holes.every(h=>h.every(u=>D(u,v)>=floor)&&!inP(v,h));}); if(ok)holes.push(area(loop)>0?loop:loop.reverse());} }
  }
  for(const s of spots){const m=20;holes.push(Array.from({length:m},(_,i)=>add(s.q,[Math.cos(2*Math.PI*i/m),Math.sin(2*Math.PI*i/m)],s.r)));}
  const A=area(P); const cut=holes.reduce((s,h)=>s+area(h),0);
  return { frame:'planform mm', rootChord:[P[0].slice(),P[P.length-1].slice()].sort((a,b)=>a[1]-b[1]), outline:P.map(q=>q.slice()), veins:[],
    cells:[{id:0,role:'cell',points:P.map(q=>q.slice()),edges:P.map((_,i)=>({kind:i===P.length-1?'root':'outline'})),holes,holeReason:'cut',mergedFrom:[]}],
    stats:{terminals:K,mainMade:mains,crossMade:cross.length,dropped:{main:0,cross:0,discal:0,stigma:0},cells:1,holes:holes.length,spots:spots.length,merged:0,solidCells:0,open:cut/A,wingArea:A,cellAreaSum:A,wRoot,wTip,border,spotD:2*spotR,minCellMm:minHole}, notes:[] };
}
/* contour a field at a level with linear interpolation; loops CCW round the > side */
function contours(F,nx,ny,lv,XY){const nxt=new Map(),pt=new Map();const g=(i,j)=>F[j*nx+i]-lv;const E=(i,j,h)=>{const id=2*(j*nx+i)+h;if(!pt.has(id)){const a=g(i,j),b=h?g(i,j+1):g(i+1,j),t=clamp(a/(a-b),0.02,0.98),p=XY(i,j),q=h?XY(i,j+1):XY(i+1,j);pt.set(id,L2(p,q,t));}return id;};
  for(let j=0;j<ny-1;j++)for(let i=0;i<nx-1;i++){const a=g(i,j)>0,b=g(i+1,j)>0,c=g(i+1,j+1)>0,d=g(i,j+1)>0,code=a|(b<<1)|(c<<2)|(d<<3);if(!code||code===15)continue;const B=()=>E(i,j,0),Rr=()=>E(i+1,j,1),Tt=()=>E(i,j+1,0),Lf=()=>E(i,j,1);const S=(u,v)=>nxt.set(u,v);
    switch(code){case 1:S(B(),Lf());break;case 2:S(Rr(),B());break;case 3:S(Rr(),Lf());break;case 4:S(Tt(),Rr());break;case 6:S(Tt(),B());break;case 7:S(Tt(),Lf());break;case 8:S(Lf(),Tt());break;case 9:S(B(),Tt());break;case 11:S(Rr(),Tt());break;case 12:S(Lf(),Rr());break;case 13:S(B(),Rr());break;case 14:S(Lf(),B());break;case 5:S(B(),Lf());S(Tt(),Rr());break;case 10:S(Rr(),B());S(Lf(),Tt());break;}}
  const out=[],used=new Set();for(const s of nxt.keys()){if(used.has(s))continue;const l=[];let c=s;while(c!==undefined&&!used.has(c)){used.add(c);l.push(pt.get(c));c=nxt.get(c);}if(l.length>=6)out.push(l);}return out;}
/* closed loop: gaussian-smoothed, resampled by turning (0.35..1.0 mm) */
function loopFit(l){const c=cum([...l,l[0]]),L=c[c.length-1],n=Math.max(24,Math.round(L/0.1)),P=Array.from({length:n},(_,i)=>at([...l,l[0]],c,L*i/n));const s=2;const Q=P.map((_,i)=>{let x=0,y=0,w=0;for(let j=-6;j<=6;j++){const g=Math.exp(-j*j/(2*s*s)),q=P[(i+j+n)%n];x+=q[0]*g;y+=q[1]*g;w+=g;}return[x/w,y/w];});
  const out=[];let acc=1,ds=0;for(let i=0;i<n;i++){const a=Q[(i-1+n)%n],b=Q[i],d=Q[(i+1)%n];const u=unit(sub(b,a)),v=unit(sub(d,b));const turn=Math.abs(Math.atan2(u[0]*v[1]-u[1]*v[0],u[0]*v[0]+u[1]*v[1]));acc+=turn/0.26;ds+=D(a,b);if((acc>=1&&ds>=0.22)||ds>=1.0||!out.length){out.push(b);acc=0;ds=0;}}
  if(D(out[0],out[out.length-1])<0.2)out.pop();return out;}
