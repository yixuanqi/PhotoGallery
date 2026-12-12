import { SKILLS } from './skills.js';
import { TRAINING_MODES } from './training.js';
import { drawGuide } from './field-guide.js';
import { SONGXI_ZONES } from './songxi-terrain.js';
import { ROCK_START, zoneNotes } from './outing.js';
import { createMapPreview } from './map-preview.js';
import { CRAWL_COURSE } from './crawl-course.js';

const dialog = document.querySelector('#expedition-dialog');
const form = document.querySelector('#expedition-form');
const mapSelect = document.querySelector('#map-select');
const description = document.querySelector('#map-description');
const profile = document.querySelector('#map-profile');
const caption = document.querySelector('#map-profile-caption');
const chart = document.querySelector('#map-elevation');
const previewCanvas = document.querySelector('#map-preview');
const previewReset = document.querySelector('#map-preview-reset');
const previewStatus = document.querySelector('#map-preview-status');

function optionsInto(select, entries) {
  for (const [value, text] of entries) select.add(new Option(text, value));
}

function drawCheckpoints(checkpoints) {
  const pen = chart.getContext('2d');
  const { width, height } = chart;
  const maxHeight = Math.max(0.1, ...checkpoints.map(gate => gate.minY));
  const startX = checkpoints[0].x;
  const spanX = checkpoints.at(-1).x - startX || 1;
  const points = checkpoints.map(gate => [26 + (gate.x - startX) / spanX * (width - 52),
    height - 20 - Math.max(0, gate.minY) / maxHeight * (height - 53)]);
  pen.clearRect(0, 0, width, height);
  pen.strokeStyle = '#54634d';
  pen.lineWidth = 1;
  for (let y = 36; y < height; y += 34) {
    pen.beginPath(); pen.moveTo(0, y); pen.lineTo(width, y); pen.stroke();
  }
  pen.lineWidth = 3;
  pen.strokeStyle = '#e9be7a';
  pen.beginPath();
  points.forEach(([x, y], index) => { if (index) pen.lineTo(x, y); else pen.moveTo(x, y); });
  pen.stroke();
  pen.fillStyle = '#f0d2a1';
  pen.textAlign = 'center';
  pen.font = '18px system-ui';
  points.forEach(([x, y], index) => {
    pen.beginPath(); pen.arc(x, y, 5, 0, Math.PI * 2); pen.fill();
    pen.fillText(String(index + 1), x, y - 11);
  });
}

export function createExpeditionMenu({ maps, garage, defaults, onPause, onResume, onLaunch, current }) {
  let preview;
  optionsInto(mapSelect, Object.entries(maps).filter(([id]) => id !== 'songxi').map(([id, map]) => [id, map.title]));
  const routeField = document.createElement('div');
  routeField.id = 'mud-route';
  routeField.hidden = true;
  const routeSelect = document.createElement('select');
  routeSelect.id = 'mud-route-select';
  const routeLabel = document.createElement('label');
  routeLabel.htmlFor = routeSelect.id;
  routeLabel.textContent = '泥径路线';
  optionsInto(routeSelect, [['standard', '常规泥径'], ['crawl', CRAWL_COURSE.title]]);
  routeField.append(routeLabel, routeSelect);
  mapSelect.after(routeField);
  const fields = Object.entries(garage).map(([slot, options]) => {
    const select = document.querySelector(`#option-${slot}`);
    const effect = document.querySelector(`#effect-${slot}`);
    optionsInto(select, Object.entries(options).map(([id, option]) => [id, option.label]));
    const update = () => { effect.textContent = options[select.value].description; };
    select.addEventListener('change', update);
    return { slot, select, update };
  });

  const byId = id => document.getElementById(id);
  const page = byId('atlas-page'), tabs = [byId('tab-explore'),byId('tab-training')];
  const settings = byId('outing-settings'), start = byId('start-point');
  const catalog = byId('course-list'), launch = byId('launch-map');
  const groups = [
    ['方向与停车', ['route','reverseBay','slalom','eight','circle']],
    ['油门与制动', ['brake','descent']],
    ['地形与选线', ['sand','mud','crawl','escapePit']]
  ];
  const titles = {sand:'黄沙爬坡',mud:'泥径登顶',crawl:'溪谷慢爬'};
  let exploring, course, here, ride;
  for (const [label, ids] of groups) {
    const row = document.createElement('div');
    const heading = document.createElement('strong');
    heading.textContent = label;
    row.append(heading);
    for (const id of ids) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.course=id;
      button.textContent = (SKILLS[id] || TRAINING_MODES[id])?.title ?? titles[id];
      button.addEventListener('click', () => { course=id; updateMap(); });
      row.append(button);
    }
    catalog.append(row);
  }
  const selectedMap = () => SKILLS[course]?.map ?? ({sand:'sand',mud:'mud',crawl:'mud'}[course] || 'park');
  function updateMap() {
    const id=selectedMap();
    const mountain=id==='songxi';
    const route=course==='crawl' ? 'crawl' : 'standard';
    for (const button of catalog.querySelectorAll('button')) {
      button.setAttribute('aria-pressed',String(button.dataset.course===course));
    }
    mapSelect.hidden=byId('map-label').hidden=mountain;
    if (!mountain) mapSelect.value=id;
    routeSelect.value=route;
    routeField.hidden=id!=='mud';
    const detail = SKILLS[course] || TRAINING_MODES[course] ||
      (route==='crawl' ? { description:CRAWL_COURSE.description,checkpoints:CRAWL_COURSE.gates } : maps[id]);
    const {checkpoints} = detail;
    description.textContent = detail.description;
    profile.hidden = !checkpoints;
    profile.open = false;
    byId('course-atlas').hidden=!mountain;
    previewCanvas.hidden=byId('map-preview-help').hidden=mountain;
    previewReset.hidden=mountain || !previewStatus.hidden;
    if (mountain) {
      preview?.hide();
      drawGuide(byId('course-atlas'), here.outing, detail);
    } else {
      if (!preview && previewStatus.hidden) {
        try { preview = createMapPreview(window.pc,previewCanvas,previewReset); }
        catch (error) {
          previewStatus.hidden=false;
          previewStatus.textContent='当前浏览器无法开启 3D 预览，仍可选择并驶入地图。';
          previewReset.hidden=true;
          console.warn('Map preview could not start',error);
        }
      }
      preview?.show(id,route,course);
    }
    if (!checkpoints) return;
    drawCheckpoints(checkpoints);
    caption.textContent = '检查点最低高度 · 最高 ' + Math.max(...checkpoints.map(g => g.minY)).toFixed(2) + ' m';
  }
  function setSetup(setup) {
    for (const { slot, select, update } of fields) {
      select.value=setup[slot];
      update();
    }
  }
  const bring = byId('bring-setup');
  function showTab(free) {
    exploring = free;
    page.hidden=settings.hidden=!free;
    catalog.hidden=dialog.querySelector('.expedition-map').hidden=free;
    tabs.forEach((tab,i)=>tab.setAttribute('aria-pressed',String(free === (i===0))));
    launch.textContent=free ? '从这里出发' : '驶入地图';
    const restore=free && here.savedSetup && here.courseId!=='explore';
    byId('bring-wrap').hidden=!restore;
    setSetup(restore && !bring.checked ? here.savedSetup : ride);
    if (!free) { updateMap(); return; }
    preview?.hide();
    const {outing} = here;
    const area = SONGXI_ZONES[outing.area];
    drawGuide(byId('atlas'),outing);
    byId('atlas-caption').textContent = '松溪矿坑公园　96 × 72 m　·　已到访 ' + outing.visited.length +
      ' / 8　·　浅色主路　赭色支路　蓝圈站位　橙色车头';
    const practice = { A:'route',B:'brake',C:'sand',D:'escapePit',E:'mud',F:'crawl',G:'descent',H:'reverseBay' }[area.id];
    const local = byId('try-local');
    local.textContent='练这个动作　' + (SKILLS[practice]?.title ?? TRAINING_MODES[practice]?.title ?? titles[practice]);
    local.onclick = () => { course=practice; showTab(false); };
    byId('region-detail').textContent=area.title + '　' + zoneNotes[area.id];
    start.replaceChildren(new Option('最近停稳处','last'),new Option('松棚营地','camp'),new Option('黄沙压石 · 右侧轮','rock'));
    if (outing.favorite) start.add(new Option('收藏的车位','favorite'));
    const note = byId('region-detail');
    const origin = note.textContent;
    start.onchange = () => {
      const stone = start.value==='rock';
      note.textContent = stone ? '黄沙压石　按 Q 调至 30%，按住 W 直行。右前轮先上石，右后轮随后。' : origin;
      drawGuide(byId('atlas'),stone ? {...outing,area:'C',pose:ROCK_START,station:null} : outing);
    };
  }
  bring.addEventListener('change', () => setSetup(bring.checked ? ride : here.savedSetup));
  tabs.forEach((tab,i) => tab.addEventListener('click', () => { if(exploring!==(i===0)) showTab(i===0); }));
  mapSelect.addEventListener('change', () => {
    course=mapSelect.value==='park' ? 'route' : mapSelect.value;
    updateMap();
  });
  routeSelect.addEventListener('change', () => { course=routeSelect.value==='crawl'?'crawl':'mud'; updateMap(); });
  byId('stock-setup').addEventListener('click', () => setSetup(defaults));
  byId('close-expedition').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    preview?.hide();
    onResume();
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    const parentSetup=exploring && here.savedSetup && !bring.checked && here.courseId!=='explore' ? here.savedSetup : ride;
    const choices=Object.fromEntries(fields.map(({slot,select})=>[slot,select.value]));
    onLaunch(exploring?'songxi':selectedMap(),{...parentSetup,...choices},
      !exploring && course==='crawl'?'crawl':'standard',exploring?'explore':course,exploring?start.value:undefined);
    dialog.close();
  });
  return {
    open(map,setup,returnTo='驾驶',routeId='standard',tab) {
      if(dialog.open) return;
      here=current();
      ride=setup;
      bring.checked=false;
      byId('close-expedition').textContent='返回'+returnTo;
      course=here.courseId==='explore' ? 'route' : here.courseId;
      dialog.showModal();
      onPause();
      showTab(tab ? tab==='explore' : here.courseId==='explore');
    }
  };
}
