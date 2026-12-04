'use strict';
window.ServiceWorkspace=(()=>{
 const frame=el('serviceFrame');let target='overview',ready=false,token='',role='';
 const allowed=()=>['admin','manager','legacy'].includes(role);
 function send(){if(ready&&token&&allowed())frame.contentWindow.postMessage({kind:'wekraft-service-session',token,page:target},location.origin);}
 window.addEventListener('message',event=>{
  if(event.origin!==location.origin||event.source!==frame.contentWindow||!event.data||typeof event.data!=='object')return;
  const m=event.data;
  if(m.kind==='wekraft-service-ready'){ready=true;send();}
  if(m.kind==='wekraft-service-height'&&Number.isFinite(m.height))frame.style.height=Math.max(650,Math.min(30000,m.height))+'px';
  if(m.kind==='wekraft-service-navigate'&&allowed()&&activePage.startsWith('service-')&&Object.hasOwn(titles,'service-'+m.page)&&activePage!=='service-'+m.page)activatePage('service-'+m.page,false);
  if(m.kind==='wekraft-service-expired'&&token){token='';password='';book=null;frame.src='about:blank';el('dashboard').hidden=true;el('login').hidden=false;document.body.classList.remove('signed-in','service-active');put('loginStatus','Session ended. Sign in again.');}
 });
 function api(){const app=ready&&frame.contentWindow.WKEmbeddedService;if(!app)throw Error('Service report is still loading. Try again in a moment.');return app;}
 return {
  select(page,viewer,session){role=viewer?.role||'';for(const e of document.querySelectorAll('[data-service-nav]'))e.hidden=!allowed();token=session||'';if(!page.startsWith('service-')||!allowed())return;target=page.slice(8);if(!frame.getAttribute('src'))frame.src='/service/index.html#'+target;else send();},
  report(){return api().report();},
  print(){api().print();}
 };
})();
