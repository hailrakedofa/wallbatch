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
  assert.throws(()=>W.normalize({...W.demo(),version:2}),/not a supported/);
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
