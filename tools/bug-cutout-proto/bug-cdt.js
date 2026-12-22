/* Constrained Delaunay triangulation of a polygon with holes (loops[0] CCW
   outer, the rest holes in either sense). Every loop vertex is kept, every loop
   edge is an edge of the result, no vertex is added. Returns triangles as
   point triples, CCW. Bowyer-Watson, then flips recover missing edges. */
const or=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
const inc=(a,b,c,d)=>{const ax=a[0]-d[0],ay=a[1]-d[1],bx=b[0]-d[0],by=b[1]-d[1],cx=c[0]-d[0],cy=c[1]-d[1];return (ax*ax+ay*ay)*(bx*cy-cx*by)-(bx*bx+by*by)*(ax*cy-cx*ay)+(cx*cx+cy*cy)*(ax*by-bx*ay);};
export function cdt(loops){
  const P=[],E=[];const key=new Map();
  for(const L of loops){const ids=L.map(q=>{const k=q[0]+','+q[1];let i=key.get(k);if(i===undefined){i=P.length;P.push(q);key.set(k,i);}return i;});ids.forEach((a,i)=>{const b=ids[(i+1)%ids.length];if(a!==b)E.push([a,b]);});}
  const n=P.length;let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;for(const q of P){x0=Math.min(x0,q[0]);x1=Math.max(x1,q[0]);y0=Math.min(y0,q[1]);y1=Math.max(y1,q[1]);}
  const m=Math.max(x1-x0,y1-y0)*1000,cx=(x0+x1)/2,cy=(y0+y1)/2;P.push([cx-m,cy-m*0.9],[cx+m*1.1,cy-m],[cx,cy+m]);
  // mesh: T[i]=[a,b,c], adjacency through a directed-edge map
  const T=[[n,n+1,n+2]],own=new Map();const K=(a,b)=>a*(n+3)+b;const put=(i)=>{const[a,b,c]=T[i];own.set(K(a,b),i);own.set(K(b,c),i);own.set(K(c,a),i);};const del=(i)=>{const[a,b,c]=T[i];for(const k of[K(a,b),K(b,c),K(c,a)])if(own.get(k)===i)own.delete(k);T[i]=null;};put(0);
  let last=0;const locate=(q)=>{let t=T[last]?last:T.findIndex(Boolean);for(let g=0;g<T.length+10;g++){const[a,b,c]=T[t];let go=-1;if(or(P[a],P[b],q)<0)go=own.get(K(b,a));else if(or(P[b],P[c],q)<0)go=own.get(K(c,b));else if(or(P[c],P[a],q)<0)go=own.get(K(a,c));if(go===-1||go===undefined)return t;t=go;}for(let i=0;i<T.length;i++)if(T[i]){const[a,b,c]=T[i];if(or(P[a],P[b],q)>=0&&or(P[b],P[c],q)>=0&&or(P[c],P[a],q)>=0)return i;}throw new Error('cdt: locate');};
  const order=[...Array(n).keys()].sort((a,b)=>{const ga=Math.floor((P[a][0]-x0)/2),gb=Math.floor((P[b][0]-x0)/2);return ga-gb||(ga%2?P[b][1]-P[a][1]:P[a][1]-P[b][1]);});
  for(const v of order){const q=P[v],s=locate(q),bad=new Set([s]),st=[s];while(st.length){const[a,b,c]=T[st.pop()];for(const[u,w]of[[a,b],[b,c],[c,a]]){const o=own.get(K(w,u));if(o===undefined||bad.has(o))continue;const[x,y,z]=T[o];if(inc(P[x],P[y],P[z],q)>1e-12||(or(P[u],P[w],q)<=0)){bad.add(o);st.push(o);}}}
    const rim=[];for(const t of bad){const[a,b,c]=T[t];for(const[u,w]of[[a,b],[b,c],[c,a]]){const o=own.get(K(w,u));if(o===undefined||!bad.has(o))rim.push([u,w]);}}
    for(const t of bad)del(t);for(const[u,w]of rim){T.push([u,w,v]);last=T.length-1;put(last);}}
  // constraint recovery: flip edges crossing a->b
  const cross=(a,b,c,d)=>{const o1=or(P[a],P[b],P[c]),o2=or(P[a],P[b],P[d]),o3=or(P[c],P[d],P[a]),o4=or(P[c],P[d],P[b]);return o1*o2<0&&o3*o4<0;};
  const fixed=new Set();
  for(const[a,b]of E){fixed.add(K(a,b));fixed.add(K(b,a));}
  const flip=(u,w)=>{const t=own.get(K(u,w)),o=own.get(K(w,u)),x=T[t].find(v=>v!==u&&v!==w),y=T[o].find(v=>v!==u&&v!==w);if(!(or(P[y],P[w],P[x])>0&&or(P[x],P[u],P[y])>0))return null;del(t);del(o);T[t]=[x,u,y];T[o]=[y,w,x];put(t);put(o);return[x,y];};
  for(const[a,b]of E){if(own.has(K(a,b))||own.has(K(b,a)))continue;let q=[];for(const t of T)if(t)for(let e=0;e<3;e++){const u=t[e],w=t[(e+1)%3];if(u<w&&u!==a&&u!==b&&w!==a&&w!==b&&cross(a,b,u,w))q.push([u,w]);}
    for(let g=0;q.length&&g<20000;g++){const[u,w]=q.shift();const r=flip(u,w);if(!r){q.push([u,w]);continue;}const[x,y]=r;if(x!==a&&x!==b&&y!==a&&y!==b&&cross(a,b,x,y))q.push([x,y]);}
    if(!(own.has(K(a,b))||own.has(K(b,a))))throw new Error('cdt: edge not recovered');}
  // Delaunay again away from the constraints
  for(let pass=0;pass<30;pass++){let f=0;for(let i=0;i<T.length;i++){const t=T[i];if(!t)continue;for(let e=0;e<3;e++){const u=t[e],w=t[(e+1)%3];if(fixed.has(K(u,w)))continue;const o=own.get(K(w,u));if(o===undefined)continue;const y=T[o].find(v=>v!==u&&v!==w),x=t[(e+2)%3];if(inc(P[u],P[w],P[x],P[y])>1e-9&&flip(u,w)){f++;break;}}}if(!f)break;}
  // inside: flood across non-constraint edges from the left of every loop edge that has the material on it
  const inP=(p,L)=>{let c=false;for(let i=0,j=L.length-1;i<L.length;j=i++){const a=L[i],b=L[j];if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<((b[0]-a[0])*(p[1]-a[1]))/(b[1]-a[1])+a[0])c=!c;}return c;};
  const lab=new Int32Array(T.length),out=[];let comp=0;
  for(let s=0;s<T.length;s++){if(!T[s]||lab[s])continue;comp++;const st=[s],mem=[];lab[s]=comp;let sup=false;while(st.length){const i=st.pop();mem.push(i);const t=T[i];if(t.some(v=>v>=n))sup=true;for(let e=0;e<3;e++){const u=t[e],w=t[(e+1)%3];if(fixed.has(K(u,w)))continue;const o=own.get(K(w,u));if(o!==undefined&&!lab[o]){lab[o]=comp;st.push(o);}}}
    if(sup)continue;let bt=mem[0],ba=-1;for(const i of mem){const[a,b,c]=T[i],A=or(P[a],P[b],P[c]);if(A>ba){ba=A;bt=i;}}const[a,b,c]=T[bt],g=[(P[a][0]+P[b][0]+P[c][0])/3,(P[a][1]+P[b][1]+P[c][1])/3];if(!inP(g,loops[0])||loops.slice(1).some(L=>inP(g,L)))continue;for(const i of mem)out.push(T[i].map(v=>P[v]));}
  return out;
}
