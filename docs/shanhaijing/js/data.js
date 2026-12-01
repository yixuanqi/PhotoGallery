// 《山海经》六异兽数据配置（与 assets/beasts_config_6.json 同步，支持本地 file:// 直接双击打开）
window.SHANHAI_DATA = {
  "project": "《山海经 · 异兽活态志》六异兽交互长卷",
  "design_resolution": {
    "width": 1920,
    "height": 1080
  },
  "palette": {
    "parchment_bg": "#F3EDE0",
    "parchment_card": "#FAF6EE",
    "ink_primary": "#1F1E1C",
    "ink_secondary": "#5E5A52",
    "vermilion_accent": "#B83B2A"
  },
  "beasts": [
    {
      "id": "01",
      "name": "灵蛇",
      "region": "中山经 · 幽谷水泽",
      "theme_color": "#2F5D62",
      "bg_tint": "#F3EDE0",
      "audio_hint": "幽谷水滴与鳞甲微动",
      "has_real_art": true,
      "map_pos_pct": {
        "x": 14.1,
        "y": 51.4
      },
      "stages": [
        {
          "stage": 0,
          "label": "初遇 · 剪影",
          "title": "幽谷迷雾 · 灵蛇初探",
          "desc": "墨色剪影隐现于幽谷水泽之间。点击左侧异兽剪影，拨开云雾，开启从幼态至完全体的陪伴式成长记录。",
          "image": "assets/01_silhouette.png",
          "cta": "点击剪影 · 拨雾唤醒"
        },
        {
          "stage": 1,
          "label": "一阶 · 幼态",
          "title": "灵蛇 · 雏形初现",
          "desc": "幼年形态身形小巧，头顶苍角初露锋芒，颈侧褶膜尚未完全舒展，尾梢已带雪白绒羽特征。",
          "image": "assets/01_stage1.png",
          "cta": "注入灵气 · 进阶成长"
        },
        {
          "stage": 2,
          "label": "二阶 · 成长期",
          "title": "灵蛇 · 蜕鳞展膜",
          "desc": "身躯明显拉长盘曲，背鳞转青灰质感，颈部伞膜舒展如扇并浮现暗红纹路，已初具山海志怪气势。",
          "image": "assets/01_stage2.png",
          "cta": "化形蜕变 · 迈向完全体"
        },
        {
          "stage": 3,
          "label": "三阶 · 完全体",
          "title": "灵蛇 · 化形大成",
          "desc": "完全体形态已全部解锁。请点击异兽身上的朱砂红特征光点（双叉苍角、颈部褶膜、赤信长舌、雪羽尾梢），展开古籍原文考据。",
          "image": "assets/01_stage3.png",
          "cta": "重温初遇 · 归于剪影"
        }
      ],
      "hotspots": [
        {
          "id": "horn",
          "title": "双叉苍角",
          "x_pct": 44.2,
          "y_pct": 20.8,
          "original_text": "《中山经》志怪意象：「头生双角，状若虬枝，感风雨而鸣。」",
          "detail": "完全体阶段额顶双角明显分叉延展，呈枯木暖褐色，与冷青灰鳞甲形成鲜明冷暖对比。"
        },
        {
          "id": "frill",
          "title": "颈部褶膜",
          "x_pct": 55.8,
          "y_pct": 32.5,
          "original_text": "《中山经》志怪意象：「颈张如伞，纹含烟霞，遇敌则舒展示威。」",
          "detail": "宽阔的放射状伞膜带有水墨晕染与暗红斑纹，是这只异兽最具辨识度的视觉轮廓。"
        },
        {
          "id": "tongue",
          "title": "赤信长舌",
          "x_pct": 27.5,
          "y_pct": 42.0,
          "original_text": "《中山经》志怪意象：「赤舌微吐，能辨山泽灵气与百步微动。」",
          "detail": "细长分叉的暗红色信子微吐于唇齿之间，在冷青灰鳞甲与幽谷薄岚的映衬下格外醒目，尽显灵蛇敏锐警觉之态。"
        },
        {
          "id": "tail",
          "title": "雪羽尾梢",
          "x_pct": 75.8,
          "y_pct": 70.8,
          "original_text": "《中山经》志怪意象：「尾端生白毫，游于幽渊而微光可辨。」",
          "detail": "深青鳞尾末端衔接一簇毛绒感白羽，让整体冷暗色调拥有轻盈的视觉收尾。"
        }
      ],
      "num_zh": "壹",
      "breath_type": "coil",
      "particle_type": "mist",
      "poem": "幽谷深潭起薄岚，苍角赤信隐寒鳞。",
      "map_x_pct": 14.5,
      "map_y_pct": 52.0
    },
    {
      "id": "02",
      "name": "九尾狐",
      "region": "南山经 · 青丘之山",
      "theme_color": "#4A7C6F",
      "bg_tint": "#EEF2EC",
      "audio_hint": "青丘竹风与清商玉铃",
      "has_real_art": true,
      "map_pos_pct": {
        "x": 33.3,
        "y": 27.0
      },
      "stages": [
        {
          "stage": 0,
          "label": "初遇 · 剪影",
          "title": "青丘迷雾 · 九尾初探",
          "desc": "青绿雾霭间浮现灵狐剪影，隐约可见多尾舒展之势。点击唤醒异兽，步入青丘之山的志怪图卷。",
          "image": "assets/02_silhouette.png",
          "cta": "点击剪影 · 拨雾唤醒"
        },
        {
          "stage": 1,
          "label": "一阶 · 幼态",
          "title": "九尾狐 · 稚狐初生",
          "desc": "幼狐耳尖微竖，初具三尾雏形，声音清脆如婴儿啼鸣，常隐匿于青丘草木之间。",
          "image": "assets/02_stage1.png",
          "cta": "注入灵气 · 进阶成长"
        },
        {
          "stage": 2,
          "label": "二阶 · 成长期",
          "title": "九尾狐 · 灵尾渐丰",
          "desc": "身姿修长轻盈，尾部渐分六尾，毛色泛青白微光，行动敏捷而富有灵性。",
          "image": "assets/02_stage2.png",
          "cta": "化形蜕变 · 迈向完全体"
        },
        {
          "stage": 3,
          "label": "三阶 · 完全体",
          "title": "九尾狐 · 九尾呈祥",
          "desc": "完全体九尾尽展，呼应《南山经》青丘之山青绿色视觉意象。点击朱砂光点查看古籍原文拆解。",
          "image": "assets/02_stage3.png",
          "cta": "重温初遇 · 归于剪影"
        }
      ],
      "hotspots": [
        {
          "id": "tails",
          "title": "蓬松九尾",
          "x_pct": 68.3,
          "y_pct": 30.0,
          "original_text": "《南山经》：「有兽焉，其状如狐而九尾。」",
          "detail": "九尾蓬松舒展、层叠如云，青白毛色过渡柔和，尾梢略带暖褐晕染，是青丘灵狐最具辨识度的视觉特征。"
        },
        {
          "id": "head",
          "title": "灵黠狐首",
          "x_pct": 30.8,
          "y_pct": 40.0,
          "original_text": "《南山经》：「其音如婴儿，能食人。」",
          "detail": "双耳高耸、眼神狡黠，古籍中兼具威慑与祥瑞双重意涵，现代转译时突出灵动线条。"
        },
        {
          "id": "habitat",
          "title": "青丘地脉",
          "x_pct": 43.3,
          "y_pct": 60.0,
          "original_text": "《南山经》：「青丘之山，其阳多玉，其阴多青雘。」",
          "detail": "界面视觉以石青、青绿色为主色调，将原文「青雘」矿物色彩直接转化为页面氛围。"
        },
        {
          "id": "trait",
          "title": "辟蛊异能",
          "x_pct": 56.7,
          "y_pct": 80.0,
          "original_text": "《南山经》：「食者不蛊。」",
          "detail": "古人记述其兼具避邪辟蛊之奇效，折射出先民将山林奇兽与祥瑞庇佑相连的独特博物观。"
        }
      ],
      "num_zh": "贰",
      "breath_type": "grounded",
      "particle_type": "leaf",
      "poem": "青丘阳玉阴青雘，九尾摇风入烟林。",
      "map_x_pct": 31.0,
      "map_y_pct": 29.0
    },
    {
      "id": "03",
      "name": "烛龙",
      "region": "大荒北经 · 钟山之阴",
      "theme_color": "#8C3B2B",
      "bg_tint": "#F2ECE4",
      "audio_hint": "低沉风雷与明灭烛火",
      "has_real_art": true,
      "map_pos_pct": {
        "x": 52.6,
        "y": 20.3
      },
      "stages": [
        {
          "stage": 0,
          "label": "初遇 · 剪影",
          "title": "钟山幽冥 · 烛龙初探",
          "desc": "无光之境中浮现蜿蜒巨影，直目微闭。点击剪影唤醒钟山之神，见证昼夜明晦之变。",
          "image": "assets/03_silhouette.png",
          "cta": "点击剪影 · 拨雾唤醒"
        },
        {
          "stage": 1,
          "label": "一阶 · 幼态",
          "title": "烛龙 · 赤鳞初醒",
          "desc": "人面初显、赤鳞微光，身躯盘曲如古铜纹样，口中尚含微弱火光。",
          "image": "assets/03_stage1.png",
          "cta": "注入灵气 · 进阶成长"
        },
        {
          "stage": 2,
          "label": "二阶 · 成长期",
          "title": "烛龙 · 呼风唤雨",
          "desc": "蛇身延展腾空，直目半睁间云雾涌动，吐纳之息化作冬夏风雨。",
          "image": "assets/03_stage2.png",
          "cta": "化形蜕变 · 迈向完全体"
        },
        {
          "stage": 3,
          "label": "三阶 · 完全体",
          "title": "烛龙 · 烛照九阴",
          "desc": "完全体人面蛇身、赤鳞熠熠，睁目为昼、闭目为夜。点击朱砂光点拆解古籍特征部位。",
          "image": "assets/03_stage3.png",
          "cta": "重温初遇 · 归于剪影"
        }
      ],
      "hotspots": [
        {
          "id": "face",
          "title": "人面直目",
          "x_pct": 35.3,
          "y_pct": 27.5,
          "original_text": "《大荒北经》：「有神，人面蛇身而赤，直目正乘。」",
          "detail": "人面肃穆而眉心生竖直之目，将远古神格的威严与蛇身的诡谲融为一体，极具志怪张力。"
        },
        {
          "id": "light",
          "title": "瞑晦视明",
          "x_pct": 49.2,
          "y_pct": 21.7,
          "original_text": "《大荒北经》：「其瞑乃晦，其视乃明。」",
          "detail": "视觉上可用暖红光晕与墨色底衬形成强明暗对比，体现「视昼瞑夜」的神话设定。"
        },
        {
          "id": "body",
          "title": "千里赤躯",
          "x_pct": 56.7,
          "y_pct": 76.7,
          "original_text": "《海外北经》：「身长千里……其为物，人面，蛇身，赤色。」",
          "detail": "以朱砂、绛红渲染蛇躯鳞甲，构图上采用 S 形盘旋增强古籍插画的纵深感。"
        },
        {
          "id": "breath",
          "title": "衔烛司时",
          "x_pct": 70.0,
          "y_pct": 47.5,
          "original_text": "《大荒北经》：「不食不寝不息，风雨是谒。是烛九阴，是谓烛龙。」",
          "detail": "吹则为冬、呼则为夏，不食不寝不息而司掌风雨时序，是《山海经》中最具宇宙时间观的神兽意象。"
        }
      ],
      "num_zh": "叁",
      "breath_type": "coil",
      "particle_type": "ember",
      "poem": "钟山之神视乃明，闭目幽晦烛九阴。",
      "map_x_pct": 50.0,
      "map_y_pct": 21.0
    },
    {
      "id": "04",
      "name": "凤凰",
      "region": "南次三经 · 丹穴之山",
      "theme_color": "#C89B3C",
      "bg_tint": "#F6F0E0",
      "audio_hint": "清越鸟鸣与羽翼振风",
      "has_real_art": true,
      "map_pos_pct": {
        "x": 73.7,
        "y": 35.1
      },
      "stages": [
        {
          "stage": 0,
          "label": "初遇 · 剪影",
          "title": "丹穴金霞 · 凤凰初探",
          "desc": "暖金色光影透出华美长羽剪影。点击剪影触发清越鸟鸣，观赏五采瑞鸟的成长化形。",
          "image": "assets/04_silhouette.png",
          "cta": "点击剪影 · 拨雾唤醒"
        },
        {
          "stage": 1,
          "label": "一阶 · 幼态",
          "title": "凤凰 · 丹雏初鸣",
          "desc": "雏鸟绒羽点缀赤金细纹，冠羽初立，神态昂扬，已显五采华纹之兆。",
          "image": "assets/04_stage1.png",
          "cta": "注入灵气 · 进阶成长"
        },
        {
          "stage": 2,
          "label": "二阶 · 成长期",
          "title": "凤凰 · 振羽生文",
          "desc": "双翼渐丰、尾羽舒长，羽上隐现古籍所载德、义、礼、仁、信五色纹路。",
          "image": "assets/04_stage2.png",
          "cta": "化形蜕变 · 迈向完全体"
        },
        {
          "stage": 3,
          "label": "三阶 · 完全体",
          "title": "凤凰 · 五采而文",
          "desc": "完全体沐浴暖金色光影，五采羽翼尽展。点击朱砂光点查看首、翼、胸、尾的原文考据。",
          "image": "assets/04_stage3.png",
          "cta": "重温初遇 · 归于剪影"
        }
      ],
      "hotspots": [
        {
          "id": "crest",
          "title": "德文凤冠",
          "x_pct": 40.0,
          "y_pct": 15.8,
          "original_text": "《南山经》：「首文曰德，翼文曰义，背文曰礼。」",
          "detail": "凤冠羽翎修长飘逸，以暖金与朱红细笔点染，与古籍「首文曰德」的祥瑞气象相得益彰。"
        },
        {
          "id": "wings",
          "title": "五采义翼",
          "x_pct": 48.3,
          "y_pct": 45.8,
          "original_text": "《南山经》：「其状如鸡，五采而文，名曰凤皇。」",
          "detail": "以低饱和国画五色（赤、青、黄、白、墨）转译「五采而文」，避免刺眼高饱和配色。"
        },
        {
          "id": "breast",
          "title": "仁信胸腹",
          "x_pct": 34.2,
          "y_pct": 40.8,
          "original_text": "《南山经》：「膺文曰仁，腹文曰信。是鸟也，饮食自然，自歌自舞。」",
          "detail": "将抽象五德文饰融入羽毛几何肌理中，点击弹出对应原文释义。"
        },
        {
          "id": "plume",
          "title": "清越尾羽",
          "x_pct": 64.2,
          "y_pct": 75.8,
          "original_text": "《南山经》：「见则天下安宁。」",
          "detail": "长尾如流云飘带般舒卷曳地，羽梢缀以五采眼斑，举手投足间尽显「自歌自舞、天下安宁」的瑞鸟风仪。"
        }
      ],
      "num_zh": "肆",
      "breath_type": "float",
      "particle_type": "gold",
      "poem": "丹穴五采自歌舞，德义礼仁天下宁。",
      "map_x_pct": 71.5,
      "map_y_pct": 33.0
    },
    {
      "id": "05",
      "name": "鲛人",
      "region": "海内南经 · 氐人国",
      "theme_color": "#2E5B70",
      "bg_tint": "#ECEFF1",
      "audio_hint": "沧海潮汐水流与低语",
      "has_real_art": true,
      "map_pos_pct": {
        "x": 67.9,
        "y": 73.0
      },
      "stages": [
        {
          "stage": 0,
          "label": "初遇 · 剪影",
          "title": "南海沧波 · 鲛人初探",
          "desc": "幽深水波之中隐现人面鱼身剪影，伴随水流与低语。点击剪影拨开海雾，走近南海鲛人。",
          "image": "assets/05_silhouette.png",
          "cta": "点击剪影 · 拨雾唤醒"
        },
        {
          "stage": 1,
          "label": "一阶 · 幼态",
          "title": "鲛人 · 幼鲛戏波",
          "desc": "幼态鲛人双鳍尚短，发丝随水流轻扬，尾鳞泛淡青微光，灵动温润。",
          "image": "assets/05_stage1.png",
          "cta": "注入灵气 · 进阶成长"
        },
        {
          "stage": 2,
          "label": "二阶 · 成长期",
          "title": "鲛人 · 织绡潜渊",
          "desc": "身姿渐长，腕生薄纱水鳍，善织鲛绡，常于深海暗流间游弋栖息。",
          "image": "assets/05_stage2.png",
          "cta": "化形蜕变 · 迈向完全体"
        },
        {
          "stage": 3,
          "label": "三阶 · 完全体",
          "title": "鲛人 · 泣泪成珠",
          "desc": "完全体人面鱼身、长尾曼妙，融合石青水墨层次。点击朱砂光点拆解原文与典故。",
          "image": "assets/05_stage3.png",
          "cta": "重温初遇 · 归于剪影"
        }
      ],
      "hotspots": [
        {
          "id": "face",
          "title": "沧海人面",
          "x_pct": 30.0,
          "y_pct": 15.0,
          "original_text": "《海内南经》：「氐人国在建木西，其为人人面而鱼身，无足。」",
          "detail": "面容清冷静谧、略带沧溟疏离之感，耳侧生细密水鳍，黑发如深海暗流般自然垂散。"
        },
        {
          "id": "pearl",
          "title": "泣泪成珠",
          "x_pct": 37.5,
          "y_pct": 28.3,
          "original_text": "《博物志》参注：「南海外有鲛人，水居如鱼，不废织绩，其眼泣则能出珠。」",
          "detail": "结合后世志怪典故，眼角与水波间隐现微弱珠光，赋予南海鲛人哀婉而神秘的东方诗意。"
        },
        {
          "id": "silk",
          "title": "水绡薄鳍",
          "x_pct": 61.7,
          "y_pct": 37.5,
          "original_text": "《博物志》参注：「水居如鱼，不废织绩。」（传其所织鲛绡入水不濡）",
          "detail": "入水不濡的传说鲛绡化作腕间与身侧的半透明水墨鳍纱，轻盈飘逸，尽显深海栖居的柔美韵致。"
        },
        {
          "id": "fishtail",
          "title": "碧鳞鱼尾",
          "x_pct": 76.7,
          "y_pct": 70.0,
          "original_text": "《海内南经》：「其为人人面而鱼身，无足。」",
          "detail": "尾鳍采用石青与淡墨渐变，与绢本纸色形成清冷雅致的古籍对比。"
        }
      ],
      "num_zh": "伍",
      "breath_type": "float",
      "particle_type": "bubble",
      "poem": "氐人沧溟织水绡，明珠落泪映寒潮。",
      "map_x_pct": 74.0,
      "map_y_pct": 69.0
    },
    {
      "id": "06",
      "name": "玄龟",
      "region": "南山经 · 纽阳怪水",
      "theme_color": "#6E2C2C",
      "bg_tint": "#F2EAE8",
      "audio_hint": "古木判响与幽水低鸣",
      "has_real_art": true,
      "map_pos_pct": {
        "x": 34.6,
        "y": 74.3
      },
      "stages": [
        {
          "stage": 0,
          "label": "初遇 · 剪影",
          "title": "怪水幽潭 · 玄龟初探",
          "desc": "暗红幽潭之中隐现奇异龟影，似鸟首而长虺尾。点击剪影唤醒旋龟，探寻怪水异闻。",
          "image": "assets/06_silhouette.png",
          "cta": "点击剪影 · 拨雾唤醒"
        },
        {
          "stage": 1,
          "label": "一阶 · 幼态",
          "title": "玄龟 · 稚甲初凝",
          "desc": "背甲尚薄，雏鸟之首探出壳外，细短蛇尾轻摆，栖于怪水浅石之侧。",
          "image": "assets/06_stage1.png",
          "cta": "注入灵气 · 进阶成长"
        },
        {
          "stage": 2,
          "label": "二阶 · 成长期",
          "title": "玄龟 · 纹甲渐厚",
          "desc": "玄色背甲浮现古拙云雷纹，喙首锋利，虺尾伸展有力，鸣声沉厚如剖木。",
          "image": "assets/06_stage2.png",
          "cta": "化形蜕变 · 迈向完全体"
        },
        {
          "stage": 3,
          "label": "三阶 · 完全体",
          "title": "玄龟 · 鸟首虺尾",
          "desc": "完全体以暗红玄色调收束全卷，兼具龟甲之稳重与鸟首虺尾之奇诡。点击朱砂光点拆解古籍原文。",
          "image": "assets/06_stage3.png",
          "cta": "重温初遇 · 归于剪影"
        }
      ],
      "hotspots": [
        {
          "id": "birdhead",
          "title": "奇异鸟首",
          "x_pct": 79.2,
          "y_pct": 60.8,
          "original_text": "《南山经》：「其中多玄龟，其状如龟而鸟首虺尾，其名曰旋龟。」",
          "detail": "鸟喙与龟颈结合形成反常识的志怪造型，是古籍文字可视化转译的经典案例。"
        },
        {
          "id": "shell",
          "title": "玄赤古甲",
          "x_pct": 47.5,
          "y_pct": 52.5,
          "original_text": "《南山经》：「其音如判木。」（古称玄为黑中带赤之色）",
          "detail": "古称「玄」为黑中带赤之色，背甲以沉稳暗红与玄墨层层晕染，既显古甲厚重沧桑，又紧扣古籍原意。"
        },
        {
          "id": "snaketail",
          "title": "灵动虺尾",
          "x_pct": 56.7,
          "y_pct": 27.5,
          "original_text": "《南山经》：「其状如龟而鸟首虺尾。」",
          "detail": "虺即毒蛇，细长曲折的蛇尾打破龟甲的厚重呆板，赋予画面动态张力。"
        },
        {
          "id": "ability",
          "title": "辟疾之效",
          "x_pct": 52.5,
          "y_pct": 78.3,
          "original_text": "《南山经》：「佩之不聋，可以为底。」",
          "detail": "古籍记载佩戴旋龟之甲可防耳聋、治足茧，体现了先民「以形补形、博物致用」的朴素医药观念。"
        }
      ],
      "num_zh": "陆",
      "breath_type": "heavy",
      "particle_type": "ripple",
      "poem": "怪水玄甲鸣判木，鸟首虺尾镇幽渊。",
      "map_x_pct": 39.5,
      "map_y_pct": 72.0
    }
  ]
};
