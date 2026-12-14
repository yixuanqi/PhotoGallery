// Pure v4.6 thermal, extraction and tasting model. No DOM or transport dependencies.
// Some sandbox origins expose getRandomValues without randomUUID.
function newId() {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, n => n.toString(16).padStart(2, '0')).join('');
  return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join('-');
}

export const AMBIENT_PRESETS = {
  winter: { id: 'winter', label: '冬寒 15℃', temp: 15.0, draftFactor: 1.14 },
  spring: { id: 'spring', label: '春暖 22℃', temp: 22.0, draftFactor: 1.00 },
  summer: { id: 'summer', label: '夏暑 29℃', temp: 29.0, draftFactor: 0.88 },
};

export const TEAS = {
  longjing: {
    id: 'longjing',
    name: '明前龙井',
    category: '绿茶 · 不发酵',
    idealTemp: [78, 85],
    idealSteepSec: [20, 55],
    recommendRinse: false,
    preferredOrders: ['upper', 'middle'],
    shallowRGB: [0.85, 0.93, 0.56],
    deepRGB: [0.58, 0.72, 0.22],
    absorbRGB: [0.72, 0.24, 1.55],
    leafDryHex: 0x607a42,
    leafWetHex: 0x7da348,
    leafBudHex: 0xa8c668,
    pools: { theanine: 1.15, catechin: 1.05, caffeine: 0.90, aroma: 1.05 },
    kBase: { theanine: 0.036, catechin: 0.015, caffeine: 0.020, aroma: 0.030 },
    tHalf: { theanine: 74, catechin: 88, caffeine: 86, aroma: 80 },
    quote: '《茶经 · 五之煮》：“其沸，如鱼目，微有声，为一沸。”细嫩绿茶宜上投或中投护芽，忌高温猛冲与多洗茶。',
  },
  keemun: {
    id: 'keemun',
    name: '祁门红茶',
    category: '红茶 · 全发酵',
    idealTemp: [90, 98],
    idealSteepSec: [15, 45],
    recommendRinse: true,
    preferredOrders: ['lower', 'middle'],
    shallowRGB: [0.95, 0.64, 0.22],
    deepRGB: [0.68, 0.16, 0.04],
    absorbRGB: [0.22, 1.48, 3.10],
    leafDryHex: 0x3b2419,
    leafWetHex: 0x6e311a,
    leafBudHex: 0xa66b2d,
    pools: { theanine: 0.85, catechin: 0.82, caffeine: 1.02, aroma: 1.20 },
    kBase: { theanine: 0.030, catechin: 0.017, caffeine: 0.024, aroma: 0.034 },
    tHalf: { theanine: 82, catechin: 92, caffeine: 88, aroma: 89 },
    quote: '《茶录》重汤色红亮金圈。祁红条索紧细，宜下投法快速温润醒茶 5–8 秒后高温冲泡，则祁门甜香尽显。',
  },
  jasmine: {
    id: 'jasmine',
    name: '茉莉银针',
    category: '花茶 · 窨制',
    idealTemp: [84, 90],
    idealSteepSec: [20, 50],
    recommendRinse: false,
    preferredOrders: ['upper', 'middle'],
    shallowRGB: [0.95, 0.91, 0.62],
    deepRGB: [0.84, 0.66, 0.20],
    absorbRGB: [0.38, 0.45, 1.95],
    leafDryHex: 0x869478,
    leafWetHex: 0x9ab07c,
    leafBudHex: 0xd9dec8,
    pools: { theanine: 1.05, catechin: 0.85, caffeine: 0.88, aroma: 1.35 },
    kBase: { theanine: 0.034, catechin: 0.014, caffeine: 0.019, aroma: 0.038 },
    tHalf: { theanine: 78, catechin: 89, caffeine: 87, aroma: 83 },
    quote: '窨制花茶贵在头泡鲜灵花香与冰糖甜韵。不洗茶、采用上投或中投缓注，最能留住表层茉莉精油。',
  },
};

function sigmoidTemp(T, tHalf, slope = 5.0) {
  return 1 / (1 + Math.exp(-(T - tHalf) / slope));
}

export class BrewEngine {
  constructor(teaId = 'longjing', ambientKey = 'spring') {
    this.ambientKey = AMBIENT_PRESETS[ambientKey] ? ambientKey : 'spring';
    this.reset(teaId, this.ambientKey);
  }

  get ambientPreset() {
    return AMBIENT_PRESETS[this.ambientKey] || AMBIENT_PRESETS.spring;
  }

  get ambientTemp() {
    return this.ambientPreset.temp;
  }

  get tea() {
    return TEAS[this.teaId];
  }

  setAmbient(key) {
    if (!AMBIENT_PRESETS[key]) return;
    const wasColdKettle = !this.stoveLit && Math.abs(this.kettleTemp - this.ambientTemp) < 1.5;
    this.ambientKey = key;
    if (wasColdKettle) this.kettleTemp = this.ambientTemp;
    if (this.waterMl <= 0.5) this.cupTemp = this.ambientTemp;
    if (this.tastingMl <= 0.5) this.tastingTemp = this.ambientTemp;
  }

  reset(teaId = 'longjing', ambientKey = this.ambientKey) {
    this.teaId = TEAS[teaId] ? teaId : 'longjing';
    if (AMBIENT_PRESETS[ambientKey]) this.ambientKey = ambientKey;
    const amb = this.ambientTemp;

    this.brewId = newId();
    this._pendingTasting = null;
    this.steepIndex = 1;
    // Real boiling & cooling state (starts unlit at ambient room temp)
    this.stoveLit = false;
    this.stoveHeat = 0.0;
    this.kettleOnStove = true;
    this.kettleLidOpen = false;
    this.kettleMaxMl = 550;
    this.kettleWaterMl = 550;
    this.kettleTemp = amb;
    this.lidRattleIntensity = 0.0;
    this.boilingStage = 'cold'; // cold | warm | crabEye | fishEye | rolling

    // Cup & tasting state
    this.endWaterPour();
    this.cupTemp = amb;
    this.cupWarmed = false;
    this.tastingTemp = amb;
    this.tastingWarmed = false;
    this.dryGrams = 0;
    this.waterMl = 0;
    this.tastingMl = 0;
    this.steepSec = 0;
    this.initialWaterTempInCup = null;
    this.methodOrder = null;
    this.waterAtTeaAdd = 0;
    this.rinsed = false;
    this.rinseSec = 0;
    this.leafAwakening = 0.0;
    this.pourStyleCounts = { wall: 0, circle: 0, center: 0, high: 0, low: 0 };
    this.remaining = { ...TEAS[this.teaId].pools };
    this.extracted = { theanine: 0, catechin: 0, caffeine: 0, aroma: 0 };
    this.tastingSnapshot = null;
    this.aromaLoss = 0;
    this.petNourishCount = 0;
    this.usedThermometer = false;

    // Continuous drain trackers for physical warming / rinsing
    this._drainedHotWaterMl = 0;
    this._drainedRinseMl = 0;
    this._drainedTeaMl = 0;
  }

  switchTea(teaId) {
    if (!TEAS[teaId]) return;
    if (this.dryGrams <= 0.05) {
      this.teaId = teaId;
      this.remaining = { ...TEAS[teaId].pools };
    }
  }

  refillKettle(ml = 550) {
    const add = Math.max(0, Math.min(ml, this.kettleMaxMl - this.kettleWaterMl));
    if (add <= 0.1) return 0;
    const total = this.kettleWaterMl + add;
    this.kettleTemp = (this.kettleWaterMl * this.kettleTemp + add * this.ambientTemp) / total;
    this.kettleWaterMl = total;
    return add;
  }

  consumeKettleWater(ml) {
    const actual = Math.min(Math.max(0, ml), this.kettleWaterMl);
    this.kettleWaterMl -= actual;
    return actual;
  }

  addTea(grams) {
    if (grams <= 0) return;
    if (this.dryGrams === 0) {
      this.waterAtTeaAdd = this.waterMl;
      this.methodOrder = this.waterMl <= 12 ? 'lower' : 'upper';
    }
    this.dryGrams = Math.min(8.0, this.dryGrams + grams);
  }

  // End on loss of flow, release, draining or transfer to a tasting cup.
  // The last successful mix is the recorded temperature, before cooling.
  endWaterPour() {
    this._capturingFirstPour = false;
  }

  addWater(ml, heightNorm = 0.3, zone = 'wall', consumeKettle = false) {
    if (ml <= 0 || this.waterMl >= 220) return 0;
    let available = ml;
    if (consumeKettle) available = this.consumeKettleWater(Math.min(ml, 220 - this.waterMl));
    const actualMl = Math.min(available, 220 - this.waterMl);
    if (actualMl <= 0) return 0;

    const airDrop = 1.6 + heightNorm * 5.2;
    const incomingTemp = Math.max(this.ambientTemp, this.kettleTemp - airDrop);
    const cupHeatCap = this.cupWarmed ? 8 : 34;
    const prevCupBase = this.waterMl === 0 ? (this.cupWarmed ? Math.max(this.ambientTemp + 45, 70) : this.ambientTemp) : this.cupTemp;
    const prevHeat = this.waterMl * this.cupTemp + cupHeatCap * prevCupBase;
    const mixedTemp = (prevHeat + actualMl * incomingTemp) / (this.waterMl + actualMl + cupHeatCap);

    if (this.waterMl < 5 && this.dryGrams > 0 && this.initialWaterTempInCup === null) {
      this._capturingFirstPour = true;
    }
    if (this._capturingFirstPour) this.initialWaterTempInCup = mixedTemp;
    this.waterMl += actualMl;
    this.cupTemp = mixedTemp;

    if (this.dryGrams > 0) {
      if (!this.methodOrder) this.methodOrder = 'lower';
      else if (this.waterAtTeaAdd > 12 && this.waterAtTeaAdd < 120 && this.waterMl > this.waterAtTeaAdd + 35) {
        this.methodOrder = 'middle';
      }
    }
    if (zone) this.pourStyleCounts[zone] = (this.pourStyleCounts[zone] || 0) + 1;
    if (heightNorm > 0.62) this.pourStyleCounts.high += 1;
    else if (heightNorm < 0.35) this.pourStyleCounts.low += 1;
    return actualMl;
  }

  warmAndDump() {
    this.endWaterPour();
    if (this.waterMl > 20 && this.dryGrams === 0 && this.cupTemp > 52) this.cupWarmed = true;
    this.waterMl = 0;
    this.steepSec = 0;
    this.initialWaterTempInCup = null;
    this.extracted = { theanine: 0, catechin: 0, caffeine: 0, aroma: 0 };
    this.aromaLoss = 0;
    this._drainedHotWaterMl = 0;
    this.pourStyleCounts = { wall: 0, circle: 0, center: 0, high: 0, low: 0 };
  }

  rinseTea() {
    if (this.waterMl <= 10 || this.dryGrams <= 0.1) return false;
    this.rinsed = true;
    this.rinseSec += this.steepSec;
    this.endWaterPour();
    this.cupWarmed = true;
    this.leafAwakening = Math.min(1.0, this.leafAwakening + Math.min(1.0, (this.steepSec + 2.5) / 8.0));
    this.waterMl = 0;
    this.steepSec = 0;
    this.initialWaterTempInCup = null;
    this.extracted = { theanine: 0, catechin: 0, caffeine: 0, aroma: 0 };
    this.aromaLoss = 0;
    this._drainedRinseMl = 0;
    this.pourStyleCounts = { wall: 0, circle: 0, center: 0, high: 0, low: 0 };
    return true;
  }

  // Continuous physics draining of glass cup into waste bowl / tray / onto tea pets
  drainCupWater(ml) {
    const moved = Math.min(Math.max(0, ml), this.waterMl);
    if (moved <= 0) return { moved: 0, event: null };
    this.endWaterPour();
    const tempBefore = this.cupTemp;
    this.waterMl -= moved;

    let event = null;
    if (this.dryGrams <= 0.05) {
      if (tempBefore >= 52) this._drainedHotWaterMl += moved;
      if (this.waterMl <= 6) {
        if (this._drainedHotWaterMl >= 22) {
          this.cupWarmed = true;
          event = 'warmed';
        }
        this.waterMl = 0;
        this.steepSec = 0;
        this.initialWaterTempInCup = null;
        this._drainedHotWaterMl = 0;
      }
    } else if (this.steepIndex === 1 && !this.rinsed && this.steepSec <= 32) {
      this._drainedRinseMl += moved;
      if (this.waterMl <= 8 && this._drainedRinseMl >= 20) {
        this.rinsed = true;
        this.rinseSec += this.steepSec;
        this.cupWarmed = true;
        this.leafAwakening = Math.min(1.0, this.leafAwakening + Math.min(1.0, (this.steepSec + 2.5) / 8.0));
        this.waterMl = 0;
        this.steepSec = 0;
        this.initialWaterTempInCup = null;
        this.extracted = { theanine: 0, catechin: 0, caffeine: 0, aroma: 0 };
        this.aromaLoss = 0;
        this._drainedRinseMl = 0;
        this.pourStyleCounts = { wall: 0, circle: 0, center: 0, high: 0, low: 0 };
        event = 'rinsed';
      }
    } else {
      this._drainedTeaMl += moved;
      if (this.waterMl <= 6 && this._drainedTeaMl >= 20) {
        this.startNextSteep(false);
        this._drainedTeaMl = 0;
        event = 'nextSteep';
      }
    }
    return { moved, event, temp: tempBefore };
  }

  pourToTasting(ml) {
    if (this.waterMl <= 1 || this.tastingMl >= 165) return 0;
    const moved = Math.min(Math.max(0, ml), this.waterMl, 165 - this.tastingMl);
    if (moved <= 0) return 0;
    this.endWaterPour();
    const incomingT = Math.max(this.ambientTemp, this.cupTemp - 2.4);
    const prevHeat = this.tastingMl * this.tastingTemp + (this.tastingWarmed ? 6 : 18) * (this.tastingMl < 1 ? this.ambientTemp : this.tastingTemp);
    this.tastingTemp = (prevHeat + moved * incomingT) / (this.tastingMl + moved + (this.tastingWarmed ? 6 : 18));
    this.waterMl -= moved;
    this.tastingMl += moved;
    if (this.tastingTemp > 52) this.tastingWarmed = true;
    // Do not record a rinse, water-only pour, or a preview of an empty cup.
    // The last positive transfer owns the note even if the next frame drains
    // the remaining tea onto the tray. Only finishTastingPour emits a record.
    if (this.dryGrams > 0.05 && this.steepSec > 0 && this.initialWaterTempInCup !== null) {
      this.tastingSnapshot = this.evaluate();
      this._pendingTasting = {
        report: this.tastingSnapshot, teaId: this.teaId, ambientKey: this.ambientKey,
        brewId: this.brewId, methodOrder: this.methodOrder, rinsed: this.rinsed,
      };
    }
    return moved;
  }

  /** Consume the completed gesture once. Network retries must reuse this value. */
  finishTastingPour() {
    const pending = this._pendingTasting;
    if (!pending) return null;
    this._pendingTasting = null;
    const { report, ...brew } = pending;
    const { steepIndex, grams, totalMl, initTemp, steepSec } = report;
    return Object.freeze({
      ...brew, modelVersion: '4.6', eventId: newId(),
      steepIndex, grams, totalMl, initTemp, steepSec,
      flavors: Object.freeze(report.flavors.map(({ label, val }) => Object.freeze({ label, val }))),
    });
  }

  /** Keep the stove and kettle, but clear every tea-specific counter. */
  clearTea() {
    this.endWaterPour();
    this.brewId = newId();
    this._pendingTasting = null;
    this.tastingSnapshot = null;
    this.steepIndex = 1;
    this.dryGrams = this.waterMl = this.tastingMl = this.steepSec = 0;
    this.rinsed = this.usedThermometer = false;
    this.rinseSec = this.leafAwakening = this.aromaLoss = 0;
    this.initialWaterTempInCup = this.methodOrder = null;
    this.waterAtTeaAdd = this.petNourishCount = 0;
    this._drainedHotWaterMl = this._drainedRinseMl = this._drainedTeaMl = 0;
    this.remaining = { ...this.tea.pools };
    this.extracted = { theanine: 0, catechin: 0, caffeine: 0, aroma: 0 };
    this.pourStyleCounts = { wall: 0, circle: 0, center: 0, high: 0, low: 0 };
  }

  addKettleWaterToTasting(ml) {
    const actual = Math.min(this.consumeKettleWater(ml), 165 - this.tastingMl);
    if (actual <= 0) return 0;
    const incomingT = Math.max(this.ambientTemp, this.kettleTemp - 3.5);
    this.tastingTemp = (this.tastingMl * this.tastingTemp + actual * incomingT) / (this.tastingMl + actual + 10);
    this.tastingMl += actual;
    if (this.tastingTemp > 52) this.tastingWarmed = true;
    return actual;
  }

  drainTastingCup(ml) {
    const moved = Math.min(Math.max(0, ml), this.tastingMl);
    this.tastingMl -= moved;
    if (this.tastingMl < 2) {
      this.tastingMl = 0;
      this.tastingSnapshot = null;
    }
    return moved;
  }

  startNextSteep(clearTasting = true) {
    this.endWaterPour();
    this.steepIndex += 1;
    this._drainedTeaMl = this._drainedRinseMl = 0;
    this.waterMl = 0;
    if (clearTasting) {
      this.tastingMl = 0;
      this.tastingSnapshot = null;
    } else if (this.tastingMl <= 1) {
      this.tastingSnapshot = null;
    }
    this.steepSec = 0;
    this.cupWarmed = true;
    this.leafAwakening = 1.0;
    this.initialWaterTempInCup = null;
    this.extracted = { theanine: 0, catechin: 0, caffeine: 0, aroma: 0 };
    this.aromaLoss = 0;
    this.pourStyleCounts = { wall: 0, circle: 0, center: 0, high: 0, low: 0 };
  }

  stepThermal(dt) {
    const amb = this.ambientTemp;
    const draft = this.ambientPreset.draftFactor;

    // Charcoal bed ramps up smoothly over ~4s when lit, fades slowly when extinguished
    const targetFire = this.stoveLit ? 1.0 : 0.0;
    const fireRate = this.stoveLit ? 0.36 : 0.28;
    this.stoveHeat += (targetFire - this.stoveHeat) * Math.min(1, fireRate * dt * 2.2);

    // Kettle heating vs Newton cooling
    if (this.kettleWaterMl > 1) {
      const massFactor = Math.pow(550 / Math.max(this.kettleWaterMl, 140), 0.45);
      const lidFactor = this.kettleLidOpen ? 2.35 : 1.0;

      // Ambient Newton heat loss always acts (much faster when off stove or lid open)
      const kCool = 0.0115 * lidFactor * draft * massFactor;
      let dT = -(this.kettleTemp - amb) * kCool * dt;

      if (this.kettleOnStove && this.stoveHeat > 0.02) {
        // Real heating: ~18-22s from 22C to 100C for 550ml
        const heatGain = 4.65 * this.stoveHeat * Math.min(1.65, 550 / Math.max(this.kettleWaterMl, 220));
        dT += heatGain * dt;
      }

      this.kettleTemp = Math.max(amb, Math.min(100.0, this.kettleTemp + dT));

      // Gentle steam boil-off at rolling boil
      if (this.kettleTemp >= 99.4 && this.kettleOnStove && this.stoveHeat > 0.3) {
        this.kettleWaterMl = Math.max(10, this.kettleWaterMl - 0.65 * dt);
      }
    } else {
      this.kettleTemp += (amb - this.kettleTemp) * 0.05 * dt;
    }

    // Three Boils classification (《茶经》三沸)
    if (this.kettleWaterMl <= 10 || this.kettleTemp < 52) this.boilingStage = 'cold';
    else if (this.kettleTemp < 72) this.boilingStage = 'warm';
    else if (this.kettleTemp < 86) this.boilingStage = 'crabEye';
    else if (this.kettleTemp < 96.5) this.boilingStage = 'fishEye';
    else this.boilingStage = 'rolling';

    // Separated kettle lid lifts & rattles at true boil (~97.5-100C) when lid is closed
    const canRattle = !this.kettleLidOpen && this.kettleWaterMl > 20 && this.kettleTemp >= 97.2;
    const targetRattle = canRattle ? Math.min(1.0, (this.kettleTemp - 97.2) / 2.5) * (this.kettleOnStove && this.stoveLit ? 1.0 : 0.45) : 0.0;
    this.lidRattleIntensity += (targetRattle - this.lidRattleIntensity) * Math.min(1, dt * 6.0);

    // Tasting cup cooling
    if (this.tastingMl > 0.5) {
      const tCool = 0.0085 * draft * (1 + (165 - this.tastingMl) / 240);
      this.tastingTemp += (amb - this.tastingTemp) * tCool * dt;
    }
  }

  step(dt) {
    this.stepThermal(dt);
    if (this.waterMl <= 0.5) return;

    const draft = this.ambientPreset.draftFactor;
    const coolRate = 0.0046 * draft * (1 + (220 - this.waterMl) / 400);
    this.cupTemp += (this.ambientTemp - this.cupTemp) * coolRate * dt;

    if (this.dryGrams <= 0.05) return;
    if (this.initialWaterTempInCup === null) this.initialWaterTempInCup = this.cupTemp;
    this.steepSec += dt;

    const tea = this.tea;
    const T = this.cupTemp;
    const volScale = 160 / Math.max(this.waterMl, 50);

    let immersionArea = 1.0, catechinMod = 1.0, aromaMod = 1.0;
    if (this.methodOrder === 'upper' && this.steepIndex === 1 && !this.rinsed) {
      immersionArea = 0.48 + 0.52 * Math.min(1.0, this.steepSec / 14.0);
      catechinMod = 0.82;
      aromaMod = this.teaId === 'keemun' ? 0.88 : 1.08;
    } else if (this.methodOrder === 'middle') {
      immersionArea = 0.88 + 0.12 * Math.min(1.0, this.steepSec / 8.0);
      catechinMod = 0.90;
      aromaMod = 1.12;
    } else {
      immersionArea = 1.08;
      const centerHit = this.pourStyleCounts.center > this.pourStyleCounts.wall ? 1.12 : 1.0;
      catechinMod = 1.10 * centerHit;
    }
    const awakeBoost = this.leafAwakening > 0.2 ? (tea.recommendRinse ? 1.18 : 1.04) : 1.0;

    for (const key of ['theanine', 'catechin', 'caffeine', 'aroma']) {
      let rate = tea.kBase[key] * (0.22 + 1.45 * sigmoidTemp(T, tea.tHalf[key], 5.0)) * immersionArea;
      if (key === 'catechin') rate *= catechinMod;
      if (key === 'aroma') rate *= aromaMod * awakeBoost;
      if (key === 'theanine' && tea.recommendRinse && this.leafAwakening > 0.2) rate *= 1.10;
      const dPool = this.remaining[key] * (1 - Math.exp(-rate * dt));
      this.remaining[key] = Math.max(0, this.remaining[key] - dPool);
      this.extracted[key] += dPool * this.dryGrams * volScale;
    }
    const scaldShield = this.methodOrder === 'upper' ? 0.40 : (this.methodOrder === 'middle' ? 0.62 : 1.15);
    if (T > tea.idealTemp[1] + 4) this.aromaLoss += 0.008 * (T - tea.idealTemp[1] - 3) * scaldShield * dt;
    if (this.steepSec > 75) this.aromaLoss += 0.004 * dt;
  }

  getLiquorDensity() {
    if (this.waterMl <= 0.5 || this.dryGrams <= 0.01) return 0;
    const raw = (this.extracted.theanine * 0.45 + this.extracted.catechin * 0.95 + this.extracted.caffeine * 0.6) / 2.2;
    return Math.min(1.0, Math.max(0.0, 1 - Math.exp(-raw * 1.35)));
  }

  evaluate() {
    const tea = this.tea, e = this.extracted;
    const T0 = this.initialWaterTempInCup ?? this.cupTemp;
    const scaldShield = this.methodOrder === 'upper' ? 0.45 : (this.methodOrder === 'middle' ? 0.65 : 1.18);
    const scaldPenalty = Math.max(0, (T0 - (tea.idealTemp[1] + 2)) * 4.5 * scaldShield);

    const umami = Math.min(100, Math.max(0, Math.round(e.theanine * 38 - scaldPenalty * 0.45)));
    const sweet = Math.min(100, Math.max(0, Math.round(e.theanine * 28 + Math.max(0, 22 - e.catechin * 12))));
    const aroma = Math.min(100, Math.max(5, Math.round(e.aroma * 42 - this.aromaLoss * 24)));
    const bitter = Math.min(100, Math.max(0, Math.round(e.caffeine * 36 + scaldPenalty * 0.85)));
    const astringent = Math.min(100, Math.max(0, Math.round(e.catechin * 44 + scaldPenalty * 1.05)));
    const body = Math.min(100, Math.max(0, Math.round((e.theanine + e.catechin + e.caffeine) * 16)));

    const tags = [];
    tags.push({ text: `节气室温 · ${this.ambientPreset.label}`, cls: '' });
    if (this.usedThermometer) tags.push({ text: '探针测温控火', cls: 'gold' });
    else tags.push({ text: '盲控火候 · 凭觉悟汤', cls: '' });

    if (this.methodOrder === 'upper') tags.push({ text: '上投法（先水后茶 · 缓润护芽）', cls: '' });
    else if (this.methodOrder === 'middle') tags.push({ text: '中投法（水→茶→水 · 兼顾激香）', cls: '' });
    else if (this.methodOrder === 'lower') {
      const warnLower = !tea.preferredOrders.includes('lower') && T0 > tea.idealTemp[1];
      tags.push({ text: '下投法（先茶后水 · 浓厚快出）', cls: warnLower ? 'warn' : '' });
    }
    if (this.rinsed) {
      if (tea.recommendRinse && this.rinseSec <= 12) tags.push({ text: `快润洗茶 ${Math.round(this.rinseSec)}s · 醒叶扬香`, cls: '' });
      else if (!tea.recommendRinse) tags.push({ text: `已洗茶 ${Math.round(this.rinseSec)}s（细嫩茶略损头道鲜香）`, cls: 'warn' });
      else tags.push({ text: `洗茶 ${Math.round(this.rinseSec)}s 偏久 · 流失精华`, cls: 'warn' });
    } else if (tea.recommendRinse) {
      tags.push({ text: '未洗茶（祁红快润可更舒展）', cls: 'gold' });
    } else if (this.dryGrams > 0.1) {
      tags.push({ text: '免洗直泡 · 锁住头道鲜爽', cls: '' });
    }
    tags.push(this.cupWarmed ? { text: '已温杯蓄香', cls: '' } : { text: '未温杯（首泡略失温）', cls: 'warn' });
    if (this.petNourishCount > 0) tags.push({ text: `已润养茶宠 ${this.petNourishCount} 次`, cls: 'gold' });

    const lines = [];
    if (this.dryGrams < 0.5 || this.waterMl + this.tastingMl < 25) {
      lines.push('尚未完成投茶或注水。请先执火折子点燃红泥炭炉，听蟹眼至腾波水沸，再依室温静置晾温后冲泡；也可执复古温度计探入壶口辅助校准直觉。');
    } else {
      lines.push(`本次在「${this.ambientPreset.label}」环境下${this.usedThermometer ? '借助温度计探针' : '全程凭声汽直觉盲控'}，模拟入水温度为 ${T0.toFixed(1)}℃（${tea.name}适温 ${tea.idealTemp[0]}–${tea.idealTemp[1]}℃）。`);
      if (this.methodOrder === 'upper') {
        lines.push(`采用「上投法」（先水后茶）：水先略降微温，干茶浮面徐徐吸水，有效降低了儿茶素瞬时溶出与烫熟风险${this.teaId === 'keemun' ? '；但对祁红而言前期浸润偏慢，香气厚度略逊于下投法。' : '，正契合细嫩芽茶的清鲜美学。'}`);
      } else if (this.methodOrder === 'middle') {
        lines.push('采用「中投法」（先注少许水温润，投茶后再续满）：既避免热水直烫芽头，又借二段水流翻涌扬香，茶汤层次均衡。');
      } else {
        lines.push(`采用「下投法」（先茶后水）：干茶瞬间受热充分浸润、汤感来得更浓快${T0 > tea.idealTemp[1] + 2 ? '，但配合偏高水温使嫩叶苦涩感放大。' : '。'}`);
      }
      if (this.rinsed) {
        if (tea.recommendRinse && this.rinseSec <= 12) lines.push(`本泡前进行了 ${Math.round(this.rinseSec)} 秒快速温润泡，紧结条索提前舒展，正式首泡香气更聚焦顺滑。`);
        else if (!tea.recommendRinse) lines.push(`因对${tea.name}进行了 ${Math.round(this.rinseSec)} 秒洗茶，表层易溶的头道茶氨酸与鲜灵清香已随洗茶水流失一部分，细嫩绿茶/花茶建议免洗直泡。`);
        else lines.push(`洗茶耗时 ${Math.round(this.rinseSec)} 秒偏久，已提前析出并倒掉较多可溶风味物质，建议控制在 5–8 秒内快出。`);
      }
      if (T0 > tea.idealTemp[1] + 3) lines.push(`模拟入水温度 ${T0.toFixed(1)}℃ 偏高，下泡可将陶壶提离炭炉并揭盖静置晾凉片刻再注水。`);
      else if (T0 < tea.idealTemp[0] - 4) lines.push(`模拟入水温度 ${T0.toFixed(1)}℃ 偏凉，香气尚未全开，建议先注热水温杯并缩短离炉静置时间。`);
      else lines.push(`入水火候拿捏精准，与浸泡 ${Math.round(this.steepSec)} 秒节奏和谐，保留叶底可续水下一泡。`);
    }

    return {
      teaName: tea.name,
      steepIndex: this.steepIndex,
      grams: this.dryGrams,
      totalMl: Math.round(this.waterMl + this.tastingMl),
      initTemp: T0,
      ambientLabel: this.ambientPreset.label,
      steepSec: Math.round(this.steepSec),
      flavors: [
        { label: '鲜爽', val: umami, color: '#6b9b58' },
        { label: '甜润', val: sweet, color: '#c49746' },
        { label: '香气', val: aroma, color: '#4f8578' },
        { label: '汤感', val: body, color: '#8a6d4b' },
        { label: '苦度', val: bitter, color: '#a85a3a' },
        { label: '涩感', val: astringent, color: '#8c3f34' },
      ],
      chems: [
        { label: '茶氨酸', val: Math.min(100, Math.round(e.theanine * 40)), color: '#6b9b58' },
        { label: '儿茶素', val: Math.min(100, Math.round(e.catechin * 42)), color: '#a85a3a' },
        { label: '咖啡碱', val: Math.min(100, Math.round(e.caffeine * 40)), color: '#8c5334' },
        { label: '挥发香', val: Math.min(100, Math.max(4, Math.round(e.aroma * 40 - this.aromaLoss * 20))), color: '#4f8578' },
      ],
      tags,
      diagnosis: lines.join(' '),
      quote: tea.quote,
    };
  }
}
