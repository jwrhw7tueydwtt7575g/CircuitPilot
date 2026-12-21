// The host owns actions, approval and readiness. This script only presents state.
export const panelScript = String.raw`
const api=acquireVsCodeApi();
const el=id=>document.getElementById(id);
const all=selector=>Array.from(document.querySelectorAll(selector));
const button=action=>document.querySelector('[data-action="'+action+'"]');
const task=document.querySelector('[name=task]');
const ideErrors=document.querySelector('[name=ideerrors]');
function pasteState(){
 el("paste-state").textContent=ideErrors.value.trim()?"included":"optional";
}
ideErrors.addEventListener("input",pasteState);
ideErrors.addEventListener("paste",event=>{
 const pasted=event.clipboardData?.getData("text/plain")||"";
 if(ideErrors.value.length-(ideErrors.selectionEnd-ideErrors.selectionStart)+pasted.length>ideErrors.maxLength){
   event.preventDefault();
   ideErrors.setCustomValidity("Paste at most "+ideErrors.maxLength+" characters of Arduino IDE errors.");
   ideErrors.reportValidity();
   ideErrors.setCustomValidity("");
 }
});
let page="assistant", busy=false, resultPage=page;
function send(action){
 const fields=Object.fromEntries(all('input[name],textarea[name],select[name]').filter(x=>x.type!=='checkbox'||x.checked).map(x=>[x.name,x.value]));
 if(action!=="suggestwiring")delete fields.circuitprompt;
 if(!["ask","agent","debug"].includes(action))delete fields.ideerrors;
 if(action==="agent"||action==="debug")document.querySelector('[name=scanports]').checked=false;
 api.postMessage({action,fields});
}
function circuit(value){
 const img=el("diagram");
 img.hidden=el("nets").hidden=!value;
 button("exportimage").disabled=busy||!value;
 if(!value){img.removeAttribute("src");el("nets").textContent="";return}
 img.src="data:image/svg+xml;base64,"+value;
 el("nets").textContent=all("#hardware select").filter(x=>x.value).map(x=>{
   const pin=Number(document.querySelector('[name=pin'+x.name.slice(-1)+']').value);
   return x.value+" → "+(pin>=14?"A"+(pin-14):"D"+pin);
 }).join("\n");
}
el("hardware").addEventListener("input",()=>circuit(""));
function navigate(next){
 page=next;
 all('.page').forEach(s=>s.hidden=s.id!==next);
 all('[data-page]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.page===next)));
 el('setup').hidden=el('privacy').hidden=next==="hardware"||next==="runs";
 el('results').hidden=next!==resultPage;
 el('notice').hidden=next!==resultPage||!el('noticeText').textContent;
 window.scrollTo(0,0);
}
function notice(value,error=false){
 el('noticeText').textContent=value;
 el('notice').hidden=!value||page!==resultPage;
 el('notice').classList.toggle('error',error);
 const fix=el('resolve');
 const target=error&&/Choose CLI/i.test(value)?"choosecli":error&&/Set API key/i.test(value)?"setapikey":"";
 fix.hidden=!target;
 fix.textContent=target?button(target).textContent:"";
 fix.onclick=target?()=>start(target):null;
 if(value&&page===resultPage){
   const target=page==="hardware"&&!error&&!el("diagram").hidden?el("diagram"):el("notice");
   target.scrollIntoView({block:"nearest"});
 }
}
function render(id,value){
 el(id).textContent=value;
 el(id).closest('.result').hidden=!value;
}
function start(next){
 if(next==="stop"){send("stop");return}
 if(busy)return;

 resultPage=page;
 el('results').hidden=false;
 notice("");
 if(!["apply","setapikey","forgetkey"].includes(next)){
   for(const id of ["devices","output","activity","plan","diff"])render(id,"");
   el("details").hidden=true;
   el("details").open=false;
   el("raw").textContent="";
 }
 if(next==="clear"){el("circuitprompt").value="";ideErrors.value="";pasteState();el("connection").textContent="";el("review").hidden=true;}
 if(["setapikey","forgetkey"].includes(next)){send(next);return}
 el("outputTitle").textContent=next==="ask"?"Answer":next==="read"?"Sketch":"Output";
 el("output").parentElement.classList.toggle("response",next==="ask");
 send(next);
}
all('[data-action]').forEach(b=>b.onclick=()=>start(b.dataset.action));
all('[data-page]').forEach(b=>b.onclick=()=>navigate(b.dataset.page));
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&busy)send("stop");
 if(e.target===task&&e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();start("ask")}
});
function configured(id,done){
 el(id+"Row").classList.toggle("done",done);
 const count=all("#setup .done").length;
 el('setupCount').textContent=count===3?"Provider, board and CLI selected":count+" of 3 configured";
}
window.onmessage=({data:{id,value}})=>{
 switch(id){
 case "diagram":circuit(value);break;
 case "suggestion":{
   const rows=JSON.parse(value);
   all("#hardware tbody tr").forEach((row,i)=>{
     row.querySelector("select").value=rows[i]?.component||"";
     row.querySelector("[name^=pin]").value=rows[i]?.pin??"";
     row.querySelector("[name^=volt]").value=rows[i]?.voltage??5;
   });break;
 }
 case "connector":
   el("identity").textContent=value;
   el("providerName").textContent=value.split(" · ")[0];
   button("setapikey").hidden=value.startsWith("Ollama · ");
   break;
 case "progress":
   busy=value==="Working";el("progress").textContent=value;
   document.body.classList.toggle('busy',busy);
   all("#hardware input,#hardware select,#hardware textarea").forEach(x=>x.disabled=busy);
   all('button').forEach(b=>b.disabled=busy&&b.id!=="stop");
   button("exportimage").disabled=busy||el("diagram").hidden;
   el('stop').hidden=!busy;
   break;
 case "info":el("info").textContent=value;break;
 case "port":el("port").textContent=value||"No port";break;
 case "board":
   el("board").textContent=value||"No board selected";
   el("boardHelp").textContent=value?value+" · Change in the IDE toolbar.":"Use Select Board in the Arduino IDE toolbar.";
   configured("board",!!value);break;
 case "key":
   button("forgetkey").hidden=!value||button("setapikey").hidden;
   el("key").textContent=value||"Set a session key for Ask and Agent.";
   configured("key",!!value);break;
 case "cli":
   el("cli").textContent=value||"Choose the executable for Agent and Build.";
   configured("cli",!!value);break;
 case "undo":button("undo").hidden=!value;break;
 case "pending":el("review").hidden=!value;break;
 case "connection":el(id).textContent=value;break;
 case "details":el("raw").textContent=value;el("details").hidden=!value;break;
 case "error":
   notice(value,true);
   if(/CLI|target board|Choose board|key/i.test(value))el("setup").open=true;
   break;
 case "notice":notice(value);break;
 case "devices":case "activity":case "output":case "plan":case "diff":
   render(id,value);break;
 }
};
send("ready");
`;
