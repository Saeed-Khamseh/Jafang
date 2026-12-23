import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { RhymeEngine, writtenLetterCount } from "../src/engine/index.ts";

const directory = resolve(process.env.JAFANG_DICTIONARY_DIR ?? "data/build");
const manifest = JSON.parse(readFileSync(resolve(directory,"manifest.json"),"utf8"));
const engine = await RhymeEngine.fromGzip(readFileSync(resolve(directory,manifest.file)),manifest);
const rows = JSON.parse(readFileSync(resolve(directory,manifest.file.replace(/\.gz$/u,"")),"utf8"));
const select = word => engine.lookup(word).pronunciations[0];

test("real artifact loads and separates source homographs",()=>{
  assert.equal(engine.size,119251);
  for(const [word,sound] of [["مُرد","mord"],["مَرد","mard"],["گُل","gol"],["گِل","gel"],
    ["گَرد","gard"],["گِرد","gerd"],["گُرد","gord"],["دُرّ","dorr"],["مثلاً","masalan"]]){
    assert.deepEqual(engine.lookup(word).pronunciations.map(p=>p.phonemes),[sound],word);
  }
  assert.equal(engine.lookup("مِرد").status,"unsupported-diacritics");
  assert.equal(engine.lookup("خَواهی").status,"unresolved-diacritics");
  assert.deepEqual(engine.lookup("مرد").pronunciations.map(p=>p.phonemes).sort(),["mard","mord"]);
  assert.deepEqual(engine.lookup("خُورد").pronunciations.map(p=>p.phonemes).sort(),["xorad","xord"]);
});

test("real ord and rd results, filtered and deduplicated",()=>{
  const p=select("مُرد");
  const ord=engine.search({pronunciationId:p.id,suffixLength:3,limit:1000});
  assert.equal(ord.suffix,"ord");
  assert.equal(ord.total,89);
  assert.ok(ord.results.some(r=>r.word==="خورد"));
  assert.ok(ord.results.some(r=>r.word==="برد"));
  assert.ok(ord.results.some(r=>r.word==="سپرد"));
  assert.ok(ord.results.some(r=>r.word==="کرد")); // phonetic-only; grammar is out of scope.
  const rd=engine.search({pronunciationId:p.id,suffixLength:2,limit:1000});
  assert.equal(rd.total,389);
  const filtered=engine.search({pronunciationId:p.id,suffixLength:3,maxWordLength:3,limit:1000});
  assert.ok(filtered.total<ord.total);
  assert.ok(filtered.results.every(r=>writtenLetterCount(r.word)<=3));
  assert.ok(!filtered.results.some(r=>r.word==="خورد"||r.word==="سپرد"));
  assert.equal(ord.total,new Set(ord.results.map(r=>r.word)).size);
  assert.ok(ord.results.flatMap(r=>r.pronunciations).every(x=>x.id!==p.id && x.phonemes.endsWith("ord")));
});

test("real binary search agrees with full scan across deterministic queries",()=>{
  const lengths=rows.map(r=>writtenLetterCount(r[0]));
  let seed=12345678;
  for(let i=0;i<60;i++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const id=seed%rows.length;
    const n=1+(i%Math.min(rows[id][1].length,5));
    const maxWordLength=i%2===0?3:80;
    const suffix=rows[id][1].slice(-n);
    const expected=new Map();
    for(let j=0;j<rows.length;j++){
      if(j===id||lengths[j]>maxWordLength||!rows[j][1].endsWith(suffix)) continue;
      const word=rows[j][0];
      if(!expected.has(word))expected.set(word,[]);
      expected.get(word).push(j);
    }
    const offset=i%7,limit=20;
    const actual=engine.search({pronunciationId:id,suffixLength:n,maxWordLength,offset,limit});
    assert.equal(actual.total,expected.size);
    assert.deepEqual(actual.results.map(r=>[r.word,r.pronunciations.map(p=>p.id)]),[...expected].slice(offset,offset+limit));
    assert.equal(actual.totalPronunciations,[...expected.values()].reduce((acc,ids)=>acc+ids.length,0));
  }
});

test('real lexicon: same syllable count differs from same weight',()=>{
  const p=select('کمال'),opts={pronunciationId:p.id,suffixLength:2,limit:10000};
  const count=engine.search({...opts,meter:'count'}),weight=engine.search({...opts,meter:'weight'});
  assert.ok(count.results.some(r=>r.word==='یخچال'));
  assert.ok(!weight.results.some(r=>r.word==='یخچال'));
  assert.ok(weight.results.some(r=>r.word==='جمال'));
  assert.ok(count.total>weight.total);
  assert.ok(engine.search({...opts,meter:'weight',maxWordLength:4}).results.every(r=>writtenLetterCount(r.word)<=4));
});
