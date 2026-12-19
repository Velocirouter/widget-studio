import {ProjectError, requireThat} from './project.mjs'

const database = 'widget-studio-projects-v2'

// One transaction updates the library card, current document and previous document.
export async function openLibrary(registry, factory = globalThis.indexedDB) {
  requireThat(factory, 'Browser storage unavailable', 'STORAGE')
  const db = await new Promise((resolve,reject)=>{
    const request = factory.open(database,1)
    request.onupgradeneeded = () => {
      for (const name of ['cards','current','previous']) request.result.createObjectStore(name)
    }
    request.onerror = () => reject(request.error)
    request.onsuccess = () => resolve(request.result)
  })
  db.onversionchange = () => db.close()
  function run(mode, action) {
    return new Promise((resolve,reject)=>{
      const tx = db.transaction(['cards','current','previous'], mode)
      const store = name => tx.objectStore(name)
      let output, failure
      tx.oncomplete = () => resolve(output)
      tx.onabort = () => reject(failure || tx.error || new ProjectError('STORAGE','Save aborted'))
      function guard(fn) {
        try { fn() } catch (error) { failure = error; tx.abort() }
      }
      function read(request, done) {
        request.onsuccess = () => guard(()=>done(request.result))
      }
      guard(()=>action(store,read,value=>{output=value}))
    })
  }
  function list() {
    return run('readonly',(store,read,done)=>read(store('cards').getAll(),
      rows=>done(rows.sort((a,b)=>b.updated-a.updated))))
  }
  function load(id, previous = false) {
    return run('readonly',(store,read,done)=>{
      read(store('cards').get(id), card=>{
        requireThat(card,'Project not found','MISSING')
        read(store(previous?'previous':'current').get(id), data=>{
          requireThat(data,'Snapshot not found','MISSING')
          const project = registry.accept(data)
          requireThat(project.id === id, 'Snapshot identity mismatch')
          done({project, revision:card.revision, previous})
        })
      })
    })
  }
  async function save(input, expected = 0) {
    const project = registry.accept(input)
    const {id,name,width,height} = project
    return run('readwrite',(store,read,done)=>{
      read(store('cards').get(id), card=>{
        requireThat((card?.revision ?? 0) === expected,
          'Project changed elsewhere. Reopen or save a copy.', 'CONFLICT')
        read(store('current').get(id), old=>{
          if (old) {
            try {
              const valid = registry.accept(old)
              if (valid.id === id) store('previous').put(valid,id)
            } catch (error) {
              // Preserve a good backup when explicitly repairing a broken current snapshot.
              if (!(error instanceof ProjectError) || error.code === 'UNSUPPORTED') throw error
            }
          }
          requireThat(Number.isSafeInteger(expected) && expected >= 0 &&
            expected < Number.MAX_SAFE_INTEGER, 'Invalid revision')
          const revision = expected + 1
          store('current').put(project,id)
          store('cards').put({id,name,width,height,count:project.layers.length,
            updated:Date.now(),revision},id)
          done(revision)
        })
      })
    })
  }
  return Object.freeze({list,load,save,close:()=>db.close()})
}

// Serialize writes, including edits received during a pending IndexedDB commit.
export function autosave(editor, library, {revision = 0, delay = 450, onError = console.error} = {}) {
  let saved = revision ? editor.state : null
  let timer, pending, closed = false, failure = null
  function schedule() {
    clearTimeout(timer)
    timer = setTimeout(()=>flush().catch(onError),delay)
  }
  const unsubscribe = editor.subscribe(schedule)
  async function drain() {
    while (saved !== editor.state) {
      const snapshot = editor.state
      revision = await library.save(snapshot,revision)
      saved = snapshot
    }
    failure = null
    return revision
  }
  function flush() {
    clearTimeout(timer)
    if (closed) return Promise.resolve(revision)
    if (!pending) pending = drain().catch(error=>{
      failure = error
      throw error
    }).finally(()=>{pending=null})
    return pending
  }
  if (!revision) schedule()
  return Object.freeze({
    get dirty() { return editor.state !== saved },
    get revision() { return revision },
    get error() { return failure },
    flush,
    async close() {
      if (closed) return
      do { await flush() } while (editor.state !== saved)
      clearTimeout(timer)
      unsubscribe()
      closed = true
    }
  })
}
