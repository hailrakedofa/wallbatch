'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const W=require('../src/core.cjs');
const close=(a,b,e=1e-8)=>assert.ok(Math.abs(a-b)<e,a+' != '+b);
const stock=(ml,cents)=>({ml,cents});
function rng(seed){return bound=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%bound;};}
test('demo totals, accent assignment, exact stock baskets, and ceiling to mL',()=>{
  const v=W.evaluate(W.demo());
  const [a,b]=v.batches;
  close(a.net,65.115);close(b.net,8.675);close(a.net+b.net,73.79);
  close(a.need,14.3253);close(b.need,1.9085);
  assert.equal(a.needMl,14326); assert.equal(b.needMl,1909);
  assert.deepEqual(a.basket,{volumeMl:15000,costCents:16700,counts:[0,0,1,1],excessMl:674});
  assert.deepEqual(b.basket,{volumeMl:2000,costCents:3200,counts:[2,0,0],excessMl:91});
  assert.equal(v.rooms[1].walls[0].batchId,'b2');
});
test('union subtracts overlap, containment, duplicates, and touching only once',()=>{
  const rect=(x,y,w,h)=>({x,y,w,h});
  close(W.unionArea([rect(0,0,2,2),rect(1,1,2,2),rect(2,2,.5,.5),rect(3,1,1,2),rect(0,0,2,2)]),9);
  close(W.unionArea([]),0);
});
test('rectangle sweep agrees with independent occupied-cell oracle across 2500 cases',()=>{
  const next=rng(16661);
  for(let i=0;i<2500;i++){
    const rects=Array.from({length:next(9)},()=>{const x=next(10),y=next(10);return {x,y,w:1+next(10-x),h:1+next(10-y)};});
    let n=0;
    for(let x=0;x<10;x++)for(let y=0;y<10;y++)n+=Number(rects.some(r=>x>=r.x&&x<r.x+r.w&&y>=r.y&&y<r.y+r.h));
    assert.equal(W.unionArea(rects),n);
  }
});
test('overlap warning accompanies exact net wall area',()=>{
  const d=W.demo(),r=d.rooms[0];
  r.openings.push({...r.openings[0],name:'Duplicate window'});
  const w=W.wallResult(r,0);
  assert.equal(w.overlap,true);
  close(w.removed,2.16);
  close(w.net,10.32);
});
test('outside opening stops only its assigned batch; other batches remain calculable',()=>{
  const d=W.demo(); d.rooms[1].openings[0].x=3.0;
  const [a,b]=W.evaluate(d).batches;
  assert.ok(a.basket);
  assert.equal(b.basket,undefined);
  assert.match(b.issues[0],/Studio \/ North: Studio window does not fit/);
  assert.throws(()=>W.csv(d,W.evaluate(d)),/Complete all/);
});
test('touching boundaries and full-wall opening permit zero net with no stock',()=>{
  const d=W.empty();Object.assign(d.rooms[0],{length:3,width:2,height:2.5});
  const r=d.rooms[0];r.openings=[{name:'Full wall opening',x:0,y:0,w:3,h:2.5,wall:0}];
  assert.equal(W.wallResult(r,0).net,0);
  assert.deepEqual(W.bestBasket(0,[]),{volumeMl:0,costCents:0,counts:[],excessMl:0});
});
test('unit conversions preserve underlying calculation',()=>{
  const d=W.demo(), v=W.evaluate(d).batches[0].need;
  d.unit='imperial';close(W.evaluate(d).batches[0].need,v);close(W.UNIT.imperial.area,W.UNIT.imperial.length**2);
});
test('cheapest basket can prefer larger surplus, then least surplus and fewest tins on ties',()=>{
  assert.deepEqual(W.bestBasket(900,[stock(600,750),stock(1200,100)]).counts,[0,1]);
  assert.equal(W.bestBasket(990,[stock(1000,900),stock(1250,900)]).volumeMl,1000);
  assert.deepEqual(W.bestBasket(990,[stock(500,300),stock(1000,600)]).counts,[0,1]);
  assert.equal(W.bestBasket(930,[stock(200,0),stock(1000,0)]).counts[1],1);
  assert.equal(W.bestBasket(4000,[stock(6000,850)]).volumeMl,6000);
});
test('whole-tin optimizer matches independent bounded basket enumeration for 1,800 stock sets',()=>{
  const rand=rng(55903);
  for(let i=0;i<1800;i++){
    const target=1+rand(27), tins=Array.from({length:1+rand(4)},()=>stock((1+rand(11))*50,rand(55)));
    let best;
    const go=(j,price,qty,count)=>{
      if(j===tins.length){
        if(qty>=target&&(!best||price<best.price||(price===best.price&&(qty<best.qty||(qty===best.qty&&count<best.count)))))best={price,qty,count};
        return;
      }
      const size=tins[j].ml/50;
      const lim=Math.ceil(target/size);
      for(let k=0;k<=lim;k++)go(j+1,price+k*tins[j].cents,qty+k*size,count+k);
    };
    go(0,0,0,0);
    const actual=W.bestBasket(target*50,tins);
    assert.deepEqual({price:actual.costCents,qty:actual.volumeMl/50,count:actual.counts.reduce((s,n)=>s+n,0)},best);
    assert.equal(actual.counts.reduce((s,n,j)=>s+n*tins[j].ml,0),actual.volumeMl);
  }
});
test('basket limits and incomplete data have actionable errors',()=>{
  assert.match(W.bestBasket(300001,[stock(800,400)]).error,/300 L/);
  assert.match(W.bestBasket(80,[]).error,/Add tin/);
  assert.match(W.bestBasket(1,[stock(49,500)]).error,/0.05/);
  assert.match(W.bestBasket(1,[stock(50,null)]).error,/price/);
  assert.match(W.bestBasket(1,[stock(50,1.001)]).error,/price/);
  assert.ok(W.evaluate(W.empty()).batches[0].issues.length);
});
test('malformed project references and excess lists are rejected, while draft empties are allowed',()=>{
  const d=W.demo();d.rooms[1].overrides[2]='unknown';
  assert.throws(()=>W.normalize(d),/assignment/);
  assert.throws(()=>W.normalize({...W.demo(),version:3}),/not a supported/);
  assert.throws(()=>W.normalize({...W.demo(),rooms:Array(13).fill({})}),/not a supported/);
  assert.deepEqual(W.normalize(W.empty()),W.empty());
  assert.deepEqual(W.normalize(JSON.parse(JSON.stringify(W.demo()))),W.demo());
});
test('generated CSV has batch totals and neutralizes formula-like names',()=>{
  const d=W.demo(); d.batches[0].name='  =CHOOSE(1,"x")';
  const s=W.csv(d,W.evaluate(d));
  assert.equal(s.split('\r\n').filter(Boolean).length,4);
  assert.ok(s.includes(`"'  =CHOOSE(1,""x"")"`));
  assert.match(s,/"5\.000","61\.00","USD","1"/);
  assert.match(s,/"10\.000","106\.00","USD","1"/);
  assert.match(s,/"2","32\.00","2\.000","0\.091"/);
});

test('credit is taken once per paint batch after pooled wall area, coats and reserve',()=>{
  const d=W.demo();d.batches[0].onHandMl=5000;
  const [juniper,stone]=W.evaluate(d).batches;
  assert.deepEqual([juniper.needMl,juniper.usedMl,juniper.shortMl,juniper.basket.volumeMl,juniper.leftMl],[14326,5000,9326,10000,674]);
  assert.deepEqual(juniper.basket.counts,[0,0,0,1]);assert.equal(juniper.basket.costCents,10600);
  assert.equal(stone.usedMl,0);assert.equal(stone.basket.costCents,3200);
});
test('stock input is an exact floor, not an optimistic decimal or float rounding',()=>{
  for(const [raw,ml] of [['',0],['000.050',50],['2e-3',2],['1.001',1001],['4.99999999999999',4999],['1e-99',0],['300',300000],['300.00000000000001',null],['1e99999',null],['Infinity',null],['-0.1',null],['.',null],['1_0',null],['7'.repeat(81),null]]){
    assert.equal(W.readOnHand(raw,'metric'),ml,raw);
  }
  for(const [raw,ml] of [['.5',1892],['1e0',3785],['.26417205235',999],['.26417205236',1000],['80',null]]) assert.equal(W.readOnHand(raw,'imperial'),ml,raw);
  assert.equal(W.readOnHand('1','unknown'),null);
});
test('fully covered and zero-net batches need no purchasable tins; excess stock remains local',()=>{
  const d=W.demo();Object.assign(d.batches[0],{onHandMl:15000,tins:[]});
  let [j,s]=W.evaluate(d).batches;
  assert.deepEqual([j.usedMl,j.shortMl,j.basket.costCents,j.basket.volumeMl,j.leftMl],[14326,0,0,0,674]);
  assert.equal(s.shortMl,1909);
  d.batches[0].onHandMl=14325;
  assert.equal(W.evaluate(d).batches[0].shortMl,1);
  assert.match(W.evaluate(d).batches[0].basket.error,/Add tin/);
  const z=W.empty();Object.assign(z.rooms[0],{length:1,width:1,height:1,openings:W.WALLS.map((_,wall)=>({wall,name:'Opening',x:0,y:0,w:1,h:1}))});
  Object.assign(z.batches[0],{coverage:10,onHandMl:1234});
  j=W.evaluate(z).batches[0];assert.deepEqual([j.needMl,j.usedMl,j.shortMl,j.leftMl],[0,0,0,1234]);
});
test('version 1 files migrate with zero stock; version 2 preserves integer stock and invalid drafts',()=>{
  const old=W.demo();old.version=1;old.batches.forEach(b=>delete b.onHandMl);
  const migrated=W.normalize(JSON.parse(JSON.stringify(old)));
  assert.equal(migrated.version,2);assert.deepEqual(migrated.batches.map(b=>b.onHandMl),[0,0]);assert.equal(W.evaluate(migrated).batches[0].basket.costCents,16700);
  migrated.batches[0].onHandMl=1184;
  const copy=W.normalize(JSON.parse(JSON.stringify(migrated)));assert.equal(copy.batches[0].onHandMl,1184);
  for(const x of [null,-1,0.5,300001,'5000',undefined]){
    migrated.batches[0].onHandMl=x;
    const re=W.normalize(JSON.parse(JSON.stringify(migrated))), v=W.evaluate(re);
    assert.match(v.batches[0].issues.join(' '),/paint on hand/i);
    assert.throws(()=>W.csv(re,v),/Complete/);
  }
});
test('shopping CSV accounts for existing stock even when no tin line is needed',()=>{
  const d=W.demo();Object.assign(d.batches[0],{onHandMl:15000,tins:[]});
  const lines=W.csv(d,W.evaluate(d)).trimEnd().split('\r\n');
  const cells=line=>line.slice(1,-1).split('","');
  assert.deepEqual(cells(lines[0]).slice(-4),['Usable on hand L','Used from stock L','Still needed L','Left after plan L']);
  assert.equal(lines.length,3);
  assert.deepEqual(cells(lines[1]),['Juniper · matte','65.115','2','14.326','','','USD','0','0.00','0.000','0.000','15.000','14.326','0.000','0.674']);
  assert.deepEqual(cells(lines[2]).slice(-4),['0.000','0.000','1.909','0.091']);
});
test('300 L purchase search applies to the shortfall, and cannot hide invalid surfaces',()=>{
  const d=W.empty();Object.assign(d.rooms[0],{length:25,width:25,height:3});
  Object.assign(d.batches[0],{coats:2,coverage:1,reserve:0,onHandMl:300000,tins:[{ml:50000,cents:1000}]});
  let b=W.evaluate(d).batches[0];assert.equal(b.needMl,600000);assert.equal(b.shortMl,300000);assert.equal(b.basket.volumeMl,300000);
  d.batches[0].onHandMl--;b=W.evaluate(d).batches[0];assert.match(b.basket.error,/300 L/);
  d.rooms[0].length=null; b=W.evaluate(d).batches[0];assert.ok(b.issues.length);assert.equal(b.basket,undefined);
});
test('milliliter boundary, mass balance and optimizer result hold across 1,800 inventory cases',()=>{
  const next=rng(92734),d=W.demo(),base=W.evaluate(d).batches[0];
  for(let i=0;i<1800;i++){
    const amount=i<5?[0,base.needMl-1,base.needMl,base.needMl+1,300000][i]:next(32001);
    d.batches[0].onHandMl=amount;
    const b=W.evaluate(d).batches[0], expected=W.bestBasket(Math.max(0,14326-amount),d.batches[0].tins);
    assert.deepEqual(b.basket,expected);assert.equal(b.usedMl,Math.min(amount,14326));
    assert.equal(b.needMl,b.usedMl+b.shortMl);assert.equal(b.leftMl,amount+b.basket.volumeMl-b.needMl);
  }
});
