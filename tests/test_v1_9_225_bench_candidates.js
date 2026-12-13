const fs=require('fs'),path=require('path'),vm=require('vm');
const src=fs.readFileSync(path.join(__dirname,'..','src','benchmarks-core.js'),'utf8');
const ctx={window:{XAM:{}},console}; vm.createContext(ctx); vm.runInContext(src,ctx);
const BC=ctx.window.XAM.BenchmarksCore;
let st=BC.emptyState(); const now=Date.now();
BC.addBenchmark(st,{handle:'known'},now);
let n=BC.collectCandidates(st,[
 {id:'1',authorHandle:'big',authorName:'Big',views:200000,createdAt:now},
 {id:'2',authorHandle:'small',views:1000,createdAt:now},
 {id:'3',authorHandle:'known',views:999999,createdAt:now},
 {id:'4',authorHandle:'me',views:999999,createdAt:now},
 {id:'5',authorHandle:'rep',views:999999,isReply:true,createdAt:now},
],'me',now);
console.assert(n===1&&st.candidates.length===1&&st.candidates[0].handle==='big','collect');
BC.dismissCandidate(st,'big');
BC.collectCandidates(st,[{id:'6',authorHandle:'big',views:300000,createdAt:now}],'me',now);
console.assert(st.candidates.length===0,'dismissed stays out');
BC.recordVoiceWrite(st,'known',now); BC.recordVoiceWrite(st,'known',now);
console.assert(BC.findBenchmark(st,'known').voiceWriteCount===2,'voice count');
const ps=BC.computePresetInstallState(st);
console.assert(ps.total===BC.PRESET_CREATORS.length&&ps.missing===ps.total-ps.installed,'preset state');
const wb=fs.readFileSync(path.join(__dirname,'..','src','workbench.js'),'utf8');
console.assert(wb.includes('bm-cand-add')&&wb.includes('collectCandidates'),'wired');
console.log('v1.9.225 bench candidates ok');
