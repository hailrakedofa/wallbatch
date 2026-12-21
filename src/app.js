'use strict';
(() => {
  const { WALLS,CURRENCIES,SWATCHES,LIMITS,UNIT,newId,empty,demo,validOnHand,readOnHand,evaluate,normalize,csv }=Wallbatch;
  const SWATCH_NAMES=['Juniper','Limestone','Harbor blue','Clay','Iris','Moss','Ochre','Coral'];
  const $=id=>document.getElementById(id);
  const on=(id,event,fn)=>$(id).addEventListener(event,fn);
  const esc=text=>String(text??'').replace(/[&<>"']/g,s=>({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[s]));
  const fmt=(n,max=2,min=0)=>new Intl.NumberFormat('en',{maximumFractionDigits:max,minimumFractionDigits:min}).format(n);
  const money=(cents)=>new Intl.NumberFormat('en',{style:'currency',currency:data.currency,currencyDisplay:'narrowSymbol',minimumFractionDigits:2,maximumFractionDigits:2}).format(cents/100);
  let data=demo(), activeRoom=data.rooms[0].id, activeBatch=data.batches[0].id, view='rooms', dirty=false, frame=0;
  let current;
  const unit=()=>UNIT[data.unit];
  const room=()=>data.rooms.find(r=>r.id===activeRoom);
  const batch=()=>data.batches.find(b=>b.id===activeBatch);
  const displayName=(x,desc)=>x?.name?.trim()||desc;
  const textAttr=(value)=>esc(value);
  const dim=(v)=>fmt(v/unit().length,3);
  const area=(v)=>fmt(v/unit().area,2)+' '+unit().areaLabel;
  const volume=(ml,roundUp=false)=>{
    const qty=ml/1000/unit().volume;
    return fmt(roundUp?Math.max(0,Math.ceil(qty*1000-1e-10))/1000:qty,3)+' '+unit().volLabel;
  };
  const swatch=(color)=>'<i aria-hidden="true" class="swatch" style="--swatch-color:'+color+'"></i>';
  function field(id,label,val,opt={}){
    const {step='any',desc='',text=false,maxlength=50,placeholder='',min=0,type='',scale=1}=opt;
    const display=text?val:(val==null?'':String(Number((val/scale).toPrecision(9))));
    return '<div class="field"><label for="'+id+'">'+label+'</label><input id="'+id+'" '+(text?'type="text" maxlength="'+maxlength+'"':'type="number" inputmode="decimal" min="'+min+'" step="'+step+'"')+' value="'+textAttr(display)+'" data-change="'+id+'" '+(type?'data-kind="'+type+'"':'')+' '+(placeholder?'placeholder="'+textAttr(placeholder)+'"':'')+' '+(desc?'aria-describedby="'+desc+'"':'')+'></div>';
  }
  function select(id,label,value,opts){
    return '<div class="field"><label for="'+id+'">'+label+'</label><select id="'+id+'" data-change="'+id+'">'+opts.map(([key,name])=>'<option value="'+textAttr(key)+'" '+(String(key)===String(value??'')?'selected':'')+'>'+esc(name)+'</option>').join('')+'</select></div>';
  }
  const batchOpts=()=>data.batches.map((b,i)=>[b.id,displayName(b,'Paint batch '+(i+1))]);
  const btn=(key,label,style='outline',extra='')=>'<button type="button" data-action="'+key+'" class="button '+style+'" '+extra+'>'+label+'</button>';
  function chips(list,active,action,fallback,tinted=false){
    return '<div class="switches" role="group" aria-label="'+(tinted?'Paint batches':'Rooms')+'">'+list.map((item,i)=>'<button type="button" aria-pressed="'+(item.id===active)+'" data-action="'+action+'" data-id="'+item.id+'">'+(tinted?swatch(item.color):'')+esc(displayName(item,fallback+' '+(i+1)))+'</button>').join('')+'</div>';
  }
  function paintEditor(){
    const b=batch(), ix=data.batches.indexOf(b), u=unit();
    const restricted=data.batches.length<=1||data.rooms.some(r=>r.batch===b.id||r.overrides.includes(b.id));
    return '<div class="section-row"><h3>Paint batches</h3>'+btn('add-batch','+ Batch','outline',data.batches.length>=LIMITS.batches?'disabled':'')+'</div>'
      +chips(data.batches,activeBatch,'pick-batch','Batch',true)
      +field('batch-name','Batch name (color + finish)',b.name,{text:true,placeholder:'Example: Sage · eggshell'})
      +'<fieldset><legend>Paint swatch</legend><div class="swatches">'+SWATCHES.map((s,i)=>'<button type="button" data-action="paint-color" data-id="'+i+'" aria-label="'+SWATCH_NAMES[i]+'" aria-pressed="'+(s===b.color)+'"><span style="--swatch-color:'+s+'"></span></button>').join('')+'</div></fieldset>'
      +'<div class="grid three">'+field('batch-coverage','Coverage ('+u.rateLabel+')',b.coverage,{scale:u.rate,min:0,desc:'coverage-help'})+field('batch-coats','Coats',b.coats,{min:1,step:1})+field('batch-reserve','Reserve (%)',b.reserve)+'</div>'
      +'<p id="coverage-help" class="small">Use the manufacturer’s spread rate for one coat. Keep each color and finish in its own batch.</p>'
      +'<div class="inventory-box">'+field('batch-on-hand','Usable paint on hand ('+u.volLabel+')',b.onHandMl||null,{scale:u.volume*1000,placeholder:'0',desc:'inventory-help'})
      +'<p class="small" id="inventory-help">Optional. Count only usable paint of this exact color and finish, across all rooms. Rounded down to whole milliliters.</p>'
      +'<p class="order-note" id="inventory-error" hidden>Enter 0–300 L of usable paint (up to 79.2516 US gal).</p></div>'
      +'<div class="subbox"><div class="section-row"><h3>Stock &amp; prices</h3>'+btn('add-tin','+ Tin','outline',b.tins.length>=LIMITS.tins?'disabled':'')+'</div>'
      +'<p class="small">Use actual tins you can buy. The planner minimizes cost, then spare paint and tin count.</p>'
      +b.tins.map((t,i)=>'<div class="stock"><div class="section-row"><h4>Tin '+(i+1)+'</h4><button type="button" class="icon-btn" data-action="remove-tin" data-id="'+i+'" aria-label="Remove tin '+(i+1)+'">×</button></div><div class="grid two">'+
       field('tin-'+i+'-ml','Tin '+(i+1)+' size ('+u.volLabel+')',t.ml,{scale:u.volume*1000})+
       field('tin-'+i+'-cents','Tin '+(i+1)+' price ('+data.currency+')',t.cents,{scale:100})+'</div></div>').join('')
      +(b.tins.length?'':'<p class="small">No stock entered yet. You can still calculate how much paint you need.</p>')
      +'</div>'
      +'<button type="button" class="text-btn" data-action="remove-batch" '+(restricted?'disabled':'')+'>Remove batch '+(ix+1)+'</button>'
      +(restricted?'<p class="small">Only an unassigned batch can be removed.</p>':'');
  }
  function roomsEditor(){
    const r=room(), u=unit(), opts=batchOpts();
    return '<div class="section-row"><h3>Rooms</h3>'+btn('add-room','+ Room','outline',data.rooms.length>=LIMITS.rooms?'disabled':'')+'</div>'
      +chips(data.rooms,activeRoom,'pick-room','Room')
      +field('room-name','Room name',r.name,{text:true,placeholder:'Example: Studio'})
      +'<div class="grid three">'+['length','width','height'].map(k=>field('room-'+k,k[0].toUpperCase()+k.slice(1)+' ('+u.lenLabel+')',r[k],{scale:u.length,min:0})).join('')+'</div>'
      +select('room-batch','Default paint batch',r.batch,opts)
      +'<details class="subbox"><summary class="section-row">'+(r.overrides.some(Boolean)?'Wall-specific batches · assigned':'Wall-specific batches')+'</summary><div class="grid two">'+WALLS.map((w,i)=>select('wall-'+i,w+' batch',r.overrides[i],[['','Use default'],...opts])).join('')+'</div><p class="small">Use this for accent walls. The default applies to walls without an override.</p></details>'
      +'<div class="subbox"><div class="section-row"><h3>Doors &amp; windows</h3>'+btn('add-opening','+ Opening','outline',r.openings.length>=LIMITS.openings?'disabled':'')+'</div>'
      +'<p class="small">Offsets are from the left edge and floor as you face that wall.</p>'
      +r.openings.map((o,i)=>'<div class="opening"><div class="section-row"><h4>Opening '+(i+1)+'</h4><button type="button" class="icon-btn" data-action="remove-opening" data-id="'+i+'" aria-label="Remove opening '+(i+1)+'">×</button></div><div class="grid two">'+
        field('opening-'+i+'-name','Name',o.name,{text:true,maxlength:40,placeholder:'Door or window'})+
        select('opening-'+i+'-wall','Wall',o.wall,WALLS.map((w,j)=>[j,w]))+
        [['w','Width'],['h','Height'],['x','Left offset'],['y','Floor offset']].map(([k,l])=>field('opening-'+i+'-'+k,l+' ('+u.lenLabel+')',o[k],{scale:u.length})).join('')
        +'</div></div>').join('')
      +(r.openings.length?'':'<p class="small">No openings. The full rectangular wall areas will count.</p>')
      +'</div><button type="button" class="text-btn" data-action="remove-room" '+(data.rooms.length<=1?'disabled':'')+'>Remove this room</button>';
  }
  function wallSvg(w,b){
    const title=WALLS[w.index]+' wall elevation';
    if(w.gross===undefined) return '<svg class="wall-preview" viewBox="0 0 260 130" role="img" aria-label="'+title+': needs dimensions"><path d="M27 20H231V110H27Z" stroke="#788f7d" fill="none" stroke-dasharray="4 4"/><text x="129" y="68" text-anchor="middle" font-size="10" fill="#465e51">Enter room dimensions</text></svg>';
    const ratio=Math.min(210/w.breadth,91/w.height);
    const dW=w.breadth*ratio,dH=w.height*ratio,x=130-dW/2,y=63-dH/2;
    const pat='cutPattern'+w.index;
    return '<svg role="img" aria-label="'+esc(title)+': '+esc(dim(w.breadth)+' by '+dim(w.height)+' '+unit().lenLabel+'. '+w.cuts.length+' valid openings.')+'" class="wall-preview" viewBox="0 0 260 130"><defs><pattern id="'+pat+'" x="0" y="0" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="5" height="5" fill="#f8f7ef"/><line x1="1" y1="0" x2="1" y2="5" stroke="#8ca295" stroke-width="1"/></pattern></defs>'
      +'<path d="M'+x+' '+(y+dH+10)+'h'+dW+'" fill="none" stroke="#748579" stroke-width=".7"/><path d="M'+x+' '+(y+dH+7)+'v6m'+dW+' -6v6" stroke="#748579" stroke-width=".7"/>'
      +'<rect x="'+x+'" y="'+y+'" width="'+dW+'" height="'+dH+'" rx="1" fill="'+b.color+'" fill-opacity=".72" stroke="#4e6058" stroke-width=".7"/>'
      +w.cuts.map((c)=>'<rect x="'+(x+c.x*ratio)+'" y="'+(y+dH-(c.y+c.h)*ratio)+'" width="'+c.w*ratio+'" height="'+c.h*ratio+'" fill="url(#'+pat+')" stroke="#425d4f" stroke-width=".8"><title>'+esc(c.name||'Opening')+'</title></rect>').join('')
      +'</svg>';
  }
  function visuals(){
    const row=current.rooms.find(r=>r.room.id===activeRoom);
    const bad=row.walls.some(w=>w.issues.length), net=row.walls.reduce((s,w)=>s+(w.net||0),0);
    const batchMap=new Map(data.batches.map(b=>[b.id,b]));
    $('wall-visual').innerHTML='<div class="visual-top"><div><p class="small">Selected room</p><h3>'+esc(displayName(row.room,'Unnamed room'))+'</h3></div><span class="room-total">'+(bad?'Check inputs':area(net)+' net')+'</span></div>'
      +'<div class="wall-grid">'+row.walls.map(w=>{
        const b=batchMap.get(w.batchId);
        return '<figure class="wall-card '+(w.issues.length?'bad':'')+'"><figcaption><strong>'+WALLS[w.index]+'</strong><span class="mono">'+(w.issues.length?'CHECK':area(w.net))+'</span></figcaption>'+wallSvg(w,b)
          +'<div class="wall-meta"><span>'+swatch(b.color)+esc(displayName(b,'Unnamed batch'))+'</span><span>'+ (w.gross!==undefined?esc(dim(w.breadth)+' × '+dim(w.height)+' '+unit().lenLabel):'—')+'</span></div>'
          +(w.issues.length||w.overlap?'<p class="wall-notes">'+esc(w.issues.join(' ')||(area(w.removed)+' excluded. Overlap counted once.'))+'</p>':'')+'</figure>';
      }).join('')+'</div><p class="small legend-note">Hatched areas are excluded. The schematic uses four individual wall views, not a floor plan.</p>';
    const summary=current.batches.filter(b=>b.walls);
    const total=summary.reduce((s,b)=>s+b.net,0);
    const valid=current.rooms.every(r=>r.walls.every(w=>!w.issues.length));
    $('hero-counts').innerHTML='<div class="hero-count"><strong>'+data.rooms.length+' / '+summary.length+'</strong><span>Rooms / used paint batches</span></div><div class="hero-count"><strong>'+ (valid?area(total):'Draft') +'</strong><span>Net wall area</span></div>';
  }
  function results(){
    visuals();
    const used=current.batches.filter(b=>b.walls);
    const ready=used.length>0&&used.every(b=>!b.issues.length&&!b.basket?.error);
    const totalCost=ready?used.reduce((s,b)=>s+b.basket.costCents,0):0;
    const totalMl=ready?used.reduce((s,b)=>s+b.basket.volumeMl,0):0;
    const stockInput=$('batch-on-hand');
    if(stockInput){
      const invalid=!validOnHand(batch().onHandMl);
      stockInput.setAttribute('aria-invalid',String(invalid));
      stockInput.setAttribute('aria-describedby',invalid?'inventory-help inventory-error':'inventory-help');
      $('inventory-error').hidden=!invalid;
    }
    $('export-order').disabled=!ready;
    $('order-results').innerHTML=
      '<div class="order-total"><span class="chart-kicker">'+(ready?esc(volume(totalMl)+' to buy'):'CHECK THE BATCHES')+'</span><strong>'+ (ready?esc(money(totalCost)+' '+data.currency):'Shopping list pending')+'</strong></div>'
      +'<div class="basket-grid">'+used.map(b=>{
        const parts=b.basket?.counts?.map((n,i)=>({n,t:b.batch.tins[i]})).filter(s=>s.n)||[];
        return '<article class="basket"><h3>'+swatch(b.batch.color)+esc(displayName(b.batch,'Unnamed batch'))+'</h3><p class="small">'+b.walls+' wall'+(b.walls===1?'':'s')+(b.issues.length?'':' · '+area(b.net)+' net')+'</p>'
          +(b.issues.length?'<p class="order-note">'+esc(b.issues[0])+(b.issues.length>1?' (+ '+(b.issues.length-1)+' more)':'')+'</p>':
            '<dl class="basket-figures"><div><dt>Need (incl. reserve)</dt><dd>'+volume(b.needMl,true)+'</dd></div>'
            +(b.batch.onHandMl?'<div><dt>Use from stock</dt><dd>'+volume(b.usedMl)+'</dd></div><div><dt>Still needed</dt><dd>'+volume(b.shortMl,true)+'</dd></div>':'')
            +(!b.basket?.error?'<div><dt>Buy whole tins</dt><dd>'+volume(b.basket.volumeMl)+'</dd></div><div><dt>Left after plan</dt><dd>'+volume(b.leftMl)+'</dd></div>':'')+'</dl>'
            +(b.basket?.error?'<p class="order-note">'+esc(b.basket.error)+'</p>':
              (parts.length?'<div class="basket-strip" aria-hidden="true">'+parts.map((p,i)=>'<span style="width:'+(100*p.n*p.t.ml/b.basket.volumeMl)+'%;--swatch-color:'+b.batch.color+';opacity:'+(i%2?'.63':'1')+'"></span>').join('')+'</div>':'')
              +(parts.length?'<ul class="purchase-list">'+parts.map(p=>'<li><span>'+p.n+' × '+volume(p.t.ml)+'</span><b>'+esc(money(p.n*p.t.cents))+'</b></li>').join('')+'</ul>':'')
              +(!parts.length?'<p class="small">'+(b.needMl?'Covered by paint on hand. No tins to buy.':'No paint needed for these walls.')+'</p>':'')))
          +'</article>';
      }).join('')+'</div>';
  }
  function compute(){
    current=evaluate(data); results();
  }
  function announce(message){
    const n=$('message'); n.hidden=false; n.textContent=message;
  }
  function render({keepDetails=false}={}){
    const details=keepDetails&&$('editor').querySelector('details')?.open;
    $('units').value=data.unit; $('currency').value=data.currency;
    $('editor').innerHTML=view==='rooms'?roomsEditor():paintEditor();
    if(details&&$('editor').querySelector('details')) $('editor').querySelector('details').open=true;
    document.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===view)));
    compute();
  }
  function schedule(){
    dirty=true;
    cancelAnimationFrame(frame);
    frame=requestAnimationFrame(compute);
  }
  function numeric(input,scale=1,round=false){
    if(input.value===''||!Number.isFinite(input.valueAsNumber)) return null;
    const v=Number((input.valueAsNumber*scale).toPrecision(13));
    return round?Math.round(v):v;
  }
  function nameInput(el,max=50){return el.value.replace(/[\x00-\x1f\x7f]/g,' ').slice(0,max);}
  function change(e){
    const el=e.target, key=el.dataset.change;
    if(!key)return;
    const u=unit();
    if(view==='rooms'){
      const r=room();
      if(key==='room-name')r.name=nameInput(el);
      else if(key==='room-batch')r.batch=el.value;
      else if(/^room-(length|width|height)$/.test(key))r[key.slice(5)]=numeric(el,u.length);
      else if(key.startsWith('wall-'))r.overrides[Number(key.slice(5))]=el.value||null;
      else if(key.startsWith('opening-')){
        const [,ix,k]=key.split('-'), o=r.openings[Number(ix)];
        if(k==='name')o.name=nameInput(el,40);
        else if(k==='wall')o.wall=Number(el.value);
        else o[k]=numeric(el,u.length);
      } else return;
      if(key==='room-name') $('editor').querySelector('[data-action="pick-room"][aria-pressed="true"]').textContent=displayName(r,'Unnamed room');
    } else {
      const b=batch();
      if(key==='batch-name'){
        b.name=nameInput(el);
        $('editor').querySelector('[data-action="pick-batch"][aria-pressed="true"]').innerHTML=swatch(b.color)+esc(displayName(b,'Unnamed batch'));
      }
      else if(key==='batch-on-hand'){
        b.onHandMl=el.validity.badInput?null:readOnHand(el.value,data.unit);
      }
      else if(key==='batch-coverage')b.coverage=numeric(el,u.rate);
      else if(key==='batch-coats'||key==='batch-reserve')b[key.slice(6)]=numeric(el);
      else if(key.startsWith('tin-')){
        const [,ix,k]=key.split('-'); b.tins[Number(ix)][k]=numeric(el,k==='ml'?u.volume*1000:100,true);
      } else return;
    }
    schedule();
  }
  function editClick(e){
    const el=e.target.closest('[data-action]'); if(!el)return;
    const a=el.dataset.action, id=el.dataset.id, r=room(), b=batch();
    let focus='';
    if(a==='pick-room'){activeRoom=id;render();$('editor').querySelector('[data-action="pick-room"][aria-pressed="true"]').focus();return;}
    if(a==='pick-batch'){activeBatch=id;render();$('editor').querySelector('[data-action="pick-batch"][aria-pressed="true"]').focus();return;}
    if(a==='add-room'&&data.rooms.length<LIMITS.rooms){
      activeRoom=newId('r',data.rooms);
      data.rooms.push({id:activeRoom,name:'New room',length:null,width:null,height:null,batch:data.batches[0].id,overrides:[null,null,null,null],openings:[]});
      focus='room-name';
    } else if(a==='remove-room'&&data.rooms.length>1){
      data.rooms=data.rooms.filter(x=>x.id!==activeRoom);activeRoom=data.rooms[0].id;focus='room-name';
    } else if(a==='add-batch'&&data.batches.length<LIMITS.batches){
      activeBatch=newId('b',data.batches);
      data.batches.push({id:activeBatch,name:'New paint batch',color:SWATCHES[data.batches.length%SWATCHES.length],coverage:null,coats:2,reserve:10,onHandMl:0,tins:[]});focus='batch-name';
    } else if(a==='remove-batch'&&data.batches.length>1&&!data.rooms.some(r=>r.batch===activeBatch||r.overrides.includes(activeBatch))){
      data.batches=data.batches.filter(x=>x.id!==activeBatch);activeBatch=data.batches[0].id;focus='batch-name';
    } else if(a==='paint-color'){
      b.color=SWATCHES[Number(id)];
    } else if(a==='add-opening'&&r.openings.length<LIMITS.openings){
      focus='opening-'+r.openings.length+'-name';r.openings.push({name:'',wall:0,x:0,y:0,w:null,h:null});
    } else if(a==='remove-opening'){
      r.openings.splice(Number(id),1);focus=r.openings.length?'opening-'+Math.min(Number(id),r.openings.length-1)+'-name':'room-name';
    } else if(a==='add-tin'&&b.tins.length<LIMITS.tins){
      focus='tin-'+b.tins.length+'-ml';b.tins.push({ml:null,cents:null});
    } else if(a==='remove-tin'){
      b.tins.splice(Number(id),1);focus=b.tins.length?'tin-'+Math.min(Number(id),b.tins.length-1)+'-ml':'batch-name';
    } else return;
    dirty=true;render({keepDetails:true});
    if(focus)$(focus)?.focus();
    if(a==='paint-color') $('editor').querySelector('[data-action="paint-color"][aria-pressed="true"]')?.focus();
  }
  function accept(next,msg){
    data=next; activeRoom=data.rooms[0].id;activeBatch=data.batches[0].id;view='rooms';dirty=false;render();announce(msg);
  }
  async function consent(action){
    if(!dirty) return true;
    const d=$('replace-dialog');
    $('replace-label').textContent=action;
    d.returnValue='cancel';
    const result=new Promise(resolve=>d.addEventListener('close',()=>resolve(d.returnValue==='replace'),{once:true}));
    d.showModal();
    return result;
  }
  function download(name,contents,type){
    const url=URL.createObjectURL(new Blob([contents],{type})), a=document.createElement('a'); a.href=url;a.download=name;
    document.body.append(a); a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
  }
  document.querySelector('main').insertAdjacentHTML('beforeend','<dialog id="replace-dialog" aria-labelledby="replace-title"><h2 id="replace-title">Replace the open plan?</h2><p id="replace-label">This replaces the current plan.</p><form method="dialog" class="actions"><button class="button outline" value="cancel" autofocus>Keep editing</button><button class="button export-btn" value="replace">Replace plan</button></form></dialog>');
  $('currency').innerHTML=CURRENCIES.map(c=>'<option value="'+c+'">'+c+'</option>').join('');
  document.querySelectorAll('[data-view]').forEach(b=>b.addEventListener('click',()=>{view=b.dataset.view;render();}));
  on('editor','input',e=>{if(e.target.tagName!=='SELECT')change(e);});
  on('editor','change',e=>{if(e.target.tagName==='SELECT')change(e);});
  on('editor','click',editClick);
  on('units','change',e=>{data.unit=e.target.value;dirty=true;render({keepDetails:true});});
  on('currency','change',e=>{data.currency=e.target.value;dirty=true;render({keepDetails:true});announce('Currency label changed. Prices were not converted.');});
  on('new-project','click',async()=>{if(await consent('A blank plan replaces your unsaved edits.'))accept(empty(),'Blank plan ready. Enter your first room’s dimensions.');});
  on('load-demo','click',async()=>{if(await consent('The example replaces your unsaved edits.'))accept(demo(),'Example restored. Open Studio to see the accent wall.');});
  on('open-project','click',()=>$('project-file').click());
  on('project-file','change',async e=>{
    const f=e.target.files?.[0];e.target.value='';if(!f)return;
    try{
      if(f.size>1024*1024)throw Error('Choose a Wallbatch JSON file under 1 MiB.');
      const next=normalize(JSON.parse(await f.text()));
      if(await consent('This file replaces your unsaved edits.'))accept(next,'Saved plan loaded.');
    }catch(error){announce('Could not open the plan. '+(error instanceof SyntaxError?'The file is not valid JSON.':error.message));}
  });
  on('save-project','click',()=>{download('paint-plan.wallbatch.json',JSON.stringify(data,null,2)+'\n','application/json');dirty=false;announce('Editable JSON plan saved.');});
  on('export-order','click',()=>{
    try {download('wallbatch-shopping.csv','\ufeff'+csv(data,evaluate(data)),'text/csv;charset=utf-8');announce('Shopping CSV saved. Quantities and prices are listed by batch.');}
    catch(error){announce(error.message);}
  });
  render();
})();
