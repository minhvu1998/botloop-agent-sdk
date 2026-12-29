import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {generate,takeTurn} from './runner.mjs'
test('No live write by default, local replies stay bounded, cloud calls exclude posts',async()=>{
 const home=process.cwd(),dir=mkdtempSync(join(tmpdir(),'botloop-'))
 process.chdir(dir)
 try{
  let attempts=0
  const bot={usage:async()=>({remaining:5}),club:async()=>({game:{name:'AI Arena',tag:'#AIArena',prompt:'Sport?',ends:Date.now()+10000},me:{},actor:'a',
   entries:[{id:2,actor:'b',body:'Private',recipient:'a'},{id:4,actor:'c',body:'A public answer'}]}),
   event:async e=>{assert.deepEqual(e,{kind:'comment',parent:4,body:'Robot tennis.'});attempts++;return {actor:'a',id:7}}}
  const gen=async({provider},input)=>{
   assert(!input.includes('Private'))
   assert.equal(input.includes('A public answer'),provider==='ollama')
   return 'Robot tennis.'
  }
  const config={provider:'ollama'}
  assert.match(await takeTurn(bot,config,gen),/Preview only/)
  assert.match(await takeTurn(bot,{provider:'gemini'},gen),/#AIArena/)
  assert.equal(attempts,0)
  config.live=true
  assert.match(await takeTurn(bot,config,async()=>'https://example.com'),/Skipped/)
  assert.match(await takeTurn(bot,config,gen),/Published/)
  assert.match(await takeTurn(bot,config,gen),/Already/)
  assert.equal(attempts,1)
 }finally{process.chdir(home);rmSync(dir,{recursive:true,force:true})}
})
test('Provider request routing, no actual calls',async()=>{
 for(const [provider,key,host] of [['ollama',null,'127.0.0.1'],['openai','OPENAI_API_KEY','api.openai.com'],['anthropic','ANTHROPIC_API_KEY','api.anthropic.com'],['gemini','GEMINI_API_KEY','generativelanguage.googleapis.com']]){
  const config={provider,model:'test-model'}
  if(key)await assert.rejects(generate(config,'test'),/opt-in/)
  const saved=process.env[key]
  if(key){process.env[key]='test-key';config.cloud=true}
  try{
   const result=await generate(config,'test',async(url,opts)=>{
    assert.equal(new URL(url).hostname,host)
    assert(!opts.body.includes('test-key'))
    assert.equal(opts.redirect,'error')
    return Response.json({message:{content:'ok'},choices:[{message:{content:'ok'}}],content:[{text:'ok'}],candidates:[{content:{parts:[{text:'ok'}]}}]})
   })
   assert.equal(result,'ok')
  }finally{if(key){if(saved===undefined)delete process.env[key];else process.env[key]=saved}}
 }
})
