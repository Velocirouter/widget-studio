// Run in a disposable browser context. No production storage or external services.
import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {createRequire} from 'node:module'
import test from 'node:test'
import assert from 'node:assert/strict'
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')

test('browser storage across reloads and simultaneous writers',async t=>{
  const server=createServer(async(req,res)=>{
    if(['/project.mjs','/storage.mjs'].includes(req.url)){
      res.setHeader('Content-Type','text/javascript')
      return res.end(await readFile(new URL('.'+req.url,import.meta.url)))
    }
    res.setHeader('Content-Type','text/html')
    res.end('<!doctype html><title>Isolated storage tests</title>')
  })
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  t.after(()=>server.close())
  const browser=await chromium.launch({channel:process.env.CHANNEL || 'chrome'})
  t.after(()=>browser.close())
  const context=await browser.newContext()
  const first=await context.newPage(), second=await context.newPage()
  const url='http://127.0.0.1:'+server.address().port
  async function ready(page){
    await page.goto(url)
    await page.evaluate(async()=>{
      const {createRegistry,edit}=await import('./project.mjs')
      const {openLibrary,autosave}=await import('./storage.mjs')
      const r=createRegistry()
      r.register('text',{validate:s=>typeof s.title==='string'})
      Object.assign(window,{r,edit,autosave,db:await openLibrary(r)})
    })
  }
  await ready(first)
  const id=await first.evaluate(async()=>{
    const p=r.create('Lobby')
    const e=edit(r,p)
    const a=autosave(e,db,{delay:10})
    for(let i=0;i<40;i++)e.transaction(d=>d.name='Draft '+i)
    e.transaction(d=>d.layers.push(r.layer('text',{title:'Current'},undefined,
      {image:new Blob(['binary'])})))
    window.a=a
    return p.id
  })
  await first.waitForFunction(()=>!a.dirty)
  assert.deepEqual(await first.evaluate(async()=>[a.revision,(await db.list())[0].name]),[1,'Draft 39'])
  await ready(first)
  await ready(second)
  for(const page of [first,second]){
    assert.deepEqual(await page.evaluate(async id=>{
      const {project,revision}=await db.load(id)
      window.doc=project
      return [revision,project.name,await project.layers[0].assets.image.text()]
    },id),[1,'Draft 39','binary'])
  }
  const writes=await Promise.all([first,second].map((page,i)=>page.evaluate(async i=>{
    try{return await db.save({...doc,name:'Tab '+i},1)}
    catch(error){return error.code}
  },i)))
  assert.deepEqual(writes.sort(),[2,'CONFLICT'])
  assert.deepEqual(await first.evaluate(async id=>{
    const current=await db.load(id), older=await db.load(id,true)
    const revision=await db.save(older.project,older.revision)
    const restored=await db.load(id)
    return [current.revision,older.project.name,revision,restored.project.name,
      (await db.load(id,true)).project.name===current.project.name]
  },id),[2,'Draft 39',3,'Draft 39',true])
  // Abort after all writes are queued. IndexedDB must roll back all three stores.
  assert.deepEqual(await first.evaluate(async id=>{
    const put=IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put=function(...args){
      const request=put.apply(this,args)
      if(this.name==='cards')this.transaction.abort()
      return request
    }
    let code
    try{await db.save({...doc,name:'Interrupted'},3)}
    catch(e){code=e.code}
    finally{IDBObjectStore.prototype.put=put}
    const restored=await db.load(id)
    return [code,restored.revision,restored.project.name,(await db.list())[0].revision,
      (await db.load(id,true)).project.name.startsWith('Tab ')]
  },id),['STORAGE',3,'Draft 39',3,true])
  assert.deepEqual(await first.evaluate(async id=>{
    const db2=await new Promise(resolve=>{
      const req=indexedDB.open('widget-studio-projects-v2')
      req.onsuccess=()=>resolve(req.result)
    })
    await new Promise(resolve=>{
      const tx=db2.transaction('current','readwrite')
      tx.objectStore('current').put({...doc,width:-1},id)
      tx.oncomplete=resolve
    })
    db2.close()
    let code
    try{await db.load(id)}catch(e){code=e.code}
    const backup=await db.load(id,true)
    await db.save(backup.project,backup.revision)
    return [code,(await db.load(id)).revision,(await db.load(id,true)).project.width]
  },id),['INVALID',4,1920])
})
