/* CF-36: bounded local-save receipts and transaction/read-back checks.
 * No database opening, migrations, timers on load, record logging, cloud or telemetry.
 * Confirmation describes this read-back observation, not crash durability or backup. */
(function(root,factory){'use strict';var api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.CFStorageCF36=api;})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 var BUILD='12QW',MAX_ITEMS=5000,MAX_BYTES=64*1024*1024,MAX_NODES=250000;
 var FEATURES=['schedule','practice-results','practice-cycle','alarm-history','shift-reports','work-permits','custody-log','attachments','attachment-descriptions','learned-references','written-notes','suggestions','operating-experience','questions-asked','other-local-archive','brain-fallback'];
 function feature(x){return FEATURES.indexOf(x)>=0?x:'other-local-archive';}
 function label(db,store){var n=db&&db.name;
  if(n==='ClearforkSchedule')return 'schedule';if(n==='ClearforkOfficialTest')return 'official-test';
  if(n==='ClearforkPDFLib'||store==='pdfs')return 'attachments';
  if(/permit/i.test(n||'')||store==='permits')return 'work-permits';if(/shift.*report/i.test(n||'')||store==='reports')return 'shift-reports';
  if(/custody/i.test(n||''))return 'custody-log';
  return ({sched:'schedule',test:'official-test',custody:'custody-log',documents:'learned-references',memories:'written-notes',suggestions:'suggestions',operatingProfiles:'operating-experience',answers:'questions-asked'})[store]||'other-local-archive';
 }
 FEATURES.push('official-test');
 function plain(x){if(!x||Object.prototype.toString.call(x)!=='[object Object]')return false;var p=Object.getPrototypeOf(x);return p===null||Object.prototype.toString.call(p)==='[object Object]'&&Object.getPrototypeOf(p)===null;}
 function validKey(x){return typeof x==='string'&&x.length>0&&x.length<=512||typeof x==='number'&&Number.isFinite(x);}
 function inspect(value){var nodes=0,bytes=0,seen=new Set();function visit(v,depth){if(++nodes>MAX_NODES||depth>40)throw Error('RECORD_BOUNDS');
  if(v===null||v===undefined||typeof v==='boolean'||typeof v==='number'){bytes+=16;return;}
  if(typeof v==='string'){bytes+=v.length*2;if(bytes>MAX_BYTES)throw Error('RECORD_BOUNDS');return;}
  if(typeof v!=='object'||seen.has(v))throw Error('UNSUPPORTED_RECORD');seen.add(v);
  if(typeof Blob!=='undefined'&&v instanceof Blob){bytes+=v.size;}else if(v instanceof ArrayBuffer){bytes+=v.byteLength;}else if(ArrayBuffer.isView(v)){bytes+=v.byteLength;}else if(v instanceof Date){bytes+=16;}else{
   if(!Array.isArray(v)&&!plain(v))throw Error('UNSUPPORTED_RECORD');
   if(Object.getOwnPropertySymbols(v).length)throw Error('UNSUPPORTED_RECORD');Object.keys(v).forEach(function(k){var d=Object.getOwnPropertyDescriptor(v,k);if(!d||!Object.prototype.hasOwnProperty.call(d,'value')||['__proto__','prototype','constructor'].indexOf(k)>=0)throw Error('UNSUPPORTED_RECORD');bytes+=k.length*2;visit(d.value,depth+1);});
  }seen.delete(v);if(bytes>MAX_BYTES)throw Error('RECORD_BOUNDS');}
  visit(value,0);return {nodes:nodes,bytes:bytes};
 }
 function copy(value){inspect(value);if(typeof structuredClone==='function')return structuredClone(value);
  function c(v){if(v===null||typeof v!=='object')return v;if(v instanceof Date)return new Date(v.getTime());if(typeof Blob!=='undefined'&&v instanceof Blob)return v.slice(0,v.size,v.type);if(v instanceof ArrayBuffer)return v.slice(0);if(ArrayBuffer.isView(v))throw Error('CLONE_UNAVAILABLE');var out=Array.isArray(v)?[]:{};Object.keys(v).forEach(function(k){out[k]=c(v[k]);});return out;}return c(value);
 }
 async function equal(a,b){inspect(a);inspect(b);async function eq(x,y){if(Object.is(x,y))return true;if(x===null||y===null||typeof x!==typeof y||typeof x!=='object')return false;
  if(x instanceof Date||y instanceof Date)return x instanceof Date&&y instanceof Date&&Object.is(x.getTime(),y.getTime());
  if(typeof Blob!=='undefined'&&(x instanceof Blob||y instanceof Blob)){if(!(x instanceof Blob&&y instanceof Blob)||x.size!==y.size||x.type!==y.type)return false;return eq(await x.arrayBuffer(),await y.arrayBuffer());}
  if(x instanceof ArrayBuffer||y instanceof ArrayBuffer){if(!(x instanceof ArrayBuffer&&y instanceof ArrayBuffer)||x.byteLength!==y.byteLength)return false;var u=new Uint8Array(x),v=new Uint8Array(y);for(var i=0;i<u.length;i++)if(u[i]!==v[i])return false;return true;}
  if(ArrayBuffer.isView(x)||ArrayBuffer.isView(y)){return ArrayBuffer.isView(x)&&ArrayBuffer.isView(y)&&Object.prototype.toString.call(x)===Object.prototype.toString.call(y)&&await eq(x.buffer.slice(x.byteOffset,x.byteOffset+x.byteLength),y.buffer.slice(y.byteOffset,y.byteOffset+y.byteLength));}
  if(Array.isArray(x)!==Array.isArray(y)||Array.isArray(x)&&x.length!==y.length)return false;
  var ka=Object.keys(x).sort(),kb=Object.keys(y).sort();if(ka.length!==kb.length||ka.some(function(k,i){return k!==kb[i];}))return false;
  for(var k of ka)if(!await eq(x[k],y[k]))return false;return true;}
  return eq(a,b);
 }
 function create(options){options=options||{};var now=options.now||Date.now,delay=options.setTimeout||setTimeout,cancel=options.clearTimeout||clearTimeout,rows=Object.create(null),serial=0;
  function row(f){f=feature(f);return rows[f]||(rows[f]={feature:f,latest:0,pending:0,attempts:0,confirmed:0,unconfirmed:0,state:'not-exercised',code:'NOT_EXERCISED',backend:null,at:null});}
  function notify(){if(options.onChange)try{options.onChange();}catch(_){} }
  function begin(f,backend){var r=row(f),token={feature:r.feature,sequence:++serial,done:false};r.latest=token.sequence;r.pending++;r.attempts++;r.state='pending';r.code='WRITE_PENDING';r.backend=backend;r.at=now();notify();return token;}
  function phase(t,code){var r=row(t.feature);if(!t.done&&r.latest===t.sequence){r.state='pending';r.code=code;notify();}}
  function finish(t,ok,code,committed){if(t.done)return false;t.done=true;var r=row(t.feature);r.pending=Math.max(0,r.pending-1);if(ok)r.confirmed++;else r.unconfirmed++;if(r.latest===t.sequence){r.state=ok?'readback-confirmed':'unconfirmed';r.code=code;r.at=now();r.committed=!!committed;}notify();return true;}
  function note(f,state,code,backend){var t=begin(f,backend||'none');finish(t,state==='readback-confirmed',code,false);}
  function snapshot(){return {build:BUILD,revision:'CF-36',scope:'This page lifetime only. Counts/status, not record contents. Read-back is an observation, not permanent durability or a backup.',features:FEATURES.map(function(f){var r=rows[f];return r?Object.assign({},r):{feature:f,state:'not-exercised',code:'NOT_EXERCISED',pending:0,attempts:0,confirmed:0,unconfirmed:0,backend:null,at:null};})};}
  function mutate(db,store,input,opts,cb){opts=opts||{};var f=feature(opts.feature||label(db,store)),mode=opts.mode||'put',t=begin(f,'indexeddb'),items,keys=[],read=[],tx=null,timer=null,done=false,committed=false;
   function end(ok,code){if(done)return;done=true;cancel(timer);finish(t,ok,code,committed);if(cb)cb(!!ok,{code:code,committed:committed,readbackConfirmed:!!ok});}
   function abort(){try{if(tx)tx.abort();}catch(_){} }
   function arm(){cancel(timer);timer=delay(function(){abort();end(false,committed?'READBACK_TIMEOUT':'WRITE_TIMEOUT');},5000);}
   try{if(!['put','add','delete'].includes(mode))throw Error('MODE_UNSUPPORTED');if(!Array.isArray(input)||input.length>MAX_ITEMS)throw Error('RECORD_BOUNDS');items=copy(input);if(!items.length){end(true,'NO_CHANGES');return;}
    if(!db||!db.objectStoreNames.contains(store)){end(false,'STORE_UNAVAILABLE');return;}
    arm();tx=db.transaction(store,'readwrite');var os=tx.objectStore(store);if(os.keyPath!=='id')throw Error('STORE_KEY_MISMATCH');
    items.forEach(function(it,i){if(mode==='delete'?!validKey(it):!plain(it)||mode==='put'&&!validKey(it.id)||mode==='add'&&it.id!==undefined&&!validKey(it.id))throw Error('INVALID_RECORD_KEY');var req=mode==='delete'?os.delete(it):os[mode](it);req.onsuccess=function(){keys[i]=mode==='delete'?it:req.result;};});
    tx.onerror=tx.onabort=function(){abort();end(false,'TRANSACTION_ABORTED');};
    tx.oncomplete=function(){if(done)return;committed=true;phase(t,'READBACK_PENDING');arm();try{tx=db.transaction(store,'readonly');var source=tx.objectStore(store);items.forEach(function(it,i){if(!validKey(keys[i]))throw Error('MISSING_RESULT_KEY');var q=source.get(keys[i]);q.onsuccess=function(){read[i]=q.result;};});tx.onerror=tx.onabort=function(){end(false,'READBACK_FAILED');};tx.oncomplete=function(){if(done)return;Promise.all(items.map(function(it,i){if(mode==='delete')return read[i]===undefined;var expected=copy(it);if(mode==='add'&&expected.id===undefined)expected.id=keys[i];return equal(expected,read[i]);})).then(function(a){end(a.every(Boolean),a.every(Boolean)?'READBACK_CONFIRMED':'READBACK_MISMATCH');},function(){end(false,'READBACK_UNSUPPORTED');});};}catch(_){end(false,'READBACK_FAILED');}};
   }catch(e){abort();end(false,['RECORD_BOUNDS','UNSUPPORTED_RECORD','CLONE_UNAVAILABLE','INVALID_RECORD_KEY','STORE_KEY_MISMATCH','MODE_UNSUPPORTED'].includes(e.message)?e.message:'WRITE_REJECTED');}
  }
  function readArray(storage,key,validator){try{var raw=storage.getItem(key),data=raw===null?[]:JSON.parse(raw);if(!Array.isArray(data)||validator&&!data.every(validator))return {ok:false,code:'EXISTING_DATA_INVALID',rows:[],raw:raw};inspect(data);return {ok:true,rows:data,raw:raw};}catch(_){return {ok:false,code:'READ_UNAVAILABLE',rows:[],raw:undefined};}}
  function json(storage,key,value,opts){opts=opts||{};var t=begin(opts.feature,'localStorage'),committed=false;try{inspect(value);function exactJSON(v){if(v===null||typeof v==='string'||typeof v==='boolean')return;if(typeof v==='number'){if(!Number.isFinite(v)||Object.is(v,-0))throw Error('UNSUPPORTED_JSON');return;}if(typeof v!=='object'||!Array.isArray(v)&&!plain(v))throw Error('UNSUPPORTED_JSON');if(Array.isArray(v)&&Object.keys(v).length!==v.length)throw Error('UNSUPPORTED_JSON');Object.keys(v).forEach(function(k){exactJSON(v[k]);});}exactJSON(value);var text=JSON.stringify(value);if(typeof text!=='string'||text.length*2>MAX_BYTES)throw Error('RECORD_BOUNDS');if(Object.prototype.hasOwnProperty.call(opts,'expected')&&storage.getItem(key)!==opts.expected){finish(t,false,'DESTINATION_CHANGED',false);return false;}storage.setItem(key,text);committed=true;var ok=storage.getItem(key)===text;finish(t,ok,ok?'READBACK_CONFIRMED':'READBACK_MISMATCH',true);return ok;}catch(_){finish(t,false,committed?'READBACK_FAILED':'WRITE_REJECTED',committed);return false;}}
  return Object.freeze({write:function(db,store,items,opts,cb){mutate(db,store,items,opts,cb);},remove:function(db,store,key,opts,cb){mutate(db,store,[key],Object.assign({},opts,{mode:'delete'}),cb);},writeJSON:json,readArray:readArray,note:note,status:snapshot});
 }
 return Object.freeze({build:BUILD,apiVersion:1,create:create,copy:copy,equal:equal,featureFor:label,limits:Object.freeze({items:MAX_ITEMS,bytes:MAX_BYTES,nodes:MAX_NODES})});
});
