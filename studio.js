const $ = id => document.getElementById(id);
const form = $('settings');
const files = {};
const uploads = {};
let expanded = true;
let timer;
let lookupVersion = 0;
for (const name of Object.keys(templates)) $('template').add(new Option(name, name));
const zones = ['America/Chicago','America/New_York','America/Denver','America/Phoenix','America/Los_Angeles','America/Anchorage','Pacific/Honolulu','America/Puerto_Rico','Pacific/Guam'];
for (const zone of new Set([...zones, ...Intl.supportedValuesOf('timeZone')])) {
  $('zone').add(new Option(zone, zone));
}
for (const [name, data] of Object.entries(assets)) {
  files[name] = Uint8Array.from(atob(data), c => c.charCodeAt(0));
}
const font = new FontFace('Manrope', files['Manrope.ttf'], {weight:'200 800'});
document.fonts.add(font);
font.load();

function coordinates() {
  return ['lat','lon'].map(id => Number($(id).value).toFixed(4)).join(',');
}
function configure() {
  syncControls();
  const name = $('template').value;
  $('color').value = weather() && name === 'Branded' ? '#0059b8' : '#ffffff';
  $('opacity').value = weather() && ['Clear photo','Depth blur'].includes(name) ? 62 : 100;
}
function filename() {
  const label = weather() ? value('place') : value('kind')==='Clock' ? value('face') : value('title');
  return [label,value('kind')].join('-').replace(/[^a-z0-9]+/gi,'-').replace(/^-|-$/g,'')+'.zip';
}
function escapeText(value) {
  const span = document.createElement('span');
  span.textContent = value;
  return span.innerHTML;
}
function setBrand(html) {
  const name = $('organization').value.trim();
  const custom = uploads.logo;
  const title = name || (custom ? '' : 'Summit Group');
  const pageTitle = [title, $('place').value.trim(), 'Weather'].filter(Boolean).join(' | ');
  html = html.replace(/<title>.*?<\/title>/, () => '<title>'+escapeText(pageTitle)+'</title>');
  if (!name && !custom) return html;
  const image = custom ? '<img src="./summit-logo.png" alt="">' : '';
  const label = name ? '<span>'+escapeText(name)+'</span>' : '';
  return html.replace(/<div class="clinic">.*?<\/div>/, () => '<div class="clinic">'+image+label+'</div>')
    .replace('</style>', `
      .clinic { gap: 2vmin; color: #173d65; font-size: 3.6vmin; font-weight: 800; text-align: center; overflow-wrap: anywhere; min-height: 8vmin; }
      .clinic img { width: auto; max-width: ${name ? '25%' : '90%'}; max-height: 11vmin; object-fit: contain; }
    </style>`);
}
function weatherBuild(preview) {
  let html = templates[$('template').value];
  const settings = {
    place: $('place').value.trim(),
    station: $('station').value.toUpperCase(),
    coordinates: coordinates(),
    timeZone: $('zone').value,
    observationInterval: Number($('obs').value) * 60000,
    forecastInterval: Number($('hours').value) * 3600000
  };
  for (const [key,value] of Object.entries(settings)) {
    const literal = JSON.stringify(value).replaceAll('<','\\u003c');
    html = html.replace(new RegExp('  const '+key+' = .*;'), () => '  const '+key+' = '+literal+';');
  }
  html = html.replace('}, 10000);','}, '+Number($('seconds').value)*1000+');')
    .replace('rgba(16, 30, 49, .38)', 'rgba(16, 30, 49, '+Number($('shade').value)/100+')')
    .replace('</style>', '#temp { color: '+$('color').value+'; }\n</style>');
  if ($('template').value === 'Branded') html = setBrand(html);
  const bundle = {'Manrope.ttf':files['Manrope.ttf'],'Manrope-LICENSE.txt':files['Manrope-LICENSE.txt']};
  if (preview) html = html.replace('./Manrope.ttf','data:font/ttf;base64,'+assets['Manrope.ttf']);
  for (const [id,original] of [['photo','landscape.jpg'],['logo','summit-logo.png']]) {
    const assetPath = id === 'logo' ? 'src="./'+original+'"' : "url('./"+original+"')";
    if (!html.includes(assetPath)) continue;
    const custom = uploads[id];
    const name = custom ? custom.name : original;
    const mime = original.endsWith('png') ? 'image/png' : 'image/jpeg';
    const url = custom ? custom.url : 'data:'+mime+';base64,'+assets[original];
    const path = preview ? url : './'+name;
    html = html.replaceAll(assetPath, id === 'logo' ? 'src="'+path+'"' : "url('"+path+"')");
    bundle[name] = custom ? custom.bytes : files[original];
  }
  if (preview && !live) {
    const sample = `
      byId('temp').textContent='72°F';
      byId('condition').textContent=${JSON.stringify($('sampleSky').value)};
      drawIcon(byId('icon'),byId('condition').textContent);
      byId('feels').textContent='73°F';
      byId('today').textContent='58°F / 76°F';
      byId('humidity').textContent='62%';
      byId('rain').textContent='20%';
      hourly = Array.from({length: 120}, (_,i) => ({
        startTime: new Date(Date.now()+i*3600000).toISOString(),
        temperature: 60+Math.round(8*Math.sin(i/4))+Math.floor(i/24),
        temperatureUnit: 'F', shortForecast: ['Sunny','Partly Sunny','Rain','Snow'][Math.floor(i/24)%4]
      }));
      renderForecast();
      document.querySelector('main').classList.toggle('expanded', ${expanded});
    `;
    return html.slice(0,html.lastIndexOf('  render();\n  refresh();')) + sample + '</script></body></html>';
  }
  if (preview) return html;
  bundle['index.html'] = fflate.strToU8(html);
  return bundle;
}
function update() {
  syncControls();
  $('removeLogo').hidden = !uploads.logo;
  $('filename').textContent = filename();
  $('status').textContent = '';
  clearTimeout(timer);
  timer = setTimeout(renderPreview, 120);
}
form.oninput = event => {
  const id = event.target.id;
  if (id === 'search') return;
  if (['lat','lon','station','zone','place','nearby'].includes(id)) {
    $('report').textContent='';
    if ($('download').disabled) $('search').value = '';
    cancelSearch();
    lookupVersion++;
    $('result').textContent = '';
    if (id === 'lat' || id === 'lon') {
      $('nearbyField').hidden = true;
      $('search').value = '';
    }
    if (id === 'station') $('nearby').value = $('station').value.toUpperCase();
    if (id === 'nearby') {
      $('station').value = $('nearby').value;
      $('result').textContent = '';
    }
  }
  if (id === 'template' || id === 'kind') configure();
  if (['lat','lon','station','zone'].includes(id)) {
    $('result').textContent = ['lat','lon'].includes(id) ? 'Check the station and time zone for these coordinates.' : '';
  }
  if (event.target.type !== 'file') update();
};
$('toggle').onclick = () => {
  expanded = !expanded;
  $('toggle').textContent = expanded ? 'Hide forecast' : 'Show forecast';
  update();
};
$('removeLogo').onclick = () => {
  $('logo').value = '';
  $('logo').dispatchEvent(new Event('change'));
};
for (const id of ['photo','logo']) {
  const input = $(id);
  input.onchange = async () => {
    delete uploads[id];
    input.setCustomValidity('');
    const file = input.files[0];
    if (!file) return update();
    input.setCustomValidity('Please wait for the image to load.');
    try {
      if (!['image/png','image/jpeg'].includes(file.type) || file.size > 12000000) throw Error();
      const url = await new Promise((resolve,reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      const image = new Image();
      image.src = url;
      await image.decode();
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (input.files[0] !== file) return;
      uploads[id] = {url, bytes, name:id+(file.type === 'image/png'?'.png':'.jpg')};
      input.setCustomValidity('');
      analyze(id);
      update();
    } catch {
      if (input.files[0] !== file) return;
      input.value = '';
      input.setCustomValidity('');
      update();
      $('status').textContent = 'Choose a valid PNG or JPEG up to 12 MB. The default image is shown.';
    }
  };
}
async function request(url) {
  const response = await fetch(url,{signal:AbortSignal.timeout(12000)});
  if (!response.ok) throw Error();
  return response.json();
}
let searchTimer;
let searchVersion = 0;
function cancelSearch() {
  clearTimeout(searchTimer);
  searchVersion++;
  $('matches').replaceChildren();
  $('hint').textContent = '';
  $('download').disabled = false;
}
$('search').oninput = () => {
  cancelSearch();
  lookupVersion++;
  $('result').textContent = '';
  const query = $('search').value.trim();
  if (!query) return;
  $('download').disabled = true;
  $('hint').textContent = 'Select a suggestion to apply this location or clear the search.';
  if (query.length < 3) return;
  const version = searchVersion;
  searchTimer = setTimeout(async () => {
    if (version !== searchVersion) return;
    $('hint').textContent = 'Searching…';
    try {
      const params = new URLSearchParams({q:query, countrycode:'us', limit:6, lang:'en'});
      const data = await request('https://photon.komoot.io/api/?'+params);
      if (version !== searchVersion) return;
      const seen = new Set();
      for (const item of data.features) {
        const p = item.properties;
        const street = [p.housenumber,p.street].filter(Boolean).join(' ');
        const label = [...new Set([p.name,street,p.city,p.state,p.postcode].filter(Boolean))].join(', ');
        if (!label || seen.has(label)) continue;
        seen.add(label);
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = label;
        button.onclick = () => {
          cancelSearch();
          $('search').value = label;
          const [lon,lat] = item.geometry.coordinates;
          lookup({lat:lat.toFixed(4),lon:lon.toFixed(4),city:p.city || (p.type === 'city' ? p.name : '')});
        };
        $('matches').append(button);
      }
      $('hint').textContent = seen.size ? 'Select a site to fill in the weather settings.' : 'No match. Try a city and state or clear the search.';
    } catch {
      if (version === searchVersion) $('hint').textContent = 'Search unavailable. Clear the search and enter coordinates below.';
    }
  },450);
};
function navigateResults(event) {
  const buttons = [...$('matches').children];
  const index = buttons.indexOf(event.target);
  if (event.key === 'Escape') {
    event.preventDefault();
    $('search').value = '';
    cancelSearch();
    lookupVersion++;
    $('search').focus();
  } else if (event.key === 'Enter' && index === -1) {
    event.preventDefault();
    buttons[0]?.click();
  } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault();
    const next = index + (event.key === 'ArrowDown' ? 1 : -1);
    (buttons[next] || $('search')).focus();
  }
}
$('search').onkeydown = $('matches').onkeydown = navigateResults;
$('lookup').onclick = () => {
  cancelSearch();
  $('search').value = '';
  lookup();
};
async function lookup(site) {
  if (!$('lat').reportValidity() || !$('lon').reportValidity()) return;
  const version = ++lookupVersion;
  $('download').disabled = true;
  $('result').textContent = 'Checking NWS stations…';
  try {
    const coords = site ? site.lat+','+site.lon : coordinates();
    const point = (await request('https://api.weather.gov/points/'+coords)).properties;
    if (version !== lookupVersion) return;
    const stations = await request(point.observationStations);
    const station = stations.features[0].properties;
    if (version !== lookupVersion) return;
    const location = point.relativeLocation.properties;
    if (site) {
      $('lat').value = site.lat;
      $('lon').value = site.lon;
    }
    $('nearby').replaceChildren();
    for (const feature of stations.features.slice(0,10)) {
      const {stationIdentifier,name} = feature.properties;
      $('nearby').add(new Option(stationIdentifier+' · '+name, stationIdentifier));
    }
    $('nearbyField').hidden = false;
    if (![...$('zone').options].some(o => o.value === point.timeZone)) $('zone').add(new Option(point.timeZone,point.timeZone));
    $('zone').value = point.timeZone;
    $('station').value = station.stationIdentifier;
    $('place').value = (site?.city || location.city)+', '+location.state;
    $('download').disabled = false;
    $('result').textContent = station.name+' · Edit the display location if needed.';
    update();
  } catch {
    if (version === lookupVersion) {
      $('download').disabled = false;
      $('search').value = '';
      $('result').textContent = 'Lookup failed. Previous settings retained. Try another city or enter the details manually.';
    }
  }
};
form.onreset = () => {
  cancelSearch();
  $('nearbyField').hidden = true;
  lookupVersion++;
  for (const id of ['photo','logo']) {
    delete uploads[id];
    $(id).setCustomValidity('');
  }
  $('result').textContent = '';
  setTimeout(() => {
    $('template').selectedIndex = 0;
    $('zone').value = 'America/Chicago';
    expanded = true;
    $('toggle').textContent = 'Hide forecast';
    configure();
    update();
  },0);
};
form.onsubmit = event => {
  event.preventDefault();
  if ($('download').disabled) return;
  try {
    const zip = fflate.zipSync(packageDesign(),{level:0});
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([zip],{type:'application/zip'}));
    link.download = projectName();
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href),60000);
    $('status').textContent = 'ZIP created. Choose index.html when uploading to BSN.cloud.';
  } catch (error) {
    $('status').textContent = 'Could not create the ZIP. '+error.message;
  }
};
