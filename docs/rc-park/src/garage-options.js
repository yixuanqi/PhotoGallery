// These software setup choices are relative adjustments to the reference vehicle.
// The multipliers describe the simulation controls, without assigning real tire or gearbox specifications.
export const GARAGE_OPTIONS = Object.freeze({
    tires: Object.freeze({
        stock: Object.freeze({ label: '原厂通用胎', description: '硬地抓地最高，软地使用默认抓地。',
            grip: Object.freeze({}) }),
        sand: Object.freeze({ label: '宽花纹沙地胎', description: '增加沙地抓地，降低硬地抓地。',
            grip: Object.freeze({ hardstand: 0.91, sand: 1.60, mud: 1.12, wet: 0.88 }) }),
        mud: Object.freeze({ label: '深齿泥地胎', description: '增加泥地抓地，降低硬地和沙地抓地。',
            grip: Object.freeze({ hardstand: 0.83, sand: 0.93, mud: 1.65, wet: 0.94 }) })
    }),
    gearing: Object.freeze({
        stock: Object.freeze({ label: '标准齿比', description: '原厂扭矩与速度上限。', forceScale: 1, speedScale: 1 }),
        low: Object.freeze({ label: '低速齿比', description: '增加轮上驱动力，降低最高速度。',
            forceScale: 1.45, speedScale: 0.72 })
    }),
    suspension: Object.freeze({
        stock: Object.freeze({ label: '原厂悬架', description: '保留默认支撑和回弹。',
            stiffnessScale: 1, compressionScale: 1, reboundScale: 1 }),
        soft: Object.freeze({ label: '软弹簧套件', description: '降低弹簧刚度与阻尼，增加静态下沉。',
            stiffnessScale: 0.75, compressionScale: 0.90, reboundScale: 0.87 })
    }),
    battery: Object.freeze({
        stock: Object.freeze({ label: '标准电池', description: '电池 0.28 kg · 整车 2.20 kg。', massKg: 0.28,
            caseSize: Object.freeze([0.102, 0.030, 0.108]), caseColor: '#51687c', caseMark: 'STD' }),
        light: Object.freeze({ label: '轻量电池', description: '电池 0.18 kg · 整车 2.10 kg。', massKg: 0.18,
            caseSize: Object.freeze([0.084, 0.022, 0.087]), caseColor: '#528575', caseMark: 'LITE' }),
        heavy: Object.freeze({ label: '重型电池', description: '电池 0.42 kg · 整车 2.34 kg。', massKg: 0.42,
            caseSize: Object.freeze([0.122, 0.041, 0.124]), caseColor: '#9a5546', caseMark: 'HEAVY' })
    }),
    skin: Object.freeze({
        stock: Object.freeze({ label: '橙青原厂涂装', description: '橙色车头、青色后斗与浅色车顶。' }),
        sand: Object.freeze({ label: '沙丘涂装', description: '暖沙色车头、岩褐色后斗与浅砂色车顶。',
            palette: Object.freeze({ hood: '#c99a57', bed: '#847250', roof: '#f1d9ab' }) }),
        forest: Object.freeze({ label: '林地涂装', description: '橄榄绿车头、松绿色后斗与米灰色车顶。',
            palette: Object.freeze({ hood: '#688658', bed: '#497163', roof: '#d9d2bd' }) })
    })
});

export const DEFAULT_SETUP = Object.freeze({ tires: 'stock', gearing: 'stock', suspension: 'stock', battery: 'stock', skin: 'stock' });

export function normalizeSetup(input) {
    return Object.freeze(Object.fromEntries(Object.entries(GARAGE_OPTIONS).map(([slot, options]) => {
        const selected = input?.[slot];
        return [slot, typeof selected === 'string' && Object.hasOwn(options, selected) ? selected : DEFAULT_SETUP[slot]];
    })));
}
