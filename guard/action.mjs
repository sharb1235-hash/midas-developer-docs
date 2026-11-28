import { appendFile } from 'node:fs/promises';
import { lookup,assertExpected } from './cli.mjs';
try {
  const {INPUT_ADDRESS:address,INPUT_BLOCK:block,INPUT_CODE:code,INPUT_IMPLEMENTATION:implementation}=process.env;
  const record=await lookup('inspect',address,[block]);
  const result=assertExpected(record,{address,block,code,implementation});
  console.log(JSON.stringify(result));
  if(process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT,'digest='+result.digest+'\n');
} catch(error){console.error(error.message);process.exitCode=1;}
