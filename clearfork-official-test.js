/* Clear Fork CF-33: reviewed, opaque-origin Official Test launch. Stored HTML is never rewritten.
 * Sandbox/CSP are browser controls, not malware certification or a CPU/network containment guarantee.
 * No credentials, application data, score parser, message bridge, storage or automatic submission. */
(function(root,factory){'use strict';if(typeof module==='object'&&module.exports)module.exports=factory();else root.CFOfficialTestCF33=factory();})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 var BUILD='12QW',MAX_HTML=12*1024*1024,MAX_SCAN=512*1024,MAX_ORIGINS=6;
 var SHEETS=Object.freeze(['https://script.google.com','https://script.googleusercontent.com']);
 var DENY="camera 'none'; microphone 'none'; geolocation 'none'; clipboard-read 'none'; clipboard-write 'none'; fullscreen 'none'; payment 'none'; usb 'none'; serial 'none'; display-capture 'none'";
 function fail(message){throw new Error(message);}
 function hostOrigin(href){try{return new URL(href).origin;}catch(e){return 'null';}}
 function endpoint(value,appHref){
  if(typeof value!=='string'||value.length>2048||/[\s'"<>\\;]/.test(value))fail('Use an explicit external HTTPS URL without spaces or wildcard permissions.');
  var u;try{u=new URL(value);}catch(e){fail('The submission URL is not valid.');}
  if(u.protocol!=='https:'||u.username||u.password||u.hash||u.port&&u.port!=='443'||!u.hostname.includes('.')||/^[\d.]+$/.test(u.hostname)||/[:*]/.test(u.hostname)||/(?:^|\.)(?:localhost|local|internal|test|invalid)$/.test(u.hostname))fail('Only public HTTPS submission hostnames are supported; no credentials, fragments, IP literals or custom ports.');
  var app;try{app=new URL(appHref);}catch(e){}
  if(app&&(u.origin===app.origin||u.hostname===app.hostname))fail('The simulator host cannot be approved as a test submission destination.');
  return u.origin;
 }
 function policy(options){
  var o=options||{},origins=[];
  if(o.sheets===true)origins=SHEETS.slice();
  if(o.extra!==undefined&&!Array.isArray(o.extra))fail('Submission destinations must be a list.');
  if((o.extra||[]).length>MAX_ORIGINS)fail('Too many submission destinations.');
  (o.extra||[]).forEach(function(v){var x=endpoint(v,o.appHref||'');if(origins.indexOf(x)<0)origins.push(x);});
  if(origins.length>MAX_ORIGINS)fail('At most six external submission origins can be reviewed for one run.');
  origins=origins.filter(function(x){return endpoint(x,o.appHref||'')===x;});
  var net=origins.length?origins.join(' '):"'none'";
  var sandbox='allow-scripts allow-forms';if(o.dialogs===true)sandbox+=' allow-modals';if(o.downloads===true)sandbox+=' allow-downloads';
  var csp=["default-src 'none'","script-src 'unsafe-inline'","style-src 'unsafe-inline'","img-src data: blob:","font-src data:","connect-src "+net,"form-action "+net,"base-uri 'none'","object-src 'none'","frame-src 'none'","child-src 'none'","worker-src 'none'","media-src 'none'","manifest-src 'none'"].join('; ');
  return {schema:1,build:BUILD,sandbox:sandbox,csp:csp,referrerPolicy:'no-referrer',permissionsPolicy:DENY,submissionOrigins:origins,dialogs:o.dialogs===true,downloads:o.downloads===true,scope:'Opaque-origin execution; no parent DOM/storage or simulator command bridge. Network directives constrain the launch document, not all possible self-navigation or browser behavior. Load and fetch completion are not proof of score delivery.'};
 }
 function inspect(html){
  if(typeof html!=='string'||!html.trim())fail('No readable test HTML is available. The saved record was not changed.');
  if(html.length>MAX_HTML)fail('This test exceeds the 12 Mi-character isolated-launch limit. The stored test has not been deleted or replaced.');
  var part=html.slice(0,MAX_SCAN),origins=[],match,re=/https?:\/\/[^\s<>"'`\\)]+/gi;
  while((match=re.exec(part))&&origins.length<40){try{var u=new URL(match[0].replace(/[;,]+$/,''));if(origins.indexOf(u.origin)<0)origins.push(u.origin);}catch(e){}}
  var flags=[];
  if(/\b(?:localStorage|sessionStorage|indexedDB|document\s*\.\s*cookie)\b/.test(part))flags.push('Source mentions browser storage or cookies. Shared-origin storage is unavailable inside this sandbox.');
  if(/\b(?:parent|top|opener)\s*(?:\.|\[)|\bpostMessage\s*\(/.test(part))flags.push('Source mentions another window or messaging. No simulator bridge or access is granted.');
  if(/<script\b[^>]*\bsrc\s*=|\b(?:importScripts|eval)\s*\(|\bnew\s+Function\b/i.test(part))flags.push('External scripts, workers and dynamic code evaluation are not allowed by this launcher.');
  if(/\bwindow\s*\.\s*open\s*\(|\btarget\s*=\s*["']?_blank/i.test(part))flags.push('Popup/new-tab output is not supported. Top-level navigation and sandbox escape are never granted.');
  if(/<form\b|\b(?:fetch|XMLHttpRequest|sendBeacon)\b/i.test(part))flags.push('Submission code is present. Review destinations before starting; opaque responses do not confirm remote storage.');
  return {characters:html.length,scannedCharacters:part.length,scanTruncated:part.length<html.length,literalOrigins:origins,flags:flags,scope:'Bounded static hints only. Strings are untrusted, not an exhaustive dependency scan, endpoint approval or safety certificate. Dynamic URLs may be absent.'};
 }
 function attr(s){return String(s).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;');}
 function prepare(html,options){
  var scan=inspect(html),p=policy(options),prefix='<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="'+attr(p.csp)+'"><meta name="referrer" content="no-referrer"></head>';
  // Prefix policy BEFORE untrusted markup. Later CSP can only tighten it. Sandbox is set by the parent before srcdoc.
  return {srcdoc:prefix+html,policy:p,inspection:scan,prefixLength:prefix.length};
 }
 var mounted=new WeakMap();
 function dispose(host){var a=host&&mounted.get(host);if(a){a.close();mounted.delete(host);return true;}return false;}
 function mount(W,host,html){
  if(!W||!W.document||!host)fail('Official Test host unavailable.');dispose(host);
  var D=W.document,scan;try{scan=inspect(html);}catch(e){var problem=D.createElement('p');problem.setAttribute('role','alert');problem.textContent=e.message;host.appendChild(problem);return {close:function(){problem.remove();},status:function(){return {state:'unavailable'};}};}
  var root=D.createElement('section');root.id='cfOfficialBoundaryCF33';root.style.cssText='display:flex;flex-direction:column;flex:1 1 auto;min-height:0;color:#172b3a;background:#f4f7fa;font:14px/1.5 system-ui;box-sizing:border-box;overflow:hidden';
  var head=D.createElement('div');head.style.cssText='flex:0 0 auto;padding:10px 14px;border-bottom:1px solid #b7c8d4;background:#e6eef4;display:flex;flex-wrap:wrap;align-items:center;gap:8px';root.appendChild(head);
  var title=D.createElement('strong');title.textContent='Official Test / isolated run';head.appendChild(title);
  var state=D.createElement('span');state.setAttribute('role','status');state.style.cssText='font-size:12px;flex:1 1 220px';head.appendChild(state);
  var stop=D.createElement('button');stop.type='button';stop.textContent='Stop test / review permissions';stop.hidden=true;head.appendChild(stop);
  var review=D.createElement('div');review.style.cssText='padding:16px;overflow:auto;flex:1;min-height:0;overflow-wrap:anywhere';root.appendChild(review);
  function el(tag,text,parent){var e=D.createElement(tag);if(text)e.textContent=text;(parent||review).appendChild(e);return e;}
  el('h3','Review before starting');el('p','Your uploaded questions, scoring and submission code are not edited. The stored test stays unchanged. This run cannot use the simulator document, cookies or shared storage. No score or command messages are accepted by this launcher.');
  el('p','External scripts, popups and top-window navigation are blocked. A test that depends on them, shared storage or a provider login may not work here. There is no unsandboxed fallback.');
  function checkbox(text,key){var l=el('label','');l.style.cssText='display:flex;align-items:flex-start;gap:9px;color:#172b3a;margin:12px 0;font-size:14px';var i=D.createElement('input');i.type='checkbox';i.setAttribute('data-cf33',key);i.style.cssText='flex:0 0 auto;width:20px;height:20px;margin-top:2px';l.appendChild(i);el('span',text,l);return i;}
  var sheets=checkbox('Allow the test to submit to Google Apps Script / Sheets for this run (script.google.com and script.googleusercontent.com). It can send entered answers or identifying information to those services.','sheets');
  var dialogs=checkbox('Allow this test\'s alert/confirmation dialogs and print dialog.','dialogs');
  var downloads=checkbox('Allow downloads requested by this test. Review downloaded files before opening them.','downloads');
  var details=el('details','');el('summary','Source hints and other submission destinations',details);
  el('p',scan.scope+' Scanned '+scan.scannedCharacters.toLocaleString()+' of '+scan.characters.toLocaleString()+' characters.',details);
  var origins=el('pre',scan.literalOrigins.length?scan.literalOrigins.join('\n'):'No literal HTTP(S) origins found in the scanned portion.',details);origins.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px';
  scan.flags.forEach(function(f){el('p',f,details);});
  var lab=el('label','Other reviewed HTTPS submission URLs (one per line, optional)',details);lab.style.cssText='display:block;color:#172b3a';var extra=el('textarea','',lab);extra.rows=3;extra.setAttribute('data-cf33','extra');extra.setAttribute('aria-label','Other reviewed HTTPS submission URLs');extra.style.cssText='display:block;width:100%;box-sizing:border-box;padding:8px;margin:8px 0;font:13px monospace';
  el('p','Only each entered URL\'s origin is granted for fetch/XHR and forms, not external scripts or resources. Dynamic URLs and provider redirects may need separate review. The simulator host is not allowed. Permissions are not stored and are reset on each launch review.',details);
  var acknowledged=checkbox('I reviewed this test source and these permissions. I understand that opening the frame does not confirm a score was submitted or saved.','review');
  var start=el('button','Start isolated test');start.type='button';start.setAttribute('data-cf33','start');start.disabled=true;start.style.cssText='min-height:42px;background:#164d6b;color:white;border:1px solid #356c87;border-radius:7px;padding:10px 16px;font-weight:600';
  var message=el('p','');message.setAttribute('role','alert');message.style.color='#8f3022';
  var frame=null,closed=false,run=0,activePolicy=null;state.textContent='Not running / no test code executed.';
  acknowledged.onchange=function(){start.disabled=!acknowledged.checked;};
  function removeFrame(){run++;if(frame){frame.onload=null;frame.remove();frame=null;}activePolicy=null;}
  function clearChoices(){[sheets,dialogs,downloads,acknowledged].forEach(function(x){x.checked=false;});extra.value='';start.disabled=true;}
  start.onclick=function(){
   if(closed||frame||!acknowledged.checked)return;message.textContent='';var result;
   try{result=prepare(html,{appHref:W.location&&W.location.href||'',sheets:sheets.checked,dialogs:dialogs.checked,downloads:downloads.checked,extra:extra.value.split(/\r?\n/).map(function(s){return s.trim();}).filter(Boolean)});}catch(e){message.textContent=e.message;return;}
   frame=D.createElement('iframe');frame.title='Isolated Official Test';frame.setAttribute('sandbox',result.policy.sandbox);frame.setAttribute('referrerpolicy',result.policy.referrerPolicy);frame.setAttribute('allow',result.policy.permissionsPolicy);frame.style.cssText='display:block;width:100%;flex:1 1 auto;min-height:180px;border:0;background:white';
   var generation=++run;activePolicy=result.policy;
   frame.onload=function(){if(closed||!frame||generation!==run)return;state.textContent='Isolated frame loaded / score and remote submission NOT verified.';};
   // Never inspect contentDocument, send a message or infer a result from the iframe load event.
   frame.srcdoc=result.srcdoc;review.hidden=true;stop.hidden=false;state.textContent='Launching isolated test / approved submission origins: '+(activePolicy.submissionOrigins.length||'none')+'.';root.appendChild(frame);stop.focus();
  };
  stop.onclick=function(){if(!frame)return;if(W.confirm&&!W.confirm('Stop this test and discard any unsaved in-frame answers? The stored test file is unchanged.'))return;removeFrame();clearChoices();review.hidden=false;stop.hidden=true;state.textContent='Stopped / permissions reset. No result saved by the launcher.';acknowledged.focus();};
  host.appendChild(root);
  var api={close:function(){if(closed)return;closed=true;removeFrame();start.onclick=stop.onclick=acknowledged.onchange=null;root.remove();},status:function(){return {build:BUILD,state:closed?'closed':frame?'isolated-run':'review',policy:activePolicy?JSON.parse(JSON.stringify(activePolicy)):null,scope:'Launcher state only; scoring, storage or remote delivery is not verified.'};}};
  mounted.set(host,api);return api;
 }
 return Object.freeze({build:BUILD,apiVersion:1,policy:policy,inspect:inspect,prepare:prepare,mount:mount,dispose:dispose,limits:Object.freeze({htmlCharacters:MAX_HTML,scanCharacters:MAX_SCAN,maxSubmissionOrigins:MAX_ORIGINS}),sheetsOrigins:SHEETS});
});
