// All user data is declarative. Only trusted application code registers widget types.
export class ProjectError extends Error {
  constructor(code, message) {
    super(message)
    this.name = 'ProjectError'
    this.code = code
  }
}

export function requireThat(condition, message, code = 'INVALID') {
  if (!condition) throw new ProjectError(code, message)
}

export const uid = () => crypto.randomUUID()
const identifier = value => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(value)
const integer = (v, min, max) => Number.isSafeInteger(v) && v >= min && v <= max
const record = v => !!v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype

function shape(value, keys) {
  requireThat(record(value) && keys.length === Object.keys(value).length &&
    keys.every(key => Object.hasOwn(value, key)), 'Expected fields ' + keys.join(', '))
}

function checkData(value, budget, depth = 0) {
  requireThat(depth <= 16 && --budget.nodes >= 0, 'Settings are too complex')
  if (typeof value === 'string') budget.characters -= value.length
  else if (Array.isArray(value)) {
    requireThat(value.length <= 2000, 'Too many list entries')
    for (const item of value) checkData(item, budget, depth + 1)
  } else if (record(value)) {
    for (const [key, item] of Object.entries(value)) {
      requireThat(!['__proto__','prototype','constructor'].includes(key), 'Invalid settings key')
      budget.characters -= key.length
      checkData(item, budget, depth + 1)
    }
  } else requireThat(value === null || typeof value === 'boolean' || Number.isFinite(value),
    'Settings must contain JSON data only')
  requireThat(budget.characters >= 0, 'Settings exceed the project limit')
}

function freeze(value) {
  if (value && typeof value === 'object' && !(value instanceof Blob)) {
    for (const child of Object.values(value)) freeze(child)
    Object.freeze(value)
  }
  return value
}

export function createRegistry() {
  const types = new Map()
  function register(type, {version = 1, validate, defaults = () => ({})}) {
    requireThat(identifier(type) && !types.has(type), 'Invalid or duplicate widget type')
    requireThat(integer(version, 1, 10000) && typeof validate === 'function' &&
      typeof defaults === 'function', 'Invalid widget definition')
    types.set(type, {version, validate, defaults})
  }
  function definition(type) {
    const result = types.get(type)
    requireThat(result, 'Missing widget type ' + type, 'UNSUPPORTED')
    return result
  }
  function layer(type, settings, rect = {x:0, y:0, w:100, h:100}, assets = {}) {
    const spec = definition(type)
    return {id:uid(), type, version:spec.version, settings:settings ?? spec.defaults(),
      rect, assets, locked:false, visible:true}
  }
  function accept(input) {
    const project = structuredClone(input)
    requireThat(project?.schema === 2, 'Unsupported project version', 'UNSUPPORTED')
    shape(project, ['schema','id','name','width','height','layers'])
    requireThat(identifier(project.id) && typeof project.name === 'string' &&
      project.name.trim() && project.name.length <= 160, 'Invalid project identity')
    for (const size of [project.width, project.height])
      requireThat(integer(size, 80, 8192), 'Invalid screen dimensions')
    requireThat(Array.isArray(project.layers) && project.layers.length <= 64, 'Too many layers')
    const seen = new Set()
    const budget = {nodes:50000, characters:1000000}
    let bytes = 0
    for (const item of project.layers) {
      shape(item, ['id','type','version','rect','assets','locked','visible','settings'])
      requireThat(identifier(item.id) && !seen.has(item.id), 'Duplicate or invalid layer ID')
      seen.add(item.id)
      requireThat(typeof item.locked === 'boolean' && typeof item.visible === 'boolean', 'Invalid flags')
      shape(item.rect, ['x','y','w','h'])
      const {x,y,w,h} = item.rect
      requireThat([x,y,w,h].every(Number.isFinite) && w > 0 && h > 0 && w <= 400 && h <= 400 &&
        x < 100 && y < 100 && x+w > 0 && y+h > 0, 'Layer must intersect the screen')
      requireThat(record(item.assets) && Object.keys(item.assets).length <= 16, 'Invalid media list')
      for (const [key,blob] of Object.entries(item.assets)) {
        requireThat(identifier(key) && !['__proto__','constructor','prototype'].includes(key) &&
          blob instanceof Blob && blob.size > 0 && blob.size <= 12000000, 'Invalid media')
        bytes += blob.size
      }
      requireThat(bytes <= 96000000, 'Media exceed the project limit')
      requireThat(identifier(item.type), 'Invalid widget ID')
      const spec = definition(item.type)
      requireThat(item.version === spec.version, 'Unsupported widget version', 'UNSUPPORTED')
      requireThat(record(item.settings), 'Expected widget settings')
      checkData(item.settings, budget)
      requireThat(spec.validate(freeze(item.settings), freeze(item.assets)) === true,
        'Invalid settings for ' + item.type)
    }
    return freeze(project)
  }
  function create(name, width = 1920, height = 1080) {
    return accept({schema:2,id:uid(),name,width,height,layers:[]})
  }
  function copy(input, name) {
    const original = accept(input)
    return accept({...original, name, id:uid()})
  }
  return Object.freeze({register, layer, accept, create, copy})
}

// A transaction is one user action. Render temporary gesture positions outside the document.
export function edit(registry, input, limit = 50) {
  requireThat(integer(limit, 1, 200), 'Invalid history limit')
  let state = registry.accept(input)
  const past = [], future = [], listeners = new Set()
  let editing = false
  function commit(next) {
    state = next
    for (const listener of [...listeners]) {
      try { listener(state) } catch (error) { console.error('Project listener failed', error) }
    }
    return state
  }
  function transaction(change) {
    requireThat(!editing, 'Nested transaction')
    editing = true
    try {
      const draft = structuredClone(state)
      const result = change(draft)
      requireThat(typeof result?.then !== 'function', 'Transactions must be synchronous')
      requireThat(draft.id === state.id, 'Project ID cannot change')
      const next = registry.accept(draft)
      past.push(state)
      if (past.length > limit) past.shift()
      future.length = 0
      return commit(next)
    } finally { editing = false }
  }
  function step(from,to) {
    requireThat(!editing, 'Nested transaction')
    if (!from.length) return state
    editing = true
    try { to.push(state); return commit(from.pop()) }
    finally { editing = false }
  }
  return Object.freeze({
    get state() { return state },
    get canUndo() { return !!past.length },
    get canRedo() { return !!future.length },
    transaction, undo:()=>step(past,future), redo:()=>step(future,past),
    subscribe(listener) { listeners.add(listener); return ()=>listeners.delete(listener) }
  })
}
