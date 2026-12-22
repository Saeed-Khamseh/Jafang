/** Reproducible Node-only benchmark; browser results may differ. */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { cpus } from "node:os";
import { RhymeEngine, writtenLetterCount } from "../src/engine/index.ts";
import assert from "node:assert/strict";
const directory=resolve(process.env.JAFANG_DICTIONARY_DIR ?? "data/build");
const manifest=JSON.parse(readFileSync(resolve(directory,"manifest.json"),"utf8"));
const compressed=readFileSync(resolve(directory,manifest.file));
const data=readFileSync(resolve(directory,manifest.file.replace(/\.gz$/u,"")),"utf8");
const mb=n=>+(n/1024/1024).toFixed(2);
const mem=()=>{global.gc?.();return process.memoryUsage();};
const baseline=mem();
let t=performance.now();
const engine=await RhymeEngine.fromGzip(compressed,manifest);
const initializationMs=performance.now()-t;
const memory=mem();
// Source JSON and lengths are for the comparison only and allocated after measuring engine memory.
const rows=JSON.parse(data);
const lengths=rows.map(r=>writtenLetterCount(r[0]));
let seed=42;
const queries=Array.from({length:600},(_,i)=>{
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  const pronunciationId=seed%rows.length;
  const suffixLength=1+i%Math.min(5,rows[pronunciationId][1].length);
  return {pronunciationId,suffixLength,maxWordLength:i%3===0?3:100,limit:50};
});
function linear(q){
  const suffix=rows[q.pronunciationId][1].slice(-q.suffixLength);
  const seen=new Set(),page=new Map();
  let totalPronunciations=0;
  for(let i=0;i<rows.length;i++){
    if(i===q.pronunciationId||lengths[i]>q.maxWordLength||!rows[i][1].endsWith(suffix))continue;
    const word=rows[i][0];
    totalPronunciations++;
    if(!seen.has(word)){
      seen.add(word);
      if(page.size<q.limit)page.set(word,[]);
    }
    if(page.has(word))page.get(word).push(engine.pronunciation(i));
  }
  return {total:seen.size,totalPronunciations,results:[...page].map(([word,pronunciations])=>({word,pronunciations}))};
}
for(const q of queries.slice(0,100)){
  engine.search(q); linear(q);
}
const samples={indexed:[],linear:[],lookup:[],broad:[]};
for(const q of queries.slice(100)){
  let start=performance.now();const fast=engine.search(q);samples.indexed.push(performance.now()-start);
  start=performance.now();const slow=linear(q);samples.linear.push(performance.now()-start);
  assert.equal(fast.total,slow.total);
  assert.equal(fast.totalPronunciations,slow.totalPronunciations);
  assert.deepEqual(fast.results,slow.results);
  start=performance.now();engine.lookup(rows[q.pronunciationId][0]);samples.lookup.push(performance.now()-start);
  if(q.suffixLength===1)samples.broad.push(samples.indexed.at(-1));
}
function summary(values){
  const ordered=[...values].sort((a,b)=>a-b);
  return {samples:values.length,medianMs:+ordered[Math.floor(ordered.length/2)].toFixed(4),
    p95Ms:+ordered[Math.ceil(ordered.length*.95)-1].toFixed(4),maxMs:+ordered.at(-1).toFixed(4)};
}
const result={node:process.version,cpu:cpus()[0]?.model,records:engine.size,initializationMs:+initializationMs.toFixed(2),
  engineHeapDeltaMiB:mb(memory.heapUsed-baseline.heapUsed),engineArrayBufferDeltaMiB:mb(memory.arrayBuffers-baseline.arrayBuffers),
  binaryRangeSearch:summary(samples.indexed),linearScan:summary(samples.linear),lookup:summary(samples.lookup),singlePhonemeSearch:summary(samples.broad)};
console.log(JSON.stringify(result,null,2));
