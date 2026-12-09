/*CORE*/
const Core=(()=>{
/* Lineares Gleichungssystem (Gauß mit Pivotsuche) */
function solve(A,b){
  const n=b.length;
  for(let i=0;i<n;i++){
    let p=i;for(let r=i+1;r<n;r++)if(Math.abs(A[r][i])>Math.abs(A[p][i]))p=r;
    if(Math.abs(A[p][i])<1e-12)return null;
    [A[i],A[p]]=[A[p],A[i]];[b[i],b[p]]=[b[p],b[i]];
    for(let r=0;r<n;r++){if(r===i)continue;const f=A[r][i]/A[i][i];if(!f)continue;for(let c=i;c<n;c++)A[r][c]-=f*A[i][c];b[r]-=f*b[i]}
  }
  return b.map((v,i)=>v/A[i][i]);
}
/* Homographie: Bildpunkt (x,y) -> Straßenkoordinate (u quer 0..1, s längs 0..D) */
function homography(src,dst){
  const A=[],b=[];
  for(let i=0;i<4;i++){const [x,y]=src[i],[u,v]=dst[i];
    A.push([x,y,1,0,0,0,-u*x,-u*y]);b.push(u);A.push([0,0,0,x,y,1,-v*x,-v*y]);b.push(v)}
  const h=solve(A,b);return h?[...h,1]:null;
}
function apply(h,x,y){const w=h[6]*x+h[7]*y+h[8];return[(h[0]*x+h[1]*y+h[2])/w,(h[3]*x+h[4]*y+h[5])/w]}
function inQuad(q,x,y){let c=false;for(let i=0,j=3;i<4;j=i++){const [xi,yi]=q[i],[xj,yj]=q[j];if(((yi>y)!==(yj>y))&&(x<(xj-xi)*(y-yi)/(yj-yi)+xi))c=!c}return c}

/* Messzone aus Linie A und B; W,H = Arbeitsbildgröße in Pixeln, CS = Zellgröße */
function geometry(lines,D,W,H,CS){
  let a1=[lines[0][0],lines[0][1]],a2=[lines[0][2],lines[0][3]],b1=[lines[1][0],lines[1][1]],b2=[lines[1][2],lines[1][3]];
  const d=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1]);
  if(d(a1,b1)+d(a2,b2)>d(a1,b2)+d(a2,b1))[b1,b2]=[b2,b1];
  const quad=[a1,a2,b2,b1];
  const h=homography([a1,a2,b1,b2],[[0,0],[1,0],[0,D],[1,D]]);
  if(!h)return null;
  const GW=Math.floor(W/CS),GH=Math.floor(H/CS),N=GW*GH,inZ=new Uint8Array(N),sC=new Float32Array(N);let nz=0;
  for(let gy=0;gy<GH;gy++)for(let gx=0;gx<GW;gx++){
    const x=(gx+.5)*CS/W,y=(gy+.5)*CS/H,k=gy*GW+gx;
    if(inQuad(quad,x,y)){const s=apply(h,x,y)[1];if(isFinite(s)&&s>-.05*D&&s<1.05*D){inZ[k]=1;sC[k]=s;nz++}}
  }
  /* Länge einer Zelle in Fahrtrichtung (für den Randabstand) */
  let ds=0,dn=0;
  for(let gy=0;gy<GH;gy++)for(let gx=0;gx<GW;gx++){const k=gy*GW+gx;if(!inZ[k])continue;
    if(gx+1<GW&&inZ[k+1]){ds=Math.max(ds,Math.abs(sC[k+1]-sC[k]));dn++}
    if(gy+1<GH&&inZ[k+GW]){ds=Math.max(ds,Math.abs(sC[k+GW]-sC[k]))}}
  const pc=new Int32Array(W*H);
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){const gx=(x/CS)|0,gy=(y/CS)|0;pc[y*W+x]=(gx<GW&&gy<GH)?gy*GW+gx:-1}
  return{h,quad,GW,GH,N,inZ,sC,nz,D,W,H,CS,pc,edge:Math.max(.03*D,1.6*ds)};
}

/* Pooled Regression: gemeinsame Steigung (m/s) für Vorder- und Hinterkante */
function fit(S,tmin){
  let n=0,sxx=0,sxy=0,syy=0,groups=0,mn=1e9,mx=-1e9;
  for(const g of ['lo','hi']){
    const v='v'+g;let k=0,mt=0,ms=0;
    for(const p of S)if(p[v]&&p.t>=tmin){k++;mt+=p.t;ms+=p[g]}
    if(k<2)continue;mt/=k;ms/=k;groups++;
    for(const p of S)if(p[v]&&p.t>=tmin){const a=p.t-mt,b=p[g]-ms;sxx+=a*a;sxy+=a*b;syy+=b*b;n++;if(p[g]<mn)mn=p[g];if(p[g]>mx)mx=p[g]}
  }
  if(n<4||sxx<=0)return null;
  const v=sxy/sxx,ssr=Math.max(0,syy-v*sxy),dof=Math.max(1,n-1-groups),se=Math.sqrt(ssr/dof/sxx);
  return{v,se,n,span:mx-mn};
}

function create(){return{bg:null,Y:null,fg:null,frames:0,tracks:[],nextId:1,geo:null,night:false,fgFrac:0,meanBg:128,blobs:[],cf:null}}
function reset(st){st.bg=null;st.frames=0;st.tracks=[]}

/* P: {sens, mode:'auto'|'day'|'night', nightLum} ; onDone(result) bei abgeschlossener Spur */
function step(st,img,t,P,onDone){
  const geo=st.geo;if(!geo||geo.W!==img.width||geo.H!==img.height)return;
  const W=img.width,H=img.height,n=W*H,d=img.data;
  if(!st.Y||st.Y.length!==n){st.Y=new Float32Array(n);st.fg=new Uint8Array(n);st.bg=null}
  const Y=st.Y;for(let i=0,p=0;i<n;i++,p+=4)Y[i]=d[p]*.299+d[p+1]*.587+d[p+2]*.114;
  if(!st.bg){st.bg=Float32Array.from(Y);st.frames=0;return}
  st.frames++;
  const bg=st.bg,fg=st.fg,thr=P.sens,warm=st.frames<15;
  const night=P.mode==='night'||(P.mode==='auto'&&st.meanBg<55);st.night=night;
  const N=geo.N,cnt=st.cnt&&st.cnt.length===N?st.cnt:(st.cnt=new Uint16Array(N));cnt.fill(0);
  let zp=0,zf=0,sb=0;
  for(let i=0;i<n;i++){
    const c=geo.pc[i];let f=0;
    if(c>=0&&geo.inZ[c]){zp++;const y=Y[i],b=bg[i];sb+=b;const df=y-b;
      f=night?(y>P.nightLum&&df>thr):(df>thr||df<-thr);
      if(f){zf++;cnt[c]++}}
    fg[i]=f;
  }
  st.meanBg=zp?sb/zp:128;st.fgFrac=zp?zf/zp:0;
  const glob=!warm&&st.fgFrac>.6;
  for(let i=0;i<n;i++){const a=warm?.25:glob?.3:(fg[i]?.003:.03);bg[i]+=(Y[i]-bg[i])*a}
  if(warm||glob){st.blobs=[];age(st,t,onDone);return}

  /* Zellen, Dilatation, Zusammenhangskomponenten */
  const GW=geo.GW,GH=geo.GH,CS=geo.CS;
  if(!st.cf||st.cf.length!==N){st.cf=new Uint8Array(N);st.dl=new Uint8Array(N);st.lab=new Int32Array(N);st.q=new Int32Array(N)}
  const cf=st.cf,dl=st.dl,lab=st.lab,q=st.q,need=night?2:Math.ceil(CS*CS*.3),r=night?2:1;
  for(let k=0;k<N;k++)cf[k]=geo.inZ[k]&&cnt[k]>=need?1:0;
  dl.fill(0);
  for(let gy=0;gy<GH;gy++)for(let gx=0;gx<GW;gx++){if(!cf[gy*GW+gx])continue;
    for(let yy=Math.max(0,gy-r);yy<=Math.min(GH-1,gy+r);yy++)for(let xx=Math.max(0,gx-r);xx<=Math.min(GW-1,gx+r);xx++){const k=yy*GW+xx;if(geo.inZ[k])dl[k]=1}}
  lab.fill(-1);const raw=[];
  for(let k0=0;k0<N;k0++){
    if(!dl[k0]||lab[k0]>=0)continue;
    const id=raw.length;let h=0,tl=0;q[tl++]=k0;lab[k0]=id;
    const b={n:0,sx:0,sy:0,x0:1e9,y0:1e9,x1:-1,y1:-1,lo:1e9,hi:-1e9};
    while(h<tl){
      const c=q[h++],gx=c%GW,gy=(c/GW)|0;
      if(cf[c]){b.n++;b.sx+=gx;b.sy+=gy;if(gx<b.x0)b.x0=gx;if(gx>b.x1)b.x1=gx;if(gy<b.y0)b.y0=gy;if(gy>b.y1)b.y1=gy;const s=geo.sC[c];if(s<b.lo)b.lo=s;if(s>b.hi)b.hi=s}
      if(gx>0&&dl[c-1]&&lab[c-1]<0){lab[c-1]=id;q[tl++]=c-1}
      if(gx<GW-1&&dl[c+1]&&lab[c+1]<0){lab[c+1]=id;q[tl++]=c+1}
      if(gy>0&&dl[c-GW]&&lab[c-GW]<0){lab[c-GW]=id;q[tl++]=c-GW}
      if(gy<GH-1&&dl[c+GW]&&lab[c+GW]<0){lab[c+GW]=id;q[tl++]=c+GW}
    }
    raw.push(b);
  }
  const minN=night?2:4,m=geo.edge,D=geo.D,bl=[];
  for(const b of raw){if(b.n<minN)continue;
    bl.push({cx:(b.sx/b.n+.5)*CS/W,cy:(b.sy/b.n+.5)*CS/H,x0:b.x0*CS/W,y0:b.y0*CS/H,x1:(b.x1+1)*CS/W,y1:(b.y1+1)*CS/H,lo:b.lo,hi:b.hi,vlo:b.lo>m,vhi:b.hi<D-m,n:b.n})}
  st.blobs=bl;

  /* Zuordnung Blob -> Spur (gierig nach Abstand zur Vorhersage) */
  const tr=st.tracks,pairs=[];
  for(let i=0;i<tr.length;i++){const T=tr[i],dt=t-T.t,px=T.cx+T.vx*dt,py=T.cy+T.vy*dt,g=.08+Math.hypot(T.vx,T.vy)*dt*.6+Math.max(T.x1-T.x0,T.y1-T.y0)*.3;
    for(let j=0;j<bl.length;j++){const dd=Math.hypot(bl[j].cx-px,bl[j].cy-py);if(dd<g)pairs.push([dd,i,j])}}
  pairs.sort((a,b)=>a[0]-b[0]);
  const ut=new Set(),ub=new Set();
  for(const [,i,j] of pairs){if(ut.has(i)||ub.has(j))continue;ut.add(i);ub.add(j);update(tr[i],bl[j],t,st)}
  for(let j=0;j<bl.length;j++)if(!ub.has(j)&&tr.length<16){const b=bl[j];tr.push({id:st.nextId++,t,cx:b.cx,cy:b.cy,vx:0,vy:0,x0:b.x0,y0:b.y0,x1:b.x1,y1:b.y1,S:[{t,lo:b.lo,hi:b.hi,vlo:b.vlo,vhi:b.vhi}],trail:[[b.cx,b.cy]],live:null,night})}
  age(st,t,onDone);
}
function update(T,b,t,st){
  const dt=t-T.t;
  if(dt>0){const vx=(b.cx-T.cx)/dt,vy=(b.cy-T.cy)/dt,k=T.S.length<2?1:.4;T.vx+=(vx-T.vx)*k;T.vy+=(vy-T.vy)*k}
  Object.assign(T,{t,cx:b.cx,cy:b.cy,x0:b.x0,y0:b.y0,x1:b.x1,y1:b.y1});
  T.S.push({t,lo:b.lo,hi:b.hi,vlo:b.vlo,vhi:b.vhi});if(T.S.length>900)T.S.shift();
  T.trail.push([b.cx,b.cy]);if(T.trail.length>40)T.trail.shift();
  if(st.night)T.night=true;
  const r=fit(T.S,t-.8);T.live=r&&r.n>=4?Math.abs(r.v)*3.6:T.live;
}
function age(st,t,onDone){
  const tr=st.tracks;
  for(let i=tr.length-1;i>=0;i--)if(t-tr[i].t>.5){finish(tr[i],st,onDone);tr.splice(i,1)}
}
function finish(T,st,onDone){
  const S=T.S;if(S.length<6)return;
  const r=fit(S,-Infinity);if(!r)return;
  const dur=S[S.length-1].t-S[0].t,kmh=Math.abs(r.v)*3.6,D=st.geo.D;
  if(r.n<6||dur<.25||r.span<.25*D||kmh<3||kmh>250||r.se/Math.abs(r.v)>.2)return;
  onDone&&onDone({id:T.id,dir:r.v>0?'A → B':'B → A',kmh,ci:1.96*r.se*3.6,span:r.span,dur,n:r.n,night:!!T.night});
}
function flush(st,onDone){for(const T of st.tracks)finish(T,st,onDone);st.tracks=[]}
return{geometry,create,reset,step,fit,flush,apply};
})();
/*ENDCORE*/
