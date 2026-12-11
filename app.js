/* © 2026 Huba Rahman. All rights reserved. Do not copy, reuse or sell. */
import * as THREE from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {mergeVertices,mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
const $=s=>document.querySelector(s),clamp=(v,a,b)=>v<a?a:v>b?b:v,lerp=(a,b,t)=>a+(b-a)*t,rnd=(a,b)=>a+Math.random()*(b-a);
const sm=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
const C=h=>new THREE.Color(h);

// ---------- renderer ----------
const canvas=$('#gl'),renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(2,devicePixelRatio||1));renderer.toneMapping=THREE.NeutralToneMapping;renderer.toneMappingExposure=1;renderer.setClearColor(0,0);
const scene=new THREE.Scene();
const pm=new THREE.PMREMGenerator(renderer);scene.environment=pm.fromScene(new RoomEnvironment(),.035).texture;
const camera=new THREE.PerspectiveCamera(38,1,.1,100);
const key=new THREE.DirectionalLight(0xffffff,1.6);key.position.set(-3,5,4);scene.add(key);
const rim=new THREE.DirectionalLight(0xffffff,1.1);rim.position.set(4,2,-4);scene.add(rim);
let FIT={w:3.4,h:2.6,el:.1};
let slow=false,showMesh=false,night=false,zoom=1,boost=0,cuts=0,fed=0,front=false,plateOn=false;
function fit(){const w=innerWidth,h=innerHeight,asp=w/h,th=Math.tan(camera.fov*Math.PI/360);
  const d=Math.max(FIT.w/(2*th*asp),FIT.h/(2*th))*(asp<.8?1.35:1.8)*zoom,el=front?0:FIT.el;camera.position.set(0,d*Math.sin(el)+.25,d*Math.cos(el));camera.lookAt(0,-.15-(asp<.8?.25:0),0);}
function resize(){renderer.setSize(innerWidth,innerHeight,false);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();fit();}
addEventListener('resize',resize);resize();
// soft shadow under the jelly
const shTex=(()=>{const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d'),g=x.createRadialGradient(64,64,0,64,64,64);g.addColorStop(0,'rgba(0,0,0,.5)');g.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=g;x.fillRect(0,0,128,128);return new THREE.CanvasTexture(c);})();
const shadow=new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial({map:shTex,transparent:true,opacity:.35,depthWrite:false}));shadow.rotation.x=-Math.PI/2;scene.add(shadow);

const gTex=(()=>{const c=document.createElement('canvas');c.width=c.height=256;const x=c.getContext('2d'),g=x.createRadialGradient(128,128,10,128,128,128);g.addColorStop(0,'rgba(255,255,255,.55)');g.addColorStop(.6,'rgba(255,255,255,.18)');g.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=g;x.fillRect(0,0,256,256);return new THREE.CanvasTexture(c);})();
const ground=new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial({map:gTex,transparent:true,depthWrite:false}));ground.rotation.x=-Math.PI/2;ground.renderOrder=-1;scene.add(ground);

// ---------- sound ----------
let AC=null,muted=false;
function ac(){if(!AC){try{AC=new(window.AudioContext||window.webkitAudioContext)();}catch(e){return null;}}if(AC.state==='suspended')AC.resume();return AC;}
function boing(f,v=.12){if(muted||!ac())return;const t=AC.currentTime,o=AC.createOscillator(),g=AC.createGain();o.type='sine';o.frequency.setValueAtTime(f*1.5,t);o.frequency.exponentialRampToValueAtTime(f*.55,t+.32);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v,t+.01);g.gain.exponentialRampToValueAtTime(.0001,t+.4);const o2=AC.createOscillator(),g2=AC.createGain();o2.type='triangle';o2.frequency.setValueAtTime(f*3,t);o2.frequency.exponentialRampToValueAtTime(f*1.1,t+.2);g2.gain.setValueAtTime(v*.4,t);g2.gain.exponentialRampToValueAtTime(.0001,t+.22);o.connect(g);o2.connect(g2);g.connect(AC.destination);g2.connect(AC.destination);o.start(t);o2.start(t);o.stop(t+.45);o2.stop(t+.3);}

// ---------- the jelly engine: a mesh whose points are on springs ----------
function colorize(g,fn,alpha){const p=g.attributes.position,N=alpha?4:3,a=new Float32Array(p.count*N);for(let i=0;i<p.count;i++){const c=fn(p.getX(i),p.getY(i),p.getZ(i));a[i*N]=c.r;a[i*N+1]=c.g;a[i*N+2]=c.b;if(alpha)a[i*N+3]=c.a??1;}g.setAttribute('color',new THREE.BufferAttribute(a,N));return g;}
function prep(g){g=g.index?g.toNonIndexed():g;for(const n of['uv','normal'])if(g.attributes[n])g.deleteAttribute(n);const m=mergeVertices(g,1e-4);m.computeVertexNormals();return m;}
const jmat=(o={})=>new THREE.MeshPhysicalMaterial({vertexColors:true,transparent:!o.solid,depthWrite:true,opacity:o.solid?1:(o.opacity??.82),roughness:o.rough??.1,metalness:0,clearcoat:1,clearcoatRoughness:.06,sheen:o.sh??.15,sheenColor:C(o.sheen||0xffffff),emissive:C(o.emissive||0x000000),emissiveIntensity:o.ei??0,side:THREE.DoubleSide,envMapIntensity:o.env??1.3,iridescence:o.iri??0,specularIntensity:1});
class Jelly{
  constructor(geo,o){this.o=Object.assign({k:40,kn:60,c:2.4,wave:null,kv:null},o);this.geo=prep(geo);const p=this.geo.attributes.position,n=this.n=p.count;
    this.base=new Float32Array(p.array);this.d=new Float32Array(n*3);this.v=new Float32Array(n*3);this.kv=new Float32Array(n).fill(1);if(this.o.kv)for(let i=0;i<n;i++)this.kv[i]=this.o.kv(this.base[i*3],this.base[i*3+1],this.base[i*3+2]);
    this.loose=new Uint8Array(n);this.buildAdj();
    this.mesh=new THREE.Mesh(this.geo,this.o.mat);this.mesh.frustumCulled=false;this.mesh.userData.jelly=this;this.mesh.renderOrder=this.o.order||0;
    this.geo.computeBoundingSphere();this.geo.boundingSphere.radius*=1.6;this.f=[0,0,0];this.tmp=new Float32Array(n*3);}
  buildAdj(){const n=this.n,idx=this.geo.index.array,sets=Array.from({length:n},()=>new Set());for(let i=0;i<idx.length;i+=3){const a=idx[i],b=idx[i+1],c=idx[i+2];sets[a].add(b).add(c);sets[b].add(a).add(c);sets[c].add(a).add(b);}
    this.off=new Uint32Array(n+1);let tot=0;for(let i=0;i<n;i++){this.off[i]=tot;tot+=sets[i].size;}this.off[n]=tot;this.nb=new Uint32Array(tot);let q=0;for(let i=0;i<n;i++)for(const j of sets[i])this.nb[q++]=j;}
  // slice along a screen-space line: triangles on the line are split exactly, so the cut edge is straight and smooth
  cut(x0,y0,x1,y1,cam){const n=this.n,mw=this.mesh.matrixWorld,sx=new Float32Array(n),sy=new Float32Array(n),v=new THREE.Vector3(),W=innerWidth,H=innerHeight;
    for(let i=0;i<n;i++){v.set(this.base[i*3]+this.d[i*3],this.base[i*3+1]+this.d[i*3+1],this.base[i*3+2]+this.d[i*3+2]).applyMatrix4(mw).project(cam);sx[i]=(v.x*.5+.5)*W;sy[i]=(-v.y*.5+.5)*H;}
    const dx=x1-x0,dy=y1-y0,L2=dx*dx+dy*dy,len=Math.sqrt(L2),sd=new Float32Array(n);for(let i=0;i<n;i++)sd[i]=(dx*(sy[i]-y0)-dy*(sx[i]-x0))/len;
    const cr=(a,b)=>{const A=sd[a],B=sd[b];if(A*B>=0)return -1;const r=A/(A-B),px=sx[a]+r*(sx[b]-sx[a])-x0,py=sy[a]+r*(sy[b]-sy[a])-y0,t=(px*dx+py*dy)/L2;return t>=0&&t<=1?r:-1;};
    const idx=this.geo.index.array,pos=this.geo.attributes.position,colA=this.geo.attributes.color,cs=colA?colA.itemSize:0,cA=colA?colA.array:null;
    const keep=[],nv=[],cache=new Map();let split=0;
    const mk=(L,P,r,side)=>{const key=(L<P?L+','+P:P+','+L)+','+side,hit=cache.get(key);if(hit!==undefined)return hit;
      const rr=L<P?r:1-r,A=L<P?L:P,B=L<P?P:L,id=n+nv.length,o={A,B,rr,sd:side*1e-3,loose:this.loose[L]};nv.push(o);cache.set(key,id);return id;};
    for(let i=0;i<idx.length;i+=3){const a=idx[i],b=idx[i+1],c=idx[i+2],rab=cr(a,b),rbc=cr(b,c),rca=cr(c,a),ok=(rab>=0)+(rbc>=0)+(rca>=0);
      if(ok!==2){keep.push(a,b,c);continue;}
      let Lv,Pv,Qv,rP,rQ;if(rab>=0&&rca>=0){Lv=a;Pv=b;Qv=c;rP=rab;rQ=1-rca;}else if(rab>=0&&rbc>=0){Lv=b;Pv=c;Qv=a;rP=rbc;rQ=1-rab;}else{Lv=c;Pv=a;Qv=b;rP=rca;rQ=1-rbc;}
      const sL=Math.sign(sd[Lv])||1;
      const xl=mk(Lv,Pv,rP,sL),yl=mk(Lv,Qv,rQ,sL),xo=mk(Lv,Pv,rP,-sL),yo=mk(Lv,Qv,rQ,-sL);
      keep.push(Lv,xl,yl,xo,Pv,Qv,xo,Qv,yo);split++;}
    if(!split)return false;
    const n2=n+nv.length,base=new Float32Array(n2*3),d=new Float32Array(n2*3),vv=new Float32Array(n2*3),kv=new Float32Array(n2),loose=new Uint8Array(n2),sd2=new Float32Array(n2),col=cA?new Float32Array(n2*cs):null,pa=new Float32Array(n2*3);
    base.set(this.base);d.set(this.d);vv.set(this.v);kv.set(this.kv);loose.set(this.loose);sd2.set(sd);if(col)col.set(cA);
    nv.forEach((o,k)=>{const q=n+k,A=o.A*3,B=o.B*3,t=o.rr;for(let j=0;j<3;j++){base[q*3+j]=lerp(this.base[A+j],this.base[B+j],t);d[q*3+j]=lerp(this.d[A+j],this.d[B+j],t);vv[q*3+j]=lerp(this.v[A+j],this.v[B+j],t);}
      kv[q]=lerp(this.kv[o.A],this.kv[o.B],t);loose[q]=o.loose;sd2[q]=o.sd;if(col)for(let j=0;j<cs;j++)col[q*cs+j]=lerp(cA[o.A*cs+j],cA[o.B*cs+j],t);});
    for(let i=0;i<n2*3;i++)pa[i]=base[i]+d[i];
    const g=this.geo;g.deleteAttribute('normal');g.setAttribute('position',new THREE.BufferAttribute(pa,3));if(col)g.setAttribute('color',new THREE.BufferAttribute(col,cs));
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(keep),1));this.n=n2;this.base=base;this.d=d;this.v=vv;this.kv=kv;this.loose=loose;this.tmp=new Float32Array(n2*3);this.buildAdj();g.computeBoundingSphere();g.boundingSphere.radius*=1.6;
    const par=new Int32Array(n2);for(let i=0;i<n2;i++)par[i]=i;const fd=i=>{while(par[i]!==i){par[i]=par[par[i]];i=par[i];}return i;};
    for(let i=0;i<keep.length;i+=3){const a=fd(keep[i]),b=fd(keep[i+1]),c=fd(keep[i+2]);par[b]=a;par[c]=a;}
    const comp=new Map();for(let i=0;i<n2;i++){if(this.off[i+1]===this.off[i])continue;const r=fd(i);let c=comp.get(r);if(!c){c={s:0,n:0,ids:[],t:0};comp.set(r,c);}c.s+=sd2[i];c.n++;c.ids.push(i);if(i>=n)c.t=1;}
    // only pieces the knife actually touched can fall; other legs, claws and fins stay where they are
    for(const [k,c] of [...comp])if(!c.t)comp.delete(k);
    const nx=-dy/len,ny=dx/len,fall=Math.abs(ny)>.25?Math.sign(ny):Math.sign(nx)||1;let onFall=0,total=0;comp.forEach(c=>{total++;if(c.s/c.n*fall>0||c.n<14)onFall++;});
    comp.forEach(c=>{const side=Math.sign(c.s/c.n)||1,drop=(side*fall>0||c.n<14)&&onFall<total;let lo=1e9;for(const i of c.ids)lo=Math.min(lo,this.base[i*3+1]+this.d[i*3+1]);const air=this.floor!==undefined&&lo>this.floor+.05;for(const i of c.ids){if(drop||air)this.loose[i]=1;this.v[i*3]+=side*nx*.7;this.v[i*3+1]+=side*(-ny)*.7;}});
    this.cs=[];comp.forEach(c=>{if(this.loose[c.ids[0]])this.cs.push({ids:c.ids,vy:0});});
    return true;}
  nearest(x,y,z){let b=0,bd=1e9;for(let i=0;i<this.n;i++){const dx=this.base[i*3]-x,dy=this.base[i*3+1]-y,dz=this.base[i*3+2]-z,d=dx*dx+dy*dy+dz*dz;if(d<bd){bd=d;b=i;}}return b;}
  poke(wp,dw,amp,rad,dt){const inv=new THREE.Matrix4().copy(this.mesh.matrixWorld).invert(),lp=wp.clone().applyMatrix4(inv),ld=dw.clone().transformDirection(inv),R2=rad*rad,{base,d,v}=this,s=dt?amp*dt:amp;
    for(let i=0;i<this.n;i++){const x=base[i*3]+d[i*3]-lp.x,y=base[i*3+1]+d[i*3+1]-lp.y,z=base[i*3+2]+d[i*3+2]-lp.z,q=(x*x+y*y+z*z)/R2;if(q>4)continue;const w=Math.exp(-q*1.6)*s;v[i*3]+=ld.x*w;v[i*3+1]+=ld.y*w;v[i*3+2]+=ld.z*w;}}
  // glue this part to a parent: points near the parent follow it, so fins and arms cannot drift off
  glue(parent,r0,r1){const n=this.n,pn=parent.n,pb=parent.base,b=this.base,map=new Int32Array(n),w=new Float32Array(n);
    for(let i=0;i<n;i++){let bd=1e9,bj=0;const x=b[i*3],y=b[i*3+1],z=b[i*3+2];for(let j=0;j<pn;j++){const dx=pb[j*3]-x,dy=pb[j*3+1]-y,dz=pb[j*3+2]-z,d=dx*dx+dy*dy+dz*dz;if(d<bd){bd=d;bj=j;}}map[i]=bj;w[i]=clamp(1-(Math.sqrt(bd)-r0)/(r1-r0),0,1);}
    this.gl={parent,map,w};return this;}
  follow(){const g=this.gl;if(!g)return;const {parent,map,w}=g,d=this.d,v=this.v,pd=parent.d,pv=parent.v;for(let i=0;i<this.n;i++){const k=w[i];if(k<=0)continue;if(parent.loose[map[i]]!==this.loose[i])continue;const m=map[i]*3,q=i*3,kk=Math.min(1,k*1.2);d[q]+=(pd[m]-d[q])*kk;d[q+1]+=(pd[m+1]-d[q+1])*kk;d[q+2]+=(pd[m+2]-d[q+2])*kk;v[q]+=(pv[m]-v[q])*kk;v[q+1]+=(pv[m+1]-v[q+1])*kk;v[q+2]+=(pv[m+2]-v[q+2])*kk;}}
  // fins follow the body: any fin piece sitting on a fallen body piece falls with it
  reconcile(){const g=this.gl;if(!g)return;const {parent,map,w}=g,n=this.n;let ch=0;for(let i=0;i<n;i++)if(w[i]>0&&parent.loose[map[i]]&&!this.loose[i]){this.loose[i]=1;ch++;}
    if(!ch)return;const par=new Int32Array(n);for(let i=0;i<n;i++)par[i]=i;const fd=i=>{while(par[i]!==i){par[i]=par[par[i]];i=par[i];}return i;},idx=this.geo.index.array;
    for(let i=0;i<idx.length;i+=3){const a=fd(idx[i]),b=fd(idx[i+1]),c=fd(idx[i+2]);par[b]=a;par[c]=a;}
    const comp=new Map();for(let i=0;i<n;i++){if(!this.loose[i]||this.off[i+1]===this.off[i])continue;const r=fd(i);let c=comp.get(r);if(!c){c={ids:[],vy:0};comp.set(r,c);}c.ids.push(i);}
    this.cs=[...comp.values()];}
  // every loose piece (separate lump) as its own component, so each one can be picked up and played with
  rebuildCs(){const n=this.n,par=new Int32Array(n);for(let i=0;i<n;i++)par[i]=i;const fd=i=>{while(par[i]!==i){par[i]=par[par[i]];i=par[i];}return i;},idx=this.geo.index.array,L=this.loose;
    for(let i=0;i<idx.length;i+=3){const a=idx[i],b=idx[i+1],c=idx[i+2];if(L[a]&&L[b]&&L[c]){par[fd(b)]=fd(a);par[fd(c)]=fd(a);}}
    const comp=new Map();this.cid=new Int32Array(n).fill(-1);for(let i=0;i<n;i++){if(!L[i]||this.off[i+1]===this.off[i])continue;const r=fd(i);let c=comp.get(r);if(!c){c={ids:[],vy:0};comp.set(r,c);}c.ids.push(i);}
    this.cs=[...comp.values()];this.cs.forEach((c,k)=>c.ids.forEach(i=>this.cid[i]=k));}
  kick(a){for(let i=0;i<this.n*3;i++)this.v[i]+=(Math.random()-.5)*a;}
  pull(lc,wt,rad,dt){const inv=new THREE.Matrix4().copy(this.mesh.matrixWorld).invert(),lt=wt.clone().applyMatrix4(inv),R2=rad*rad,{base,d,v}=this;
    for(let i=0;i<this.n;i++){const ix=i*3,q=((base[ix]-lc.x)**2+(base[ix+1]-lc.y)**2+(base[ix+2]-lc.z)**2)/R2;if(q>4)continue;const w=Math.exp(-q*1.6)*60*dt;
      v[ix]+=(lt.x-base[ix]-d[ix])*w;v[ix+1]+=(lt.y-base[ix+1]-d[ix+1])*w;v[ix+2]+=(lt.z-base[ix+2]-d[ix+2])*w;}}
  step(dt,t,ks,cs,ext){const {k,kn,c,wave}=this.o,{base,d,v,off,nb,kv,f,loose}=this,K=k*ks,KN=kn*ks,CC=c*cs;
    for(let i=0;i<this.n;i++){const ix=i*3,deg=off[i+1]-off[i];let sx=0,sy=0,sz=0;for(let j=off[i];j<off[i+1];j++){const m=nb[j]*3;sx+=d[m];sy+=d[m+1];sz+=d[m+2];}
      sx=deg?sx/deg-d[ix]:0;sy=deg?sy/deg-d[ix+1]:0;sz=deg?sz/deg-d[ix+2]:0;
      const ls=loose[i]?0:1,cc=loose[i]?CC*.6:CC,kk=K*kv[i]*ls;let ax=-kk*d[ix]-cc*v[ix]+KN*sx-ext[0],ay=-kk*d[ix+1]-cc*v[ix+1]+KN*sy-ext[1],az=-kk*d[ix+2]-cc*v[ix+2]+KN*sz-ext[2];
      if(wave&&!loose[i]){f[0]=f[1]=f[2]=0;wave(base[ix],base[ix+1],base[ix+2],t,f);ax+=f[0];ay+=f[1];az+=f[2];}
      v[ix]+=ax*dt;v[ix+1]+=ay*dt;v[ix+2]+=az*dt;}
    for(let i=0;i<this.n*3;i++){let q=v[i];if(q>5)q=v[i]=5;else if(q<-5)q=v[i]=-5;d[i]+=q*dt;const lim=loose[(i/3)|0]?4:1.4;if(d[i]>lim)d[i]=lim;else if(d[i]<-lim)d[i]=-lim;}
    const fl=this.floor;if(fl!==undefined&&this.cs)this.cs.forEach(c=>{let lo=1e9;for(const i of c.ids){const y=base[i*3+1]+d[i*3+1];if(y<lo)lo=y;}if(!c.held)c.vy-=22*dt;let sh=c.vy*dt;if(lo+sh<fl){sh=fl-lo;c.vy=c.vy<-1.6?-c.vy*.2:0;for(const i of c.ids){v[i*3]*=.9;v[i*3+2]*=.9;}}for(const i of c.ids)d[i*3+1]+=sh;});}
  commit(){const p=this.geo.attributes.position.array,{base,d}=this;for(let i=0;i<p.length;i++)p[i]=base[i]+d[i];this.geo.attributes.position.needsUpdate=true;this.geo.computeVertexNormals();}
}

// ---------- the four jellies ----------
const mixc=(a,b,t)=>a.clone().lerp(b,clamp(t,0,1));
function anchor(part,x,y,z,mesh,off=[0,0,0]){return{part,vi:part.nearest(x,y,z),mesh,off};}
const PAL={
 melon:[{n:'Classic',sw:'#ff4d6d',light:'#b8f58a',dark:'#2fb560',fl:'#ff4d6d',fl2:'#ff9aa8',seed:'#3a1520',bg:['#ffe9ee','#ffb3c4'],ink:'#5a1a2e',acc:'#ff4d73'},
        {n:'Golden',sw:'#ffc928',light:'#f4f08a',dark:'#a6c43a',fl:'#ffc928',fl2:'#fff08a',seed:'#4a3410',bg:['#fff8d6','#ffd96b'],ink:'#5a430a',acc:'#f59e0b'},
        {n:'Moon',sw:'#b07bff',light:'#b9d4ff',dark:'#4a62e0',fl:'#b07bff',fl2:'#ecd9ff',seed:'#1d1740',bg:['#ece6ff','#b9a8ff'],ink:'#2a1d66',acc:'#7c4dff'}],
 shark:[{n:'Cobalt',sw:'#2f7bff',top:'#3f86ff',bot:'#f4fbff',fin:'#2c6cf0',bg:['#e4f3ff','#9fd0ff'],ink:'#0f2f66',acc:'#1f6fe0'},
        {n:'Lagoon',sw:'#16c7b8',top:'#27cfc0',bot:'#f2fffc',fin:'#12b0a3',bg:['#dcfaf5','#86e3d8'],ink:'#0b4a44',acc:'#0ea597'},
        {n:'Candy',sw:'#ff6fae',top:'#ff7fb7',bot:'#fff4fa',fin:'#f0589c',bg:['#ffe6f2','#ffb0d3'],ink:'#5a1a3e',acc:'#f0468f'}],
 jelly:[{n:'Orchid',sw:'#d96bff',a:'#ff9ee8',b:'#a98bff',t1:'#8fd7ff',t2:'#ffb0f0',bg:['#e9defa','#a58bd9'],ink:'#2c1a52',acc:'#a64bf0'},
        {n:'Aqua',sw:'#27d3ff',a:'#9ff0ff',b:'#5aa0ff',t1:'#6dffd9',t2:'#b7e8ff',bg:['#d9f6ff','#7fcff0'],ink:'#07405a',acc:'#0aa9d6'},
        {n:'Ember',sw:'#ff8a3d',a:'#ffc27a',b:'#ff6b8e',t1:'#ffd36b',t2:'#ff9ab0',bg:['#fff0dc','#ffc08a'],ink:'#5a2308',acc:'#f2661d'}],
 whale:[{n:'Blue',sw:'#3b78c4',top:'#3f78bd',bot:'#dcedff',fin:'#2f63a6',bg:['#e2f0ff','#93bfee'],ink:'#0f2c5a',acc:'#2a6fd0'},{n:'Humpback',sw:'#5a6b86',top:'#55657f',bot:'#f1f4fa',fin:'#44536b',bg:['#e8ecf5','#a9b6cf'],ink:'#1d2840',acc:'#4a5f86'},{n:'Rose',sw:'#ff8fb4',top:'#ff93b6',bot:'#fff2f7',fin:'#f0709c',bg:['#ffe9f1','#ffb6cf'],ink:'#5a1a35',acc:'#f0508a'}],
 crab:[{n:'Cherry',sw:'#ff5a4d',top:'#ff5a4d',alt:'#ffb199',bot:'#ffe9d6',bg:['#ffeede','#ffb99c'],ink:'#5a1a10',acc:'#e8392b'},{n:'Sunny',sw:'#ffb020',top:'#ffb020',alt:'#fff0a0',bot:'#fff8e0',bg:['#fff6d8','#ffd770'],ink:'#5a3a05',acc:'#f08a00'},{n:'Ocean',sw:'#3d9bff',top:'#3d9bff',alt:'#a8dcff',bot:'#eef8ff',bg:['#e3f2ff','#98c8f5'],ink:'#0f3566',acc:'#1f78e0'}],
 hammer:[{n:'Steel',sw:'#6f86a8',top:'#6f86a8',bot:'#f5f7fb',fin:'#566b8d',bg:['#e9edf5','#aab7cf'],ink:'#1e2b45',acc:'#4f6a99'},{n:'Coral',sw:'#ff8a7a',top:'#ff8a7a',bot:'#fff4f0',fin:'#ee6c5c',bg:['#ffeee9','#ffb9ad'],ink:'#5a1d14',acc:'#e8503f'},{n:'Mint',sw:'#4fd6a8',top:'#4fd6a8',bot:'#f2fff9',fin:'#33bb8e',bg:['#e1faf1','#8fe3c6'],ink:'#0b4a36',acc:'#1fa57a'}],
 squid:[{n:'Coral',sw:'#ff7aa8',top:'#ff7aa8',alt:'#ffd6e4',bg:['#ffe8f0','#ffb3cf'],ink:'#5a1535',acc:'#f0407e'},{n:'Violet',sw:'#a77bff',top:'#a77bff',alt:'#e6dcff',bg:['#eee8ff','#b9a6f5'],ink:'#2a1d66',acc:'#7c4dff'},{n:'Teal',sw:'#2fd0c0',top:'#2fd0c0',alt:'#c8fff8',bg:['#dffaf6','#86e3d8'],ink:'#0b4a44',acc:'#0ea597'}],
 fjord:[{n:'Fjord',sw:'#4aa3c8',grass:'#7fcf6e',sand:'#d9e6c2',water:'#7fd0e0',deep:'#3a86c8',rock:'#d5dae6',bg:['#eaf1f7','#a9c3da'],ink:'#14354f',acc:'#2e7fb8'},{n:'Mint',sw:'#4fd6a8',grass:'#8fe0a0',sand:'#f0efc8',water:'#9fe6e0',deep:'#4fb8c8',rock:'#e2ece8',bg:['#e1faf1','#8fe3c6'],ink:'#0b4a36',acc:'#1fa57a'},{n:'Dusk',sw:'#a58bd9',grass:'#9bc98a',sand:'#f0dcc4',water:'#b7a8f0',deep:'#6a62d0',rock:'#e6dcf5',bg:['#efe6ff','#b7a3e8'],ink:'#2a1d66',acc:'#7c4dff'}],
 beach:[{n:'Lagoon',sw:'#2fd0c8',grass:'#5fd06a',sand:'#ffe9b0',water:'#34e0d6',deep:'#1590d8',rock:'#c9cfdc',bg:['#e2fbff','#7fe8e8'],ink:'#06485a',acc:'#ff8a3d'},{n:'Sunset',sw:'#ff9a5c',grass:'#7fd070',sand:'#ffd9a0',water:'#ffb199',deep:'#c06ad8',rock:'#d9c8d8',bg:['#fff0dc','#ffb08a'],ink:'#5a2308',acc:'#ff5a4d'}],
 island:[{n:'Tropic',sw:'#3ddc84',grass:'#62e35e',sand:'#ffe5a0',water:'#43d6ff',deep:'#1d95e8',rock:'#c9cfdc',bg:['#e5fbff','#8fe3ee'],ink:'#07455a',acc:'#ff7a3d'},
         {n:'Fjord',sw:'#4aa3c8',grass:'#7fcf6e',sand:'#d9e6c2',water:'#7fd0e0',deep:'#3a86c8',rock:'#d5dae6',bg:['#eaf1f7','#a9c3da'],ink:'#14354f',acc:'#2e7fb8'},
         {n:'Candy',sw:'#ff8fc4',grass:'#ffb6d9',sand:'#fff0c4',water:'#9ee6ff',deep:'#6aa8ff',rock:'#e8d8f5',bg:['#fff0f8','#ffc3e3'],ink:'#5a1a4a',acc:'#ff5aa8'}]};

function buildMelon(P){
  const outer=new THREE.IcosahedronGeometry(1,5);outer.scale(1.5,1.2,1.2);const L=mixc(C(P.light),C(P.dark),.3),D=mixc(C(P.dark),C('#0c3a1c'),.5);
  // real watermelon skin: dark green with wavy lighter stripes and a little speckle
  colorize(outer,()=>D);
  const F=C(P.fl),F2=C(P.fl2),S=C(P.seed),v3=c=>`vec3(${c.r.toFixed(3)},${c.g.toFixed(3)},${c.b.toFixed(3)})`;
  const mat=jmat({solid:1,rough:.22,env:.9,sh:0});
  // looking inside a cut piece: pale rind, red flesh and black seeds, drawn on the inside of the skin
  mat.onBeforeCompile=sh=>{
    sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vP;').replace('#include <begin_vertex>','#include <begin_vertex>\nvP=position;');
    sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vP;\nfloat h31(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}')
    .replace('#include <color_fragment>',`#include <color_fragment>
    if(gl_FrontFacing){
      float ph=atan(vP.z,vP.y);float w=sin(ph*9.+sin(vP.x*2.6+ph*2.)*.8+sin(vP.x*7.)*.15+sin(ph*23.+vP.x*5.)*.18);
      float t=smoothstep(-.1,.3,w);float sp=h31(floor(vP*46.));
      diffuseColor.rgb=mix(${v3(D)},${v3(L)},t*.85)*(.93+.07*sp);
    }else{
      float r=length(vP/vec3(1.5,1.2,1.2));
      vec3 fl=mix(${v3(F)}*.82,${v3(F2)},smoothstep(.15,.86,r));
      fl=mix(fl,vec3(.96,.99,.9),smoothstep(.86,.93,r));fl=mix(fl,vec3(.55,.8,.4),smoothstep(.95,.99,r));
      vec3 q=vP*vec3(4.6,5.4,5.4);vec3 c=floor(q),f=fract(q)-.5;float sd=9.;
      for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)for(int k=-1;k<=1;k++){vec3 o=vec3(float(i),float(j),float(k));vec3 cc=c+o;float hh=h31(cc);if(hh<.45)continue;vec3 jt=vec3(h31(cc+3.1),h31(cc+7.7),h31(cc+1.3))-.5;vec3 d=f-o-jt*.55;d.x*=1.7;sd=min(sd,length(d));}
      float seed=(1.-smoothstep(.17,.23,sd))*smoothstep(.2,.3,r)*(1.-smoothstep(.62,.7,r));
      fl*=1.-.12*smoothstep(.0,.3,r)*(1.-smoothstep(.3,.5,r));
      diffuseColor.rgb=mix(fl,${v3(S)}*.55,seed);
    }`);};
  mat.customProgramCacheKey=()=>'melon'+P.fl+P.seed;
  const po=new Jelly(outer,{mat,k:26,kn:64,c:2.1,order:1});
  const stem=new THREE.Mesh(new THREE.CylinderGeometry(.06,.1,.3,10),new THREE.MeshStandardMaterial({color:0x5c8a1f,roughness:.6}));
  return{parts:[po],anchors:[anchor(po,0,1.2,0,stem,[0,.1,0])],extra:[stem],acts:[['Squash',()=>{cur.parts.forEach(p=>{for(let i=0;i<p.n;i++)p.v[i*3+1]-=p.base[i*3+1]>0?7:2;});R.vel.y=-3;boing(120,.14);}],['Roll',()=>{yawV=.35;cur.parts.forEach(p=>p.kick(5));boing(220,.08);}]],size:[3.3,2.7],el:.12,idle:(t,g)=>{g.position.y=Math.sin(t*1.4)*.05;},sound:140,mass:'Mass 2.8 kg'};
}
function buildShark(P){
  const U=140,V=40,pos=[],idx=[],T=C(P.top),B=C(P.bot),FN=C(P.fin),dark=C('#173a73'),col=[];
  const prof=t=>{const r=t<.4?Math.pow(1-Math.pow((.4-t)/.4,1.55),1/1.55):1-Math.pow((t-.4)/.6,1.15)*.9;return .6*r*(1-sm(.965,1,t));};
  for(let i=0;i<=U;i++){const t=i/U,x=1.75-3.5*t,r=prof(t),lift=sm(.55,1,t)*.12;for(let j=0;j<=V;j++){const th=j/V*Math.PI*2,cy=Math.cos(th),sz=Math.sin(th);pos.push(x,r*cy*1.02+lift,r*sz*.9);
    let c=mixc(T,B,sm(-.28,.1,-cy+(t<.3?.0:.0)-.12));
    if(t>.3&&t<.42&&Math.abs(sz)>.8&&Math.abs(cy)<.5){const g=((t-.3)*100)%3.3;if(g<.8)c=mixc(c,dark,.85);}
    if(t>.06&&t<.27&&Math.abs(cy+.42+(t-.06)*1.4)<.07&&Math.abs(sz)>.4)c=mixc(c,dark,.95);
    col.push(c.r,c.g,c.b);}}
  for(let i=0;i<U;i++)for(let j=0;j<V;j++){const a=i*(V+1)+j,b=a+V+1;idx.push(a,b,a+1,b,b+1,a+1);}
  const body=new THREE.BufferGeometry();body.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));body.setAttribute('color',new THREE.Float32BufferAttribute(col,3));body.setIndex(idx);
  const fins=[];
  const fin=(r,h,sx,sz,shear,tx,ty,tz,rx=0,rz=0,flip=1)=>{const g=new THREE.ConeGeometry(r,h,28,14,true);g.translate(0,h/2,0);g.scale(sx,flip,sz);const p=g.attributes.position;for(let i=0;i<p.count;i++){const y=p.getY(i);p.setX(i,p.getX(i)-Math.abs(y)*shear);}g.rotateX(rx);g.rotateZ(rz);g.translate(tx,ty,tz);colorize(g,(x,y)=>mixc(FN,C('#ffffff'),sm(.5,1.4,Math.abs(y-ty))*.35));fins.push(g);};
  fin(.46,.95,1,.11,.5,.3,.5,0);                     // dorsal
  fin(.34,.9,1,.09,.7,-1.55,.05,0,0,0,1);            // tail top
  fin(.26,.65,1,.09,.7,-1.55,.02,0,0,0,-1);          // tail bottom
  fin(.3,.85,1,.09,.35,.55,-.28,.34,.95,.45,-1);     // pec left
  fin(.3,.85,1,.09,.35,.55,-.28,-.34,-.95,.45,-1);   // pec right
  fin(.14,.3,1,.07,.4,-.6,-.4,0,0,0,-1);             // little belly fin
  const mb=jmat({solid:1,opacity:.9,env:1.1,sh:0}),pb=new Jelly(body,{mat:mb,k:34,kn:70,c:2.3,wave:(x,y,z,t,f)=>{const w=sm(.9,-1.7,x);const bb=1+boost*2.2;f[2]=7*bb*w*w*Math.sin(3.4*t-x*2.1);f[0]=1.5*bb*w*Math.sin(6.8*t-x*2);}});
  const pf=new Jelly(mergeGeometries(fins.map(g=>{const q=g.index?g.toNonIndexed():g;for(const n of['uv','normal'])if(q.attributes[n])q.deleteAttribute(n);return q;})),{mat:jmat({solid:1,opacity:.88,env:1,sh:0}),k:55,kn:70,c:2.6,wave:(x,y,z,t,f)=>{const w=sm(-.8,-1.8,x);f[2]=9*(1+boost*2.2)*w*Math.sin(3.4*t-x*2.1);}});
  const eyeM=new THREE.MeshStandardMaterial({color:0x07101f,roughness:.15,metalness:.2}),e1=new THREE.Mesh(new THREE.SphereGeometry(.085,16,12),eyeM),e2=e1.clone();
  return{glue:[[pf,pb,.18,.7]],parts:[pb,pf],anchors:[anchor(pb,1.15,.14,.34,e1),anchor(pb,1.15,.14,-.34,e2)],extra:[e1,e2],acts:[['Swish',()=>{boost=1.6;boing(260,.08);}],['Bite',()=>{const pt=new THREE.Vector3(1.7,0,0);cur.parts[0].mesh.localToWorld(pt);const d=new THREE.Vector3(-1,0,0).applyAxisAngle(new THREE.Vector3(0,1,0),yaw);cur.parts.forEach(p=>p.poke(pt,d,14,.7));boing(90,.16);}]],size:[4,2.3],el:.14,idle:(t,g)=>{g.position.y=Math.sin(t*1.2)*.07;g.rotation.y+=0;},sound:190};
}
function buildJelly(P){
  const dome=new THREE.SphereGeometry(1,80,44,0,Math.PI*2,0,Math.PI*.56);const dp=dome.attributes.position;
  for(let i=0;i<dp.count;i++){let x=dp.getX(i),y=dp.getY(i),z=dp.getZ(i);const ph=Math.atan2(z,x),rim=sm(-.02,-.5,y),sc=1+rim*(.09*Math.sin(ph*14)+.06);dp.setXYZ(i,x*1.28*sc,y*.95,z*1.28*sc);}
  const A=C(P.a),Bc=C(P.b);colorize(dome,(x,y,z)=>{const ph=Math.atan2(z,x),rim=sm(.35,-.5,y/ .95);let c=mixc(A,Bc,sm(.9,-.2,y));c=mixc(c,C('#ffffff'),.18*Math.pow(Math.max(0,Math.sin(ph*8)),6));return c;});
  const core=new THREE.IcosahedronGeometry(.45,3);core.scale(1,.7,1);core.translate(0,.25,0);colorize(core,()=>C('#fff0fb'));
  const pd=new Jelly(dome,{mat:jmat({opacity:.7,emissive:P.b,ei:.22,env:1.1,sh:0}),k:26,kn:70,c:2,order:3,wave:(x,y,z,t,f)=>{f[1]=-4*Math.sin(2.2*t)*sm(-.1,-.7,y/.95)+ (-2.5)*Math.sin(2.2*t)*.3;}});
  const pc=new Jelly(core,{mat:jmat({opacity:.95,emissive:P.a,ei:.6,rough:.3,sh:0}),k:30,kn:60,c:2,order:2});
  const tubes=[],arms=[];
  for(let i=0;i<4;i++){const a=i/4*6.283+.4,pts=[];for(let j=0;j<=14;j++){const s=j/14;pts.push(new THREE.Vector3(Math.cos(a)*.22*(1-s*.3)+Math.sin(s*5+i)*.12*s,-.1-s*1.5,Math.sin(a)*.22*(1-s*.3)+Math.cos(s*4+i)*.12*s));}
    const g=new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),50,.075,8,false);colorize(g,(x,y)=>mixc(C(P.a),C(P.b),sm(-.1,-1.5,y)));arms.push(g);}
  for(let i=0;i<18;i++){const a=i/18*6.283,pts=[],L=rnd(2.1,2.9),ph=rnd(0,6);for(let j=0;j<=18;j++){const s=j/18;pts.push(new THREE.Vector3(Math.cos(a)*1.2*(1-s*.2)+Math.sin(s*7+ph)*.1*s,-.15-s*L,Math.sin(a)*1.2*(1-s*.2)+Math.cos(s*6+ph)*.1*s));}
    const g=new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),70,.034,6,false);colorize(g,(x,y)=>mixc(C(P.t1),C(P.t2),sm(-.1,-L,y)));tubes.push(g);}
  const prep2=gs=>mergeGeometries(gs.map(g=>{const q=g.toNonIndexed();q.deleteAttribute('uv');q.deleteAttribute('normal');return q;}));
  const kvf=(x,y)=>1+70*Math.exp(-(-.1-y)*3.4);
  const wv=(amp,fr)=>(x,y,z,t,f)=>{const s=clamp((-.1-y)/2.4,0,1);f[0]=amp*s*Math.sin(fr*t-y*3+x*2);f[2]=amp*s*Math.cos(fr*t*.8-y*2.6+z*2);};
  const pt=new Jelly(prep2(tubes),{mat:jmat({opacity:.9,emissive:P.t1,ei:.18,env:.9,sh:0}),k:7,kn:75,c:1.6,kv:kvf,wave:wv(5,2.2),order:1}),pa=new Jelly(prep2(arms),{mat:jmat({opacity:.92,emissive:P.a,ei:.2,env:.9,sh:0}),k:9,kn:70,c:1.7,kv:kvf,wave:wv(4,2.4),order:1});
  return{glue:[[pa,pc,.5,1.1],[pt,pd,.3,1]],parts:[pc,pa,pt,pd],anchors:[],extra:[],acts:[['Pulse',()=>{R.vel.y=5;cur.parts.forEach(p=>{for(let i=0;i<p.n;i++)p.v[i*3+1]-=p.base[i*3+1]>-.2?3:0;});boing(380,.1);}],['Twirl',()=>{yawV=.6;cur.parts.forEach(p=>p.kick(6));boing(300,.08);}]],size:[3.2,4.6],el:.05,idle:(t,g)=>{const p=Math.sin(t*2.2);g.position.y=.95+Math.sin(t*1.1)*.18;g.scale.set(1+p*.025,1-p*.03,1+p*.025);},sound:330,yBase:.45};
}
function buildIsland(P,kind){
  const W=3.8,Hh=1.5,g=new THREE.BoxGeometry(W,Hh,W,76,12,76).toNonIndexed();const p=g.attributes.position,top=Hh/2,wl=top-.14;
  const hfI=(x,z)=>{const r=Math.hypot(x+.15,z-.2),isl=.62*Math.exp(-Math.pow(r/.95,2.3))+.12*Math.exp(-Math.pow(Math.hypot(x-.5,z-.5)/.4,2));
    const cl=.8*sm(-.7,-1.6,z)*(.7+.3*Math.sin(x*3.1+1))+.6*sm(.8,1.6,x)*sm(.4,-.9,z)*(.75+.25*Math.sin(z*4));
    return isl+Math.max(0,cl)+(cl>.05?Math.sin(x*9)*Math.sin(z*8)*.04*Math.min(1,cl):0);};
  const hfF=(x,z)=>{const az=Math.abs(z),w=.55-.28*sm(-1.9,1.4,x),cl=sm(w,w+.95,az)*(1+.2*Math.sin(x*3+z*2)+.12*Math.sin(x*7.3));return cl*1.05+sm(1.1,1.9,x)*.1*(1-sm(0,.7,az))+sm(1.3,1.9,az)*.25;};
  const hfB=(x,z)=>{const r=Math.hypot(x+.1,z-.1),main=.5*Math.exp(-Math.pow(r/1.25,2.5)),bar=.1*Math.exp(-(Math.pow(x-1.15,2)+Math.pow(z+.9,2))/.12),dune=.07*Math.exp(-Math.pow(Math.hypot(x+.5,z-.6)/.3,2));return main+bar+dune;};
  const hf=kind==='fjord'?hfF:kind==='beach'?hfB:hfI;
  for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i);if(y>top-1e-4)p.setY(i,wl+hf(x,z));}
  const RK=C(P.rock),Sd=C(P.sand),Gr=C(P.grass),Wt=C(P.water),Dp=C(P.deep),snow=C('#ffffff'),layer=C('#e8c88a');
  const SH=C('#8ff2e6');
  if(kind==='beach')colorize(g,(x,y,z)=>{const e=Math.max(Math.abs(x),Math.abs(z))>W/2-.02,h=y-wl;
    if(e&&h<.02){const t=sm(wl,-Hh/2,y);return y<-.3?mixc(Sd,layer,sm(-.3,-.6,y)):mixc(Wt,Dp,t*1.5);}
    if(h>.3)return mixc(Sd,Gr,sm(.3,.42,h));if(h>.14)return mixc(Sd,C('#fff6d8'),sm(.14,.3,h)*.5);if(h>.03)return mixc(Sd,C('#f2d59a'),sm(.1,.03,h)*.4);
    const rr=Math.hypot(x+.1,z-.1);return mixc(mixc(Wt,SH,sm(1.9,1.35,rr)*.9),Dp,sm(1.9,2.6,rr)*.75);});
  else colorize(g,(x,y,z)=>{const e=Math.max(Math.abs(x),Math.abs(z))>W/2-.02,h=y-wl;
    if(e&&h<.02){const t=sm(wl,-Hh/2,y);return y<-.32?mixc(Sd,layer,sm(-.32,-.6,y)):mixc(Wt,Dp,t*1.6);}
    if(h>.75)return mixc(RK,snow,sm(.75,.9,h));if(h>.5)return mixc(Gr,RK,sm(.5,.7,h));if(h>.2)return Gr;if(h>.04)return mixc(Sd,Gr,sm(.04,.2,h)*.5);
    const rr=Math.hypot(x+.15,z-.2);return mixc(Wt,Dp,sm(.9,2.4,rr)*.7);});
  const pb=new Jelly(g,{mat:jmat({opacity:.86,env:1,rough:.12,sh:0}),k:28,kn:85,c:2.2,wave:(x,y,z,t,f)=>{if(y>wl-.03&&y<wl+.03&&Math.hypot(x+.15,z-.2)>1.2)f[1]=3.2*Math.sin(2.4*t+x*3.2+z*2.1);}});
  const solid=c=>new THREE.MeshStandardMaterial({color:c,roughness:.6}),extras=[],anchors=[];
  const tree=(x,z,s)=>{const gr=new THREE.Group(),tr=new THREE.Mesh(new THREE.CylinderGeometry(.03*s,.045*s,.2*s,6),solid(0x7a4b2a));tr.position.y=.1*s;gr.add(tr);[0,.12,.24].forEach((o,i)=>{const c=new THREE.Mesh(new THREE.ConeGeometry((.2-i*.04)*s,.3*s,8),solid(0x2fa05a));c.position.y=(.3+o)*s;gr.add(c);});if(hf(x,z)<.1)return;const y=wl+hf(x,z);extras.push(gr);anchors.push(anchor(pb,x,y,z,gr,[0,.0,0]));};
  if(kind!=='beach'){[[-.35,.05,1.1],[-.1,.55,.9],[.1,-.1,1],[-.55,.5,.8]].forEach(([x,z,s])=>tree(x,z,s));
  [[.7,-1.2,1.4],[1.3,-.5,1.2],[1.6,-.9,1.3],[.2,-1.4,1.2],[-.7,-1.1,1.4]].forEach(([x,z,s])=>{if(hf(x,z)>.5)tree(x,z,s);});}
  if(kind==='fjord'){for(let i=0;i<44;i++){const x=-1.8+Math.random()*3.6,z=-1.8+Math.random()*3.6,h=hf(x,z);if(h>.3&&h<1.05)tree(x,z,.75+Math.random()*.5);}}
  const palm=(x,z,s,lean)=>{const h=hf(x,z);if(h<.06)return;const gr=new THREE.Group(),tm=solid(0x9a6a3c),segs=6;let px=0,py=0;for(let i=0;i<segs;i++){const t=i/segs,seg=new THREE.Mesh(new THREE.CylinderGeometry((.035-t*.012)*s,(.04-t*.012)*s,.16*s,7),tm);const a=lean*(i+.5)*.12;seg.position.set(px,py+.08*s,0);seg.rotation.z=-a;gr.add(seg);px+=Math.sin(a)*.16*s;py+=Math.cos(a)*.16*s;}
    const crown=new THREE.Group();crown.position.set(px,py,0);for(let k=0;k<8;k++){const fr=new THREE.Mesh(new THREE.ConeGeometry(.07*s,.58*s,4),solid(k%2?0x2fb25a:0x3dc96a));fr.scale.set(1,1,.28);fr.position.set(0,0,0);const pv=new THREE.Group();pv.rotation.y=k/8*6.283;fr.rotation.z=-1.25-(k%3)*.1;fr.position.set(.26*s,-.02*s,0);pv.add(fr);crown.add(pv);}
    [[.04,-.04,.04],[-.05,-.03,0],[.01,-.06,-.05]].forEach(([a,b,c])=>{const co=new THREE.Mesh(new THREE.SphereGeometry(.036*s,8,6),solid(0x6a4220));co.position.set(a*s,b*s,c*s);crown.add(co);});gr.add(crown);extras.push(gr);anchors.push(anchor(pb,x,wl+h,z,gr,[0,0,0]));};
  const umbrella=(x,z)=>{const h=hf(x,z);const gr=new THREE.Group(),pole=new THREE.Mesh(new THREE.CylinderGeometry(.012,.012,.42,6),solid(0xf4efe4));pole.position.y=.21;const top=new THREE.Mesh(new THREE.ConeGeometry(.26,.14,12),solid(0xff5a4d));top.position.y=.45;const ring=new THREE.Mesh(new THREE.TorusGeometry(.2,.012,6,16),solid(0xffffff));ring.rotation.x=Math.PI/2;ring.position.y=.4;gr.add(pole,top,ring);gr.rotation.z=.12;extras.push(gr);anchors.push(anchor(pb,x,wl+h,z,gr));
    const towel=new THREE.Mesh(new THREE.BoxGeometry(.34,.012,.2),solid(0x35b6e8));extras.push(towel);anchors.push(anchor(pb,x+.3,wl+hf(x+.3,z+.12),z+.12,towel,[0,.012,0]));};
  const star=(x,z)=>{const h=hf(x,z);if(h<.02)return;const m=new THREE.Mesh(new THREE.CylinderGeometry(.09,.02,.02,5),solid(0xff7a4d));m.rotation.y=Math.random()*3;extras.push(m);anchors.push(anchor(pb,x,wl+h,z,m,[0,.012,0]));};
  if(kind==='beach'){palm(-.5,.0,1.35,1);palm(-.25,-.35,1.1,-1.2);palm(.05,.45,1.2,.8);palm(1.15,-.9,.9,-1);umbrella(.35,.72);star(.8,.1);star(-.2,1.05);star(1.0,.55);}
  const hut=new THREE.Group(),hb=new THREE.Mesh(new THREE.BoxGeometry(.3,.2,.26),solid(0xf1e0c2)),hr=new THREE.Mesh(new THREE.ConeGeometry(.26,.2,4),solid(0xe5533c));hb.position.y=.1;hr.position.y=.3;hr.rotation.y=Math.PI/4;hut.add(hb,hr);if(kind==='island'){extras.push(hut);anchors.push(anchor(pb,.15,wl+hf(.15,.35),.35,hut));}
  const boat=new THREE.Group(),bh=new THREE.Mesh(new THREE.SphereGeometry(.14,12,8,0,6.283,Math.PI/2,Math.PI/2),solid(0xff7a3d)),bs=new THREE.Mesh(new THREE.ConeGeometry(.1,.26,3),solid(0xffffff));bh.scale.set(1.6,.8,.8);bh.rotation.x=Math.PI;bs.position.y=.2;boat.add(bh,bs);extras.push(boat);if(kind==='fjord')anchors.push(anchor(pb,-.9,wl,0,boat));else if(kind==='beach')anchors.push(anchor(pb,-1.35,wl,1.0,boat));else anchors.push(anchor(pb,-1.1,wl,1.0,boat));
  return{parts:[pb],anchors,extra:extras,acts:[['Wave',()=>{cur.parts.forEach(p=>{for(let i=0;i<p.n;i++)if(p.base[i*3+1]>.5)p.v[i*3+1]+=6*Math.sin(p.base[i*3]*4);});boing(150,.1);}],['Quake',()=>{cur.parts.forEach(p=>p.kick(12));R.vel.set(0,2.5,0);boing(70,.18);}]],size:kind==='fjord'?[4.9,4.4]:[4.9,3.9],el:kind==='fjord'?.5:.55,idle:(t,g)=>{g.position.y=Math.sin(t*1.3)*.04;},sound:110,bobBoat:boat,rest:{}};
}

// ---------- more creatures ----------
function swimBody(U,V,len,prof,colf,ry,rz,lift){const pos=[],col=[],idx=[];
  for(let i=0;i<=U;i++){const t=i/U,x=len/2-len*t,r=prof(t),lf=lift?lift(t):0;for(let j=0;j<=V;j++){const th=j/V*Math.PI*2,cy=Math.cos(th),sz=Math.sin(th);pos.push(x,r*cy*ry+lf,r*sz*rz);const c=colf(t,cy,sz,x);col.push(c.r,c.g,c.b);}}
  for(let i=0;i<U;i++)for(let j=0;j<V;j++){const a=i*(V+1)+j,b=a+V+1;idx.push(a,b,a+1,b,b+1,a+1);}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));g.setIndex(idx);return g;}
const ell=(sx,sy,sz,x,y,z,rx,ry,rz,c)=>{const g=new THREE.IcosahedronGeometry(1,3);g.scale(sx,sy,sz);g.rotateX(rx);g.rotateZ(rz);g.rotateY(ry);g.translate(x,y,z);return colorize(g,typeof c==='function'?c:()=>c);};
const fusion=gs=>mergeGeometries(gs.map(g=>{const q=g.index?g.toNonIndexed():g;for(const n of['uv','normal'])if(q.attributes[n])q.deleteAttribute(n);return q;}));
const eyeMat=()=>new THREE.MeshStandardMaterial({color:0x07101f,roughness:.15,metalness:.2});
const tubeG=(pts,r,fn,segs=40)=>{const g=new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),segs,r,7,false);return colorize(g,fn);};
const V3=(x,y,z)=>new THREE.Vector3(x,y,z);
function buildWhale(P){
  const T=C(P.top),B=C(P.bot),FN=C(P.fin);
  const prof=t=>.66*Math.pow(Math.min(1,t/.26),.55)*(1-.94*Math.pow(Math.max(0,(t-.26)/.74),1.3))*(1-sm(.975,1,t));
  const body=swimBody(130,36,3.9,prof,(t,cy,sz,x)=>{let c=mixc(T,B,sm(-.1,.35,-cy));if(cy<-.1&&t>.1&&t<.55){c=mixc(c,mixc(B,T,.4),sm(.3,.9,Math.sin(x*80))*.55);}
    const m=Math.sin(x*9+sz*6)*Math.sin(cy*7+x*5);return mixc(c,C('#cfe6ff'),sm(.55,.9,m)*.3*(1-sm(-.1,.4,-cy)));},1,.95,t=>sm(.5,1,t)*.12);
  const fins=fusion([ell(.3,.045,.62,-2.0,.08,.45,0,.45,0,FN),ell(.3,.045,.62,-2.0,.08,-.45,0,-.45,0,FN),ell(.62,.04,.16,.75,-.3,.62,0,.25,-.45,FN),ell(.62,.04,.16,.75,-.3,-.62,0,-.25,-.45,FN),ell(.17,.17,.04,-.85,.3,0,0,0,-.55,FN)]);
  const pb=new Jelly(body,{mat:jmat({solid:1,opacity:.9,env:1.1,sh:0}),k:34,kn:70,c:2.3,wave:(x,y,z,t,f)=>{const w=sm(.5,-1.9,x);f[1]=6*(1+boost*2.2)*w*w*Math.sin(2.2*t-x*1.5);f[2]=1.2*w*Math.sin(4.4*t-x*2);}});
  const pf=new Jelly(fins,{mat:jmat({solid:1,opacity:.9,env:1,sh:0}),k:50,kn:70,c:2.6,wave:(x,y,z,t,f)=>{const w=sm(-.9,-2.1,x);f[1]=9*(1+boost*2.2)*w*Math.sin(2.2*t-x*1.5);}});
  const e1=new THREE.Mesh(new THREE.SphereGeometry(.07,14,10),eyeMat()),e2=e1.clone();
  return{glue:[[pf,pb,.2,.8]],parts:[pb,pf],anchors:[anchor(pb,1.2,.02,.52,e1),anchor(pb,1.2,.02,-.52,e2)],extra:[e1,e2],long:'x',
   acts:[['Spout',()=>{for(let i=0;i<14;i++)puff(R.pos.x+.9,R.pos.y+.75,R.pos.z,'#dff4ff',.9,V3(rnd(-.3,.3),rnd(2.5,4),rnd(-.3,.3)),.7);boing(180,.1);}],['Dive',()=>{boost=1.6;R.vel.y=-3.5;boing(110,.12);}]],
   size:[4.9,2.4],el:.12,idle:(t,g)=>{g.position.y=Math.sin(t*1.1)*.07;},sound:90};
}
function buildHammer(P){
  const o=buildShark(P),T=C(P.top),B=C(P.bot);
  const ph=new Jelly(fusion([ell(.26,.075,.98,1.62,0,0,0,0,0,(x,y)=>mixc(T,B,sm(0,-.07,y)))]),{mat:jmat({solid:1,opacity:.9,env:1.1,sh:0}),k:34,kn:70,c:2.3});
  const e1=new THREE.Mesh(new THREE.SphereGeometry(.075,14,10),eyeMat()),e2=e1.clone();
  o.glue.push([ph,o.parts[0],.25,.9]);o.parts.push(ph);o.anchors=[anchor(ph,1.62,0,.93,e1,[.08,0,0]),anchor(ph,1.62,0,-.93,e2,[.08,0,0])];o.extra=[e1,e2];o.size=[4.3,2.4];o.long='x';return o;
}
function buildCrab(P){
  const T=C(P.top),A=C(P.alt),B=C(P.bot);
  const shell=new THREE.IcosahedronGeometry(1,4);shell.scale(1.2,.5,.9);
  colorize(shell,(x,y,z)=>{let c=mixc(T,A,sm(.3,1,Math.hypot(x/1.2,z/.9)));if(y<-.05)c=mixc(B,A,.3);return mixc(c,A,sm(.55,.85,Math.sin(x*9)*Math.sin(z*9+1))*.5*(y>0?1:0));});
  const ps=new Jelly(shell,{mat:jmat({solid:1,opacity:.93,env:1,sh:0}),k:30,kn:70,c:2.2});
  const gs=[],lc=(x,y,z)=>mixc(T,A,sm(.2,1.8,Math.hypot(x*.8,z)-.7)*.8);
  [.5,.05,-.45].forEach(xs=>[1,-1].forEach(s=>gs.push(tubeG([V3(xs*.9,-.02,s*.7),V3(xs*1.15,.32,s*1.35),V3(xs*1.3-.1,-.5,s*1.9)],.075,lc,24))));
  [1,-1].forEach(s=>{gs.push(tubeG([V3(.9,0,s*.65),V3(1.35,.06,s*1.3),V3(1.85,.08,s*1.15)],.095,lc,24));
    gs.push(ell(.34,.2,.19,2.1,.1,s*1.1,0,0,0,T),ell(.28,.07,.1,2.4,.19,s*1.0,0,0,.2,A),ell(.28,.07,.1,2.4,.01,s*1.0,0,0,-.2,A));});
  const kvf=(x,y,z)=>1+60*Math.exp(-Math.max(0,Math.hypot(x*.8,z)-.7)*2.2);
  const pl=new Jelly(fusion(gs),{mat:jmat({solid:1,opacity:.94,env:1,sh:0}),k:8,kn:75,c:1.8,kv:kvf});
  const e1=new THREE.Mesh(new THREE.SphereGeometry(.1,14,10),new THREE.MeshStandardMaterial({color:0xffffff,roughness:.2})),e2=e1.clone(),p1=new THREE.Mesh(new THREE.SphereGeometry(.05,10,8),eyeMat()),p2=p1.clone();e1.add(p1);p1.position.set(.07,.03,0);e2.add(p2);p2.position.set(.07,.03,0);
  return{glue:[[pl,ps,.3,1]],parts:[ps,pl],anchors:[anchor(ps,.95,.4,.3,e1,[0,.18,0]),anchor(ps,.95,.4,-.3,e2,[0,.18,0])],extra:[e1,e2],long:'x',
   acts:[['Snap',()=>{for(let i=0;i<pl.n;i++)if(pl.base[i*3]>1.9)pl.v[i*3+2]+=-Math.sign(pl.base[i*3+2])*9;boing(520,.1);}],['Scuttle',()=>{R.vel.x=(Math.random()<.5?-1:1)*3.4;pl.kick(10);boing(240,.08);}]],
   size:[5,2.7],el:.35,idle:(t,g)=>{g.position.y=Math.sin(t*3)*.02;},sound:210};
}
function buildSquid(P){
  const T=C(P.top),A=C(P.alt),U=100,V=32,pos=[],col=[],idx=[],Y0=1.7,Y1=-.45;
  const prof=t=>(t<.78?.38*Math.pow(Math.sin(t/.78*Math.PI*.5),.7):.38*(1-.25*sm(.78,.92,t)))*(1-sm(.96,1,t));
  for(let i=0;i<=U;i++){const t=i/U,y=Y0+(Y1-Y0)*t,r=prof(t);for(let j=0;j<=V;j++){const th=j/V*Math.PI*2,cx=Math.cos(th),sz=Math.sin(th);pos.push(r*cx,y,r*sz);
    let c=mixc(T,A,sm(-.2,.5,sz));const dots=Math.sin(cx*r*60)*Math.sin(y*26);c=mixc(c,mixc(T,C('#5a1030'),.5),sm(.6,.9,dots)*.6);col.push(c.r,c.g,c.b);}}
  for(let i=0;i<U;i++)for(let j=0;j<V;j++){const a=i*(V+1)+j,b=a+V+1;idx.push(a,b,a+1,b,b+1,a+1);}
  const body=new THREE.BufferGeometry();body.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));body.setAttribute('color',new THREE.Float32BufferAttribute(col,3));body.setIndex(idx);
  const mant=fusion([body,ell(.38,.32,.04,.42,1.25,0,0,0,.55,T),ell(.38,.32,.04,-.42,1.25,0,0,0,-.55,T)]);
  const pm=new Jelly(mant,{mat:jmat({solid:1,opacity:.9,env:1.1,sh:0}),k:30,kn:70,c:2.2});
  const arms=[];
  for(let i=0;i<8;i++){const a=i/8*6.283,L=1.25+(i%2)*.2,pts=[];for(let j=0;j<=14;j++){const s=j/14;pts.push(V3(Math.cos(a)*(.2+.04*s)+Math.sin(s*5+i)*.07*s,Y1-.02-s*L,Math.sin(a)*(.2+.04*s)+Math.cos(s*4+i)*.07*s));}
    arms.push(tubeG(pts,.045,(x,y)=>mixc(T,A,sm(Y1,Y1-L,y)),36));}
  [1,-1].forEach((s,i)=>{const pts=[];for(let j=0;j<=16;j++){const q=j/16;pts.push(V3(s*.1+Math.sin(q*4+i)*.08*q,Y1-q*2.3,.05+Math.cos(q*3)*.08*q));}
    arms.push(tubeG(pts,.03,(x,y)=>mixc(T,A,sm(Y1,Y1-2.3,y)),40),ell(.09,.2,.05,s*.1+Math.sin(4+i)*.08,Y1-2.3,.05+Math.cos(3)*.08,0,0,0,A));});
  const kvf=(x,y)=>1+60*Math.exp(-(Y1-y>0?Y1-y:0)*3);
  const wv=(x,y,z,t,f)=>{const s=clamp((Y1-y)/2.2,0,1);f[0]=4*s*Math.sin(2.2*t-y*3+x*2);f[2]=4*s*Math.cos(1.8*t-y*2.6+z*2);};
  const pa=new Jelly(fusion(arms),{mat:jmat({solid:1,opacity:.92,env:.9,sh:0}),k:8,kn:70,c:1.7,kv:kvf,wave:wv});
  const e1=new THREE.Mesh(new THREE.SphereGeometry(.1,14,10),eyeMat()),e2=e1.clone();
  return{glue:[[pa,pm,.18,.8]],parts:[pm,pa],anchors:[anchor(pm,.32,-.22,.12,e1,[.04,0,.04]),anchor(pm,-.32,-.22,.12,e2,[-.04,0,.04])],extra:[e1,e2],long:'y',
   acts:[['Jet',()=>{R.vel.y=6.5;for(let i=0;i<pa.n;i++)if(pa.base[i*3+1]<Y1)pa.v[i*3+1]-=5;boing(340,.1);}],['Ink',()=>{for(let i=0;i<7;i++)puff(R.pos.x+rnd(-.5,.5),R.pos.y-1.2+rnd(-.3,.3),R.pos.z+rnd(-.3,.3),'#2a1240',.85,V3(rnd(-.3,.3),rnd(-.2,.2),rnd(-.3,.3)),1.6);boing(130,.1);}]],
   size:[2.9,4.9],el:.05,hi:1,idle:(t,g)=>{g.position.y=.4+Math.sin(t*1.6)*.12;},sound:300};
}
const DEFS={melon:{name:'Watermelon',build:buildMelon},shark:{name:'Shark',build:buildShark},jelly:{name:'Jellyfish',build:buildJelly},island:{name:'Island',build:buildIsland},whale:{name:'Blue Whale',build:buildWhale},crab:{name:'Crab',build:buildCrab},hammer:{name:'Hammerhead',build:buildHammer},squid:{name:'Squid',build:buildSquid},fjord:{name:'Viking Fjord',build:P=>buildIsland(P,'fjord')},beach:{name:'Beach',build:P=>buildIsland(P,'beach')}};
const ICONS={
 melon:'<svg viewBox="0 0 48 48"><path d="M5 24a19 19 0 0 0 38 0z" fill="#ff4d6d"/><path d="M5 24h38a19 19 0 0 1-3 10H8a19 19 0 0 1-3-10z" fill="#ff8aa0" opacity=".35"/><path d="M5 24a19 19 0 0 0 4.6 12.4" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round" opacity="0"/><path d="M3.5 24a20.5 20.5 0 0 0 41 0" fill="none" stroke="#2fb560" stroke-width="4" stroke-linecap="round"/><circle cx="17" cy="31" r="1.7" fill="#3a1520"/><circle cx="24" cy="35" r="1.7" fill="#3a1520"/><circle cx="31" cy="31" r="1.7" fill="#3a1520"/></svg>',
 shark:'<svg viewBox="0 0 48 48"><path d="M3 31c8-12 20-14 30-9 4-2 8-8 10-10-1 6-1 10-4 13 2 2 4 3 6 4-5 0-8 0-11-1-7 6-19 7-31 3z" fill="#3f86ff"/><path d="M33 22c-3-8-6-12-10-15 1 7 2 11 3 14z" fill="#2c6cf0"/><path d="M5 32c8 4 20 4 29-3-8 1-20 1-29 3z" fill="#fff" opacity=".9"/><circle cx="12" cy="29" r="1.6" fill="#07101f"/></svg>',
 jelly:'<svg viewBox="0 0 48 48"><path d="M8 24c0-10 7-16 16-16s16 6 16 16c-3-2-5-2-8 0-3-2-5-2-8 0-3-2-5-2-8 0-3-2-5-2-8 0z" fill="#d96bff"/><path d="M13 14c3-4 7-5 10-5" stroke="#fff" stroke-width="2.4" fill="none" stroke-linecap="round" opacity=".7"/><path d="M14 26c-2 6 2 8 0 14M21 26c-2 6 2 9 0 15M28 26c2 6-2 9 0 15M35 26c2 6-2 8 0 14" stroke="#8fd7ff" stroke-width="2.6" fill="none" stroke-linecap="round"/></svg>',
 island:'<svg viewBox="0 0 48 48"><path d="M6 20l18-8 18 8v18l-18 8-18-8z" fill="#43d6ff"/><path d="M6 20l18 8 18-8" fill="none" stroke="#fff" stroke-width="2" opacity=".6"/><path d="M24 28v18" stroke="#fff" stroke-width="2" opacity=".6"/><ellipse cx="22" cy="21" rx="9" ry="4.5" fill="#ffe5a0"/><path d="M22 20v-8" stroke="#7a4b2a" stroke-width="2.2" stroke-linecap="round"/><path d="M22 12c-4-3-7-2-9 0M22 12c4-3 7-2 9 0M22 12c-2-4-1-6 0-7M22 12c2-4 5-4 7-3" stroke="#3ddc84" stroke-width="2.6" fill="none" stroke-linecap="round"/></svg>'};

Object.assign(ICONS,{
 beach:'<svg viewBox="0 0 48 48"><path d="M4 30l20-10 20 10v8L24 46 4 38z" fill="#35e0d6"/><path d="M4 30l20 10 20-10" fill="none" stroke="#fff" stroke-width="2" opacity=".6"/><ellipse cx="23" cy="31" rx="13" ry="6" fill="#ffe9b0"/><path d="M22 30c0-6 1-10 4-14" stroke="#9a6a3c" stroke-width="2.6" fill="none" stroke-linecap="round"/><path d="M26 16c-5-4-9-3-11 0M26 16c5-4 9-3 11 0M26 16c-3-5-1-8 1-9M26 16c3-5 6-5 8-3" stroke="#2fb25a" stroke-width="3" fill="none" stroke-linecap="round"/><circle cx="36" cy="10" r="4" fill="#ffd36b"/></svg>',
 whale:'<svg viewBox="0 0 48 48"><path d="M3 30c2-10 10-15 20-14 6 0 10 3 14 8 3-2 6-8 8-9 0 6-1 11-4 13-3 3-8 5-14 5-10 1-20 0-24-3z" fill="#3f78bd"/><path d="M6 33c8 4 20 4 30-1-8 0-20-1-30 1z" fill="#dcedff"/><circle cx="12" cy="27" r="1.6" fill="#07101f"/><path d="M26 15c-1-5 1-7 3-9M26 15c-2-4-4-5-6-5" stroke="#9fd8ff" stroke-width="2.2" fill="none" stroke-linecap="round"/></svg>',
 crab:'<svg viewBox="0 0 48 48"><ellipse cx="24" cy="29" rx="13" ry="8" fill="#ff5a4d"/><path d="M11 30l-7 6M13 34l-5 7M37 30l7 6M35 34l5 7" stroke="#ff5a4d" stroke-width="3" stroke-linecap="round"/><path d="M13 24c-6-2-8-8-4-12 2 4 5 5 7 5zM35 24c6-2 8-8 4-12-2 4-5 5-7 5z" fill="#ff8a78"/><circle cx="19" cy="21" r="2.6" fill="#fff"/><circle cx="29" cy="21" r="2.6" fill="#fff"/><circle cx="19.6" cy="21" r="1.2" fill="#07101f"/><circle cx="29.6" cy="21" r="1.2" fill="#07101f"/></svg>',
 hammer:'<svg viewBox="0 0 48 48"><path d="M4 30c8-10 20-12 30-8 4-2 8-8 10-10-1 6-1 10-4 13 2 2 4 3 6 4-5 0-8 0-11-1-7 5-19 6-31 2z" fill="#6f86a8"/><path d="M2 14c0 2 1 3 3 3l4 1 2 8c1 3 4 3 5 0l1-8 6-2c2 0 3-2 2-3z" fill="#6f86a8" transform="translate(-1 6) scale(.5 .5)"/><path d="M6 31c8 4 20 4 29-3-8 1-20 1-29 3z" fill="#fff" opacity=".9"/><circle cx="5" cy="24" r="1.4" fill="#07101f"/><circle cx="5" cy="36" r="1.4" fill="#07101f"/><path d="M3 22v16" stroke="#6f86a8" stroke-width="4" stroke-linecap="round"/></svg>',
 squid:'<svg viewBox="0 0 48 48"><path d="M24 3c6 6 9 14 8 22H16c-1-8 2-16 8-22z" fill="#ff7aa8"/><path d="M12 16l8 6M36 16l-8 6" stroke="#ff7aa8" stroke-width="4" stroke-linecap="round"/><path d="M17 27c-1 6-2 10-4 16M22 27c0 7-1 11-1 16M27 27c0 7 1 11 1 16M32 27c1 6 2 10 4 16" stroke="#ff93b8" stroke-width="3" fill="none" stroke-linecap="round"/><circle cx="19" cy="23" r="2.4" fill="#07101f"/><circle cx="29" cy="23" r="2.4" fill="#07101f"/></svg>',
 fjord:'<svg viewBox="0 0 48 48"><path d="M6 18l18-8 18 8v18l-18 8-18-8z" fill="#7fcf6e"/><path d="M6 18l18 8 18-8v18l-18 8-18-8z" fill="#4aa3c8"/><path d="M6 18l18 8v18l-18-8z" fill="#3a86c8" opacity=".6"/><path d="M16 26l8-14 8 14" fill="#fff" opacity=".85"/><path d="M14 30c6-3 14-3 20 0" stroke="#fff" stroke-width="2" fill="none" opacity=".7"/></svg>'});

// ---------- the stage ----------
let glide=null,cur=null,curKey='melon',palIdx={melon:0,shark:0,jelly:0,island:0,whale:0,crab:0,hammer:0,squid:0,fjord:0,beach:0},paused=false,ks=1,cs=1,yaw=0,yawV=0,sT=0;
const rig=new THREE.Group();scene.add(rig);
const R={pos:new THREE.Vector3(),vel:new THREE.Vector3(),scale:0,sv:0,tgt:new THREE.Vector3(),grab:false,acc:new THREE.Vector3()};
function clearRig(){while(rig.children.length)rig.remove(rig.children[0]);}
function vol(p){const a=p.geo.index.array,b=p.base;let v=0;for(let i=0;i<a.length;i+=3){const x=a[i]*3,y=a[i+1]*3,z=a[i+2]*3;v+=b[x]*(b[y+1]*b[z+2]-b[y+2]*b[z+1])-b[x+1]*(b[y]*b[z+2]-b[y+2]*b[z])+b[x+2]*(b[y]*b[z+1]-b[y+1]*b[z]);}return Math.abs(v)/6;}
function stats(){if(!cur)return;const ml=Math.round(cur.vol*125);$('#stats').textContent='Mass '+Math.round(ml*1.04)+' g   Volume '+ml+' ml   Cuts '+cuts+(fed?'   Fed '+fed:'');}
function applyFlags(){if(!cur)return;cur.parts.forEach(p=>{p.mesh.material.wireframe=showMesh;const m=p.mesh.material;if(!m.emissive)return;const e=m.userData.e0||(m.userData.e0={c:m.emissive.clone(),i:m.emissiveIntensity});if(night){m.emissive.set(PAL[curKey][palIdx[curKey]].acc);m.emissiveIntensity=Math.max(.5,e.i*2.2);}else{m.emissive.copy(e.c);m.emissiveIntensity=e.i;}});
  key.intensity=night?.35:1.6;rim.intensity=night?.4:1.1;renderer.toneMappingExposure=night?1.15:1;
  const P=PAL[curKey][palIdx[curKey]],rs=document.documentElement.style;if(night){rs.setProperty('--b1','#1a1f55');rs.setProperty('--b2','#070a24');rs.setProperty('--ink','#eaeaff');}else{rs.setProperty('--b1',P.bg[0]);rs.setProperty('--b2',P.bg[1]);rs.setProperty('--ink',P.ink);}
  document.body.classList.toggle('night',night);$('#cMesh').classList.toggle('on',showMesh);$('#cNight').classList.toggle('on',night);$('#cSlow').classList.toggle('on',slow);}
const fx=[],fray=new THREE.Raycaster(),DOWN=new THREE.Vector3(0,-1,0);
const pearlG=new THREE.SphereGeometry(.075,14,10),pearlM=new THREE.MeshStandardMaterial({color:0xfff2d0,roughness:.2,metalness:.1,emissive:0xffd9a0,emissiveIntensity:.3}),puffG=new THREE.SphereGeometry(.2,12,10);
function puff(x,y,z,col,op,v,life){const m=new THREE.Mesh(puffG,new THREE.MeshBasicMaterial({color:col,transparent:true,opacity:op,depthWrite:false}));m.position.set(x,y,z);m.scale.setScalar(.5);scene.add(m);fx.push({k:'puff',m,v,life,t:0,op,grav:col==='#dff4ff'?5:0});}
function feed(){ac();for(let i=0;i<7;i++){const m=new THREE.Mesh(pearlG,pearlM);m.position.set(R.pos.x+rnd(-.35,.35)*cur.size[0]*.5,R.pos.y+cur.size[1]*.55+rnd(0,.7),R.pos.z+rnd(-.2,.2));scene.add(m);fx.push({k:'pearl',m,v:new THREE.Vector3(0,0,0),life:5,t:0});}boing(520,.07);}
function twist(){const ly=cur.long==='x';cur.parts.forEach(p=>{for(let i=0;i<p.n;i++){const x=p.base[i*3],y=p.base[i*3+1],z=p.base[i*3+2];if(ly){const w=3.4*x;p.v[i*3+1]+=-z*w;p.v[i*3+2]+=y*w;}else{const w=3.4*y;p.v[i*3]+=-z*w;p.v[i*3+2]+=x*w;}}});boing(260,.1);}
function stepFx(dt){for(let k=fx.length-1;k>=0;k--){const f=fx[k];f.t+=dt;let dead=f.t>f.life;
  if(f.k==='pearl'){f.v.y-=7*dt;const dy=f.v.y*dt;fray.set(f.m.position,DOWN);fray.far=-dy+.08;rig.updateMatrixWorld(true);const h=fray.intersectObjects(meshes(),false)[0];
    if(h){cur.parts.forEach(p=>p.poke(h.point,DOWN,8,.5));fed++;stats();boing(cur.sound*1.6,.06);dead=true;}else f.m.position.y+=dy;if(f.m.position.y<-4)dead=true;}
  else{f.v.y-=f.grav*dt;f.m.position.addScaledVector(f.v,dt);const q=f.t/f.life;f.m.scale.setScalar(.5+q*1.6);f.m.material.opacity=f.op*(1-q);}
  if(dead){scene.remove(f.m);if(f.k==='puff')f.m.material.dispose();fx.splice(k,1);}}}
let plate=null;
function mkPlate(){const g=new THREE.Group(),m=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.25,metalness:0}),d=new THREE.Mesh(new THREE.CylinderGeometry(1,.78,.07,64),m),r=new THREE.Mesh(new THREE.TorusGeometry(.97,.035,12,64),m);r.rotation.x=Math.PI/2;r.position.y=.035;g.add(d,r);return g;}
function show(key,keepYaw){
  curKey=key;const P=PAL[key][palIdx[key]],o=DEFS[key].build(P);clearRig();
  const inner=new THREE.Group();rig.add(inner);o.parts.forEach(p=>inner.add(p.mesh));(o.extra||[]).forEach(e=>inner.add(e));o.inner=inner;cur=o;
  fx.forEach(f=>scene.remove(f.m));fx.length=0;fed=0;
  {let mn=1e9,mx=-1e9,ex=0;o.parts.forEach(p=>{for(let i=0;i<p.n;i++){mn=Math.min(mn,p.base[i*3+1]);mx=Math.max(mx,p.base[i*3+1]);ex=Math.max(ex,Math.hypot(p.base[i*3],p.base[i*3+2]));}});o.minY=mn;o.rest=-(mn+mx)/2;o.parts.forEach(p=>{p.floor=mn;});(o.glue||[]).forEach(([c,q,a,b])=>c.glue(q,a,b));ground.scale.set(o.size[0]*1.5,o.size[0]*1.5,1);plate=mkPlate();plate.scale.setScalar(clamp(ex*.8,1.1,2.4));plate.visible=plateOn;rig.add(plate);}
  o.acts=o.acts.concat([['Twist',twist],['Feed',feed]]);
  o.vol=vol(o.parts[o.parts.length>1&&key==='melon'?1:0]);cuts=0;FIT={w:o.size[0],h:o.size[1],el:o.el||.1};fit();
  const rs=document.documentElement.style;rs.setProperty('--b1',P.bg[0]);rs.setProperty('--b2',P.bg[1]);rs.setProperty('--ink',P.ink);rs.setProperty('--acc',P.acc);
  $('#title').innerHTML=DEFS[key].name+' <i>Jelly.</i>';
  document.querySelectorAll('.d').forEach(b=>b.classList.toggle('on',b.dataset.k===key));
  $('#sw').innerHTML=PAL[key].map((q,i)=>'<button class="dot'+(i===palIdx[key]?' on':'')+'" data-i="'+i+'" aria-label="'+q.n+'" style="background:'+q.sw+'"></button>').join('');
  document.querySelectorAll('.dot').forEach(b=>b.onclick=()=>{palIdx[key]=+b.dataset.i;show(key);});
  if(!keepYaw){o.face=o.long==='x'?-1.2:0;yaw=o.long==='x'?-1.0:(o.long==='y'?0:.5);yawV=0;}R.scale=.02;R.sv=0;R.pos.set(0,0,0);R.vel.set(0,0,0);
  shadow.scale.set(o.size[0]*.9,o.size[0]*.55,1);
  $('#acts').innerHTML=o.acts.map((a,i)=>'<button class="act" data-i="'+i+'">'+a[0]+'</button>').join('');document.querySelectorAll('.act').forEach(b=>b.onclick=()=>{ac();cur.acts[+b.dataset.i][1]();});
  applyFlags();stats();
}
const dock=$('#dock');Object.keys(DEFS).forEach(k=>{const b=document.createElement('button');b.className='d';b.dataset.k=k;b.setAttribute('aria-label',DEFS[k].name);b.innerHTML=ICONS[k];b.onclick=()=>{if(k!==curKey){show(k);boing(160,.08);}};dock.appendChild(b);});

// ---------- touch and mouse ----------
const ray=new THREE.Raycaster(),nd=new THREE.Vector2(),plane=new THREE.Plane(new THREE.Vector3(0,0,1),0),pp=new THREE.Vector3();
const meshes=()=>cur.parts.map(p=>p.mesh);
function aimAt(e){nd.set(e.clientX/innerWidth*2-1,-(e.clientY/innerHeight)*2+1);ray.setFromCamera(nd,camera);}
function hitTest(){rig.updateMatrixWorld(true);const h=ray.intersectObjects(meshes(),false);return h.length?h[0]:null;}
let D=null,tool='poke';const slice=$('#slice'),sline=$('#sline');
function pokeAll(pt,amp,rad,dt){const dir=ray.ray.direction;cur.parts.forEach(p=>p.poke(pt,dir,amp,rad,dt));}
canvas.addEventListener('pointerdown',e=>{if(paused)return;canvas.setPointerCapture(e.pointerId);ac();
  if(tool==='knife'){D={knife:true,x:e.clientX,y:e.clientY,x1:e.clientX,y1:e.clientY};sline.setAttribute('x1',e.clientX);sline.setAttribute('y1',e.clientY);sline.setAttribute('x2',e.clientX);sline.setAttribute('y2',e.clientY);slice.classList.add('on');return;}
  aimAt(e);const h=hitTest();
  if(h&&tool==='poke'&&h.face){const p=cur.parts.find(q=>q.mesh===h.object),k=p&&p.cid?p.cid[h.face.a]:-1;if(k>=0&&p.cs[k]){const c=p.cs[k];c.held=true;D={piece:true,p,c,dist:h.distance,id:e.pointerId,ly:null};boing(cur.sound*1.2,.08);return;}}
  if(h&&tool==='pull'){D={pull:true,dist:h.distance,lc:cur.parts.map(p=>p.mesh.worldToLocal(h.point.clone())),id:e.pointerId};boing(cur.sound,.06);return;}
  if(h){D={x:e.clientX,y:e.clientY,hit:h.point.clone(),moved:false,grab:false,id:e.pointerId};pokeAll(h.point,4.2,.55);boing(cur.sound*(.85+Math.random()*.3));}
  else D={x:e.clientX,y:e.clientY,orbit:true,lx:e.clientX,id:e.pointerId};});
canvas.addEventListener('pointermove',e=>{if(!D)return;if(D.knife){D.x1=e.clientX;D.y1=e.clientY;sline.setAttribute('x2',e.clientX);sline.setAttribute('y2',e.clientY);return;}aimAt(e);if(D.pull||D.piece)return;
  if(D.orbit){yawV=(e.clientX-D.lx)*.012;yaw+=yawV;D.lx=e.clientX;return;}
  if(!D.grab&&Math.hypot(e.clientX-D.x,e.clientY-D.y)>10){D.grab=true;ray.ray.intersectPlane(plane,pp);D.off=pp.clone().sub(R.pos);}
  if(D.grab){ray.ray.intersectPlane(plane,pp);R.tgt.copy(pp).sub(D.off);R.tgt.x=clamp(R.tgt.x,-2.6,2.6);R.tgt.y=clamp(R.tgt.y,0,1.8);R.grab=true;}
  else{const h=hitTest();if(h)D.hit.copy(h.point);}});
function swish(){if(muted||!ac())return;const t=AC.currentTime,n=AC.sampleRate*.25,b=AC.createBuffer(1,n,AC.sampleRate),a=b.getChannelData(0);for(let i=0;i<n;i++)a[i]=Math.random()*2-1;const s=AC.createBufferSource();s.buffer=b;const f=AC.createBiquadFilter();f.type='bandpass';f.Q.value=2;f.frequency.setValueAtTime(900,t);f.frequency.exponentialRampToValueAtTime(5200,t+.2);const g=AC.createGain();g.gain.setValueAtTime(.35,t);g.gain.exponentialRampToValueAtTime(.001,t+.25);s.connect(f);f.connect(g);g.connect(AC.destination);s.start(t);}
const up=()=>{if(D&&D.piece){D.c.held=false;}if(D&&D.knife){const L=Math.hypot(D.x1-D.x,D.y1-D.y);slice.classList.remove('on');if(L>30){rig.updateMatrixWorld(true);camera.updateMatrixWorld(true);let any=false;cur.parts.forEach(p=>{if(p.cut(D.x,D.y,D.x1,D.y1,camera))any=true;});cur.parts.forEach(p=>p.reconcile&&p.reconcile());cur.parts.forEach(p=>p.rebuildCs());swish();if(any){cuts++;stats();boing(cur.sound*.7,.1);flash(D);}}}D=null;R.grab=false;R.tgt.set(0,0,0);};
function flash(d){const l=$('#sflash');l.setAttribute('x1',d.x);l.setAttribute('y1',d.y);l.setAttribute('x2',d.x1);l.setAttribute('y2',d.y1);l.style.transition='none';l.style.opacity=1;requestAnimationFrame(()=>requestAnimationFrame(()=>{l.style.transition='opacity .5s';l.style.opacity=0;}));}canvas.addEventListener('pointerup',up);canvas.addEventListener('pointercancel',up);
$('#snd').onclick=()=>{muted=!muted;$('#sndw').style.opacity=muted?0:1;ac();};
$('#pause').onclick=()=>{paused=!paused;$('#p1').setAttribute('width',paused?'4':'3.4');$('#p2').setAttribute('x',paused?'9':'11.6');};
const doReset=()=>{show(curKey,true);boing(200,.08);};$('#reset').onclick=doReset;$('#reset2').onclick=doReset;
function setTool(t){tool=t;$('#tPoke').classList.toggle('on',t==='poke');$('#tKnife').classList.toggle('on',t==='knife');$('#tPull').classList.toggle('on',t==='pull');canvas.style.cursor=t==='knife'?'crosshair':t==='pull'?'grab':'';$('#sub').textContent=t==='knife'?'Drag across the jelly to slice it. Pieces fall away. Tap Reset to put it back.':t==='pull'?'Grab any part and drag to stretch it. Let go and it snaps back.':'Poke it. Press and drag to fling it around, or pick up any cut piece. Drag the empty space to spin it.';}
$('#tPoke').onclick=()=>setTool('poke');$('#tKnife').onclick=()=>setTool('knife');$('#tPull').onclick=()=>setTool('pull');
$('#shake').onclick=()=>{ac();cur.parts.forEach(p=>p.kick(14));R.vel.set(rnd(-4,4),rnd(2,5),0);boing(cur.sound*1.2,.1);};
$('#cSlow').onclick=()=>{slow=!slow;applyFlags();};$('#cMesh').onclick=()=>{showMesh=!showMesh;applyFlags();};$('#cNight').onclick=()=>{night=!night;applyFlags();};
$('#cPlate').onclick=e=>{plateOn=!plateOn;if(plate)plate.visible=plateOn;e.currentTarget.classList.toggle('on',plateOn);};
$('#cFace').onclick=()=>{glide=cur.face||0;yawV=0;};$('#cTurn').onclick=()=>{glide=Math.round((yaw+Math.PI/2)/(Math.PI/2))*(Math.PI/2);yawV=0;};
$('#cFront').onclick=e=>{front=!front;e.currentTarget.classList.toggle('on',front);yawV=0;fit();};
$('#light').oninput=e=>{const a=e.target.value*Math.PI/180;key.position.set(Math.sin(a)*5,5,Math.cos(a)*5);};
addEventListener('wheel',e=>{zoom=clamp(zoom*(1+e.deltaY*.0012),.45,1.6);fit();},{passive:true});
const tps=new Map();let pd0=0;canvas.addEventListener('pointerdown',e=>{tps.set(e.pointerId,[e.clientX,e.clientY]);if(tps.size===2){const [a,b]=[...tps.values()];pd0=Math.hypot(a[0]-b[0],a[1]-b[1]);D=null;}});canvas.addEventListener('pointermove',e=>{if(!tps.has(e.pointerId))return;tps.set(e.pointerId,[e.clientX,e.clientY]);if(tps.size===2&&pd0){const [a,b]=[...tps.values()],d=Math.hypot(a[0]-b[0],a[1]-b[1]);zoom=clamp(zoom*pd0/d,.45,1.6);pd0=d;fit();}});const tpu=e=>{tps.delete(e.pointerId);pd0=0;};canvas.addEventListener('pointerup',tpu);canvas.addEventListener('pointercancel',tpu);
$('#more').onclick=()=>$('#panel').classList.toggle('open');
$('#firm').oninput=e=>{ks=e.target.value/100;};$('#wob').oninput=e=>{cs=100/e.target.value;};

// ---------- loop ----------
let last=performance.now(),T=0,ext=[0,0,0];
function frame(now){
  const dt=Math.min(.033,(now-last)/1000)*(slow?.25:1);last=now;boost=Math.max(0,boost-dt*.5);
  if(!paused&&cur){T+=dt;
    // rig spring (fling and return)
    const grab=R.grab;if(grab){R.acc.copy(R.tgt).sub(R.pos).multiplyScalar(70).addScaledVector(R.vel,-10);}else{R.acc.set(-R.pos.x*.7-R.vel.x*1.8,-22,-R.pos.z*.7-R.vel.z*1.8);}
    R.vel.addScaledVector(R.acc,dt);R.pos.addScaledVector(R.vel,dt);
    if(!grab&&R.pos.y<=0){if(R.vel.y<-2){const hit=Math.min(1,-R.vel.y/9);cur.parts.forEach(p=>{if(p.floor===undefined)return;for(let i=0;i<p.n;i++)p.v[i*3+1]-=(p.base[i*3+1]-cur.minY)*hit*4;});boing(cur.sound*.7,.05+hit*.1);}R.pos.y=0;R.vel.y=R.vel.y<-1?-R.vel.y*.25:0;R.vel.x*=.92;R.vel.z*=.92;if(!R.vel.y)R.acc.y=0;}
    R.sv+=((1-R.scale)*120-R.sv*9)*dt;R.scale+=R.sv*dt;
    yaw+=yawV;yawV*=.94;if(D&&D.orbit)glide=null;if(glide!==null&&!D){const df=Math.atan2(Math.sin(glide-yaw),Math.cos(glide-yaw));yaw+=df*Math.min(1,dt*5);if(Math.abs(df)<.01)glide=null;}else if(front&&!D)yaw+=((cur.face||0)-yaw)*Math.min(1,dt*5);
    rig.position.copy(R.pos);rig.scale.setScalar(Math.max(.01,R.scale));rig.rotation.z=-R.vel.x*.035;rig.rotation.x=R.vel.y*.02;
    cur.inner.rotation.y=yaw;{const sy=cur.inner.scale.y;cur.idle(T,cur.inner);cur.inner.position.y=cur.rest;}if(plate)plate.position.y=cur.inner.position.y+cur.minY-.06;stepFx(dt);
    // holding the press: push gently while the finger stays down
    if(D&&D.pull){ray.setFromCamera(nd,camera);const tp=ray.ray.at(D.dist,new THREE.Vector3());rig.updateMatrixWorld(true);cur.parts.forEach((p,i)=>p.pull(D.lc[i],tp,.6,dt));}
    if(D&&D.piece){const {p,c}=D,ids=c.ids;ray.setFromCamera(nd,camera);rig.updateMatrixWorld(true);const lt=p.mesh.worldToLocal(ray.ray.at(D.dist,new THREE.Vector3()));let cx=0,cy=0,cz=0;for(const i of ids){cx+=p.base[i*3]+p.d[i*3];cy+=p.base[i*3+1]+p.d[i*3+1];cz+=p.base[i*3+2]+p.d[i*3+2];}const m=ids.length;cx/=m;cy/=m;cz/=m;
      const k=Math.min(1,dt*16),sx=(lt.x-cx)*k,sy=(lt.y-cy)*k,sz=(lt.z-cz)*k;for(const i of ids){p.d[i*3]+=sx;p.d[i*3+1]+=sy;p.d[i*3+2]+=sz;p.v[i*3]=clamp(sx/dt,-5,5);p.v[i*3+2]=clamp(sz/dt,-5,5);}c.vy=clamp(sy/dt,-6,6);}
    if(D&&!D.knife&&!D.pull&&!D.orbit&&!D.grab&&!D.piece){ray.setFromCamera(nd,camera);const h=hitTest();if(h){D.hit.copy(h.point);pokeAll(h.point,26,.6,dt);}}
    // jelly reacts to the whole body being accelerated
    const ca=Math.cos(yaw),sa=Math.sin(yaw);ext[0]=(R.acc.x*ca-R.acc.z*sa)*.55;ext[1]=R.acc.y*.55;ext[2]=(R.acc.x*sa+R.acc.z*ca)*.55;
    const sub=4,h=dt/sub;for(let s=0;s<sub;s++)cur.parts.forEach(p=>p.step(h,T,ks,cs,ext));
    cur.parts.forEach(p=>p.follow());
    cur.parts.forEach(p=>p.commit());
    cur.anchors.forEach(a=>{const i=a.vi*3,p=a.part;a.mesh.position.set(p.base[i]+p.d[i]+a.off[0],p.base[i+1]+p.d[i+1]+a.off[1],p.base[i+2]+p.d[i+2]+a.off[2]);});
    if(cur.bobBoat)cur.bobBoat.rotation.z=Math.sin(T*2.4)*.12;
    const fy=cur.minY+cur.rest-.03;shadow.position.set(R.pos.x,fy,R.pos.z);ground.position.set(0,fy-.005,0);const s=1-R.pos.y*.1;shadow.scale.set(cur.size[0]*.95*s,cur.size[0]*.55*s,1);shadow.material.opacity=clamp(.34-R.pos.y*.05,.08,.4);
  }
  renderer.render(scene,camera);requestAnimationFrame(frame);
}
show('melon');requestAnimationFrame(frame);
window.__jelly={show,poke:(x,y)=>{aimAt({clientX:x,clientY:y});const h=hitTest();if(h)pokeAll(h.point,6,.6);return !!h;}};
