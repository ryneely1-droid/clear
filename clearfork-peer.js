/* Clear Fork CF-34: bounded paired-window message contract. No plant commands,
 * persistent storage, network calls, or authentication secrets in this module. */
(function(root,factory){'use strict';var api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.CFPeerCF34=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 var WIRE='clearfork-paired-CF34',BAD=new Set(['__proto__','prototype','constructor']);
 var LIMITS=Object.freeze({processChars:32*1024*1024,scheduleChars:4100000,commandChars:4096,scheduleCommandChars:150000,depth:36,nodes:2000000,string:4000000,rateWindowMs:1000,rateBurst:80,leaseMs:16000,helloMs:5000});
 var schema={
  cfHello12QF:{from:'secondary',keys:['clientId','requestId'],max:2048},
  cfWelcome12QF:{from:'primary',keys:['clientId','session','requestId'],max:2048},
  cfSnapshot12QF:{from:'primary',keys:['clientId','session','seq','state'],max:LIMITS.processChars},
  cfOperatorCommand12QF:{from:'secondary',keys:['clientId','session','seq','command'],max:LIMITS.commandChars},
  cfCommandAck12QF:{from:'primary',keys:['clientId','session','seq','result'],max:4096},
  cfScheduleRead12QG:{from:'secondary',keys:['clientId','session'],max:2048},
  cfScheduleSnapshot12QG:{from:'primary',keys:['clientId','session','seq','dataset','revision','state'],max:LIMITS.scheduleChars},
  cfScheduleCommand12QG:{from:'secondary',keys:['clientId','session','seq','command'],max:LIMITS.scheduleCommandChars},
  cfScheduleAck12QG:{from:'primary',keys:['clientId','session','seq','result'],max:30000},
  cfScheduleUnavailable12QG:{from:'primary',keys:['clientId','session','message'],max:4096}
 };
 function plain(x){if(!x||typeof x!=='object'||Array.isArray(x))return false;var p=Object.getPrototypeOf(x);return p===null||p===Object.prototype;}
 function keys(x,required,optional){if(!plain(x))return false;var ks=Object.keys(x),allowed=required.concat(optional||[]);return required.every(function(k){return Object.prototype.hasOwnProperty.call(x,k);})&&ks.every(function(k){return allowed.indexOf(k)>=0;});}
 function str(x,n){return typeof x==='string'&&x.length<=n;}
 function token(x){return typeof x==='string'&&x.length>=16&&x.length<=100&&/^[A-Za-z0-9_-]+$/.test(x)&&!BAD.has(x);}
 function seq(x){return Number.isSafeInteger(x)&&x>0&&x<Number.MAX_SAFE_INTEGER;}
 function origin(s){try{var u=new URL(s);return /^https?:$/.test(u.protocol)&&u.origin===s&&u.origin!=='null'?u.origin:null;}catch(e){return null;}}
 function randomToken(c){if(c&&typeof c.getRandomValues==='function'){var a=new Uint8Array(24);c.getRandomValues(a);return Array.from(a,function(x){return x.toString(16).padStart(2,'0');}).join('');}throw Error('CF34_SECURE_RANDOM_UNAVAILABLE');}
 // Every property is checked before use, including objects nested in arrays. Getter,
 // cycle, prototype and size checks apply to test inputs as well as structured clones.
 function tree(x,max){var chars=0,nodes=0,seen=new Set(),error=null;
  function walk(v,d){if(error)return;if(++nodes>LIMITS.nodes||d>LIMITS.depth){error='PAYLOAD_COMPLEXITY';return;}if(v===null){chars+=4;return;}var type=typeof v;
   if(type==='string'){if(v.length>LIMITS.string){error='STRING_LIMIT';return;}chars+=JSON.stringify(v).length;}
   else if(type==='number'){if(!Number.isFinite(v)){error='NONFINITE_NUMBER';return;}chars+=24;}
   else if(type==='boolean')chars+=5;
   else if(type==='object'){
    if(seen.has(v)){error='CYCLIC_OR_SHARED_OBJECT';return;}seen.add(v);
    if(!Array.isArray(v)&&!plain(v)){error='NON_PLAIN_OBJECT';return;}
    var ds=Object.getOwnPropertyDescriptors(v),ks=Object.keys(ds);chars+=2;
    for(var k of ks){if(Array.isArray(v)&&k==='length')continue;if(BAD.has(k)||k.length>160){error='UNSAFE_KEY';return;}if(Array.isArray(v)&&! /^(0|[1-9][0-9]*)$/.test(k)){error='ARRAY_PROPERTY';return;}var p=ds[k];if(!p.enumerable||!Object.prototype.hasOwnProperty.call(p,'value')){error='ACCESSOR_OR_HIDDEN_PROPERTY';return;}chars+=JSON.stringify(k).length+2;walk(p.value,d+1);if(error||chars>max){error=error||'PAYLOAD_LIMIT';return;}}
    seen.delete(v);
   }else error='NON_JSON_VALUE';
   if(chars>max)error='PAYLOAD_LIMIT';
  }
  try{walk(x,0);}catch(e){error='UNREADABLE_PAYLOAD';}return {ok:!error,code:error||'VALID',measuredCharactersUpperBound:chars,nodes:nodes};
 }
 function snapshot(s){
  if(!keys(s,['PLANT','QHD','EXP','SCEN','clockCF23']))return 'SNAPSHOT_FIELDS';
  if(!plain(s.PLANT)||!plain(s.QHD)||!plain(s.EXP)||!plain(s.SCEN)||s.clockCF23!==null&&!plain(s.clockCF23))return 'SNAPSHOT_SHAPE';
  var p=s.PLANT;
  if(Object.keys(p).some(function(k){return k==='popup'||k==='lpTab'||/^sched/.test(k)||/^_(?:sched)/.test(k)||/^(wpDraft|shiftNotes|shiftReports|workPermits|custodyLog|shiftHistory|shiftStart|lastHandover|shiftSigned|shiftAcked)$/.test(k);}))return 'SNAPSHOT_LOCAL_RECORDS';
  for(var k of ['in','v','L','cmp','valves','pumpRun','redtag'])if(!plain(p[k]))return 'SNAPSHOT_REQUIRED_MAP';
  if(Object.keys(s.QHD).some(function(k){return ['curKey','tag','timer'].includes(k);})||'hidden' in s.SCEN)return 'SNAPSHOT_VIEW_STATE';
  for(var k of ['simLive','esd'])if(k in p&&typeof p[k]!=='boolean')return 'SNAPSHOT_FLAG';
  if('simSpeed' in p&&![1,2,5,10].includes(p.simSpeed))return 'SNAPSHOT_SPEED';
  if('simSeconds' in p&&(typeof p.simSeconds!=='number'||p.simSeconds<0))return 'SNAPSHOT_CLOCK';
  for(var k of Object.keys(p.L)){var l=p.L[k];if(!plain(l))return 'SNAPSHOT_CONTROLLER';for(var f of ['sp','pv','out'])if(f in l&&l[f]!==null&&typeof l[f]!=='number')return 'SNAPSHOT_CONTROLLER_VALUE';if('man' in l&&typeof l.man!=='boolean')return 'SNAPSHOT_CONTROLLER_MODE';}
  for(var k of Object.keys(p.cmp)){var c=p.cmp[k];if(!plain(c)||'run' in c&&typeof c.run!=='boolean')return 'SNAPSHOT_COMPRESSOR';}
  if(!plain(s.QHD.units)||!plain(s.QHD.fans))return 'SNAPSHOT_REFRIGERATION';
  return null;
 }
 function scheduleSnapshot(d){var s=d.state;if(!keys(s,['data','readFailed','archive','undo'])||typeof s.readFailed!=='boolean'||!plain(s.data)||!Array.isArray(s.data.employees)||!keys(s.archive,['state','message'])||!str(s.archive.state,80)||!str(s.archive.message,4096))return 'SCHEDULE_SNAPSHOT_SHAPE';
  if(!token(d.dataset)||!seq(d.revision))return 'SCHEDULE_SNAPSHOT_ID';
  if(s.undo!==null&&(!keys(s.undo,['token','emp','dates','label'])||!token(s.undo.token)||!str(s.undo.emp,100)||!Array.isArray(s.undo.dates)||s.undo.dates.length>90||!s.undo.dates.every(function(x){return str(x,10)&&/^\d{4}-\d{2}-\d{2}$/.test(x);})||!str(s.undo.label,600)))return 'SCHEDULE_UNDO_SHAPE';
  return null;
 }
 function validate(d,receiver,build,options){options=options||{};
  try{
   if(!plain(d))return {ok:false,code:'UNKNOWN_MESSAGE'};var kd=Object.getOwnPropertyDescriptor(d,'kind');if(!kd||!Object.prototype.hasOwnProperty.call(kd,'value')||!Object.prototype.hasOwnProperty.call(schema,kd.value))return {ok:false,code:'UNKNOWN_MESSAGE'};
   var def=schema[kd.value];if(!keys(d,['kind','version','build','wire','senderRole'].concat(def.keys)))return {ok:false,code:'ENVELOPE_FIELDS'};
   var t=tree(d,def.max);if(!t.ok)return t;
   if(d.wire!==WIRE||d.version!==1||d.build!==build||d.senderRole!==def.from||receiver===def.from)return {ok:false,code:'ROLE_VERSION_OR_BUILD'};
   if(!token(d.clientId)||'session' in d&&!token(d.session)||'requestId' in d&&!token(d.requestId)||'seq' in d&&!seq(d.seq))return {ok:false,code:'INVALID_ID'};
   var reason=null;
   if(d.kind==='cfSnapshot12QF')reason=snapshot(d.state);
   else if(d.kind==='cfScheduleSnapshot12QG')reason=scheduleSnapshot(d);
   else if(d.kind==='cfOperatorCommand12QF')reason=typeof options.operator==='function'?options.operator(d.command):(!keys(d.command,['group','action','args'],['expected','confirmed'])?'COMMAND_SHAPE':null);
   else if(d.kind==='cfScheduleCommand12QG')reason=typeof options.schedule==='function'?options.schedule(d.command):(!plain(d.command)?'SCHEDULE_COMMAND_SHAPE':null);
   else if(d.kind==='cfCommandAck12QF')reason=!keys(d.result,['status','message'])||!['applied','blocked','rejected','no-change','error','unconfirmed'].includes(d.result.status)||!str(d.result.message,600)?'ACK_SHAPE':null;
   else if(d.kind==='cfScheduleAck12QG')reason=!keys(d.result,['status','message','saved'],['noteBase'])||!['applied','not-saved','no-change','rejected','error'].includes(d.result.status)||!str(d.result.message,600)||![true,false,null].includes(d.result.saved)||d.result.noteBase!==undefined&&d.result.noteBase!==null&&!str(d.result.noteBase,24000)?'SCHEDULE_ACK_SHAPE':null;
   else if(d.kind==='cfScheduleUnavailable12QG')reason=!str(d.message,600)?'UNAVAILABLE_SHAPE':null;
   return {ok:!reason,code:reason?'INVALID_'+String(reason).slice(0,80):'VALID',nodes:t.nodes,measuredCharactersUpperBound:t.measuredCharactersUpperBound};
  }catch(e){return {ok:false,code:'UNREADABLE_MESSAGE'};}
 }
 function peer(ev,expected,where){return !!(origin(where)&&expected&&!expected.closed&&ev&&ev.source===expected&&ev.origin===where&&(!ev.ports||ev.ports.length===0));}
 function createRateLimiter(now){var start=0,count=0;return function(){var t=now();if(!Number.isFinite(t))return false;if(t<start||t-start>=LIMITS.rateWindowMs){start=t;count=0;}return ++count<=LIMITS.rateBurst;};}
 return Object.freeze({build:'12QW',apiVersion:1,wire:WIRE,limits:LIMITS,validate:validate,validateTree:tree,validOrigin:origin,validPeer:peer,token:token,randomToken:randomToken,createRateLimiter:createRateLimiter});
});
