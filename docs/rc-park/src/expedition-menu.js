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

export function createExpeditionMenu({ maps, garage, defaults, onPause, onResume, onLaunch }) {
  let preview;
  optionsInto(mapSelect, Object.entries(maps).map(([id, map]) => [id, map.title]));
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

  function updateMap() {
    routeField.hidden = mapSelect.value !== 'mud';
    const route = routeField.hidden ? 'standard' : routeSelect.value;
    const { description: detail, checkpoints } = route === 'crawl'
      ? { description: CRAWL_COURSE.description, checkpoints: CRAWL_COURSE.gates } : maps[mapSelect.value];
    description.textContent = detail;
    profile.hidden = !checkpoints;
    profile.open = false;
    if (preview) preview.show(mapSelect.value, route);
    if (!checkpoints) return;
    drawCheckpoints(checkpoints);
    caption.textContent = `检查点最低高度 · 最高 ${Math.max(...checkpoints.map(gate => gate.minY)).toFixed(2)} m`;
  }

  function setSetup(setup) {
    for (const { slot, select, update } of fields) {
      select.value = setup[slot];
      update();
    }
  }

  mapSelect.addEventListener('change', updateMap);
  routeSelect.addEventListener('change', updateMap);
  document.querySelector('#stock-setup').addEventListener('click', () => setSetup(defaults));
  document.querySelector('#close-expedition').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    preview?.hide();
    onResume();
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    const setup = Object.fromEntries(fields.map(({ slot, select }) => [slot, select.value]));
    onLaunch(mapSelect.value, setup, mapSelect.value === 'mud' ? routeSelect.value : 'standard');
    dialog.close();
  });

  return {
    open(map, setup, returnTo = '驾驶', routeId = 'standard') {
      if (dialog.open) return;
      document.querySelector('#close-expedition').textContent = `返回${returnTo}`;
      mapSelect.value = map;
      routeSelect.value = routeId;
      setSetup(setup);
      dialog.showModal();
      onPause();
      if (!preview && previewStatus.hidden) {
        try {
          preview = createMapPreview(window.pc, previewCanvas, previewReset);
        } catch (error) {
          previewStatus.hidden = false;
          previewStatus.textContent = '当前浏览器无法开启 3D 预览，仍可选择并驶入地图。';
          previewReset.hidden = true;
          console.warn('Map preview could not start', error);
        }
      }
      updateMap();
    }
  };
}
