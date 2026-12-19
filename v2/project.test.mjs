import test from 'node:test'
import assert from 'node:assert/strict'
import {createRegistry, edit} from './project.mjs'
import {autosave} from './storage.mjs'
import {registerLegacy,importV1} from './legacy.mjs'
import zip from '../fflate.js'
import {readFileSync,readdirSync} from 'node:fs'

function fixture(){
  const r=createRegistry()
  r.register('text',{defaults:()=>({text:'Hello'}),validate:s=>typeof s.text==='string'})
  const p=r.accept({...r.create('Lobby'),layers:[r.layer('text')]})
  return {r,p,e:edit(r,p,3)}
}
test('reject unknown contracts and collisions',()=>{
  const {r,p}=fixture()
  assert.throws(()=>r.register('text',{validate:()=>true}))
  assert.throws(()=>r.layer('unknown'),{code:'UNSUPPORTED'})
  assert.throws(()=>r.accept({...p,schema:3}),{code:'UNSUPPORTED'})
  assert.throws(()=>r.accept({...p,layers:[...p.layers,...p.layers]}))
  assert.throws(()=>r.accept({...p,width:NaN}))
  assert.throws(()=>r.accept({...p,secret:'never persist'}))
})
test('atomic transactions, detached immutable snapshots, subscriptions',()=>{
  const {e,p}=fixture()
  let draft,events=0
  const stop=e.subscribe(()=>events++)
  e.transaction(d=>{draft=d;d.name='Updated';d.layers[0].rect.x=-25})
  draft.name='External'
  assert.equal(e.state.name,'Updated')
  assert.throws(()=>{e.state.layers[0].rect.x=0})
  assert.equal(p.layers[0].rect.x,0)
  assert.throws(()=>e.transaction(d=>{d.name='bad';d.layers[0].settings.text=null}))
  assert.throws(()=>e.transaction(()=>e.undo()))
  assert.throws(()=>e.transaction(d=>d.id='other'))
  assert.equal(events,1)
  stop()
  assert.deepEqual(e.undo(),p)
  assert.equal(e.redo().layers[0].rect.x,-25)
  assert.equal(events,1)
})
test('invalid settings and media cannot enter history',()=>{
  const {e}=fixture()
  for(const data of [NaN,undefined,JSON.parse('{"__proto__":1}'),new Date(), 'x'.repeat(1000001)]){
    assert.throws(()=>e.transaction(d=>d.layers[0].settings.data=data))
  }
  assert.throws(()=>e.transaction(d=>d.layers[0].assets.icon='abc'))
  assert.throws(()=>e.transaction(d=>d.layers[0].version=2),{code:'UNSUPPORTED'})
  assert.equal(e.canUndo,false)
})
test('bounded undo and redo branching',()=>{
  const {e}=fixture()
  for(let i=0;i<50;i++)e.transaction(d=>d.name=String(i))
  for(let i=0;i<10;i++)e.undo()
  assert.equal(e.state.name,'46')
  assert.throws(()=>e.transaction(d=>d.width=-1))
  assert.equal(e.canRedo,true)
  e.transaction(d=>d.name='Different')
  assert.equal(e.canRedo,false)
})
test('offscreen bleed, geometry and stable ordering over 2000 edits',()=>{
  const {e,r}=fixture()
  const id=e.state.layers[0].id
  e.transaction(d=>d.layers.unshift(r.layer('text')))
  assert.equal(e.state.layers[1].id,id)
  for(let i=0;i<2000;i++){
    const x=(i*71)%400-200
    const move=()=>e.transaction(d=>d.layers[1].rect.x=x)
    if(x<=-100||x>=100)assert.throws(move)
    else {move();assert.equal(e.state.layers[1].rect.x,x)}
  }
})
test('overlapping flushes serialize and drain edits during writes',async()=>{
  const {e}=fixture()
  let release
  const gate=new Promise(resolve=>release=resolve),calls=[]
  const a=autosave(e,{async save(p,n){calls.push([p.name,n]);await gate;return n+1}})
  const first=a.flush()
  e.transaction(d=>d.name='Last')
  const second=a.flush()
  release()
  assert.deepEqual(await Promise.all([first,second]),[2,2])
  assert.deepEqual(calls,[['Lobby',0],['Last',1]])
  assert.equal(a.dirty,false)
  await a.close()
})
test('failed saves remain dirty and retry without advancing revision',async()=>{
  const {e}=fixture()
  let fail=true
  const a=autosave(e,{async save(p,n){if(fail)throw Error('quota');return n+1}})
  await assert.rejects(a.close(),/quota/)
  assert.equal(a.error.message,'quota')
  assert.equal(a.revision,0)
  assert(a.dirty)
  fail=false
  await a.close()
  assert.equal(a.revision,1)
  assert.equal(a.error,null)
})
const encode=v=>zip.strToU8(JSON.stringify(v))
const meta={version:1,settings:{kind:'Welcome',size:'Custom',width:'800',height:'450',title:'Café'},images:{}}
function legacy(files){
  const r=createRegistry()
  registerLegacy(r)
  return importV1(zip.zipSync(files),'Import',r,zip)
}
test('imports user assets and custom dimensions, ignores scripts',async()=>{
  const {project}=legacy({'widget.json':encode({...meta,images:{photo:'photo.jpg'}}),
    'custom.woff2':new Uint8Array([1]),'photo.jpg':new Uint8Array([5]),
    'index.html':zip.strToU8('<script>throw Error()</script>')})
  assert.equal(project.width,800)
  assert.equal(project.layers[0].settings.title,'Café')
  assert.equal(project.layers[0].assets.photo_jpg.size,1)
  assert.equal(project.layers[0].assets.font_woff2.size,1)
})
test('reject incomplete, oversized, incompatible and ambiguous archives',()=>{
  for(const bad of [{},{'widget.json':encode({...meta,version:4})},
    {'canvas.json':encode({version:1,layers:[]})},
    {'widget.json':encode({...meta,images:{photo:'../photo.jpg'}})},
    {'widget.json':new Uint8Array(260000)}])assert.throws(()=>legacy(bad))
})
if(process.env.V1_FIXTURES){
  const dir=process.env.V1_FIXTURES
  for(const file of readdirSync(dir).filter(x=>x.endsWith('.zip'))){
    test('1.5 export '+file,()=>{
      const r=createRegistry()
      registerLegacy(r)
      const bytes=readFileSync(dir+'/'+file)
      const {project,selected}=importV1(bytes,file,r,zip)
      const raw=zip.unzipSync(bytes)
      const canvas=raw['canvas.json']&&JSON.parse(zip.strFromU8(raw['canvas.json']))
      assert.equal(project.layers.length,canvas?canvas.layers.length:1)
      assert.equal(selected,project.layers[canvas?.active??0].id)
      project.layers.forEach((item,i)=>{
        const prefix=canvas?'layer-'+(i+1)+'/':''
        assert.deepEqual(item.settings,JSON.parse(zip.strFromU8(raw[prefix+'widget.json'])).settings)
        if(canvas)assert.deepEqual(item.rect,canvas.layers[i].rect)
      })
    })
  }
}

test('save a copy preserves composition under a fresh identity',()=>{
  const {r,p}=fixture()
  const copy=r.copy(p,'Reception')
  assert.notEqual(p.id,copy.id)
  assert.equal(copy.name,'Reception')
  assert.deepEqual(p.layers,copy.layers)
})
test('closed autosave never writes later edits',async()=>{
  const {e}=fixture()
  let writes=0
  const a=autosave(e,{async save(){return ++writes}})
  await a.close()
  e.transaction(d=>d.name='After close')
  await a.flush()
  assert.equal(writes,1)
})
test('an unsupported project version is never downgraded',()=>{
  const {r,p}=fixture()
  assert.throws(()=>r.copy({...p,schema:10},'Unknown'),{code:'UNSUPPORTED'})
})
