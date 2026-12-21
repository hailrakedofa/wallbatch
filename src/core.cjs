'use strict';
const Wallbatch = (() => {
  const WALLS = ['North', 'East', 'South', 'West'];
  const CURRENCIES = ['USD','EUR','GBP','CAD','AUD','NZD','UAH','PLN','CHF','SEK'];
  const SWATCHES = ['#2a5d50','#dfc79d','#527196','#a56e57','#76668b','#6b7550','#917759','#ab605e'];
  const LIMITS = {rooms:12, batches:10, openings:20, tins:8, targetMl:300000, onHandMl:300000, tinMl:50000};
  const UNIT = {
    metric:{length:1, area:1, volume:1, rate:1, lenLabel:'m', areaLabel:'m²', volLabel:'L', rateLabel:'m²/L'},
    imperial:{length:.3048,area:.09290304,volume:3.785411784,rate:.09290304/3.785411784,lenLabel:'ft',areaLabel:'ft²',volLabel:'US gal',rateLabel:'ft²/US gal'}
  };
  const isNum = (v,min,max) => typeof v === 'number' && Number.isFinite(v) && v>=min && v<=max;
  const numberOrNull = v => typeof v === 'number' && Number.isFinite(v) ? v : null;
  const gcd = (a,b) => { while (b) [a,b]=[b,a%b]; return a; };
  const pauseArea = 1e-8;
  const newId = (prefix, list) => { for(let i=1;;i++) if(!list.some(x=>x.id===prefix+i)) return prefix+i; };
  const empty = () => ({
    version:2,unit:'metric',currency:'USD',
    batches:[{id:'b1',name:'Paint batch 1',color:SWATCHES[0],coverage:null,coats:2,reserve:10,onHandMl:0,tins:[]}],
    rooms:[{id:'r1',name:'Room 1',length:null,width:null,height:null,batch:'b1',overrides:[null,null,null,null],openings:[]}]
  });
  const demo = () => ({
    version:2,unit:'metric',currency:'USD',
    batches:[
      {id:'b1',name:'Juniper · matte',color:SWATCHES[0],coverage:10,coats:2,reserve:10,onHandMl:0,tins:[{ml:1000,cents:1600},{ml:2500,cents:3500},{ml:5000,cents:6100},{ml:10000,cents:10600}]},
      {id:'b2',name:'Limestone · matte',color:SWATCHES[1],coverage:10,coats:2,reserve:10,onHandMl:0,tins:[{ml:1000,cents:1600},{ml:2500,cents:3500},{ml:5000,cents:6100}]}
    ],
    rooms:[
      {id:'r1',name:'Library',length:4.8,width:3.6,height:2.6,batch:'b1',overrides:[null,null,null,null],openings:[
        {name:'Tall window',wall:0,x:1.4,y:.85,w:1.8,h:1.2},{name:'Door',wall:1,x:.5,y:0,w:.9,h:2.05}
      ]},
      {id:'r2',name:'Studio',length:4,width:3.2,height:2.6,batch:'b1',overrides:['b2',null,null,null],openings:[
        {name:'Studio window',wall:0,x:1.2,y:.9,w:1.5,h:1.15},{name:'Door',wall:3,x:.6,y:0,w:.8,h:2}
      ]}
    ]
  });

  // Vertical slice union: for each interval between rectangle edges, merge height intervals.
  function unionArea(rects) {
    const edges = [...new Set(rects.flatMap(r=>[r.x,r.x+r.w]))].sort((a,b)=>a-b);
    let result=0;
    for(let i=1;i<edges.length;i++){
      const x0=edges[i-1], x1=edges[i], mid=(x0+x1)/2;
      const a=rects.filter(r=>r.x<=mid&&mid<r.x+r.w).map(r=>[r.y,r.y+r.h]).sort((p,q)=>p[0]-q[0]);
      let lo=0,hi=0,total=0;
      for(const [l,h] of a){
        if(l>hi){ total+=hi-lo;lo=l;hi=h; } else hi=Math.max(hi,h);
      }
      total+=hi-lo;
      result+=(x1-x0)*total;
    }
    return result;
  }
  function wallResult(room,index) {
    const breadth = index%2 ? room.width : room.length;
    const height=room.height;
    const batchId=room.overrides[index] || room.batch;
    const cuts=room.openings.filter(r=>r.wall===index);
    if(!isNum(breadth,.1,30)||!isNum(height,.1,10)){
      return {index,breadth,height,batchId,cuts:[],openingTotal:cuts.length,issues:['Enter a valid wall width and room height.']};
    }
    const valid=[], issues=[];
    for(const [i,r] of cuts.entries()){
      if(!isNum(r.x,0,30)||!isNum(r.y,0,10)||!isNum(r.w,.01,30)||!isNum(r.h,.01,10)||r.x+r.w>breadth+1e-9||r.y+r.h>height+1e-9){
        issues.push((r.name.trim()||'Opening '+(i+1))+' does not fit this wall.'); continue;
      }
      valid.push(r);
    }
    const union=unionArea(valid), sum=valid.reduce((s,r)=>s+r.w*r.h,0);
    const gross=breadth*height, net=Math.max(0,gross-union);
    return {index,breadth,height,batchId,cuts:valid,openingTotal:cuts.length,issues,overlap:sum-union>pauseArea,gross,removed:union,net:net<pauseArea?0:net};
  }

  // Exact unbounded whole-tin optimizer on an integer-milliliter, integer-cent grid.
  // Removing any tin from a basket at or beyond target+maxTin keeps it feasible,
  // at lower price or lower surplus, so no optimal basket lies outside the bound.
  function bestBasket(needMl,tins) {
    if(!Number.isSafeInteger(needMl)||needMl<0||needMl>LIMITS.targetMl) return {error:'The basket search supports up to 300 L still needed per paint batch.'};
    if(!needMl) return {volumeMl:0,costCents:0,counts:tins.map(()=>0),excessMl:0};
    if(!tins.length) return {error:'Add tin sizes and prices to find a shopping mix.'};
    if(tins.length>LIMITS.tins||tins.some(t=>!Number.isInteger(t.ml)||!isNum(t.ml,50,LIMITS.tinMl)||!Number.isInteger(t.cents)||!isNum(t.cents,0,10000000))){
      return {error:'Each tin needs a size of 0.05–50 L and a price of 0–100,000.'};
    }
    const stride=tins.reduce((a,t)=>gcd(a,t.ml),0);
    const sizes=tins.map(t=>t.ml/stride);
    const target=Math.ceil(needMl/stride), end=target+Math.max(...sizes)-1;
    const price=new Float64Array(end+1).fill(Infinity);
    const count=new Uint32Array(end+1);
    const via=new Int8Array(end+1).fill(-1);
    price[0]=0;
    for(let v=1;v<=end;v++){
      for(let i=0;i<tins.length;i++){
        const from=v-sizes[i];
        if(from<0||!Number.isFinite(price[from])) continue;
        const p=price[from]+tins[i].cents, n=count[from]+1;
        if(p<price[v]||(p===price[v]&&n<count[v])) { price[v]=p;count[v]=n;via[v]=i; }
      }
    }
    let best=-1;
    for(let v=target;v<=end;v++) if(Number.isFinite(price[v])&&(best<0||price[v]<price[best])) best=v;
    if(best<0) return {error:'No feasible whole-tin mix.'};
    const counts=tins.map(()=>0);
    for(let v=best;v>0;){ const i=via[v]; counts[i]++; v-=sizes[i]; }
    return {volumeMl:best*stride,costCents:price[best],counts,excessMl:best*stride-needMl};
  }

  const validOnHand = ml => Number.isSafeInteger(ml) && isNum(ml,0,LIMITS.onHandMl);

  // Parse the exact decimal the user measured; rounding a binary float first can
  // credit a milliliter they do not possess (e.g. 4.99999999999999 liters).
  function readOnHand(raw,system){
    if(raw==='') return 0;
    if(typeof raw!=='string'||raw.length>80||!['metric','imperial'].includes(system)) return null;
    const m=/^\+?(\d*)(?:\.(\d*))?(?:e([+-]?\d+))?$/i.exec(raw);
    if(!m||!(m[1]||m[2])) return null;
    const digits=(m[1]+(m[2]||'')).replace(/^0+/,''); if(!digits) return 0;
    // One US gallon = 3785.411784 milliliters, exactly.
    const power=Number(m[3]||0)-(m[2]?.length||0)-(system==='imperial'?6:0);
    if(power>6) return null;
    if(power < -100) return 0; // At most 80 significant digits, so below one mL.
    let num=BigInt(digits)*(system==='imperial'?3785411784n:1000n), den=1n;
    if(power>=0) num*=10n**BigInt(power); else den=10n**BigInt(-power);
    return num>BigInt(LIMITS.onHandMl)*den?null:Number(num/den);
  }

  function evaluate(data) {
    const rooms=data.rooms.map(room=>({room,walls:WALLS.map((_,i)=>wallResult(room,i))}));
    const batches=data.batches.map(batch=>({batch,walls:0,gross:0,removed:0,net:0,issues:[]}));
    const map=new Map(batches.map(b=>[b.batch.id,b]));
    for(const r of rooms) for(const w of r.walls) {
      const b=map.get(w.batchId); b.walls++;
      if(w.issues.length) b.issues.push((r.room.name.trim()||'Unnamed room')+' / '+WALLS[w.index]+': '+w.issues.join(' '));
      else {b.gross+=w.gross;b.removed+=w.removed;b.net+=w.net;}
    }
    for(const b of batches){
      if(!b.walls) continue;
      const {coverage,coats,reserve,onHandMl,tins}=b.batch;
      if(!validOnHand(onHandMl)) b.issues.push('Enter usable paint on hand from 0 to 300 L, in whole milliliters.');
      if(!isNum(coverage,.1,500)||!Number.isInteger(coats)||!isNum(coats,1,8)||!isNum(reserve,0,100)){
        b.issues.push('Set the coverage, 1–8 whole coats, and 0–100% reserve.');
      }
      if(!b.issues.length){
        b.need=b.net*coats*(1+reserve/100)/coverage;
        b.needMl=Math.max(0,Math.ceil(b.need*1000-1e-8));
        // One credit per color/finish after combining rooms, coats and reserve.
        b.usedMl=Math.min(onHandMl,b.needMl);
        b.shortMl=b.needMl-b.usedMl;
        b.basket=bestBasket(b.shortMl,tins);
        if(!b.basket.error) b.leftMl=onHandMl-b.usedMl+b.basket.excessMl;
      }
    }
    return {rooms,batches};
  }

  function normalize(project){
    if(!project||typeof project!=='object'||![1,2].includes(project.version)||!Array.isArray(project.rooms)||!Array.isArray(project.batches)||!project.batches.length||project.batches.length>LIMITS.batches||!project.rooms.length||project.rooms.length>LIMITS.rooms) throw Error('This is not a supported Wallbatch project.');
    const makeName=(value,max)=>typeof value==='string'? value.replace(/[\x00-\x1f\x7f]/g,' ').slice(0,max):'';
    const id=value=>{ if(typeof value!=='string'||!/^[-a-zA-Z0-9_]{1,24}$/.test(value)) throw Error('A project identifier is invalid.'); return value; };
    const batches=project.batches.map(b=>{
      if(!b||!Array.isArray(b.tins)||b.tins.length>LIMITS.tins||b.tins.some(t=>!t||typeof t!=='object')) throw Error('A tin list is invalid.');
      return {id:id(b.id),name:makeName(b.name,50),color:SWATCHES.includes(b.color)?b.color:SWATCHES[0],coverage:numberOrNull(b.coverage),coats:numberOrNull(b.coats),reserve:numberOrNull(b.reserve),onHandMl:project.version===1?0:numberOrNull(b.onHandMl),tins:b.tins.map(v=>({ml:numberOrNull(v.ml),cents:numberOrNull(v.cents)}))};
    });
    const ids=new Set(batches.map(b=>b.id));
    if(ids.size!==batches.length) throw Error('The file repeats a paint batch identifier.');
    const rooms=project.rooms.map(r=>{
      if(!r||!Array.isArray(r.overrides)||r.overrides.length!==4||!ids.has(r.batch)||!r.overrides.every(x=>x===null||ids.has(x))||!Array.isArray(r.openings)||r.openings.length>LIMITS.openings) throw Error('A room or its batch assignment is invalid.');
      return {id:id(r.id),name:makeName(r.name,50),length:numberOrNull(r.length),height:numberOrNull(r.height),width:numberOrNull(r.width),batch:r.batch,overrides:r.overrides.slice(),openings:r.openings.map(v=>{
        if(!v||!Number.isInteger(v.wall)||v.wall<0||v.wall>3) throw Error('An opening points to an invalid wall.');
        return {name:makeName(v.name,40),wall:v.wall,x:numberOrNull(v.x),y:numberOrNull(v.y),w:numberOrNull(v.w),h:numberOrNull(v.h)};
      })};
    });
    if(new Set(rooms.map(r=>r.id)).size!==rooms.length) throw Error('The file repeats a room identifier.');
    return {version:2,unit:project.unit==='imperial'?'imperial':'metric',currency:CURRENCIES.includes(project.currency)?project.currency:'USD',batches,rooms};
  }

  function csv(data,results) {
    // Leading apostrophe neutralizes spreadsheet formulas in user-controlled names.
    const field = value => {
      let text=String(value);
      if(/^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(text)) text="'"+text;
      return '"'+text.replace(/"/g,'""')+'"';
    };
    const rows=[['Batch','Net area m²','Coats','Required L','Tin L','Unit price','Currency','Quantity','Line total','Batch bought L','Batch spare L','Usable on hand L','Used from stock L','Still needed L','Left after plan L']];
    const used=results.batches.filter(b=>b.walls>0);
    if(!used.length||used.some(b=>b.issues.length||b.basket?.error)) throw Error('Complete all used batches before exporting.');
    for(const b of used) {
      const liters=ml=>(ml/1000).toFixed(3);
      const row=(tin,n)=>[b.batch.name,b.net.toFixed(3),b.batch.coats,liters(b.needMl),
        tin?liters(tin.ml):'',tin?(tin.cents/100).toFixed(2):'',data.currency,n,(n*(tin?.cents??0)/100).toFixed(2),
        liters(b.basket.volumeMl),liters(b.basket.excessMl),liters(b.batch.onHandMl),liters(b.usedMl),liters(b.shortMl),liters(b.leftMl)];
      if(!b.basket.volumeMl) rows.push(row(null,0)); // Keep fully stocked batches visible in the audit.
      else b.basket.counts.forEach((n,i)=>{if(n)rows.push(row(b.batch.tins[i],n));});
    }
    return rows.map(r=>r.map(field).join(',')).join('\r\n')+'\r\n';
  }
  return {WALLS,CURRENCIES,SWATCHES,LIMITS,UNIT,newId,empty,demo,validOnHand,readOnHand,unionArea,wallResult,bestBasket,evaluate,normalize,csv};
})();
if(typeof module!=='undefined'&&module.exports) module.exports=Wallbatch;
