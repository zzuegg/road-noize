// Simulierte Videos mit bekannter Geschwindigkeit, um den Tracker zu prüfen
const fs=require('fs');
eval(fs.readFileSync(__dirname+'/core.js','utf8')+';globalThis.Core=Core;');
const W=240,H=135;
let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;

// Szene: Bildpunkt -> Straße über eine Render-Homographie (Straße u quer 0..1, s längs in m)
function scene({lines,D,cars,night=false,fps=30,dur=6,noise=6}){
  // Bild->Straße exakt wie der Tracker kalibriert (Linie A bei s=0, B bei s=D)
  const g=Core.geometry(lines,D,W,H,3),h=g.h;
  const frames=[];
  for(let f=0;f*1/fps<dur;f++){
    const t=f/fps,img={width:W,height:H,data:new Uint8ClampedArray(W*H*4)};
    for(let y=0;y<H;y++)for(let x=0;x<W;x++){
      const [u,s]=Core.apply(h,(x+.5)/W,(y+.5)/H);
      let L=night?(12+4*Math.sin(s*.7)):(95+18*Math.sin(s*.9)+10*Math.sin(u*9));
      if(night&&Math.abs(s-0.6*D)<2&&u<.1)L=230; // Straßenlaterne, steht still
      for(const c of cars){
        const v=c.kmh/3.6*c.dir,front=c.s0+v*(t-c.t0),back=front-c.dir*c.len;
        const smin=Math.min(front,back),smax=Math.max(front,back);
        if(u>=c.u0&&u<=c.u1&&s>=smin&&s<=smax){
          if(!night)L=c.L;
          else{ // nur Scheinwerfer vorne, Rücklichter hinten
            const nearFront=Math.abs(s-front)<.6,nearBack=Math.abs(s-back)<.4,lamp=(Math.abs(u-c.u0-.08*(c.u1-c.u0))<.07||Math.abs(u-c.u1+.08*(c.u1-c.u0))<.07);
            if(nearFront&&lamp)L=250;else if(nearBack&&lamp)L=140;else L=20;
          }
        }
        // Lichtkegel auf der Fahrbahn vor dem Auto (nachts)
        if(night){const fr=front+c.dir*4;if(u>=c.u0&&u<=c.u1&&Math.abs(s-fr)<3.5)L=Math.max(L,120)}
      }
      L+= (rnd()-.5)*2*noise;
      const p=(y*W+x)*4;img.data[p]=img.data[p+1]=img.data[p+2]=Math.max(0,Math.min(255,L));img.data[p+3]=255;
    }
    frames.push([t,img]);
  }
  return frames;
}
function run(name,opt,P){
  const st=Core.create();st.geo=Core.geometry(opt.lines,opt.D,W,H,3);const res=[];
  const frames=scene(opt);
  for(const [t,img] of frames)Core.step(st,img,t,P,r=>res.push(r));
  Core.flush(st,r=>res.push(r));
  console.log('\n'+name+'  erwartet: '+opt.cars.map(c=>c.kmh+' km/h '+(c.dir>0?'A→B':'B→A')).join(', '));
  for(const r of res)console.log(`  gemessen #${r.id}: ${r.kmh.toFixed(1)} ± ${r.ci.toFixed(1)} km/h ${r.dir}  Strecke ${r.span.toFixed(1)} m  ${r.dur.toFixed(2)} s  n=${r.n}${r.night?' Nacht':''}`);
  if(!res.length)console.log('  (keine Messung)');
  return res;
}
const P={sens:24,mode:'auto',nightLum:170};
const straight=[[.15,.25,.15,.95],[.85,.25,.85,.95]];
// Perspektive: Straße läuft nach hinten zusammen (A vorne breit, B hinten schmal)
const persp=[[.05,.35,.12,.98],[.80,.42,.82,.70]];

run('1 Tag, gerade, 72 km/h',{lines:straight,D:50,cars:[{kmh:72,dir:1,s0:-6,t0:0,len:4.5,u0:.55,u1:.85,L:35}]},P);
run('2 Tag, Perspektive, 90 km/h',{lines:persp,D:50,cars:[{kmh:90,dir:-1,s0:56,t0:.3,len:4.5,u0:.15,u1:.45,L:200}]},P);
run('3 Tag, Gegenverkehr gleichzeitig 50 + 80',{lines:straight,D:50,cars:[{kmh:50,dir:1,s0:-6,t0:0,len:4.5,u0:.55,u1:.85,L:35},{kmh:80,dir:-1,s0:56,t0:.4,len:4.8,u0:.12,u1:.42,L:190}]},P);
run('4 Tag, 30 km/h Radfahrer-ähnlich klein',{lines:straight,D:50,cars:[{kmh:30,dir:1,s0:-3,t0:0,len:1.8,u0:.6,u1:.7,L:40}]},P);
run('5 Nacht, Scheinwerfer, 60 km/h',{lines:straight,D:50,night:true,cars:[{kmh:60,dir:1,s0:-6,t0:0,len:4.5,u0:.55,u1:.85}]},P);
run('6 Nacht, Perspektive, 110 km/h',{lines:persp,D:50,night:true,dur:4,cars:[{kmh:110,dir:-1,s0:58,t0:.2,len:4.5,u0:.15,u1:.45}]},P);
run('7 Nur Rauschen, kein Auto',{lines:straight,D:50,cars:[]},P);
