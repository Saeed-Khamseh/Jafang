import assert from "node:assert/strict";
import { test } from "node:test";
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import { RhymeEngine, normalizeInput, writtenLetterCount, parseManifest } from "../src/engine/index.ts";
import { compareRows } from "../src/engine/dictionary.ts";

// Small independently constructed examples, following the Phase 1 schema.
const rows = [
  ["مرد","mard","مَرد",[0,0,1,2]],
  ["مرد","mord","مُرد",[0,0,1,2]],
  ["گرد","gard","گَرد",[0,0,1,2]],
  ["گرد","gerd","گِرد",[0,0,1,2]],
  ["گرد","gord","گُرد",[0,0,1,2]],
  ["گل","gol","گُل",[0,0,1]],
  ["گل","gel","گِل",[0,0,1]],
  ["گل","gal","گَل",[0,0,1]],
  ["برد","bord","بُرد",[0,0,1,2]],
  ["خورد","xord","خورد",[0,1,2,3]],
  ["سپرد","sepord","سِپُرد",[0,0,1,1,2,3]],
  ["کرد","kord","کُرد",[0,0,1,2]],
  ["کرد","kard","کَرد",[0,0,1,2]],
  ["در","dorr","دُرّ",[0,0,1,1]],
  ["در","dar","دَر",[0,0,1]],
  ["خورد","xorad","خورَد",[0,1,2,2,3]],
  ["دوست","dust","دوست",[0,1,2,3]],
  ["خواهی","xAhi"],
  ["مثلا","masalan"],
  ["مثلا","masalA"],
  ["خانه","xAne","خانه",[0,1,2,3]],
  ["کتاب‌ها","ketAbhA"],
  ["کتاب","ketAb","کِتاب",[0,0,1,2,3]],
  ["آب","?Ab","آب",[0,0,1]],
  ["هم‌درد","hamdard"],
].sort(compareRows);
const engine = RhymeEngine.fromRows(rows);
const select = word => engine.lookup(word).pronunciations[0];
const phonemes = word => engine.lookup(word).pronunciations.map(p => p.phonemes).sort();

test("normalization preserves distinctions and letter count", () => {
  const q = normalizeInput(" كِتاب‌‌ها ");
  assert.equal(q.word, "کتاب‌ها");
  assert.equal(q.key, "کتابها");
  assert.deepEqual([...q.marks], [[0,["ِ"]]]);
  assert.equal(normalizeInput("آئین").word, "آئین");
  assert.equal(writtenLetterCount("سِپُرد"),4);
  assert.equal(writtenLetterCount("کتاب‌ ها"),6);
  assert.equal(writtenLetterCount("مُرْد"),3);
  assert.equal(engine.lookup("كتابها").status,"resolved");
  assert.equal(engine.lookup("كتابها").pronunciations[0].word,"کتاب‌ها");
});

test("unmarked homographs expose all source pronunciations", () => {
  assert.deepEqual(phonemes("مرد"),["mard","mord"]);
  assert.deepEqual(phonemes("گرد"),["gard","gerd","gord"]);
  assert.deepEqual(phonemes("گل"),["gal","gel","gol"]);
});

test("explicit contrasting diacritics resolve distinct pronunciations", () => {
  for (const [word, sound] of [["مُرد","mord"],["مَرد","mard"],["گُل","gol"],["گِل","gel"],
    ["گَرد","gard"],["گِرد","gerd"],["گُرد","gord"],["كُرد","kord"]]) {
    const r=engine.lookup(word);
    assert.equal(r.status,"resolved",word);
    assert.deepEqual(r.pronunciations.map(p=>p.phonemes),[sound],word);
    assert.ok(r.availablePronunciations.length > 1);
  }
  assert.deepEqual(phonemes("مِرد"),[]);
  assert.equal(engine.lookup("مِرد").status,"unsupported-diacritics");
  assert.equal(engine.lookup("مَُرد").status,"unsupported-diacritics");
  assert.equal(engine.lookup("َمرد").status,"invalid-input");
  assert.equal(engine.lookup("مرد!").status,"invalid-input");
  assert.equal(engine.lookup("   ").status,"empty");
  assert.equal(engine.lookup("ناشناخته").status,"not-found");
});

test("partial diacritics, sukun, shadda and redundant vowel marks", () => {
  assert.deepEqual(phonemes("مرْد"),["mard","mord"]);
  assert.deepEqual(phonemes("مُرْد"),["mord"]);
  assert.deepEqual(phonemes("دُرّ"),["dorr"]);
  assert.deepEqual(phonemes("مَرّد"),[]);
  assert.deepEqual(phonemes("خُورد"),["xorad","xord"]);
  assert.deepEqual(phonemes("خُورْد"),["xord"]);
  assert.deepEqual(phonemes("دُوست"),["dust"]);
  assert.deepEqual(phonemes("خانِه"),["xAne"]);
  assert.deepEqual(phonemes("مَردْ"),["mard"]);
  assert.equal(engine.lookup("دْوست").status,"unsupported-diacritics");
  assert.equal(engine.lookup("مثلاً").status,"resolved");
  assert.deepEqual(phonemes("مثلاً"),["masalan"]);
  assert.deepEqual(phonemes("مثلًا"),["masalan"]);
});

test("missing alignment never silently accepts arbitrary marked input", () => {
  const result = engine.lookup("خَواهی");
  assert.equal(result.status,"unresolved-diacritics");
  assert.equal(result.pronunciations.length,0);
  assert.deepEqual(result.uncertainPronunciations.map(x=>x.phonemes),["xAhi"]);
  assert.deepEqual(phonemes("خواهی"),["xAhi"]);
});

test("suffix length, distinct groups, exclusion, written length", () => {
  const p = select("مُرد");
  const narrow = engine.search({pronunciationId:p.id,suffixLength:3,limit:100});
  assert.equal(narrow.suffix,"ord");
  assert.ok(narrow.results.some(r=>r.word==="خورد"));
  assert.ok(narrow.results.some(r=>r.word==="سپرد"));
  assert.ok(narrow.results.some(r=>r.word==="برد"));
  assert.ok(!narrow.results.some(r=>r.word==="مرد"));
  assert.ok(narrow.results.flatMap(r=>r.pronunciations).every(x=>x.phonemes.endsWith("ord")));
  const wide = engine.search({pronunciationId:p.id,suffixLength:2,limit:100});
  assert.equal(wide.suffix,"rd");
  assert.ok(wide.total>narrow.total);
  assert.ok(wide.results.some(r=>r.word==="مرد" && r.pronunciations.every(q=>q.id!==p.id)));
  const filtered=engine.search({pronunciationId:p.id,suffixLength:3,maxWordLength:3,limit:100});
  assert.ok(!filtered.results.some(r=>r.word==="خورد"||r.word==="سپرد"));
  assert.ok(filtered.results.flatMap(r=>r.pronunciations).every(x=>x.writtenLength<=3));
  assert.equal(new Set(wide.results.map(r=>r.word)).size,wide.total);
  assert.equal(wide.totalPronunciations,wide.results.reduce((n,r)=>n+r.pronunciations.length,0));
});

test("pagination is deterministic and does not change totals", () => {
  const p=select("مُرد");
  const full=engine.search({pronunciationId:p.id,suffixLength:1,limit:1000});
  const first=engine.search({pronunciationId:p.id,suffixLength:1,limit:2});
  const next=engine.search({pronunciationId:p.id,suffixLength:1,offset:2,limit:2});
  assert.deepEqual([...first.results,...next.results],full.results.slice(0,4));
  assert.equal(first.total,full.total);
  assert.equal(next.totalPronunciations,full.totalPronunciations);
  assert.deepEqual(engine.search({pronunciationId:p.id,suffixLength:1,limit:0}).results,[]);
  assert.deepEqual(engine.search({pronunciationId:p.id,suffixLength:1,offset:999}).results,[]);
  assert.throws(()=>engine.search({pronunciationId:p.id,suffixLength:0}),RangeError);
  assert.throws(()=>engine.search({pronunciationId:p.id,suffixLength:5}),RangeError);
  assert.throws(()=>engine.search({pronunciationId:9999,suffixLength:1}),RangeError);
  assert.throws(()=>engine.search({pronunciationId:p.id,suffixLength:1,maxWordLength:0}),RangeError);
});

test("binary suffix search matches brute-force rows for every fixture suffix", () => {
  for (const [id,row] of rows.entries()) {
    for(let n=1;n<=row[1].length;n++){
      for(const maxWordLength of [3,20]) {
        const suffix=row[1].slice(-n);
        const expected=new Map();
        for(const [i,r] of rows.entries()){
          if(i===id || !r[1].endsWith(suffix) || writtenLetterCount(r[0])>maxWordLength) continue;
          if(!expected.has(r[0])) expected.set(r[0],[]);
          expected.get(r[0]).push(i);
        }
        const found=engine.search({pronunciationId:id,suffixLength:n,maxWordLength,limit:1000});
        assert.deepEqual(found.results.map(r=>[r.word,r.pronunciations.map(p=>p.id)]),[...expected]);
      }
    }
  }
});

test("schema validation rejects unsorted, malformed and duplicated rows", () => {
  for(const value of [
    [],{}, [["مرد","mard"],["مرد","mard"]],
    [["مرد","mard", "گَرد",[0,0,1,2]]],
    [["مرد","mard","مَرد",[0,0,2,2]]],
    [["مَرد","mard"]], [["مرد","m ard"]],
    [["مرد","mard"],["آب","?Ab"]].sort(compareRows).reverse()
  ]) assert.throws(()=>RhymeEngine.fromRows(value));
});

test("Gzip loader verifies hashes, schema and counts; no DOM required", async () => {
  const raw=Buffer.from(JSON.stringify(rows));
  const compressed=gzipSync(raw);
  const hash=bytes=>createHash("sha256").update(bytes).digest("hex");
  const manifest={version:"0.1.0",schemaVersion:1,file:"dictionary.v0.1.0.json.gz",compression:"gzip",
    sha256:hash(compressed),jsonSha256:hash(raw),records:rows.length,
    sourceRevision:"1".repeat(40),ordering:"reversed-phonemes-ascending,word-ascending"};
  assert.equal(parseManifest(manifest).records,rows.length);
  const loaded=await RhymeEngine.fromGzip(compressed,manifest);
  assert.equal(loaded.size,engine.size);
  assert.deepEqual(loaded.lookup("مُرد"),engine.lookup("مُرد"));
  assert.equal(RhymeEngine.fromJSON(raw.toString()).size,engine.size);
  await assert.rejects(RhymeEngine.fromGzip(compressed,{...manifest,sha256:"0".repeat(64)}),/checksum/);
  await assert.rejects(RhymeEngine.fromGzip(compressed,{...manifest,jsonSha256:"0".repeat(64)}),/checksum/);
  await assert.rejects(RhymeEngine.fromGzip(compressed,{...manifest,records:1}),/count/);
  assert.throws(()=>parseManifest({...manifest,schemaVersion:9}));
});

test("materialized alignment changes cannot mutate engine data", () => {
  const first=select("مُرد");
  first.alignment[0]=99;
  assert.equal(select("مُرد").alignment[0],0);
});

test('conservative syllable patterns distinguish short, long and overlong syllables',async()=>{
  const {syllablePattern}=await import('../src/engine/index.ts');
  for(const [phonemes,expected] of [
    ['kamAl','LS'],['jamAl','LS'],['yaxCAl','HS'],['donbAl','HS'],['jafang','LS'],
    ['?irAn','HH'],['bArAn','HH'],['mAdar','HH'],['mard','S'],['xAnad','HH'],['xAnd','S'],
    ['a','L'],['dast','S'],['dust','S'],['aA',null],['strat',null],['x',null],['mardst',null]
  ]) assert.equal(syllablePattern(phonemes),expected,phonemes);
  assert.equal(syllablePattern('kamAl','دو کلمه'),null);
});
test('meter filters combine with suffix, length, grouping and pagination',()=>{
  const p=select('مُرد'),base={pronunciationId:p.id,suffixLength:3,limit:100};
  const all=engine.search(base),count=engine.search({...base,meter:'count'}),weight=engine.search({...base,meter:'weight'});
  assert.ok(all.results.some(r=>r.word==='سپرد'));
  assert.ok(!count.results.some(r=>r.word==='سپرد'));
  assert.ok(weight.results.some(r=>r.word==='خورد'));
  assert.ok(!engine.search({...base,meter:'weight',maxWordLength:3}).results.some(r=>r.word==='خورد'));
  assert.deepEqual(engine.search({...base,meter:'weight',offset:1,limit:2}).results,weight.results.slice(1,3));
  assert.equal(engine.search({...base,meter:'weight',limit:0}).total,weight.total);
  const local=RhymeEngine.fromRows([['کمال','kamAl'],['جمال','jamAl'],['یخچال','yaxCAl'],['خیال','xiaAl']].sort(compareRows));
  const q=local.lookup('کمال').pronunciations[0], opts={pronunciationId:q.id,suffixLength:2};
  assert.ok(local.search({...opts,meter:'count'}).results.some(r=>r.word==='یخچال'));
  const strict=local.search({...opts,meter:'weight'});
  assert.deepEqual(strict.results.map(r=>r.word),['جمال']);
  assert.equal(strict.uncertainPronunciations,1);
  assert.equal(local.search({pronunciationId:local.lookup('خیال').pronunciations[0].id,suffixLength:2,meter:'weight'}).meterUnavailable,true);
});
