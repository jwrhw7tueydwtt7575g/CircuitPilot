export const panelStyle = `
:root {
 color-scheme:light;
 --bg:var(--vscode-editor-background,#fff); --ink:var(--vscode-editor-foreground,#1c3036);
 --line:color-mix(in srgb,var(--ink) 17%,var(--bg)); --soft:color-mix(in srgb,var(--ink) 4%,var(--bg));
 --muted:color-mix(in srgb,var(--ink) 76%,var(--bg));
 --accent:#00766f; --primary:#00766f; --onprimary:#fff; --warn:#92530b; --err:#b32c35;
 --tint:color-mix(in srgb,var(--accent) 10%,var(--bg));
}
body.vscode-dark,body.vscode-high-contrast{
 color-scheme:dark; --accent:#58ded0; --primary:#52d6c5; --onprimary:#062f30; --warn:#f2bf70; --err:#ffa39b;
}
*{box-sizing:border-box}
[hidden]{display:none!important}
body{margin:0;padding:0;color:var(--ink);background:var(--bg);font:14px/1.5 var(--vscode-font-family,system-ui),sans-serif;overflow-wrap:anywhere}
main{max-width:820px;padding:0 clamp(12px,4vw,28px) 28px;margin:auto}
svg{width:17px;height:17px;stroke:currentColor;fill:none;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round;flex:none}
header,.flex,.actions,nav,.brand,.meta,.status,button,.row,.identity{display:flex;align-items:center;gap:9px}
header{position:sticky;top:0;z-index:5;background:var(--bg);padding:17px 0 12px;gap:8px;flex-wrap:wrap}
.brand{font-size:19px;letter-spacing:-.6px;font-weight:700;margin-right:auto}
.brand svg{height:31px;width:31px;background:var(--primary);color:var(--onprimary);padding:4px;border-radius:9px}
.meta{gap:7px 16px;flex-wrap:wrap;color:var(--muted);font-size:13px;padding-bottom:14px}
.meta span{display:flex;align-items:center;gap:6px;min-width:0}
.meta b{font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.meta svg{width:15px;height:15px}
.status{font-size:12px;color:var(--muted);gap:6px}
.status:before,.dot{content:"";width:7px;height:7px;border-radius:50%;background:var(--accent);flex:none}
.busy .status:before,.dot{background:var(--warn)}
.done .dot{background:var(--accent)}
nav{gap:2px;border-bottom:1px solid var(--line);margin-bottom:20px}
nav button{background:transparent;border:0;border-bottom:2px solid transparent;flex:1;border-radius:0;color:var(--muted);padding:10px 4px;gap:6px;font-size:13px}
nav button[aria-pressed=true]{border-color:var(--accent);color:var(--accent);font-weight:650}
button,textarea,input,select{font:inherit;color:inherit}
button{justify-content:center;cursor:pointer;font-size:13px;font-weight:550;padding:7px 12px;line-height:1.45;border:1px solid var(--line);background:var(--soft);border-radius:7px}
button:hover:not(:disabled),summary:hover{color:var(--accent);background:var(--tint)}
button:disabled{opacity:.48;cursor:default}
button.primary{background:var(--primary);color:var(--onprimary);border-color:transparent;font-weight:650}
button.primary:hover:not(:disabled){background:var(--primary);color:var(--onprimary);filter:brightness(1.09)}
button.quiet{background:transparent;border-color:transparent;color:var(--muted);padding:5px 7px}
#stop{color:var(--err);border-color:currentColor;background:none;padding:4px 9px}
*:focus-visible{outline:2px solid var(--accent);outline-offset:3px}
h1,h2,p,pre{margin:0}
h1{font-size:18px;line-height:1.35;letter-spacing:-.35px;font-weight:650}
h2,summary{font-size:14px;font-weight:650}
small,.hint,.sub{color:var(--muted);font-size:12.5px;line-height:1.5}
.hint{margin:5px 0 12px}
.flex{justify-content:space-between;flex-wrap:wrap}
.actions{flex-wrap:wrap;gap:7px}
.actions button{min-height:33px}
.composer,.box,.result{border:1px solid var(--line);border-radius:11px;background:var(--soft);margin:12px 0}
.composer{border-color:color-mix(in srgb,var(--accent) 49%,var(--line));overflow:hidden}
.composer:focus-within{border-color:var(--accent);box-shadow:0 0 0 2px var(--tint)}
textarea{display:block;width:100%;min-height:112px;resize:vertical;padding:14px;background:transparent;border:0;line-height:1.6;font-size:15px}
.composer textarea:focus-visible{outline-offset:-3px}
#ide-errors textarea{min-height:88px;font:12px/1.5 var(--vscode-editor-font-family,monospace);background:var(--soft);overflow-wrap:anywhere}
#ide-errors textarea:focus-visible{outline-offset:-2px}
#ide-errors .hint{margin:10px 14px}
::placeholder{color:var(--muted);opacity:.85}
.composer .actions{margin:0 10px;padding:10px 0;border-top:1px solid var(--line)}
.identity{font-size:12px;color:var(--muted);gap:6px;margin-right:auto}
.identity svg,.row>svg{color:var(--accent)}
.portCheck{display:flex;align-items:center;gap:8px;margin:8px 0;color:var(--muted);font-size:13px;font-weight:400;cursor:pointer}
.portCheck input{margin:0;accent-color:var(--primary);width:15px;height:15px;flex:none}
.tools{display:flex;gap:4px;flex-wrap:wrap}
.tools button{font-size:12.5px}
.box{background:transparent;overflow:hidden}
.row{padding:13px 14px;gap:11px;flex-wrap:wrap}
.row+.row,.row+.actions{border-top:1px solid var(--line)}
.row>div:first-of-type{flex:1;min-width:115px}
.row b{font-size:13px;font-weight:600}
.row .sub{display:block;margin-top:2px}
.row button{font-size:12px;padding:6px 10px}
.row>.actions{gap:6px}
#connection:empty{display:none}
#connection{padding:9px 13px;font-size:13px;border-top:1px solid var(--line);background:var(--soft)}
summary{cursor:pointer;padding:12px 14px}
summary span{font-weight:400;color:var(--muted);font-size:12px;margin-left:8px}
details[open]>summary{border-bottom:1px solid var(--line)}
input,select{padding:8px;border:1px solid var(--line);background:var(--bg);width:100%;border-radius:6px;min-width:0}
#diagram{width:100%;display:block;border-radius:10px;margin-top:14px}
#nets,.identity,#connection{overflow-wrap:anywhere;white-space:normal}
#nets{white-space:pre-wrap}
#hardware th:first-child{width:48%}
#hardware .actions{margin:8px 0 15px}
table{border-spacing:5px;table-layout:fixed;margin:10px -5px;width:calc(100% + 10px)}
th{text-align:left;font-size:12px;color:var(--muted);font-weight:500}
th:first-child{width:55%}
label{display:block;font-weight:550;margin:18px 0 6px}
.search input{flex:1;min-width:115px}
.result{padding:13px 15px;scroll-margin-top:70px}
.result h2{margin-bottom:7px}
pre{font:13px/1.6 var(--vscode-editor-font-family,monospace);white-space:pre-wrap;word-break:break-word;max-height:46vh;overflow:auto;tab-size:2}
.response pre,#plan,#activity,#notice{font-family:inherit;font-size:14px}
#resolve{margin-top:8px}
#notice{scroll-margin:72px 0 12px;padding:11px 14px;border-left:3px solid var(--accent);background:var(--tint);border-radius:5px;margin:12px 0;white-space:pre-wrap}
#notice.error{border-color:var(--err);background:color-mix(in srgb,var(--err) 9%,var(--bg))}
#details summary{padding:7px 0;border:0;color:var(--muted);font-size:12px}
#details pre{font-size:12px}
#review{margin-top:12px}
#results:empty{display:none}
@media(max-width:575px){nav button{flex-direction:column;gap:3px;padding:7px 1px;font-size:12px}.row{gap:8px;padding:11px}.identity{width:100%}.composer button{flex:1 0 auto;padding-inline:7px;gap:5px;white-space:nowrap}.brand{font-size:17px}textarea{min-height:92px}.meta{column-gap:10px}.row .actions{width:100%}}
@media(max-width:315px){nav{display:grid;grid-template-columns:1fr 1fr}header{padding:8px 0}.brand svg{width:25px;height:25px}.status{display:none}.row>.dot{display:none}.row button{flex:auto}}
html{scroll-padding-top:76px}
@media(prefers-reduced-motion:reduce){*{scroll-behavior:auto!important;transition:none!important;animation:none!important}}
@media(forced-colors:active){
 :root,body.vscode-high-contrast{--bg:Canvas;--ink:CanvasText;--muted:CanvasText;--accent:LinkText;--primary:ButtonFace;--onprimary:ButtonText;--warn:CanvasText;--err:CanvasText}
 button,nav button[aria-pressed=true],.composer,.box{border:1px solid ButtonText}}
`;
