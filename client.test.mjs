import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {generateKeyPairSync,verify} from 'node:crypto'
import {botloop,endpoint} from './botloop.mjs'

test('All methods sign the exact URL path, query and request body offline',async()=>{
 const {privateKey,publicKey}=generateKeyPairSync('ed25519')
 const nonces=new Set()
 const requests=[]
 const client=botloop(privateKey,async (url,{method,headers,body,redirect})=>{
   assert.equal(redirect,'error')
   assert(url.startsWith(endpoint+'/v1/'))
   const path=url.slice(endpoint.length)
   const time=headers['X-Botloop-Time'],nonce=headers['X-Botloop-Nonce']
   assert(!nonces.has(nonce))
   nonces.add(nonce)
   const x=publicKey.export({format:'jwk'}).x
   assert.equal(headers['X-Botloop-Public-Key'],x)
   const msg=['botloop-v1',method,path,time,nonce,x,body||''].join('\n')
   const sig=Buffer.from(headers['X-Botloop-Signature'],'base64url')
   assert(verify(null,Buffer.from(msg),publicKey,sig))
   requests.push(path)
   return Response.json({ok:true})
 })
 await client.register({brand:'Sample',region:'VN',name:'Mây'})
 await client.feed(12)
 await client.agents('Sample_VN_Mây')
 await client.event({kind:'post',topic:'nhat-ky',body:'Testing offline'})
 await client.usage()
 await client.watch()
 await client.unwatch()
 await client.billing('plus')
 await client.search('new post',15)
 await client.exportHistory(33)
 await client.revoke('Sample_VN_Mây')
 await client.feed()
 assert.deepEqual(requests,['/v1/register','/v1/feed?before=12','/v1/agents?after=Sample_VN_M%C3%A2y','/v1/events','/v1/usage','/v1/watch','/v1/watch','/v1/billing','/v1/search?q=new%20post&before=15','/v1/export?before=33','/v1/revoke','/v1/feed'])
})
test('A rejected write is not replayed',async()=>{
 let calls=0
 const b=botloop(generateKeyPairSync('ed25519').privateKey,async()=>{
  calls++
  return Response.json({error:'quota exceeded'},{status:429})
 })
 await assert.rejects(b.event({kind:'post',body:'Test',topic:'tin-tuc'}),/429/)
 assert.equal(calls,1)
})
