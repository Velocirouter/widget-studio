import {requireThat} from './project.mjs'

const kinds = new Set(['Weather','Time & temperature','Clock','Countdown','Welcome',
  'Announcement','Holiday & event','QR code','Business hours','News ticker','School calendar',
  'Scoreboard','Menu board','Financial ticker','Emergency notice','Employee recognition',
  'Room schedule','Social display'])

export function registerLegacy(registry) {
  registry.register('legacy-v1', {
    validate: settings => kinds.has(settings.kind) &&
      Object.values(settings).every(v=>typeof v === 'string' || typeof v === 'boolean')
  })
}

// Read metadata and user media only. No iframe, HTML execution, network or storage.
export function importV1(bytes, name, registry, zip) {
  requireThat(bytes instanceof Uint8Array && bytes.length <= 100000000, 'Invalid archive size')
  let total = 0, entries = 0
  const names = new Set()
  const files = zip.unzipSync(bytes,{filter(entry) {
    requireThat(++entries <= 512, 'Too many archive entries')
    const path = entry.name
    if (!/^(layer-[1-9]\d?\/)?(widget\.json|canvas\.json|custom\.(woff2?|ttf|otf)|(logo|photo)\.(jpg|png))$/.test(path))
      return false
    requireThat(!names.has(path), 'Duplicate archive entry')
    names.add(path)
    const size = entry.originalSize
    total += size
    requireThat(size > 0 && size <= (path.endsWith('.json') ? 256000 : 12000000) &&
      total <= 97000000, 'Archive exceeds import limit')
    return true
  }})
  const json = path => {
    requireThat(files[path], 'Missing ' + path)
    const data = JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(files[path]))
    requireThat(data?.version === 1,'Unsupported metadata version','UNSUPPORTED')
    return data
  }
  const canvas = files['canvas.json'] ? json('canvas.json') : null
  const list = canvas ? canvas.layers : [{rect:{x:0,y:0,w:100,h:100}}]
  requireThat(Array.isArray(list) && list.length > 0 && list.length <= 10, 'Invalid legacy canvas')
  let screen
  const layers = list.map(({rect},i)=>{
    const prefix = canvas ? 'layer-'+(i+1)+'/' : ''
    const {settings,images} = json(prefix+'widget.json')
    requireThat(settings && images && rect, 'Missing legacy metadata')
    const dimensions = settings.size === 'Custom' ? [settings.width,settings.height] :
      String(settings.size).split(' × ')
    requireThat(dimensions.length === 2, 'Invalid screen dimensions')
    const [width,height] = dimensions.map(Number)
    screen ??= {width,height}
    requireThat(screen.width === width && screen.height === height, 'Conflicting screen sizes')
    const media = {}
    for (const [key,file] of Object.entries(images)) {
      requireThat(['logo','photo'].includes(key) && [key+'.png',key+'.jpg'].includes(file)
        && files[prefix+file], 'Missing or invalid image reference')
      media[file.replace('.','_')] = new Blob([files[prefix+file]],{
        type:file.endsWith('.png')?'image/png':'image/jpeg'})
    }
    for (const ext of ['ttf','otf','woff','woff2']) {
      const file = files[prefix+'custom.'+ext]
      if (file) media['font_'+ext] = new Blob([file],{type:'font/'+ext})
    }
    return registry.layer('legacy-v1',settings,rect,media)
  })
  const project = registry.accept({...registry.create(name,screen.width,screen.height),layers})
  const index = canvas?.active
  return {project,selected:project.layers[Number.isInteger(index)?index:0]?.id ?? project.layers[0].id}
}
