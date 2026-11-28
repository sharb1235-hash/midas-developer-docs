#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { pathToFileURL } from 'node:url';

const max=2*1024*1024;
const address=/^0x[0-9a-f]{40}$/i;
const code=/^0x[0-9a-f]{64}$/i;
function check(ok,reason){if(!ok) throw Error(reason);}
function canonical(v,depth=0){
  check(depth<80,'Report nesting limit exceeded');
  if(Array.isArray(v)) return '['+v.map(x=>canonical(x,depth+1)).join(',')+']';
  if(v!==null && typeof v==='object') return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k],depth+1)).join(',')+'}';
  return JSON.stringify(v);
}
async function json(stream){
  let size=0;
  const chunks=[];
  for await(const part of stream){const b=Buffer.from(part); size+=b.length; check(size<=max,'Report exceeds 2 MiB');chunks.push(b);}
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
export function verifyDocument(view){
  const report=view?.report??view?.response??view;
  check(report && typeof report==='object' && /^[0-9a-f]{64}$/.test(report.resultDigest),'Expected an evidence envelope');
  const {resultDigest,...payload}=report;
  check(createHash('sha256').update(canonical(payload)).digest('hex')===resultDigest,'Evidence digest mismatch');
  return report;
}
const height=(s)=>{check(/^(0|[1-9][0-9]{0,14})$/.test(s??''),'Specify a decimal Base block');return s;};
export async function lookup(command,target,blocks=[]){
  const raw=process.env.BLOCKVELLUM_ORIGIN??'https://api.midasproof.com';
  const origin=new URL(raw);
  check(origin.origin===raw && /^https:$/.test(origin.protocol) && !origin.username && !origin.password,'Expected an HTTPS API origin');
  let path;
  if(command==='report'){check(typeof target==='string' && /^[A-Za-z0-9_-]{1,100}$/.test(target),'Invalid report ID');path='/v1/reports/'+target;}
  else{
    check(address.test(target),'Enter a contract address');
    if(command==='inspect') path='/v1/explorer/'+target+(blocks.length?'?block='+height(blocks[0]):'');
    else {check(Number(height(blocks[0]))<Number(height(blocks[1])),'Earlier block must precede later block');path='/v1/diff/'+target+'?from='+blocks[0]+'&to='+blocks[1];}
  }
  const r=await fetch(origin.origin+path,{redirect:'error',signal:AbortSignal.timeout(15000),headers:{accept:'application/json'}});
  check(r.ok && r.headers.get('content-type')?.includes('application/json') && r.body,'Evidence unavailable ('+r.status+')');
  const view=await json(r.body), report=verifyDocument(view);
  if(command!=='report'){
    const input=report.normalizedInput;
    check(input?.chainId===8453 && input.address?.toLowerCase()===target.toLowerCase(),'Evidence subject mismatch');
    check(report.serviceId===(command==='inspect'?'contract':'contract-diff'),'Unexpected report type');
    if(command==='inspect' && blocks.length) check(report.result.block.number===Number(blocks[0]),'Observation block mismatch');
    if(command==='diff') check(report.result.previous.block.number===Number(blocks[0]) && report.result.current.block.number===Number(blocks[1]),'Comparison blocks mismatch');
  }
  return report;
}
export function assertExpected(report,options){
  check(report.serviceId==='contract' && report.normalizedInput?.chainId===8453 && report.result?.codeExists===true,'Expected a deployed Base contract snapshot');
  check(options.code || options.implementation,'Supply --code or --implementation');
  if(options.address) check(address.test(options.address) && report.normalizedInput.address.toLowerCase()===options.address.toLowerCase(),'Contract address mismatch');
  if(options.block) check(Number(height(options.block))===report.result.block.number,'Block mismatch');
  if(options.code) check(code.test(options.code) && report.result.codeHash?.toLowerCase()===options.code.toLowerCase(),'Runtime code hash unavailable or differs');
  if(options.implementation) check(address.test(options.implementation) && report.result.fields?.implementationSlot?.toLowerCase()===options.implementation.toLowerCase(),'Implementation slot unavailable or differs');
  return {matches:true,chainId:8453,block:report.result.block.number,digest:report.resultDigest};
}
async function main(){
  const [command,target,...args]=process.argv.slice(2);
  if(['inspect','diff','report'].includes(command)){
    check(args.length===(command==='diff'?2:command==='report'?0:Math.min(1,args.length)),'Unexpected arguments');
    return console.log(JSON.stringify(await lookup(command,target,args),null,2));
  }
  check((command==='verify'||command==='assert') && target,'Usage: blockvellum-guard inspect ADDRESS [BLOCK] | diff ADDRESS FROM TO | report ID | verify FILE | assert FILE --code HASH or --implementation ADDRESS');
  const report=verifyDocument(await json(target==='-'?process.stdin:createReadStream(target)));
  if(command==='verify'){check(!args.length,'Unexpected arguments'); return console.log(JSON.stringify({valid:true,digest:report.resultDigest,scope:'Envelope integrity'}));}
  const options={};
  for(let i=0;i<args.length;i+=2){const key=args[i].slice(2);check(['--address','--block','--code','--implementation'].includes(args[i])&&args[i+1]&&!options[key],'Invalid assertion options');options[key]=args[i+1];}
  console.log(JSON.stringify(assertExpected(report,options)));
}
if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url) main().catch(e=>{console.error(e.message);process.exitCode=1;});
