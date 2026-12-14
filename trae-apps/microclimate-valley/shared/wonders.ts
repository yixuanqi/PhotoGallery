// wonders.ts — 《微气候山谷》全部 24 枚水彩奇观的结构化配方与攻略目录（与前端 wonderJournal.js 100% 对齐）
export interface WonderRecipe {
  id: string;
  name: string;
  zone: "bay" | "village" | "forest" | "alpine";
  bonus: boolean;
  focusX: number;
  focusY: number;
  recommendedSeason: "spring" | "summer" | "late-autumn" | "winter" | "any";
  timeOfDay: "day" | "night" | "dusk" | "dawn" | "any";
  guide: string;
  canAutoDirect: boolean;
}

export const WONDER_RECIPES: WonderRecipe[] = [
  { id: "rainbow", name: "雨后双虹", zone: "village", bonus: false, focusX: 1450, focusY: 470, recommendedSeason: "spring", timeOfDay: "day", guide: "白昼在村落上空挤云降下一阵春雨后放晴，即可在天空架起双彩虹。", canAutoDirect: true },
  { id: "sunset", name: "珊瑚火烧云", zone: "village", bonus: false, focusX: 1080, focusY: 460, recommendedSeason: "late-autumn", timeOfDay: "dusk", guide: "将太阳慢慢拉低靠近西海地平线，整片天幕会染成宫崎骏珊瑚晚霞。", canAutoDirect: true },
  { id: "fireflies", name: "仲夏星夜萤火", zone: "village", bonus: false, focusX: 1380, focusY: 540, recommendedSeason: "summer", timeOfDay: "night", guide: "在温暖无雨的夏夜切至村落麦田，萤火虫群会在微风中轻盈升起。", canAutoDirect: true },
  { id: "lowTide", name: "月夜退潮拾贝", zone: "bay", bonus: false, focusX: 640, focusY: 620, recommendedSeason: "summer", timeOfDay: "night", guide: "星夜将明月拖高至海湾高空，潮水退去露出发光贝壳与海星。", canAutoDirect: true },
  { id: "snowman", name: "冬日红巾雪人", zone: "village", bonus: false, focusX: 1180, focusY: 560, recommendedSeason: "winter", timeOfDay: "day", guide: "冬日或低温下在农舍上空降雪，门前会逐渐堆起戴红围巾的雪人。", canAutoDirect: true },
  { id: "fireRescue", name: "雷火甘霖救援", zone: "forest", bonus: false, focusX: 2150, focusY: 520, recommendedSeason: "summer", timeOfDay: "any", guide: "双击浓云劈雷引燃树林，再立刻拖云降雨扑灭林火获得村民欢呼。", canAutoDirect: false },
  { id: "harborTrade", name: "灯塔商船靠港", zone: "bay", bonus: false, focusX: 680, focusY: 560, recommendedSeason: "any", timeOfDay: "any", guide: "提升村落繁华度建起灯塔，商船便会循着光束驶入海湾码头。", canAutoDirect: false },
  { id: "bakeryWarmth", name: "风磨麦香烤炉", zone: "village", bonus: false, focusX: 1220, focusY: 540, recommendedSeason: "spring", timeOfDay: "day", guide: "浇灌麦田促其成熟并吹风加速风车磨面，面包房烤炉会燃起暖香。", canAutoDirect: false },
  { id: "orographicSnow", name: "雪峰地形飞雪", zone: "alpine", bonus: false, focusX: 3560, focusY: 440, recommendedSeason: "winter", timeOfDay: "day", guide: "刮东风把湿润云团推上东境雪峰迎风坡，触发地形抬升凝结降雪。", canAutoDirect: true },
  { id: "gliderDelivery", name: "风行滑翔传信", zone: "alpine", bonus: false, focusX: 3520, focusY: 420, recommendedSeason: "spring", timeOfDay: "day", guide: "吹起顺畅东风托举风车高坡起飞的滑翔翼，护送它飞抵雪山气象小屋。", canAutoDirect: true },
  { id: "alpineAurora", name: "高寒星夜极光", zone: "alpine", bonus: false, focusX: 3580, focusY: 380, recommendedSeason: "winter", timeOfDay: "night", guide: "低温星夜来到东境雪峰天池，清透水彩绿紫极光帷幕将在夜空舞动。", canAutoDirect: true },
  { id: "skyLanterns", name: "星夜孔明灯祭", zone: "village", bonus: false, focusX: 1380, focusY: 460, recommendedSeason: "any", timeOfDay: "night", guide: "星夜放飞满天祈愿孔明灯，还可划风引导温暖灯河穿越整个山谷。", canAutoDirect: true },
  { id: "solarHalo", name: "冰晶日晕幻日", zone: "village", bonus: false, focusX: 1120, focusY: 420, recommendedSeason: "spring", timeOfDay: "day", guide: "晴朗微凉的白昼将薄云轻推到太阳附近，高空冰晶会折射出 22° 日晕。", canAutoDirect: false },
  { id: "lightningTamed", name: "红铜避雷金辉", zone: "village", bonus: false, focusX: 1715, focusY: 500, recommendedSeason: "summer", timeOfDay: "any", guide: "扑灭一次雷火后村落会立起红铜避雷针，再次劈雷即可见证导流金辉。", canAutoDirect: false },
  { id: "climateHarmony", name: "晴风丰水聚落", zone: "village", bonus: false, focusX: 1280, focusY: 540, recommendedSeason: "spring", timeOfDay: "day", guide: "持续保持晴暖、多风或丰水气候约 20 秒，村落会长出向日葵、铜雨链或风铃风车。", canAutoDirect: false },
  { id: "winterRime", name: "霜窗冰柱雾凇", zone: "forest", bonus: false, focusX: 2980, focusY: 460, recommendedSeason: "winter", timeOfDay: "day", guide: "持续保持高寒低温，屋檐凝结冰柱，东境松林挂满晶莹银白雾凇。", canAutoDirect: false },
  { id: "botanicalGlasshouse", name: "暖阳丰水玻璃花房", zone: "village", bonus: true, focusX: 1746, focusY: 560, recommendedSeason: "spring", timeOfDay: "day", guide: "同时保持暖阳与丰水微气候，风车旁会筑起一座手绘水彩玻璃花房。", canAutoDirect: true },
  { id: "alpineOnsen", name: "高寒暖阳雪山温泉", zone: "forest", bonus: true, focusX: 2615, focusY: 540, recommendedSeason: "winter", timeOfDay: "day", guide: "在高寒雪季配合暖阳照耀东坡，林缘会涌出冒着暖雾的露天温泉。", canAutoDirect: true },
  { id: "windRainBells", name: "祈风木铃廊与经幡冰铃", zone: "village", bonus: true, focusX: 980, focusY: 560, recommendedSeason: "spring", timeOfDay: "any", guide: "长期多风与丰水或高寒叠加，石桥旁搭起木铃廊，雪峰垭口挂起冰铃经幡。", canAutoDirect: false },
  { id: "seasonalRituals", name: "四季社区微仪式", zone: "village", bonus: true, focusX: 1352, focusY: 560, recommendedSeason: "late-autumn", timeOfDay: "night", guide: "体验春夏秋冬的溪流放纸船、海湾晒盐、秋夜广场篝火或冬日冰灯。", canAutoDirect: false },
  { id: "meteorWish", name: "星落许愿", zone: "village", bonus: true, focusX: 1380, focusY: 420, recommendedSeason: "any", timeOfDay: "night", guide: "在静谧星夜轻点夜空，唤落一颗许愿流星并泛起金色星辉。", canAutoDirect: true },
  { id: "morningDewFrost", name: "破晓晨露霜晶", zone: "village", bonus: true, focusX: 1420, focusY: 560, recommendedSeason: "spring", timeOfDay: "dawn", guide: "把月亮拖落迎接破晓，草叶与农舍间会凝结晶莹晨露或晨霜。", canAutoDirect: false },
  { id: "sunshowerPrism", name: "太阳雨微虹", zone: "village", bonus: true, focusX: 1580, focusY: 515, recommendedSeason: "summer", timeOfDay: "day", guide: "盛夏烈日晴空下让一朵孤云轻轻洒雨，雨幕中会浮现灵动棱镜微虹。", canAutoDirect: true },
  { id: "cloudCascade", name: "雪峰翻山云瀑", zone: "alpine", bonus: true, focusX: 3540, focusY: 455, recommendedSeason: "spring", timeOfDay: "day", guide: "湿润气团在强风推动下越过雪峰垭口倾泻而下，形成壮观翻山云瀑。", canAutoDirect: true },
];
