{
/* ---------- helpers ---------- */
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const load=(k,d)=>{try{const v=localStorage.getItem(k);return v?JSON.parse(v):d}catch(e){return d}};
const save=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));return true}catch(e){return false}};
const clone=o=>JSON.parse(JSON.stringify(o));
const pad=n=>String(n).padStart(2,'0');
const today=(()=>{const d=new Date();return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())})();
const dayNum=s=>{const [y,m,d]=s.split('-').map(Number);return Date.UTC(y,m-1,d)/864e5};
const fromNum=n=>{const d=new Date(n*864e5);return d.getUTCFullYear()+'-'+pad(d.getUTCMonth()+1)+'-'+pad(d.getUTCDate())};
const addDays=(s,n)=>fromNum(dayNum(s)+n);
const fT=m=>{m=((m%1440)+1440)%1440;let h=Math.floor(m/60);const ap=h>=12?'PM':'AM';h=h%12||12;return h+':'+pad(m%60)+' '+ap};
const fTn=m=>fT(m)+(m>=1440?' (next day)':'');
const fD=s=>{const [y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d).toLocaleDateString('en-IN',{weekday:'short',day:'numeric',month:'short',year:'numeric'})};
const fDs=s=>{const [y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'})};
const fH=mins=>{const h=mins/60;return (h%1?h.toFixed(1):h)+(h===1?' hour':' hours')};
const r2=x=>Math.round(x*100)/100;
const inr=x=>'₹'+(+x||0).toLocaleString('en-IN',{minimumFractionDigits:x%1?2:0,maximumFractionDigits:2});
const ROOMS={aura:{name:'Aura Studio',s:'Aura',c:'aura'},void:{name:'Void Studio',s:'Void',c:'void'},outdoor:{name:'Outdoor shoot',s:'Outdoor',c:'out'}};
const rc=r=>ROOMS[r].c;
const CAL='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>';
const dbtn=(v,ph)=>`<span class="${v?'':'ph'}">${v?esc(fD(v)):ph}</span>${CAL}`;
const tick='<div class="tick"><svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div>';
const uid=p=>p+Date.now().toString(36)+Math.random().toString(36).slice(2,6);

/* ---------- settings and price list ---------- */
const DEF={v:7,studio:'Namaste Production Studio',phone:'+91 90167 04059',
  address:'1312, Solaris Business Hub, Sola Rd, opp. The National Higher Secondary School, Vardhmannagar Society, C.P. Nagar-1, Memnagar, Ahmedabad, Gujarat 380063',
  map:'https://maps.app.goo.gl/M2qXHkJL5geq2SRt6',
  studioSvc:[
    {id:'s1',name:'Podcast Production Service (1 Camera)',aura:2500,void:3000,fullOff:0},
    {id:'s2',name:'Podcast Production Service (2 Camera)',aura:3000,void:3500,fullOff:0},
    {id:'s3',name:'Podcast Production Service (3 Camera)',aura:4000,void:4500,fullOff:0},
    {id:'s4',name:'Podcast Production Service (Studio with Light)',aura:999,void:1499,fullOff:0}],
  outdoorSvc:[{id:'o1',name:'Outdoor Podcast Production Services',price:5000,unit:'hour',fullOff:0}],
  addons:[
    {id:'a0',name:'Table Setup',price:0},{id:'a1',name:'Green Screen',price:700},{id:'a2',name:'Extra Camera',price:1500},{id:'a3',name:'Collar Mic',price:300},
    {id:'a4',name:'Gobo Light',price:500},{id:'a5',name:'Extra Light',price:700},{id:'a6',name:'Extra Shure Podcast Mic',price:700},{id:'a7',name:'Teleprompter',price:500}],
  editing:[
    {id:'e1',name:'Podcast Timeline Editing',price:80,unit:'minute'},{id:'e2',name:'Podcast Reel Editing',price:1200,unit:'reel'},
    {id:'e3',name:'Podcast Research and Questions',price:4000,unit:'item'},{id:'e4',name:'Podcast Intro Editing',price:3000,unit:'item'},
    {id:'e5',name:'Thumbnail Editing (3 Thumbnail Options)',price:1000,unit:'item'}],
  promos:[{id:'p1',code:'WELCOME10',type:'pct',value:10,active:true}],
  fullPay:{type:'amt',value:0,except:[]},
  gbPerHour:60,upi0:'akashkathrotiya2002-2@okaxis',pn0:'Namaste Production Studio',upi1:'upsuremedia@aubank',pn1:'Upsure Media'};
let S=load('nps-set',null);
if(!S||!(S.v>=2))S=clone(DEF);
if(S.v===2){S.promos=clone(DEF.promos);S.v=3}
if(S.v===3){if(!S.addons.some(a=>a.name.toLowerCase()==='table setup'))S.addons.unshift({id:'a0',name:'Table Setup',price:0});S.v=4}
if(S.v===4){if(S.upi0==='sagarkathrotiya06@oksbi'){S.upi0=DEF.upi0;S.pn0=DEF.pn0}if(!S.upi1){S.upi1=DEF.upi1;S.pn1=DEF.pn1}S.v=5}
const OLD_PCT=S.fullDisc??5;
if(S.v===5){for(const s of [...S.studioSvc,...S.outdoorSvc])if(s.fullOff==null)s.fullOff=0;delete S.fullDisc;S.gbPerHour=60;S.v=6}
if(S.v===6){const all=[...S.studioSvc,...S.outdoorSvc],mx=Math.max(0,...all.map(x=>x.fullOff||0));S.fullPay={type:'amt',value:mx,except:mx?all.filter(x=>!(x.fullOff>0)).map(x=>x.id):[]};all.forEach(x=>delete x.fullOff);S.v=7}
save('nps-set',S);
const svcList=r=>r==='outdoor'?S.outdoorSvc.map(s=>({id:s.id,name:s.name,price:s.price,unit:s.unit,fullOff:s.fullOff||0})):S.studioSvc.map(s=>({id:s.id,name:s.name,price:s[r],unit:'hour',fullOff:s.fullOff||0}));
const unitWord=u=>u==='minute'?'minute':u==='reel'?'reel':'item';

/* ---------- money ---------- */
const lineSum=a=>a.reduce((s,i)=>s+i.price*i.qty,0);
function calc(b){
  const mins=b.start==null?0:b.end-b.start,svc=r2(b.unit==='fixed'?b.rate:b.rate*mins/60);
  const add=r2(lineSum(b.items.filter(i=>i.kind==='addon'))),ed=r2(lineSum(b.items.filter(i=>i.kind==='edit'))),tr=r2(b.travel||0),sub=r2(svc+add+ed+tr);
  const disc=r2(b.discType==='pct'?sub*Math.min(100,b.discVal||0)/100:Math.min(b.discVal||0,sub)),after=r2(sub-disc);
  const promo=b.promo?r2(b.promo.type==='pct'?after*Math.min(100,b.promo.value)/100:Math.min(b.promo.value,after)):0;
  const net=r2(after-promo),gst=b.gst?r2(net*.18):0,total=r2(net+gst),fd=b.fullDisc,off=fd?Math.min(total,fd.type==='pct'?r2(total*Math.min(100,fd.value)/100):fd.value):Math.min(b.fullOff||0,total);
  return{mins,svc,add,ed,tr,sub,disc,promo,net,gst,total,off,full:r2(total-off),half:r2(total/2)};
}
/* payments: every rupee received is an entry, in one of three accounts; only verified entries count as received */
const ACCT={upsure:'Upsure account',akash:'Akash account',cash:'Cash'};
const acctFor=b=>b.gst?'upsure':'akash';
const pays=b=>b.payments||(b.payments=[]);
const vPays=b=>pays(b).filter(p=>p.verified);
const uPays=b=>pays(b).filter(p=>!p.verified);
const collected=b=>r2(vPays(b).reduce((s,p)=>s+p.amount,0));
const byAcct=(b,a)=>r2(vPays(b).filter(p=>p.method===a).reduce((s,p)=>s+p.amount,0));
const due=(b,c)=>b.option==='full'?c.full:c.total;
const fpFor=id=>{const f=S.fullPay;return f&&f.value>0&&!(f.except||[]).includes(id)?{type:f.type,value:f.value}:null};
const confirmed=b=>b.status!=='cancelled'&&vPays(b).length>0;
const balance=(b,c)=>confirmed(b)?Math.max(0,r2(due(b,c)-collected(b))):0;
const money0=p=>p?inr(p):'Included';
const itemLabel=i=>i.name+(i.unit==='minute'?` (${i.qty} min)`:i.qty>1?` ×${i.qty}`:'');
const hrsOf=b=>(b.end-b.start)/60;
const gbFor=b=>Math.ceil((S.gbPerHour||60)*hrsOf(b));

/* ---------- bookings ---------- */
function seed(){
  const t1=addDays(today,1),t2=addDays(today,2),id=(d,n)=>'NPS-'+d.slice(2).replace(/-/g,'')+'-0'+n,now=Date.now();
  const L=[
    {id:id(t1,1),at:now,name:'Rohan Mehta',mobile:'9876543210',email:'',room:'aura',svcId:'s2',svcName:'Podcast Production Service (2 Camera)',rate:3000,unit:'hour',date:t1,start:660,end:780,
     items:[{kind:'addon',id:'a7',name:'Teleprompter',price:500,qty:1,unit:'item'},{kind:'edit',id:'e2',name:'Podcast Reel Editing',price:1200,qty:3,unit:'reel'}],travel:0,discType:'pct',discVal:0,gst:false,fullOff:300,
     status:'active',option:'full',payments:[{id:'p1',method:'akash',by:'client',verified:true,at:now}],sample:true},
    {id:id(t1,2),at:now,name:'Nidhi Shah',mobile:'9898012345',email:'nidhi@example.com',room:'void',svcId:'s1',svcName:'Podcast Production Service (1 Camera)',rate:3000,unit:'hour',date:t1,start:1020,end:1140,
     items:[{kind:'addon',id:'a1',name:'Green Screen',price:700,qty:1,unit:'item'}],travel:0,discType:'amt',discVal:500,gst:false,fullOff:0,status:'active',option:null,payments:[],sample:true},
    {id:id(t2,1),at:now,name:'Kunal Desai',mobile:'9825011223',email:'',room:'outdoor',svcId:'o1',svcName:'Outdoor Podcast Production Services',rate:5000,unit:'hour',date:t2,start:600,end:780,
     items:[{kind:'addon',id:'a3',name:'Collar Mic',price:300,qty:2,unit:'item'},{kind:'edit',id:'e1',name:'Podcast Timeline Editing',price:80,qty:45,unit:'minute'}],travel:1500,discType:'pct',discVal:10,gst:false,fullOff:0,
     status:'active',option:'half',payments:[{id:'p1',method:'akash',by:'client',verified:true,at:now}],sample:true}];
  for(const b of L)for(const p of b.payments){const c=calc(b);p.amount=b.option==='full'?c.full:c.half}
  return L;
}
let B=load('nps-bk',null);if(!Array.isArray(B)){B=seed();save('nps-bk',B)}
/* move bookings saved by earlier previews onto the payments list */
for(const b of B){
  if('settled' in b){if(b.settled&&b.status==='paid'&&b.paid2==null)b.paid2=r2(calc(b).total-b.paid.amount);delete b.settled}
  if(b.fullOff==null)b.fullOff=r2(calc({...b,fullOff:0}).total*OLD_PCT/100);
  if(!b.payments){b.payments=[];
    if(b.paid){b.option=b.paid.mode;b.payments.push({id:uid('p'),amount:b.paid.amount,method:acctFor(b),by:'client',verified:true,at:b.paid.at||b.at,shot:b.shot||null});
      if(b.paid2>0)b.payments.push({id:uid('p'),amount:b.paid2,method:b.shot2?acctFor(b):'cash',by:b.shot2?'client':'admin',verified:true,at:b.paid2At||Date.now(),shot:b.shot2||null})}
    if(b.status!=='cancelled')b.status='active';delete b.paid;delete b.paid2;delete b.paid2At;delete b.shot;delete b.shot2}
  if(b.option===undefined)b.option=null;
  if(b.dataShared&&!b.data)b.data={date:b.dataShared,link:'',physical:false};
}
save('nps-bk',B);
const store=()=>save('nps-bk',B);
const occ=(R,d,a,z,ex)=>{if(!d)return false;const A=dayNum(d)*1440+a,Z=dayNum(d)*1440+z;return B.some(b=>b.room===R&&b.id!==ex&&b.status!=='cancelled'&&A<dayNum(b.date)*1440+b.end&&Z>dayNum(b.date)*1440+b.start)};
const free=(R,d,a,z,ex)=>R==='outdoor'||!occ(R,d,a,z,ex);
const newId=d=>{const k='NPS-'+d.slice(2).replace(/-/g,'');let n=1;while(B.some(b=>b.id===k+'-'+pad(n)))n++;return k+'-'+pad(n)};
const link=b=>'https://your-booking-site/b/'+b.id;
const sorted=L=>[...L].sort((a,b)=>a.date.localeCompare(b.date)||a.start-b.start);
const onDay=(b,d)=>b.date===d||(b.end>1440&&addDays(b.date,1)===d);

/* ---------- date picker ---------- */
const dp={el:null,anchor:null,cb:null,min:null,val:'',month:''};
function openDP(anchor,val,min,cb){
  closeDP();Object.assign(dp,{anchor,cb,min:min||null,val:val||'',month:(val||today).slice(0,7)});
  dp.el=document.createElement('div');dp.el.className='dpop';dp.el.setAttribute('role','dialog');dp.el.setAttribute('aria-label','Choose a date');
  document.body.appendChild(dp.el);anchor.setAttribute('aria-expanded','true');paintDP();
  const r=anchor.getBoundingClientRect(),w=300,x=Math.max(8,Math.min(r.left+scrollX,document.documentElement.clientWidth+scrollX-w-8));
  dp.el.style.left=x+'px';dp.el.style.top=(r.bottom+scrollY+6)+'px';
  (dp.el.querySelector('.dpg .sel')||dp.el.querySelector('.dpg .td:not(:disabled)')||dp.el.querySelector('.dpg button:not(:disabled)'))?.focus();
}
function paintDP(){
  const [y,m]=dp.month.split('-').map(Number),first=new Date(y,m-1,1),days=new Date(y,m,0).getDate(),lead=(first.getDay()+6)%7;
  let g=['Mo','Tu','We','Th','Fr','Sa','Su'].map(d=>`<span>${d}</span>`).join('')+'<span></span>'.repeat(lead);
  for(let d=1;d<=days;d++){const ds=y+'-'+pad(m)+'-'+pad(d),off=dp.min&&ds<dp.min;g+=`<button type="button" data-d="${ds}" class="${ds===dp.val?'sel':''}${ds===today?' td':''}"${off?' disabled':''} aria-label="${fD(ds)}">${d}</button>`}
  const tm=addDays(today,1);
  dp.el.innerHTML=`<div class="dph"><button type="button" data-m="-1" aria-label="Previous month">‹</button><b>${first.toLocaleDateString('en-IN',{month:'long',year:'numeric'})}</b><button type="button" data-m="1" aria-label="Next month">›</button></div><div class="dpg">${g}</div><div class="dpf"><button type="button" class="mini" data-d="${today}"${dp.min&&today<dp.min?' disabled':''}>Today</button><button type="button" class="mini" data-d="${tm}">Tomorrow</button><button type="button" class="mini" data-x>Close</button></div>`;
}
function closeDP(){if(!dp.el)return;dp.el.remove();dp.el=null;dp.anchor?.setAttribute('aria-expanded','false')}
document.addEventListener('click',e=>{
  if(!dp.el)return;
  if(dp.el.contains(e.target)){
    const mb=e.target.closest('[data-m]');if(mb){const [y,m]=dp.month.split('-').map(Number),d=new Date(y,m-1+(+mb.dataset.m),1);dp.month=d.getFullYear()+'-'+pad(d.getMonth()+1);paintDP();return}
    const db=e.target.closest('[data-d]');if(db&&!db.disabled){const a=dp.anchor,cb=dp.cb;closeDP();cb(db.dataset.d);if(a.isConnected)a.focus();return}
    if(e.target.closest('[data-x]')){const a=dp.anchor;closeDP();a.focus()}
    return}
  if(!dp.anchor.contains(e.target))closeDP();
},true);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&dp.el){const a=dp.anchor;closeDP();a.focus()}});
const toggleDP=(btn,val,min,cb)=>{if(dp.el&&dp.anchor===btn){closeDP();return}openDP(btn,val,min,cb)};

/* ---------- shared renderers ---------- */
function lines(b,c){
  let h=`<dt>${esc(b.svcName||'Service')}<small>${b.unit==='fixed'?'Fixed price':`${inr(b.rate)} per hour × ${fH(c.mins)}`}</small></dt><dd>${inr(c.svc)}</dd>`;
  for(const i of b.items)h+=`<dt>${esc(i.name)}<small>${!i.price?`${i.qty>1?i.qty+' × ':''}No charge`:i.unit==='minute'?`${i.qty} min × ${inr(i.price)}`:`${i.qty} × ${inr(i.price)}`}</small></dt><dd>${money0(r2(i.price*i.qty))}</dd>`;
  if(c.tr)h+=`<dt>Travel cost</dt><dd>${inr(c.tr)}</dd>`;
  h+=`<dt class="s">Total price</dt><dd class="s">${inr(c.sub)}</dd>`;
  if(c.disc)h+=`<dt>Discount${b.discType==='pct'?` (${b.discVal}%)`:''}</dt><dd>−${inr(c.disc)}</dd>`;
  if(c.promo)h+=`<dt>Promo code ${esc(b.promo.code)}${b.promo.type==='pct'?` (${b.promo.value}%)`:''}</dt><dd>−${inr(c.promo)}</dd>`;
  if(b.gst)h+=`<dt>GST 18%</dt><dd>${inr(c.gst)}</dd>`;
  return `<dl class="dl lines">${h}<dt class="t">Final total</dt><dd class="t">${inr(c.total)}</dd></dl>`;
}
function dayStrip(R,d,s,e,click,ex){
  const row=(h0,lab)=>{let c='';for(let i=0;i<24;i++){const t=h0+i*30,bk=click?!free(R,d,t,t+30,ex):occ(R,d,t,t+30,ex),on=s!=null&&t>=s&&t<e;
      c+=click?`<button type="button" data-t="${t}" class="${bk?'bk':on?'sel':''}" aria-label="${fT(t)}${bk?', booked':on?', selected':''}"${bk?' aria-disabled="true"':''}></button>`:`<i class="${bk?'bk':''}" title="${fT(t)}"></i>`}
    const tk=[12,2,4,6,8,10].map((n,i)=>`<span style="grid-column:${i*4+1}">${n}</span>`).join('');
    return `<div class="dv-row"><span class="dv-l">${lab}</span><div class="cells">${c}</div></div><div class="dv-row"><span></span><div class="ticks">${tk}</div></div>`};
  return `<div class="strip ${rc(R)}">${row(0,'AM')}${row(720,'PM')}</div>`;
}
function waMsg(b){
  const c=calc(b),L=[`Namaste ${b.name} 🙏`,'',`Thank you for choosing ${S.studio}. Here are your booking details:`,'',`🆔 Booking ID: ${b.id}`,`🎙️ Service: ${b.svcName}`,
    b.room==='outdoor'?'📍 Location: Outdoor shoot':`📍 Studio: ${ROOMS[b.room].name}`,`📅 Date: ${fD(b.date)}`,`⏰ Time: ${fT(b.start)} – ${fTn(b.end)} (${fH(b.end-b.start)})`];
  const ad=b.items.filter(i=>i.kind==='addon'),ed=b.items.filter(i=>i.kind==='edit');
  if(ad.length)L.push(`➕ Add-ons: ${ad.map(itemLabel).join(', ')}`);
  if(ed.length)L.push(`✂️ Editing: ${ed.map(itemLabel).join(', ')}`);
  if(c.tr)L.push(`🚗 Travel: ${inr(c.tr)}`);
  L.push('',`💰 Total: ${inr(c.total)}${b.gst?' (incl. 18% GST)':''}${c.disc?`, you save ${inr(c.disc)}`:''}`,c.off?`• Pay in full and save ${inr(c.off)}: ${inr(c.full)}`:`• Pay in full: ${inr(c.full)}`,`• Or pay half now: ${inr(c.half)}`);
  L.push('','View your booking and pay here:',link(b));
  if(b.room!=='outdoor')L.push('',`📍 ${S.address}`,`Map: ${S.map}`);
  L.push('',"For us, this isn't just a booking. It's the start of a creative partnership, and we can't wait to create something great together.",'',`Team ${S.studio}`,`📞 ${S.phone}`);
  return L.join('\n');
}
const waLink=b=>`https://wa.me/91${b.mobile}?text=${encodeURIComponent(waMsg(b))}`;
function waBalMsg(b){
  const c=calc(b),bal=balance(b,c);
  return [`Namaste ${b.name} 🙏`,'',`Thank you for your payment of ${inr(collected(b))} for booking ${b.id}.`,'',`🎙️ ${b.svcName}`,b.room==='outdoor'?'📍 Outdoor shoot':`📍 ${ROOMS[b.room].name}`,`📅 ${fD(b.date)}, ${fT(b.start)} – ${fTn(b.end)}`,'',
    `💰 Remaining amount: ${inr(bal)}`,'You can pay the remaining amount here:',link(b),'',"Once it's paid, upload the screenshot on the same page and we'll confirm it.",'',`Team ${S.studio}`,`📞 ${S.phone}`].join('\n');
}
const waBalLink=b=>`https://wa.me/91${b.mobile}?text=${encodeURIComponent(waBalMsg(b))}`;
/* confirmation after a payment is verified; pid = the payment being verified now (counted as received) */
function waConfirmMsg(b,pid){
  const c=calc(b),ps=pays(b),now=ps.find(p=>p.id===pid),ok=ps.filter(p=>p.verified||p.id===pid);
  const got=r2(ok.reduce((s,p)=>s+p.amount,0)),first=ok.length===1||!ps.some(p=>p.verified&&p.id!==pid),pend=Math.max(0,r2(due(b,c)-got));
  const L=[`Namaste ${b.name} 🙏`,''];
  if(first)L.push(pend?'✅ *Your booking is confirmed!*':'✅ *Your booking is confirmed and fully paid!*');
  else L.push(`✅ *We've received your payment of ${inr(now?now.amount:got)}.*`+(pend?'':' Your booking is now fully paid.'));
  L.push('',`🆔 Booking ID: ${b.id}`,`🎙️ Service: ${b.svcName}`,b.room==='outdoor'?'📍 Location: Outdoor shoot':`📍 Studio: ${ROOMS[b.room].name}`,`📅 Date: ${fD(b.date)}`,`⏰ Time: ${fT(b.start)} – ${fTn(b.end)} (${fH(b.end-b.start)})`,'');
  const kind=!pend?(b.option==='full'?'full payment':'fully paid'):(b.option==='half'&&ok.length===1&&Math.abs(got-c.half)<1?'half payment':'part payment');
  L.push(`💰 Payment received: ${inr(got)} (${kind})`);
  L.push(pend?`⏳ Pending: ${inr(pend)}. You can pay it at the studio or here: ${link(b)}`:'✔️ Nothing pending. Thank you!');
  if(!b.dataShared)L.push('',...driveNote(b).map(t=>`*${t}*`));
  if(b.room!=='outdoor')L.push('',`📍 ${S.address}`,`Map: ${S.map}`);
  L.push('',`Team ${S.studio}`,`📞 ${S.phone}`);
  return L.join('\n');
}
const waConfirmLink=(b,pid)=>`https://wa.me/91${b.mobile}?text=${encodeURIComponent(waConfirmMsg(b,pid))}`;
const driveNote=b=>['Please share your Google Drive link with us.',`We need ${S.gbPerHour||60} GB of space for every 1 hour of shoot. For your ${+hrsOf(b).toFixed(1)}-hour booking, please keep at least ${gbFor(b)} GB free.`,'Make sure the link is open to anyone, or give us Editor access, so we can upload your data.'];

/* ---------- new booking form (also used to edit a booking) ---------- */
let F={room:'aura',start:null,end:null,pick:'start',items:{},dtype:'pct',gst:false,ex:null,xsvc:null,xitems:[]};
let EDIT=null;
const curSvc=()=>{const v=$('#service').value;return svcList(F.room).find(s=>s.id===v)||(F.xsvc&&F.xsvc.room===F.room&&F.xsvc.id===v?F.xsvc:null)||svcList(F.room)[0]};
function fillServices(keep){
  const L=svcList(F.room);if(F.xsvc&&F.xsvc.room===F.room)L.unshift(F.xsvc);
  const v=keep&&L.some(s=>s.id===$('#service').value)?$('#service').value:L[0].id;
  $('#service').innerHTML=L.map(s=>`<option value="${esc(s.id)}"${s.id===v?' selected':''}>${esc(s.name)} · ${inr(s.price)}${s.unit==='hour'?'/hr':''}</option>`).join('');
}
function setRate(){const s=curSvc();$('#rate').value=s.price;$('#e-rate').textContent='';
  $('#rate-h').textContent=`Price list: ${inr(s.price)}${s.unit==='hour'?' per hour':', fixed'}${F.room==='outdoor'?'':' in '+ROOMS[F.room].name}. You can change it for this booking.`}
function itemState(it){return F.items[it.id]||(F.items[it.id]={on:false,qty:it.unit==='minute'?60:1,price:it.price})}
function itemRow(it,kind){const st=itemState(it),u=it.unit||'item';
  return `<div class="item${st.on?' on':''}" data-id="${esc(it.id)}" data-kind="${kind}"><label class="chk"><input type="checkbox"${st.on?' checked':''}><span><b>${esc(it.name)}</b><small>${!it.price?'No charge':inr(it.price)+(u==='minute'?' per minute':u==='reel'?' per reel':'')}</small></span></label>${st.on?`<div class="ctl"><label>${u==='minute'?'Minutes':u==='reel'?'Reels':'Quantity'}<input type="number" class="qty" min="1" step="1" value="${esc(st.qty)}" inputmode="numeric"></label><label>₹ per ${unitWord(u)}<input type="number" class="pr" min="0" step="1" value="${esc(st.price)}" inputmode="decimal"></label><span class="lt">${money0(r2(st.qty*st.price))}</span></div>`:''}</div>`}
const catAdd=()=>[...S.addons.map(a=>({...a,unit:'item'})),...F.xitems.filter(i=>i.kind==='addon')];
const catEdit=()=>[...S.editing,...F.xitems.filter(i=>i.kind==='edit')];
function renderItems(){$('#addons').innerHTML=catAdd().map(a=>itemRow(a,'addon')).join('');$('#edits').innerHTML=catEdit().map(e=>itemRow(e,'edit')).join('')}
const formItems=()=>[...catAdd().map(a=>({...a,kind:'addon'})),...catEdit().map(e=>({...e,kind:'edit'}))].filter(it=>F.items[it.id]?.on)
  .map(it=>({kind:it.kind,id:it.id,name:it.name,unit:it.unit||'item',price:Math.max(0,+F.items[it.id].price||0),qty:Math.max(1,Math.round(+F.items[it.id].qty||1))}));
function formBooking(){const s=curSvc();return{room:F.room,svcId:s.id,svcName:s.name,rate:Math.max(0,parseFloat($('#rate').value)||0),unit:s.unit,date:$('#date').value,start:F.start,end:F.end,
  items:formItems(),travel:F.room==='outdoor'?Math.max(0,parseFloat($('#travel').value)||0):0,discType:F.dtype,discVal:Math.max(0,parseFloat($('#dval').value)||0),gst:F.gst,fullDisc:(()=>{const o=EDIT&&B.find(x=>x.id===EDIT);return o&&o.svcId===s.id&&(o.fullDisc||o.fullOff!=null)?(o.fullDisc||{type:'amt',value:o.fullOff||0}):fpFor(s.id)})(),
  promo:EDIT?B.find(x=>x.id===EDIT)?.promo:undefined}}

function allView(d){
  const el=$('#allv');
  if(!d){el.innerHTML='<h4>All studios on this day</h4><p class="hint">Choose a date to see Aura, Void and outdoor bookings together.</p>';return}
  const rows=['aura','void','outdoor'].map(R=>{let c='';for(let i=0;i<48;i++){const t=i*30,bk=occ(R,d,t,t+30,F.ex),cur=R===F.room&&F.start!=null&&t>=F.start&&t<F.end;
      c+=`<i class="${cur?'cur':bk?rc(R):''}" title="${ROOMS[R].s} ${fT(t)}${cur?', this booking':bk?', booked':''}"></i>`}
    return `<div class="ar"><span class="nm">${ROOMS[R].s}</span><div class="ac">${c}</div></div>`}).join('');
  const tk=['12a','3','6','9','12p','3','6','9'].map((s,i)=>`<span class="${i%2?'odd':''}" style="grid-column:${i*6+1}">${s}</span>`).join('');
  const bs=sorted(B.filter(b=>b.status!=='cancelled'&&b.id!==F.ex&&onDay(b,d)));
  el.innerHTML=`<h4>All studios on this day</h4><p class="hint">Aura, Void and outdoor shoots together, to plan shared equipment. This view doesn't block any slot.</p>${rows}<div class="ar"><span></span><div class="at">${tk}</div></div>
  <div class="alist">${bs.length?bs.map(b=>`<div><span class="rm ${rc(b.room)}">${ROOMS[b.room].name}</span><b style="font-weight:600">${fT(b.start)} – ${fTn(b.end)}</b><span>${esc(b.name)}</span><span class="hint">${esc(b.svcName)}</span></div>`).join(''):'<p class="hint">No other bookings in any studio on this day.</p>'}</div>`;
}
function renderTimes(){
  const d=$('#date').value,R=F.room,ex=F.ex;
  if(F.start!=null&&(!d||!free(R,d,F.start,F.end,ex)))F.start=F.end=null;
  let so='<option value="">Choose</option>';
  for(let t=0;t<1440;t+=30){const ok=free(R,d,t,t+30,ex);so+=`<option value="${t}"${ok?'':' disabled'}${t===F.start?' selected':''}>${fT(t)}${ok?'':' (booked)'}</option>`}
  $('#start').innerHTML=so;
  let eo='<option value="">Choose</option>';
  if(F.start!=null)for(let t=F.start+30;t<=F.start+1440;t+=30){if(!free(R,d,F.start,t,ex))break;eo+=`<option value="${t}"${t===F.end?' selected':''}>${fTn(t)}</option>`}
  $('#end').innerHTML=eo;
  $('#hrs').textContent=F.start!=null?`${fT(F.start)} to ${fTn(F.end)} · ${fH(F.end-F.start)}`:'';
  $('#dv-room').textContent=ROOMS[R].name;
  $('#strip').innerHTML=dayStrip(R,d,F.start,F.end,true,ex);
  $('#dv-hint').textContent=R==='outdoor'?"Outdoor shoots don't use a studio room, so they never block Aura or Void. Pick the shoot time.":'Tap a free half-hour to set the start, then tap a later one to set the end. For a booking past midnight, pick the end time from the list.';
  allView(d);renderSlip();
}
function renderSlip(){
  const b=formBooking(),c=calc(b),s=curSvc(),pt=b.gst?S.upi1:S.upi0,v=id=>esc($('#'+id).value.trim())||'<span class="opt">—</span>';
  $('#pb-svc').textContent=s.name;$('#pb-x').textContent=b.unit==='fixed'?'fixed price':`per hour × ${b.start!=null?fH(c.mins):'0 hours'}`;
  $('#pb-svcamt').textContent=inr(c.svc);$('#pb-add').textContent=inr(c.add);$('#pb-ed').textContent=inr(c.ed);$('#pb-trr').classList.toggle('hide',b.room!=='outdoor');$('#pb-tr').textContent=inr(c.tr);$('#pb-sub').textContent=inr(c.sub);
  $('#slip').innerHTML=`<h2>${EDIT?'Updated summary':'Booking summary'}</h2><p class="hint">${EDIT?esc(EDIT)+' · ':''}Updates as you fill the form.</p>
  <dl class="dl det"><dt>Client</dt><dd>${v('name')}</dd><dt>Mobile</dt><dd>${v('mobile')}</dd>${$('#email').value.trim()?`<dt>Email</dt><dd>${v('email')}</dd>`:''}<dt>Studio</dt><dd><span class="rm ${rc(b.room)}">${ROOMS[b.room].name}</span></dd><dt>Date</dt><dd>${b.date?esc(fD(b.date)):'—'}</dd><dt>Time</dt><dd>${b.start!=null?fT(b.start)+' – '+fTn(b.end):'—'}</dd></dl>
  <div class="money">${lines(b,c)}</div>
  <div class="pays"><div><small>Full payment${c.off?`, ${inr(c.off)} off`:''}</small><b>${inr(c.full)}</b></div><div><small>Half payment now</small><b>${inr(c.half)}</b></div></div>
  <p class="hint" style="margin-top:14px">Paid to <strong>${esc(pt)||'—'}</strong> (${b.gst?'with':'without'} GST)</p>${b.gst&&!S.upi1?'<p class="warn">Add your GST UPI ID in Settings before sharing a with-GST link.</p>':''}`;
}
function setRoom(r,keepRate){F.room=r;$$('#room button').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.r===r)));$('#travel-fs').classList.toggle('hide',r!=='outdoor');fillServices(true);if(!keepRate)setRate();renderTimes()}
function setDate(v){$('#date').value=v||'';const t=$('#date-txt');t.textContent=v?fD(v):'Choose a date';t.className=v?'':'ph';F.start=F.end=null;F.pick='start';$('#e-date').textContent='';renderTimes()}
function setSeg(id,attr,val){$$(`#${id} button`).forEach(x=>x.setAttribute('aria-pressed',String(x.dataset[attr]===val)))}
function resetForm(){
  EDIT=null;F.ex=null;F.xsvc=null;F.xitems=[];
  ['name','mobile','email','travel','dval'].forEach(id=>$('#'+id).value='');F.items={};F.start=F.end=null;F.pick='start';F.dtype='pct';F.gst=false;setSeg('dtype','d','pct');setSeg('gst','g','0');
  $('#editbar').classList.add('hide');$('#pay-fs').classList.add('hide');$('#savebtn').textContent='Save and create payment link';$('.tabs [data-v=new]').textContent='New booking';
  $$('.err').forEach(e=>e.textContent='');
  fillServices(true);renderItems();setRate();renderTimes();
}
function startEdit(id){
  const b=B.find(x=>x.id===id);if(!b)return;closeDrawer();
  EDIT=id;F.ex=id;F.items={};F.xitems=[];
  F.xsvc=svcList(b.room).some(s=>s.id===b.svcId)?null:{id:b.svcId||'xsvc',name:b.svcName,price:b.rate,unit:b.unit,room:b.room};
  for(const i of b.items){F.items[i.id]={on:true,qty:i.qty,price:i.price};const inCat=(i.kind==='addon'?S.addons:S.editing).some(x=>x.id===i.id);if(!inCat)F.xitems.push({id:i.id,name:i.name,price:i.price,unit:i.unit,kind:i.kind})}
  $('#name').value=b.name;$('#mobile').value=b.mobile;$('#email').value=b.email||'';$('#travel').value=b.travel||'';
  F.dtype=b.discType||'pct';setSeg('dtype','d',F.dtype);$('#dval').value=b.discVal||'';F.gst=!!b.gst;setSeg('gst','g',F.gst?'1':'0');
  F.room=b.room;$$('#room button').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.r===b.room)));$('#travel-fs').classList.toggle('hide',b.room!=='outdoor');
  fillServices(false);$('#service').value=b.svcId;fillServices(true);$('#rate').value=b.rate;
  $('#rate-h').textContent=`Saved price for this booking. Price list: ${inr(curSvc().price)}${curSvc().unit==='hour'?' per hour':''}.`;
  $('#date').value=b.date;$('#date-txt').textContent=fD(b.date);$('#date-txt').className='';
  F.start=b.start;F.end=b.end;F.pick='start';renderItems();
  $('#popt').value=b.option||'';$('#pst').value=b.status==='cancelled'?'cancelled':'active';
  $('#edit-id').textContent=id;$('#editbar').classList.remove('hide');$('#pay-fs').classList.remove('hide');$('#done').classList.add('hide');
  $('#savebtn').textContent='Save changes';$('.tabs [data-v=new]').textContent='Edit booking';
  go('new');renderTimes();
}

$('#room').addEventListener('click',e=>{const b=e.target.closest('button');if(b)setRoom(b.dataset.r)});
$('#service').addEventListener('change',()=>{setRate();renderSlip()});
$('#date-btn').addEventListener('click',e=>toggleDP(e.currentTarget,$('#date').value,EDIT?null:today,setDate));
$('#start').addEventListener('change',e=>{const v=e.target.value;if(v===''){F.start=F.end=null}else{F.start=+v;F.end=+v+30}F.pick='end';$('#e-time').textContent='';renderTimes()});
$('#end').addEventListener('change',e=>{if(e.target.value!=='')F.end=+e.target.value;F.pick='start';renderTimes()});
$('#strip').addEventListener('click',e=>{const b=e.target.closest('button');if(!b||b.classList.contains('bk'))return;const t=+b.dataset.t,d=$('#date').value;
  if(F.pick==='end'&&F.start!=null&&t>=F.start&&free(F.room,d,F.start,t+30,F.ex)){F.end=t+30;F.pick='start'}else{F.start=t;F.end=t+30;F.pick='end'}
  $('#e-time').textContent='';renderTimes()});
for(const id of ['addons','edits']){
  $('#'+id).addEventListener('change',e=>{const row=e.target.closest('.item');if(!row||e.target.type!=='checkbox')return;F.items[row.dataset.id].on=e.target.checked;renderItems();renderSlip()});
  $('#'+id).addEventListener('input',e=>{const row=e.target.closest('.item');if(!row||e.target.type==='checkbox')return;const st=F.items[row.dataset.id];
    if(e.target.classList.contains('qty'))st.qty=e.target.value;else st.price=e.target.value;
    $('.lt',row).textContent=money0(r2(Math.max(1,Math.round(+st.qty||1))*Math.max(0,+st.price||0)));renderSlip()});
}
$('#dtype').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;F.dtype=b.dataset.d;setSeg('dtype','d',F.dtype);$('#e-disc').textContent='';renderSlip()});
$('#gst').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;F.gst=b.dataset.g==='1';setSeg('gst','g',b.dataset.g);$('#e-gst').textContent='';renderSlip()});
['name','mobile','email','rate','travel','dval'].forEach(id=>$('#'+id).addEventListener('input',renderSlip));
$('#edit-x').addEventListener('click',()=>{const id=EDIT;resetForm();setDate(addDays(today,1));go('bookings');if(id)openDrawer(id)});

$('#f').addEventListener('submit',e=>{
  e.preventDefault();
  const fb=formBooking(),c=calc(fb),name=$('#name').value.trim();
  let mob=$('#mobile').value.replace(/\D/g,'');if(mob.length===12&&mob.startsWith('91'))mob=mob.slice(2);
  const errs={name:name?'':"Enter the client's name.",mobile:/^\d{10}$/.test(mob)?'':'Enter a 10-digit mobile number.',date:fb.date?'':'Choose a date.',
    time:fb.start==null?'Choose a start and end time.':free(fb.room,fb.date,fb.start,fb.end,F.ex)?'':'This time overlaps another booking in this studio.',
    rate:$('#rate').value===''?'Enter the studio price.':'',disc:fb.discType==='pct'&&fb.discVal>100?'A percent discount can be at most 100%.':fb.discType==='amt'&&fb.discVal>c.sub?'The discount is more than the total price.':'',
    gst:fb.gst&&!S.upi1?'Add your GST UPI ID in Settings first.':''};
  for(const k in errs)$('#e-'+k).textContent=errs[k];
  const bad=Object.keys(errs).find(k=>errs[k]);
  if(bad){const el=$('#'+({time:'start',disc:'dval',gst:'gst',date:'date-btn'}[bad]||bad));el.scrollIntoView({block:'center'});if(el.focus)el.focus();return}
  if(EDIT){
    const b=B.find(x=>x.id===EDIT);
    Object.assign(b,fb,{name,mobile:mob,email:$('#email').value.trim()});if(!fb.promo)delete b.promo;
    b.option=$('#popt').value||null;b.status=$('#pst').value==='cancelled'?'cancelled':'active';
    const ok=store();resetForm();setDate(addDays(today,1));showDone(b,ok,true);$('#done').scrollIntoView({behavior:'smooth',block:'start'});return;
  }
  const b={...fb,id:newId(fb.date),at:Date.now(),name,mobile:mob,email:$('#email').value.trim(),status:'active',option:null,payments:[]};delete b.promo;
  B.push(b);const ok=store();cur=b.id;showDone(b,ok,false);resetForm();$('#done').scrollIntoView({behavior:'smooth',block:'start'});
});
function showDone(b,ok,edited){
  const el=$('#done'),msg=waMsg(b);el.classList.remove('hide');
  el.innerHTML=`<h2>${edited?`Booking ${esc(b.id)} updated.`:`Booking ${esc(b.id)} saved. The slot is on hold.`}</h2><p class="hint">${esc(b.name)} · ${ROOMS[b.room].name} · ${esc(fD(b.date))}, ${fT(b.start)} – ${fTn(b.end)}${ok?'':' · This browser blocked saving, so it will be lost on reload.'}</p>
  ${edited?'':`<div class="msg" aria-label="WhatsApp message">${esc(msg)}</div>`}
  <div class="acts"${edited?' style="margin-top:14px"':''}>${edited?`<button class="btn" type="button" data-detail="${esc(b.id)}">View booking</button><a class="btn ghost" href="${waLink(b)}" target="_blank" rel="noopener">Send updated details on WhatsApp</a>`:`<a class="btn" href="${waLink(b)}" target="_blank" rel="noopener">Send on WhatsApp</a><button class="btn ghost" type="button" id="copy">Copy message</button><button class="btn ghost" type="button" data-open="${esc(b.id)}">Open client page</button>`}</div>
  ${edited?'':'<p class="hint" style="margin-top:10px">The link in the message becomes a real, working link once the system is hosted.</p>'}`;
  const cp=$('#copy');if(cp)cp.onclick=async()=>{try{await navigator.clipboard.writeText(msg);cp.textContent='Copied'}catch(e){cp.textContent='Copying is blocked here'}};
}

/* ---------- client page ---------- */
let cur=null,choice=null,file=null;
const payTo=b=>b.gst?{upi:S.upi1,pn:S.pn1||S.studio}:{upi:S.upi0,pn:S.pn0||S.studio};
const upiLink=(b,amt,mode)=>{const t=payTo(b);return 'upi://pay?pa='+t.upi.trim().replace(/[^A-Za-z0-9.\-_@]/g,'')+'&pn='+encodeURIComponent(t.pn.replace(/[^A-Za-z0-9 .]/g,'').trim())+'&am='+amt.toFixed(2)+'&cu=INR&tn='+encodeURIComponent(b.id.replace(/-/g,'')+' '+mode)};
const contact=()=>{const p=S.phone.replace(/[^\d+]/g,''),wa=p.replace(/^\+/,'');return `<p class="hint" style="margin-top:14px">Questions? Call <a href="tel:${esc(p)}">${esc(S.phone)}</a> or <a href="https://wa.me/${esc(wa)}" target="_blank" rel="noopener">message us on WhatsApp</a>.</p>`};
const opt=(k,title,sub,amt)=>`<button type="button" class="opt-b" role="radio" data-choice="${k}" aria-checked="${choice===k}"><span class="dot"></span><strong>${title}</strong><span class="amt">${inr(amt)}</span><small>${esc(sub)}</small></button>`;
function qrBlock(b,amt,mode){
  const t=payTo(b);if(!t.upi)return `<p class="warn">The studio hasn't added a UPI ID for this payment yet. Please call ${esc(S.phone)}.</p>`;
  const l=upiLink(b,amt,mode);let svg='<p class="warn">The QR code could not load. Pay to the UPI ID below.</p>';
  try{const q=qrcode(0,'M');q.addData(l);q.make();svg=q.createSvgTag({cellSize:4,margin:2,scalable:true})}catch(e){}
  return `<div class="qr"><div class="qrbox">${svg}</div><div class="big">${inr(amt)}</div><p style="margin:0">to <strong>${esc(t.pn)}</strong></p><p class="hint">${esc(t.upi)}</p><p class="hint" style="margin-top:6px">Scan with GPay, PhonePe, Paytm or any UPI app. On your phone? <a href="${esc(l)}">Open UPI app</a></p></div>`;
}
const uploadCard=(n,btn)=>`<div class="card"><h3>${n}. Upload your payment screenshot</h3>
    <label class="drop" for="file">${file?`<img src="${file.url}" alt="Your payment screenshot">`:'<strong>Tap to choose a screenshot</strong>'}<span class="hint">${file?esc(file.f.name)+' · tap to change':'JPG or PNG from your gallery'}</span><input id="file" type="file" accept="image/*"></label>
    <span class="err" id="e-file"></span>
    <button class="btn" type="button" id="submitPay" style="width:100%;margin-top:14px"${file?'':' disabled'}>${btn}</button></div>`;
const clock='<div class="tick wait"><svg viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M12 7.5V12l3 2"/></svg></div>';
const driveCard=b=>`<div class="card drive"><h3>Before your shoot</h3><p><strong>${driveNote(b).map(esc).join('</strong></p><p><strong>')}</strong></p></div>`;
function renderClient(){
  const cv=$('#cv'),b=B.find(x=>x.id===cur)||[...B].reverse().find(x=>x.status!=='cancelled');
  if(!b){cv.innerHTML='<p class="empty">No booking yet. Create one in New booking, then open its client page.</p>';return}
  cur=b.id;const c=calc(b),R=ROOMS[b.room],later=b.room==='outdoor'?'on the shoot day':'at the studio';
  const top=`<p class="hint ctr" style="margin-bottom:14px">Preview of the page your client opens from the link${b.sample?' · sample booking':''}</p><div class="brand"><img src="logo.svg" alt="${esc(S.studio)}" width="150" height="157"></div>`;
  const det=`<dl class="dl det"><dt>Booking ID</dt><dd>${esc(b.id)}</dd><dt>Studio</dt><dd><span class="rm ${rc(b.room)}">${R.name}</span></dd><dt>Service</dt><dd>${esc(b.svcName)}</dd><dt>Date</dt><dd>${esc(fD(b.date))}</dd><dt>Time</dt><dd>${fT(b.start)} – ${fTn(b.end)}</dd><dt>Duration</dt><dd>${fH(b.end-b.start)}</dd><dt>Name</dt><dd>${esc(b.name)}</dd><dt>Mobile</dt><dd>${esc(b.mobile)}</dd>${b.email?`<dt>Email</dt><dd>${esc(b.email)}</dd>`:''}</dl>`;
  const loc=b.room==='outdoor'?`<div class="card"><h3>Location</h3><p style="margin:0">Outdoor shoot at the location you shared with our team.</p>${contact()}</div>`
    :`<div class="card"><h3>Studio address</h3><p class="addr">${esc(S.address)}</p>${/^https:\/\//.test(S.map)?`<a class="btn ghost sm" href="${esc(S.map)}" target="_blank" rel="noopener">Open in Google Maps</a>`:''}${contact()}</div>`;
  const tail=`<div class="card"><h3>Booking details</h3>${det}</div>${loc}<div class="card"><h3>Your order</h3>${lines(b,c)}</div>`;
  if(b.status==='cancelled'){cv.innerHTML=`${top}<div class="card ctr"><h2>This booking was cancelled</h2>${contact()}</div>`;return}
  const pend=uPays(b),pendAmt=r2(pend.reduce((s,p)=>s+p.amount,0));
  const waitCard=`<div class="card okc">${clock}<h2 class="wt">Payment receipt received</h2><p>Thank you, ${esc(b.name)}. We've received your payment screenshot for <strong>${inr(pendAmt)}</strong>.</p><p class="hint">We'll check it and confirm your booking shortly. You'll get a message on WhatsApp.</p></div>`;
  const rej=b.rejected?`<p class="warn">We couldn't find your last payment. Please check it and try again, or call ${esc(S.phone)}.</p>`:'';
  if(confirmed(b)){
    const got=collected(b),bal=balance(b,c);
    const head=`<div class="card okc">${tick}<h2>Booking confirmed</h2>${bal?`<p>Thank you, ${esc(b.name)}. We've received ${inr(got)}.</p><p class="hint">Pending: <strong>${inr(bal)}</strong>. You can pay it below now, or ${later}.</p>`:`<p>Thank you, ${esc(b.name)}. Your booking is fully paid (${inr(got)}).</p><p class="hint">See you on ${esc(fD(b.date))}, ${fT(b.start)} – ${fTn(b.end)}.</p>`}</div>`;
    const balPay=pend.length?waitCard.replace('Payment receipt received','Remaining payment receipt received'):bal?`${rej}<div class="card" id="paycard"><h3>1. Pay the remaining amount</h3>${qrBlock(b,bal,'Balance')}</div>${uploadCard(2,'Submit payment screenshot')}`:'';
    cv.innerHTML=`${top}${head}${b.dataShared?'':driveCard(b)}${balPay}${tail}`;return}
  if(pend.length){cv.innerHTML=`${top}${waitCard}${tail}`;return}
  const amt=choice==='full'?c.full:choice==='half'?c.half:null;
  const promo=b.promo?`<div class="pok"><span>${esc(b.promo.code)} applied. You save ${inr(c.promo)}.</span><button type="button" class="linkb" id="prm-x">Remove</button></div>`
    :`<p class="hint">Have a promo code? Apply it before you pay.</p><div class="promo"><input id="prm" placeholder="Enter promo code" autocomplete="off" aria-label="Promo code" maxlength="20"><button type="button" class="btn sm" id="prm-ok">Apply</button></div><span class="err" id="e-prm"></span>`;
  cv.innerHTML=`${top}<h2 class="ctr">Namaste, ${esc(b.name)}</h2><p class="hint ctr" style="margin-bottom:22px">Here's your booking at ${esc(S.studio)}.</p>${rej}
  <div class="card"><h3>Booking details</h3>${det}</div>${loc}
  <div class="card"><h3>Your order</h3>${lines(b,c)}</div>
  <div class="card"><h3>Promo code</h3>${promo}</div>
  <div class="card"><h3>1. Choose how to pay</h3><div class="opts" role="radiogroup" aria-label="Payment option">${opt('full','Pay full amount',c.off?`Save ${inr(c.off)} when you pay in full`:'Pay everything now',c.full)}${opt('half','Pay half now',`Pay the remaining ${inr(r2(c.total-c.half))} ${later}`,c.half)}</div></div>
  <div class="card${amt===null?' hide':''}" id="paycard"><h3>2. Scan and pay</h3>${amt===null?'':qrBlock(b,amt,choice==='full'?'Full':'Half')}</div>
  ${amt===null?'':uploadCard(3,'Submit payment screenshot')}`;
}
function applyPromo(){
  const b=B.find(x=>x.id===cur);if(!b)return;const code=$('#prm').value.trim().toUpperCase().replace(/\s+/g,'');
  const p=S.promos.find(x=>x.active&&x.code===code);
  if(!code){$('#e-prm').textContent='Type a promo code first.';return}
  if(!p){$('#e-prm').textContent="This code isn't valid. Please check it and try again.";return}
  b.promo={code:p.code,type:p.type,value:p.value};store();renderClient();
}
const shrink=f=>new Promise((res,rej)=>{const img=new Image(),u=URL.createObjectURL(f);img.onload=()=>{const k=Math.min(1,520/Math.max(img.width,img.height)),cv=document.createElement('canvas');cv.width=Math.round(img.width*k);cv.height=Math.round(img.height*k);cv.getContext('2d').drawImage(img,0,0,cv.width,cv.height);URL.revokeObjectURL(u);res(cv.toDataURL('image/jpeg',.72))};img.onerror=rej;img.src=u});
async function submitPay(){
  const b=B.find(x=>x.id===cur);if(!b||!file)return;const c=calc(b),btn=$('#submitPay'),isBal=confirmed(b);
  if(!isBal&&!choice)return;
  btn.disabled=true;btn.textContent='Submitting…';
  let shot=null;try{shot=await shrink(file.f)}catch(e){}
  if(!isBal)b.option=choice;
  const p={id:uid('p'),amount:isBal?balance(b,c):(choice==='full'?c.full:c.half),method:acctFor(b),by:'client',verified:false,at:Date.now(),shot};
  pays(b).push(p);delete b.rejected;
  if(!store()){p.shot=null;store()}
  URL.revokeObjectURL(file.url);file=null;choice=null;renderClient();window.scrollTo(0,0);
}
$('#cv').addEventListener('click',e=>{
  const o=e.target.closest('[data-choice]');if(o){choice=o.dataset.choice;renderClient();$('#paycard').scrollIntoView({behavior:'smooth',block:'start'});return}
  if(e.target.closest('#prm-ok')){applyPromo();return}
  if(e.target.closest('#prm-x')){const b=B.find(x=>x.id===cur);if(b){delete b.promo;store();renderClient()}return}
  if(e.target.closest('#submitPay'))submitPay();
});
$('#cv').addEventListener('keydown',e=>{if(e.target.id==='prm'&&e.key==='Enter'){e.preventDefault();applyPromo()}});
$('#cv').addEventListener('change',e=>{
  if(e.target.id!=='file'||!e.target.files[0])return;const f=e.target.files[0];
  if(!f.type.startsWith('image/')){$('#e-file').textContent='Please choose an image.';return}
  if(file)URL.revokeObjectURL(file.url);file={f,url:URL.createObjectURL(f)};renderClient();
});

/* ---------- all bookings ---------- */
let BV='table',calM=today.slice(0,7),dayD=today,P={mode:'this',from:today.slice(0,8)+'01',to:today};
const WA='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M4 5h16a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 20 17H10.5L6 20.5V17H4a1.5 1.5 0 0 1-1.5-1.5v-9A1.5 1.5 0 0 1 4 5z"/><circle cx="8" cy="11" r="1" fill="currentColor" stroke="none"/><circle cx="12" cy="11" r="1" fill="currentColor" stroke="none"/><circle cx="16" cy="11" r="1" fill="currentColor" stroke="none"/></svg>';
const PEN='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/></svg>';
const stKey=b=>b.status==='cancelled'?'cancelled':uPays(b).length?'check':confirmed(b)?(balance(b,calc(b))>0?'half':'full'):'sent';
const stText=b=>{const k=stKey(b);if(k==='half'){const c=calc(b);return `${b.option==='half'&&vPays(b).length===1&&Math.abs(collected(b)-c.half)<1?'Half paid':'Part paid'}, ${inr(balance(b,c))} due`}
  if(k==='check')return confirmed(b)?'Balance to verify':'Payment to verify';return {sent:'Awaiting payment',full:'Fully paid',cancelled:'Cancelled'}[k]};
const stPill=b=>`<span class="pill ${{sent:'p-wait',check:'p-chk',half:'p-half',full:'p-ok',cancelled:'p-x'}[stKey(b)]}">${esc(stText(b))}</span>`;
const vBtn=(b,p)=>`<button class="mini vbtn" type="button" data-verify="${esc(b.id)}|${esc(p.id)}">Verify payment</button>`;
const acts=b=>{const k=stKey(b);if(k==='cancelled')return `<button class="mini ic" type="button" data-edit="${esc(b.id)}" aria-label="Edit booking ${esc(b.id)}" title="Edit booking">${PEN}</button>`;
  return `<a class="mini ic wa" href="${waLink(b)}" target="_blank" rel="noopener" aria-label="Send booking link on WhatsApp" title="Send booking link on WhatsApp">${WA}</a>${k==='check'&&!VIS.has('shot')?uPays(b).map(p=>vBtn(b,p)).join(''):''}${k==='half'?`<a class="mini" href="${waBalLink(b)}" target="_blank" rel="noopener">Remaining amount link</a><button class="mini" type="button" data-rec="${esc(b.id)}">Balance received</button>`:''}${k==='sent'?`<button class="mini" type="button" data-rec="${esc(b.id)}">Record payment</button><button class="mini" type="button" data-cancel="${esc(b.id)}">Cancel</button>`:''}<button class="mini ic" type="button" data-edit="${esc(b.id)}" aria-label="Edit booking ${esc(b.id)}" title="Edit booking">${PEN}</button>`};
const shotOk=s=>typeof s==='string'&&s.startsWith('data:image/jpeg;base64,')?s:'';
function pRange(){
  const [y,m]=today.split('-').map(Number),mon=(yy,mm)=>[`${yy}-${pad(mm)}-01`,`${yy}-${pad(mm)}-${pad(new Date(yy,mm,0).getDate())}`];
  if(P.mode==='this')return mon(y,m);
  if(P.mode==='last'){const d=new Date(y,m-2,1);return mon(d.getFullYear(),d.getMonth()+1)}
  if(P.mode==='custom')return P.from<=P.to?[P.from,P.to]:[P.to,P.from];
  return null;
}
const inP=b=>{const r=pRange();return !r||(b.date>=r[0]&&b.date<=r[1])};
function base(){const q=$('#q').value.trim().toLowerCase(),fr=$('#fr').value;return B.filter(b=>(!fr||b.room===fr)&&(!q||[b.id,b.name,b.mobile,b.email].join(' ').toLowerCase().includes(q)))}
const byStatus=L=>{const fs=$('#fs').value;return L.filter(b=>!fs||stKey(b)===fs)};
const amt0=x=>x?inr(x):'';
const COLS=[
  ['id','Booking ID',b=>b.id],['name','Client name',b=>b.name],['mobile','Mobile',b=>b.mobile],['studio','Studio',b=>ROOMS[b.room].name],['service','Service',b=>b.svcName,'w'],
  ['date','Booking date',b=>fD(b.date)],['start','Start time',b=>fT(b.start)],['end','End time',b=>fTn(b.end)],['hours','Hours',b=>hrsOf(b),'num'],
  ['rate','Rate',b=>b.unit==='fixed'?inr(b.rate)+' fixed':inr(b.rate)+'/hr','num'],['svcamt','Service amount',(b,c)=>inr(c.svc),'num'],
  ['addons','Add-ons',b=>b.items.filter(i=>i.kind==='addon').map(itemLabel).join(', '),'w'],['addamt','Add-ons amount',(b,c)=>amt0(c.add),'num'],
  ['editing','Editing',b=>b.items.filter(i=>i.kind==='edit').map(itemLabel).join(', '),'w'],['edamt','Editing amount',(b,c)=>amt0(c.ed),'num'],
  ['travel','Travel',(b,c)=>amt0(c.tr),'num'],['sub','Total price',(b,c)=>inr(c.sub),'num'],
  ['disc','Discount',(b,c)=>c.disc?'−'+inr(c.disc)+(b.discType==='pct'?` (${b.discVal}%)`:''):'','num'],['promo','Promo code',(b,c)=>b.promo?`${b.promo.code} (−${inr(c.promo)})`:''],
  ['gst','GST',(b,c)=>b.gst?inr(c.gst):'No GST','num'],['total','Final total',(b,c)=>inr(c.total),'num'],['fulloff','Full-payment discount',(b,c)=>amt0(c.off),'num'],
  ['payopt','Payment option',b=>b.option==='full'?'Full':b.option==='half'?'Half':''],['payable','Payable amount',(b,c)=>inr(due(b,c)),'num'],['paid','Paid',b=>amt0(collected(b)),'num'],
  ['upsure','Received in Upsure',b=>amt0(byAcct(b,'upsure')),'num'],['akash','Received in Akash',b=>amt0(byAcct(b,'akash')),'num'],['cash','Received in cash',b=>amt0(byAcct(b,'cash')),'num'],
  ['bal','Balance due',(b,c)=>amt0(balance(b,c)),'num'],['status','Status',b=>stText(b)],
  ['shot','Screenshot',b=>{const n=pays(b).filter(p=>shotOk(p.shot)).length,u=uPays(b).length;return [n?n+' screenshot'+(n>1?'s':''):'',u?u+' to verify':''].filter(Boolean).join(', ')}],
  ['shared','Data shared on',b=>b.data?`${fDs(b.data.date)}, ${b.data.physical?'pen/hard drive':b.data.link}`:''],['email','Email',b=>b.email],
  ['created','Created on',b=>new Date(b.at).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'})]];
const GRP={upsure:'Received',akash:'Received',cash:'Received'},SUB={upsure:'Upsure',akash:'Akash',cash:'Cash'};
function thead(cols){if(!cols.some(c=>GRP[c[0]]))return `<thead><tr>${cols.map(c=>`<th${c[3]==='num'?' class="num"':''}>${c[1]}</th>`).join('')}<th>Actions</th></tr></thead>`;
  let a='',z='';for(let i=0;i<cols.length;i++){const g=GRP[cols[i][0]];if(g){let n=0;while(i+n<cols.length&&GRP[cols[i+n][0]]===g){z+=`<th class="num sub">${SUB[cols[i+n][0]]}</th>`;n++}a+=`<th colspan="${n}" class="grp">${g}</th>`;i+=n-1}else a+=`<th rowspan="2"${cols[i][3]==='num'?' class="num"':''}>${cols[i][1]}</th>`}
  return `<thead><tr>${a}<th rowspan="2">Actions</th></tr><tr>${z}</tr></thead>`}
const DEFCOLS=['id','name','mobile','studio','service','date','start','end','hours','addons','editing','payable','paid','upsure','akash','cash','bal','status','shot','shared'];
let VIS=new Set((load('nps-cols4',null)||DEFCOLS).filter(k=>COLS.some(c=>c[0]===k)));if(!VIS.size)VIS=new Set(DEFCOLS);
const visCols=()=>COLS.filter(c=>VIS.has(c[0]));
function renderStats(){
  const L=base().filter(inP).filter(b=>b.status!=='cancelled');let cg=0,cn=0,dg=0,dn=0;const ac={upsure:0,akash:0,cash:0};
  for(const b of L){const c=calc(b),col=collected(b),bal=balance(b,c);if(b.gst){cg+=col;dg+=bal}else{cn+=col;dn+=bal}for(const k in ac)ac[k]+=byAcct(b,k)}
  const v=x=>inr(r2(x)),ks=L.map(stKey);
  $('#stats').innerHTML=`<div class="counts c4"><div><b>${L.length}</b><small>Bookings</small></div><div class="w"><b>${ks.filter(k=>k==='sent').length}</b><small>Awaiting payment</small></div><div class="ck"><b>${ks.filter(k=>k==='check').length}</b><small>To verify</small></div><div><b>${L.filter(confirmed).length}</b><small>Confirmed</small></div></div>
  <div class="mtx" role="table" aria-label="Money in this period"><span class="h" role="columnheader"></span><span class="h" role="columnheader">With GST</span><span class="h" role="columnheader">Without GST</span><span class="h" role="columnheader">Total</span>
    <span class="r" role="rowheader">Collected</span><span class="v">${v(cg)}</span><span class="v">${v(cn)}</span><span class="v t">${v(cg+cn)}</span>
    <span class="r" role="rowheader">Balance due</span><span class="v due">${v(dg)}</span><span class="v due">${v(dn)}</span><span class="v t">${v(dg+dn)}</span>
    <span class="r ts" role="rowheader">Total sales</span><span class="v ts">${v(cg+dg)}</span><span class="v ts">${v(cn+dn)}</span><span class="v ts">${v(cg+dg+cn+dn)}</span></div>
  <div class="accts"><span class="al">Collected by account</span>${Object.keys(ac).map(k=>`<span class="ac-${k}"><small>${k==='cash'?'Cash':`Received in ${ACCT[k].replace(' account','')}`}</small><b>${v(ac[k])}</b></span>`).join('')}</div>`;
  const r=pRange();$('#ptxt').textContent=P.mode==='custom'?'':r?`${fDs(r[0])} to ${fDs(r[1])}`:'Every booking';
}
function renderTable(L){
  if(!L.length)return '<p class="empty">No bookings match these filters.</p>';
  const cols=visCols();
  return `<div class="scroll"><table>${thead(cols)}<tbody>${sorted(L).map(b=>{const c=calc(b);
    return `<tr>${cols.map(col=>{const k=col[0],v=col[2](b,c);let h=esc(v);
      if(k==='id')h=`<button type="button" class="idb" data-detail="${esc(b.id)}">${esc(b.id)}</button>${b.sample?'<span class="tag">Sample</span>':''}`;
      if(k==='studio')h=`<span class="rm ${rc(b.room)}">${esc(v)}</span>`;
      if(k==='status')h=stPill(b);
      if(k==='shot')h=`<span class="shots">${pays(b).filter(p=>shotOk(p.shot)).map(p=>`<img class="shot${p.verified?'':' unv'}" src="${p.shot}" alt="Payment screenshot, ${inr(p.amount)}${p.verified?', verified':', not verified yet'}">`).join('')}</span>${uPays(b).map(p=>vBtn(b,p)).join('')}`;
      if(k==='shared')h=b.status==='cancelled'?'':b.data?`<button class="mini dsh" type="button" data-data="${esc(b.id)}"><b>${esc(fDs(b.data.date))}</b><small>${b.data.physical?'Pen/hard drive':'Drive link'}</small></button>`:`<button class="mini" type="button" data-data="${esc(b.id)}">Data</button>`;
      return `<td${col[3]?` class="${col[3]}"`:''}>${h}</td>`}).join('')}<td>${acts(b)}</td></tr>`}).join('')}</tbody></table></div>`;
}
function renderCal(L){
  const [y,m]=calM.split('-').map(Number),first=new Date(y,m-1,1),days=new Date(y,m,0).getDate(),lead=(first.getDay()+6)%7;
  let h=`<div class="calbar"><h3>${first.toLocaleDateString('en-IN',{month:'long',year:'numeric'})}</h3><button class="mini" type="button" data-cal="-1">‹ Previous</button><button class="mini" type="button" data-cal="0">This month</button><button class="mini" type="button" data-cal="1">Next ›</button></div><div class="cal">${['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d=>`<div class="dow">${d}</div>`).join('')}`;
  for(let i=0;i<lead;i++)h+='<div class="cd empty"></div>';
  for(let d=1;d<=days;d++){const ds=y+'-'+pad(m)+'-'+pad(d),bs=sorted(L.filter(b=>b.date===ds&&b.status!=='cancelled'));
    h+=`<button type="button" class="cd${ds===today?' now':''}" data-day="${ds}" aria-label="${esc(fD(ds))}, ${bs.length} booking${bs.length===1?'':'s'}"><span class="dn">${d}</span>${bs.slice(0,3).map(b=>`<span class="ev ${rc(b.room)}">${fT(b.start).replace(':00 ',' ')} ${esc(b.name.split(' ')[0])}</span>`).join('')}${bs.length>3?`<span class="more">+${bs.length-3} more</span>`:''}<span class="dots">${bs.map(b=>`<i class="${rc(b.room)}"></i>`).join('')}</span></button>`}
  return h+`</div><div class="key" style="margin-top:12px"><span><i style="background:var(--aura);border:0"></i>Aura Studio</span><span><i style="background:var(--void);border:0"></i>Void Studio</span><span><i style="background:var(--out);border:0"></i>Outdoor shoot</span><span>Tap a day to open its schedule.</span></div>`;
}
function renderDay(L){
  let h=`<div class="calbar"><h3>${esc(fD(dayD))}</h3><button class="mini" type="button" data-dd="-1">‹ Previous day</button><button type="button" class="datebtn" data-dp="day" aria-haspopup="dialog" aria-expanded="false" aria-label="Choose day">${dbtn(dayD,'')}</button><button class="mini" type="button" data-dd="1">Next day ›</button><button class="mini" type="button" data-dd="0">Today</button></div><div class="cols">`;
  for(const R of ['aura','void','outdoor']){const bs=sorted(L.filter(b=>b.room===R&&b.status!=='cancelled'&&onDay(b,dayD)));
    h+=`<div class="col"><h4><span class="rm ${rc(R)}">${ROOMS[R].name}</span><span class="hint">${bs.length?bs.length+' booking'+(bs.length>1?'s':''):R==='outdoor'?'No shoots':'Free all day'}</span></h4>${dayStrip(R,dayD,null,null,false)}${bs.map(b=>`<div class="bkc"><div class="bt">${fT(b.start)} – ${fTn(b.end)}</div><button type="button" class="idb" data-detail="${esc(b.id)}">${esc(b.id)}</button><div><b style="font-weight:500">${esc(b.name)}</b> <span class="hint">${esc(b.mobile)}</span></div><div class="hint">${esc(b.svcName)}</div>${stPill(b)}<div>${uPays(b).map(p=>vBtn(b,p)).join('')}${acts(b)}</div></div>`).join('')}</div>`}
  return h+'</div>';
}
function renderColsP(){
  $('#colsp').innerHTML=`<b>Columns to show in the table</b><div class="cg">${COLS.map(c=>`<label><input type="checkbox" data-col="${c[0]}"${VIS.has(c[0])?' checked':''}>${c[1]}</label>`).join('')}</div><div class="acts"><button type="button" class="mini" data-cols="all">Show all</button><button type="button" class="mini" data-cols="def">Default columns</button><button type="button" class="mini" data-cols="close">Done</button></div>`;
}
function renderBookings(){
  renderStats();$$('#bview button').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.b===BV)));$$('.ptop [data-p]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.p===P.mode)));
  $('#tbar').classList.toggle('hide',BV!=='table');if(BV!=='table'){$('#colsp').classList.add('hide');$('#colbtn').setAttribute('aria-expanded','false')}
  $('#range').classList.toggle('hide',P.mode!=='custom');
  $$('#range [data-dp]').forEach(x=>x.innerHTML=dbtn(P[x.dataset.dp],x.dataset.dp==='from'?'From':'To'));
  $('#bv').innerHTML=BV==='table'?renderTable(byStatus(base().filter(inP))):BV==='cal'?renderCal(byStatus(base())):renderDay(byStatus(base()));
}

/* booking detail panel: summary, verify a payment, record cash or bank payments, data shared date */
let dwFrom=null,DW={id:null,verify:null,rec:false,data:false,note:'',noteLink:'',recDate:today,dataDate:today};
const pdt=t=>t?new Date(t).toLocaleString('en-IN',{day:'numeric',month:'short',year:'numeric',hour:'numeric',minute:'2-digit'}):'';
function openDrawer(id,o={}){
  const b=B.find(x=>x.id===id);if(!b)return;
  if($('#drawer').classList.contains('hide'))dwFrom=document.activeElement;
  const bk=B.find(x=>x.id===id);DW={id,verify:o.verify||null,rec:!!o.rec,data:!!o.data,note:o.note||'',noteLink:o.noteLink||'',recDate:today,dataDate:bk?.data?.date||today};
  paintDrawer();$('#drawer').classList.remove('hide');document.body.style.overflow='hidden';
  $('#drawer .dw-p').scrollTop=0;
  if(!o.keepFocus)$('#drawer .dw-x').focus();
}
function paintDrawer(){
  const b=B.find(x=>x.id===DW.id);if(!b)return;const c=calc(b),k=stKey(b),bal=balance(b,c);
  const vp=DW.verify&&pays(b).find(p=>p.id===DW.verify&&!p.verified);
  const verify=vp?`<div class="vpanel"><h3>Verify this payment</h3><div class="vgrid">${shotOk(vp.shot)?`<img src="${vp.shot}" alt="Payment screenshot sent by the client">`:'<p class="hint">No screenshot.</p>'}
      <dl class="dl det"><dt>Amount</dt><dd><b>${inr(vp.amount)}</b></dd><dt>Paid to</dt><dd>${ACCT[vp.method]}${vp.method!=='cash'?`<br><span class="hint">${esc(vp.method==='upsure'?S.upi1:S.upi0)}</span>`:''}</dd><dt>For</dt><dd>${confirmed(b)?'Remaining amount':b.option==='full'?'Full payment':'Half payment'}</dd><dt>Submitted</dt><dd>${esc(pdt(vp.at))}</dd></dl></div>
      <p class="hint">Check that ${inr(vp.amount)} has arrived in your ${ACCT[vp.method]} before verifying.</p>
      <div class="acts"><a class="btn sm" href="${waConfirmLink(b,vp.id)}" target="_blank" rel="noopener" data-vfy="${esc(b.id)}|${esc(vp.id)}">Verify and send confirmation</a><button class="btn ghost sm" type="button" data-vfy-only="${esc(b.id)}|${esc(vp.id)}">Verify without message</button><button class="btn ghost sm" type="button" data-reject="${esc(b.id)}|${esc(vp.id)}">Payment not received</button></div></div>`:'';
  const dpanel=DW.data?`<div class="vpanel dpanel"><h3>Data delivery</h3><p class="hint" style="margin-bottom:10px">Add the client's Google Drive link, or tick pen drive / hard drive, then pick the date you shared the data.</p>
      <div class="f"><label for="d-link">Google Drive link</label><input id="d-link" type="url" placeholder="https://drive.google.com/..." value="${esc(b.data?.link||'')}"${b.data?.physical?' disabled':''}></div>
      <label class="chk" style="margin-bottom:12px"><input type="checkbox" id="d-phys"${b.data?.physical?' checked':''}><span>Shared on pen drive or hard drive (no link needed)</span></label>
      <div class="f"><span class="lab">Date shared</span><button type="button" class="datebtn" style="max-width:260px" data-dp="datadate" aria-haspopup="dialog" aria-expanded="false">${dbtn(DW.dataDate,'')}</button></div>
      <span class="err" id="e-data"></span><div class="acts"><button class="btn sm" type="button" data-datasave="${esc(b.id)}">Save</button>${b.data?`<button class="btn ghost sm" type="button" data-clearshare="${esc(b.id)}">Clear</button>`:''}<button class="btn ghost sm" type="button" data-datax>Cancel</button></div></div>`:'';
  const note=DW.note?`<div class="dnote" role="status"><span>${esc(DW.note)}</span>${DW.noteLink?`<a class="btn sm" href="${DW.noteLink}" target="_blank" rel="noopener">Send update on WhatsApp</a>`:''}</div>`:'';
  const plist=pays(b).length?`<div class="plist">${pays(b).map(p=>`<div class="prow${p.verified?'':' unv'}">${shotOk(p.shot)?`<img class="shot" src="${p.shot}" alt="Screenshot for ${inr(p.amount)}">`:`<span class="noshot">${p.method==='cash'?'Cash':'No image'}</span>`}<div><b>${inr(p.amount)}</b> · ${ACCT[p.method]}<div class="hint">${esc(pdt(p.at))} · ${p.by==='admin'?'Entered by studio':'Sent by client'}</div>${p.verified?'<span class="pill p-ok">Verified</span>':'<span class="pill p-chk">Waiting for verification</span>'}</div><div class="pacts">${p.verified?'':`<button class="mini vbtn" type="button" data-verify="${esc(b.id)}|${esc(p.id)}">Verify</button>`}<button class="mini" type="button" data-delpay="${esc(b.id)}|${esc(p.id)}">Remove</button></div></div>`).join('')}</div>`:'<p class="hint">No payments yet.</p>';
  const recAmt=confirmed(b)?bal:b.option==='full'?c.full:c.half;
  const rec=DW.rec?`<div class="recf"><h4>Record a payment</h4><p class="hint">For cash at the studio, or a transfer you've already checked. It counts as received straight away.</p>
      <div class="two"><div class="f"><label for="r-amt">Amount (₹)</label><input id="r-amt" type="number" min="1" step="any" inputmode="decimal" value="${recAmt||''}"></div>
      <div class="f"><label for="r-m">Received in</label><select id="r-m"><option value="cash">Cash</option><option value="akash">Akash account</option><option value="upsure">Upsure account</option></select></div></div>
      <div class="two"><div class="f"><span class="lab">Date received</span><button type="button" class="datebtn" data-dp="recdate" aria-haspopup="dialog" aria-expanded="false">${dbtn(DW.recDate,'')}</button></div>
      ${b.option?'':`<div class="f"><label for="r-opt">Client is paying</label><select id="r-opt"><option value="half">Half now, rest later</option><option value="full">In full${c.off?` (${inr(c.off)} off)`:''}</option></select></div>`}</div>
      <span class="err" id="e-ramt"></span><div class="acts"><button class="btn sm" type="button" data-recsave="${esc(b.id)}">Save payment</button><button class="btn ghost sm" type="button" data-recx>Cancel</button></div></div>`
    :(k!=='full'&&k!=='cancelled'?`<button class="btn ghost sm" type="button" data-rec="${esc(b.id)}" style="margin-top:10px">+ Record a payment (cash or bank)</button>`:'');
  $('#dw-c').innerHTML=`<p class="hint">Booking${b.sample?' · sample':''}</p><h2 id="dw-t">${esc(b.id)}</h2>${stPill(b)}${note}${verify}${dpanel}
  <div class="dw-s"><h3>Client</h3><dl class="dl det"><dt>Name</dt><dd>${esc(b.name)}</dd><dt>Mobile</dt><dd>${esc(b.mobile)}</dd><dt>Email</dt><dd>${esc(b.email)||'—'}</dd></dl></div>
  <div class="dw-s"><h3>Booking</h3><dl class="dl det"><dt>Studio</dt><dd><span class="rm ${rc(b.room)}">${ROOMS[b.room].name}</span></dd><dt>Service</dt><dd>${esc(b.svcName)}</dd><dt>Date</dt><dd>${esc(fD(b.date))}</dd><dt>Time</dt><dd>${fT(b.start)} – ${fTn(b.end)}</dd><dt>Duration</dt><dd>${fH(b.end-b.start)}</dd><dt>Created on</dt><dd>${esc(pdt(b.at))}</dd></dl></div>
  <div class="dw-s"><h3>Order and price</h3>${lines(b,c)}<dl class="dl det"><dt>Full payment option</dt><dd>${inr(c.full)}${c.off?` (${inr(c.off)} off)`:''}</dd><dt>Half payment option</dt><dd>${inr(c.half)}</dd><dt>Payment option chosen</dt><dd>${b.option==='full'?'Full':b.option==='half'?'Half':'Not chosen yet'}</dd><dt>UPI for this booking</dt><dd>${esc(payTo(b).upi)||'—'} (${b.gst?'with':'without'} GST)</dd></dl></div>
  <div class="dw-s"><h3>Payments</h3>${plist}<dl class="dl det"><dt>Received (verified)</dt><dd><b>${inr(collected(b))}</b></dd>${Object.keys(ACCT).map(a=>byAcct(b,a)?`<dt>${a==='cash'?'In cash':'In '+ACCT[a]}</dt><dd>${inr(byAcct(b,a))}</dd>`:'').join('')}<dt>Balance due</dt><dd>${inr(bal)}</dd></dl>${rec}</div>
  <div class="dw-s"><h3>Data</h3>${b.data?`<dl class="dl det"><dt>Shared on</dt><dd>${esc(fD(b.data.date))}</dd><dt>How</dt><dd>${b.data.physical?'Pen drive or hard drive':/^https:\/\//.test(b.data.link)?`<a href="${esc(b.data.link)}" target="_blank" rel="noopener">Open Drive link</a>`:esc(b.data.link)}</dd></dl>`:'<p class="hint">Data not shared yet.</p>'}${DW.data?'':`<button class="btn ghost sm" type="button" data-data="${esc(b.id)}" style="margin-top:8px">${b.data?'Update data details':'Add data details'}</button>`}</div>
  <div class="dw-s"><div class="acts"><button class="btn sm" type="button" data-edit="${esc(b.id)}">${PEN} Edit booking</button>${k==='cancelled'?'':`<a class="btn ghost sm" href="${waLink(b)}" target="_blank" rel="noopener">WhatsApp booking link</a>`}${k==='half'?`<a class="btn ghost sm" href="${waBalLink(b)}" target="_blank" rel="noopener">Remaining amount link</a>`:''}<button class="btn ghost sm" type="button" data-open="${esc(b.id)}">Open client page</button>${k==='sent'?`<button class="btn ghost sm" type="button" data-cancel="${esc(b.id)}">Cancel booking</button>`:''}</div></div>`;
}
function closeDrawer(){if($('#drawer').classList.contains('hide'))return;$('#drawer').classList.add('hide');document.body.style.overflow='';DW.id=null;if(dwFrom&&dwFrom.isConnected)dwFrom.focus()}
const refresh=id=>{renderBookings();if(DW.id===id&&!$('#drawer').classList.contains('hide'))paintDrawer()};
$('#drawer').addEventListener('click',e=>{if(e.target.closest('[data-close]'))closeDrawer()});
$('#drawer').addEventListener('change',e=>{if(e.target.id==='d-phys'){const l=$('#d-link');l.disabled=e.target.checked;$('#e-data').textContent=''}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!dp.el)closeDrawer()});

$('#bview').addEventListener('click',e=>{const b=e.target.closest('button');if(b){BV=b.dataset.b;renderBookings()}});
['q','fr','fs'].forEach(id=>$('#'+id).addEventListener('input',renderBookings));
$('.ptop').addEventListener('click',e=>{const c=e.target.closest('[data-p]');if(!c)return;P.mode=c.dataset.p;const r=pRange();if(r&&P.mode!=='custom')calM=r[0].slice(0,7);renderBookings()});
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-dp]');if(!b||b.closest('.dpop'))return;const k=b.dataset.dp;
  if(k==='day')toggleDP(b,dayD,null,v=>{dayD=v;renderBookings()});
  else if(k==='datadate')toggleDP(b,DW.dataDate,null,v=>{DW.dataDate=v;b.innerHTML=dbtn(v,'')});
  else if(k==='recdate')toggleDP(b,DW.recDate,null,v=>{DW.recDate=v;b.innerHTML=dbtn(v,'')});
  else toggleDP(b,P[k],null,v=>{P[k]=v;renderBookings()});
});
$('#colbtn').addEventListener('click',e=>{const p=$('#colsp'),open=p.classList.toggle('hide')===false;e.currentTarget.setAttribute('aria-expanded',String(open));if(open)renderColsP()});
$('#colsp').addEventListener('change',e=>{const k=e.target.dataset.col;if(!k)return;if(e.target.checked)VIS.add(k);else VIS.delete(k);if(!VIS.size){VIS.add('id');renderColsP()}save('nps-cols4',[...VIS]);renderBookings()});
$('#colsp').addEventListener('click',e=>{const a=e.target.closest('[data-cols]');if(!a)return;const k=a.dataset.cols;
  if(k==='close'){$('#colsp').classList.add('hide');$('#colbtn').setAttribute('aria-expanded','false');return}
  VIS=new Set(k==='all'?COLS.map(c=>c[0]):DEFCOLS);save('nps-cols4',[...VIS]);renderColsP();renderBookings()});
$('#bv').addEventListener('click',e=>{
  const s=e.target.closest('.shot');if(s){s.classList.toggle('big');return}
  const cm=e.target.closest('[data-cal]');if(cm){const n=+cm.dataset.cal;if(!n)calM=today.slice(0,7);else{const [y,m]=calM.split('-').map(Number),d=new Date(y,m-1+n,1);calM=d.getFullYear()+'-'+pad(d.getMonth()+1)}renderBookings();return}
  const dy=e.target.closest('[data-day]');if(dy){dayD=dy.dataset.day;BV='day';renderBookings();return}
  const dd=e.target.closest('[data-dd]');if(dd){const n=+dd.dataset.dd;dayD=n?addDays(dayD,n):today;renderBookings()}
});
const twoTap=(x,label)=>{if(x.dataset.armed)return true;x.dataset.armed='1';x.textContent=label;return false};
const findPay=v=>{const [bid,pid]=v.split('|'),b=B.find(x=>x.id===bid);return [b,b&&pays(b).find(p=>p.id===pid)]};
/* actions that work in the table, day schedule and detail panel */
document.addEventListener('click',e=>{
  const t=e.target;
  const dt=t.closest('[data-detail]');if(dt){openDrawer(dt.dataset.detail);return}
  const ed=t.closest('[data-edit]');if(ed){startEdit(ed.dataset.edit);return}
  const vf=t.closest('[data-verify]');if(vf){const [b,p]=findPay(vf.dataset.verify);if(b&&p)openDrawer(b.id,{verify:p.id});return}
  const vs=t.closest('[data-vfy]');if(vs){const [b,p]=findPay(vs.dataset.vfy);if(b&&p){p.verified=true;p.verifiedAt=Date.now();delete b.rejected;store();setTimeout(()=>{renderBookings();openDrawer(b.id,{note:'Payment verified. WhatsApp opened with the confirmation message for the client.',keepFocus:true})},0)}return}
  const vo=t.closest('[data-vfy-only]');if(vo){const [b,p]=findPay(vo.dataset.vfyOnly);if(b&&p){p.verified=true;p.verifiedAt=Date.now();delete b.rejected;store();renderBookings();openDrawer(b.id,{note:'Payment verified.',noteLink:waConfirmLink(b,p.id)})}return}
  const rj=t.closest('[data-reject]');if(rj){if(!twoTap(rj,'Tap again: payment not received'))return;const [b,p]=findPay(rj.dataset.reject);if(b&&p){b.payments=pays(b).filter(x=>x!==p);b.rejected=true;store();renderBookings();openDrawer(b.id,{note:'Payment removed. The client page now asks them to pay again.'})}return}
  const dpay=t.closest('[data-delpay]');if(dpay){if(!twoTap(dpay,'Tap again to remove'))return;const [b,p]=findPay(dpay.dataset.delpay);if(b&&p){b.payments=pays(b).filter(x=>x!==p);store();refresh(b.id)}return}
  const rc0=t.closest('[data-rec]');if(rc0){const id=rc0.dataset.rec;if(DW.id===id&&!$('#drawer').classList.contains('hide')){DW.rec=true;DW.note='';paintDrawer();$('#r-amt')?.focus()}else{openDrawer(id,{rec:true});$('#r-amt')?.focus()}return}
  if(t.closest('[data-recx]')){DW.rec=false;paintDrawer();return}
  const rs=t.closest('[data-recsave]');if(rs){const b=B.find(x=>x.id===rs.dataset.recsave);if(!b)return;const a=parseFloat($('#r-amt').value);
    if(!(a>0)){$('#e-ramt').textContent='Enter the amount received.';$('#r-amt').focus();return}
    if(!b.option)b.option=$('#r-opt')?.value||'half';
    const [y,m,d]=DW.recDate.split('-').map(Number),p={id:uid('p'),amount:r2(a),method:$('#r-m').value,by:'admin',verified:true,at:new Date(y,m-1,d,12).getTime()};
    pays(b).push(p);delete b.rejected;store();renderBookings();openDrawer(b.id,{note:`${inr(p.amount)} recorded as received in ${ACCT[p.method].toLowerCase()}.`,noteLink:waConfirmLink(b,p.id)});return}
  const cs=t.closest('[data-clearshare]');if(cs){const b=B.find(x=>x.id===cs.dataset.clearshare);if(b){delete b.data;delete b.dataShared;DW.data=false;store();refresh(b.id)}return}
  const dd0=t.closest('[data-data]');if(dd0){const id=dd0.dataset.data;if(DW.id===id&&!$('#drawer').classList.contains('hide')){DW.data=true;DW.note='';paintDrawer();$('#drawer .dw-p').scrollTop=0}else openDrawer(id,{data:true});$('#d-phys')?.checked?$('#d-phys').focus():$('#d-link')?.focus();return}
  if(t.closest('[data-datax]')){DW.data=false;paintDrawer();return}
  const dsv=t.closest('[data-datasave]');if(dsv){const b=B.find(x=>x.id===dsv.dataset.datasave);if(!b)return;const phys=$('#d-phys').checked,lk=$('#d-link').value.trim();
    if(!phys&&!/^https:\/\/\S+\.\S+/.test(lk)){$('#e-data').textContent='Add the Drive link (starting with https://), or tick pen drive / hard drive.';$('#d-link').focus();return}
    b.data={link:phys?'':lk,physical:phys,date:DW.dataDate};b.dataShared=DW.dataDate;DW.data=false;DW.note=`Data marked as shared on ${fDs(DW.dataDate)}.`;store();refresh(b.id);return}
  const x=t.closest('[data-cancel]');if(x){if(!twoTap(x,'Tap again to cancel'))return;const b=B.find(y=>y.id===x.dataset.cancel);if(b){b.status='cancelled';store();refresh(b.id)}}
});
$('#tsv').addEventListener('click',async e=>{
  const tx=$('#tsv span'),cols=visCols(),rows=[cols.map(c=>c[1]),...sorted(byStatus(base().filter(inP))).map(b=>{const c=calc(b);return cols.map(col=>String(col[2](b,c)).replace(/[\t\n]/g,' '))})];
  try{await navigator.clipboard.writeText(rows.map(r=>r.join('\t')).join('\n'));tx.textContent='Copied. Paste into Excel'}catch(err){tx.textContent='Copying is blocked here'}
});

/* ---------- settings ---------- */
let SD=null;
const LISTS={studioSvc:{t:'t-svc',min:1},outdoorSvc:{t:'t-out',min:1},addons:{t:'t-add',min:0},editing:{t:'t-edit',min:0},promos:{t:'t-promo',min:0}};
const num=(k,v,lab,step=1)=>`<input type="number" min="0" step="${step}" data-k="${k}" value="${Number.isFinite(v)?v:''}" aria-label="${esc(lab)}" inputmode="decimal">`;
const txt=(k,v,lab,ph='')=>`<input data-k="${k}" value="${esc(v)}" aria-label="${esc(lab)}" placeholder="${esc(ph)}">`;
const sel=(k,v,opts,lab)=>`<select data-k="${k}" aria-label="${esc(lab)}">${opts.map(([o,t])=>`<option value="${o}"${o===v?' selected':''}>${t}</option>`).join('')}</select>`;
const del=(L,i)=>`<button type="button" class="del" data-del="${L}.${i}" aria-label="Remove row"${SD[L].length<=LISTS[L].min?' disabled':''}>×</button>`;
function genCode(){const A='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';let c;do{c='NPS';for(let i=0;i<5;i++)c+=A[Math.floor(Math.random()*A.length)]}while(SD.promos.some(p=>p.code===c));return c}
function paintS(){
  $$('#sf [data-k]').forEach(el=>{if(!el.closest('table')&&!el.closest('#fpx'))el.value=el.dataset.k.split('.').reduce((o,k)=>o?.[k],SD)??''});
  const ex=SD.fullPay.except||[];$('#fpx').innerHTML=[...SD.studioSvc,...SD.outdoorSvc].map(x=>`<label><input type="checkbox" data-fpx="${esc(x.id)}"${ex.includes(x.id)?' checked':''}>${esc(x.name||'New service')}</label>`).join('');
  $('#t-svc').innerHTML=`<thead><tr><th>Service</th><th>Aura Studio, ₹/hr</th><th>Void Studio, ₹/hr</th><th></th></tr></thead><tbody>${SD.studioSvc.map((s,i)=>`<tr><td class="nm">${txt(`studioSvc.${i}.name`,s.name,'Service name','New service name')}</td><td>${num(`studioSvc.${i}.aura`,s.aura,'Aura price')}</td><td>${num(`studioSvc.${i}.void`,s.void,'Void price')}</td><td class="x">${del('studioSvc',i)}</td></tr>`).join('')}</tbody>`;
  $('#t-out').innerHTML=`<thead><tr><th>Service</th><th>Price, ₹</th><th>Charged</th><th></th></tr></thead><tbody>${SD.outdoorSvc.map((s,i)=>`<tr><td class="nm">${txt(`outdoorSvc.${i}.name`,s.name,'Service name','New service name')}</td><td>${num(`outdoorSvc.${i}.price`,s.price,'Price')}</td><td>${sel(`outdoorSvc.${i}.unit`,s.unit,[['hour','Per hour'],['fixed','Fixed price']],'How it is charged')}</td><td class="x">${del('outdoorSvc',i)}</td></tr>`).join('')}</tbody>`;
  $('#t-add').innerHTML=SD.addons.length?`<thead><tr><th>Add-on</th><th>Price, ₹</th><th></th></tr></thead><tbody>${SD.addons.map((a,i)=>`<tr><td class="nm">${txt(`addons.${i}.name`,a.name,'Add-on name','New add-on name')}</td><td>${num(`addons.${i}.price`,a.price,'Price')}</td><td class="x">${del('addons',i)}</td></tr>`).join('')}</tbody>`:'<tbody><tr><td class="hint">No add-ons yet.</td></tr></tbody>';
  $('#t-edit').innerHTML=SD.editing.length?`<thead><tr><th>Editing service</th><th>Price, ₹</th><th>Charged per</th><th></th></tr></thead><tbody>${SD.editing.map((a,i)=>`<tr><td class="nm">${txt(`editing.${i}.name`,a.name,'Editing name','New editing service')}</td><td>${num(`editing.${i}.price`,a.price,'Price')}</td><td>${sel(`editing.${i}.unit`,a.unit,[['item','Item'],['minute','Minute'],['reel','Reel']],'Charged per')}</td><td class="x">${del('editing',i)}</td></tr>`).join('')}</tbody>`:'<tbody><tr><td class="hint">No editing services yet.</td></tr></tbody>';
  $('#t-promo').innerHTML=SD.promos.length?`<thead><tr><th>Promo code</th><th>Discount type</th><th>Discount</th><th>Active</th><th></th><th></th></tr></thead><tbody>${SD.promos.map((p,i)=>`<tr><td class="nm">${txt(`promos.${i}.code`,p.code,'Promo code')}</td><td>${sel(`promos.${i}.type`,p.type,[['pct','Percent %'],['amt','Amount ₹']],'Discount type')}</td><td>${num(`promos.${i}.value`,p.value,'Discount value','any')}</td><td><input type="checkbox" data-k="promos.${i}.active"${p.active?' checked':''} aria-label="Active"></td><td><button type="button" class="mini" data-gen="${i}" style="margin:0">New code</button></td><td class="x">${del('promos',i)}</td></tr>`).join('')}</tbody>`:'<tbody><tr><td class="hint">No promo codes yet.</td></tr></tbody>';
}
function readInto(N){
  for(const el of $$('#sf [data-k]')){const p=el.dataset.k.split('.');let o=N;for(let i=0;i<p.length-1;i++)o=o[p[i]];const k=p.at(-1);
    o[k]=el.type==='checkbox'?el.checked:el.type==='number'?(el.value===''?NaN:parseFloat(el.value)):k==='code'?el.value.trim().toUpperCase().replace(/\s+/g,''):el.value.trim()}
  N.fullPay.except=$$('#fpx [data-fpx]:checked').map(x=>x.dataset.fpx);
}
function renderSettings(){SD=clone(S);paintS();$('#s-msg').textContent=''}
function newRow(L){return{studioSvc:{id:uid('s'),name:'',aura:0,void:0},outdoorSvc:{id:uid('o'),name:'',price:0,unit:'hour'},addons:{id:uid('a'),name:'',price:0},editing:{id:uid('e'),name:'',price:0,unit:'item'},promos:{id:uid('p'),code:genCode(),type:'pct',value:10,active:true}}[L]}
$('#sf').addEventListener('click',e=>{
  const a=e.target.closest('[data-add]'),d=e.target.closest('[data-del]'),g=e.target.closest('[data-gen]');if(!a&&!d&&!g)return;
  readInto(SD);
  if(a){const L=a.dataset.add;SD[L].push(newRow(L));paintS();$$(`#${LISTS[L].t} tbody tr`).at(-1)?.querySelector('input')?.focus()}
  if(d){const [L,i]=d.dataset.del.split('.');SD[L].splice(+i,1);paintS()}
  if(g){SD.promos[+g.dataset.gen].code=genCode();paintS()}
  $('#s-msg').textContent='Not saved yet. Press Save settings to keep these changes.';
});
$('#sf').addEventListener('submit',e=>{
  e.preventDefault();const msg=$('#s-msg');readInto(SD);let bad='',badEl=null;
  for(const el of $$('#sf [data-k]')){const p=el.dataset.k.split('.'),k=p.at(-1);
    if(el.type==='number'&&!(parseFloat(el.value)>=0)){bad='Prices and discounts must be 0 or more.';badEl=el;break}
    if(k==='name'&&!el.value.trim()){bad='Every service and add-on needs a name.';badEl=el;break}
    if(k==='code'&&!/^[A-Z0-9-]{3,20}$/.test(el.value.trim().toUpperCase())){bad='Promo codes use 3 to 20 letters, numbers or dashes.';badEl=el;break}}
  if(!bad){const codes=SD.promos.map(p=>p.code);const dup=codes.find((c,i)=>codes.indexOf(c)!==i);if(dup)bad=`The promo code ${dup} is listed twice.`}
  if(!bad&&SD.promos.some(p=>!(p.value>0)||(p.type==='pct'&&p.value>100)))bad='Each promo code needs a discount above 0, and percent codes can be at most 100%.';
  const okUpi=v=>!v||/^[A-Za-z0-9.\-_]{2,}@[A-Za-z]{2,}$/.test(v);
  if(!bad&&(!okUpi(SD.upi0)||!okUpi(SD.upi1)))bad='A UPI ID looks like name@bank. Please check it.';
  if(!bad&&SD.map&&!/^https:\/\//.test(SD.map))bad='The Google Maps link should start with https://';
  if(!bad&&!(SD.gbPerHour>=1))bad='Drive space per hour should be at least 1 GB.';
  if(!bad&&SD.fullPay.type==='pct'&&SD.fullPay.value>100)bad='A percent full-payment discount can be at most 100%.';
  if(bad){msg.textContent=bad;badEl?.focus();return}
  S=clone(SD);msg.textContent=save('nps-set',S)?'Saved. New bookings use these prices.':'Saved for this visit only, because this browser blocked storage.';
  F.items={};fillServices(true);setRate();renderItems();renderTimes();
});
$('#reset').addEventListener('click',e=>{
  const x=e.currentTarget;if(!x.dataset.armed){x.dataset.armed='1';x.textContent='Tap again to reset';return}
  delete x.dataset.armed;x.textContent='Reset preview data';
  S=clone(DEF);save('nps-set',S);B=seed();store();cur=null;
  renderSettings();resetForm();setDate(addDays(today,1));$('#s-msg').textContent='Prices, settings and the sample bookings are back to the start.';
});

/* ---------- views ---------- */
const views=['new','client','bookings','settings'];
function go(v,fromHash){
  if(!views.includes(v))v='new';closeDP();closeDrawer();
  views.forEach(x=>$('#v-'+x).classList.toggle('hide',x!==v));
  $$('.tabs button').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.v===v)));
  if(v==='client')renderClient();if(v==='bookings')renderBookings();if(v==='settings')renderSettings();if(v==='new')renderTimes();
  if(!fromHash&&location.hash!=='#'+v){try{history.replaceState(null,'','#'+v)}catch(e){}}
  window.scrollTo(0,0);
}
$('.tabs').addEventListener('click',e=>{const b=e.target.closest('button');if(b)go(b.dataset.v)});
addEventListener('hashchange',()=>go(location.hash.slice(1),true));
document.addEventListener('click',e=>{const o=e.target.closest('[data-open]');if(o){cur=o.dataset.open;choice=null;file=null;go('client')}});

/* ---------- start ---------- */
fillServices(false);setRate();renderItems();setDate(addDays(today,1));
go(location.hash.slice(1)||'new',true);
}
