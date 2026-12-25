# 禾木村 3D 交互漫游（hemucun-project）

基于 **Three.js + TypeScript + Vite** 构建的新疆阿勒泰禾木村风格化 3D 交互场景，保留微缩圆盘展台与低多边形雪山视觉风格，同时底座地形、河道、路网与建筑点位均基于真实公开地理数据切块生成。

- **当前版本**：`v0.6.0`（新增「吉克普林 3D 滑雪小游戏」：无尽障碍跑酷 / 4 人 AI 竞速 / 本地 2P 分屏 PK / 单人计时 + 4 套民族/雪场换装 + 单板/双板/非遗毛皮板 + 中/英/俄三语 + 三场景展示门户）
- **在线体验地址（GitHub Pages 三场景门户）**：https://cxin7370-ui.github.io/hemucun-project/
- **禾木村独立页**：https://cxin7370-ui.github.io/hemucun-project/hemu.html
- **吉克普林 3D 滑雪小游戏独立页**：https://cxin7370-ui.github.io/hemucun-project/ski.html
- **离线单文件预览**：[`dist/hemu_village_3d.html`](dist/hemu_village_3d.html) / [`dist/hemu_ski_game.html`](dist/hemu_ski_game.html)（零外部依赖，下载后可直接用浏览器打开）
- **地图合规说明**：**示意图，非标准地图**。地形高程源自 Copernicus DEM GLO-30 (30m)，河道、道路与建筑参考源自 © OpenStreetMap contributors，建筑体量按可漫游尺度适度放大示意。

## 核心特性

### 1. 真实禾木地理切块 × A 方案收藏级微缩沙盘
- **真实 30 米高程与凌厉双峰折面**：通过 [`scripts/process_hemu_geo.py`](scripts/process_hemu_geo.py) 从 **Copernicus DEM GLO-30 (30m)** 切取禾木村核心区（`R = 62`，直径约 1.30 公里）真实河谷地形，结合锐利锥棱双峰雪山与受光/背光冷暖切割着色，保留极薄悬浮雪盘微缩美学。
- **真实 OSM 半封冻翡翠冰河与清雪村道**：东北—西南斜向贯穿的 **禾木河主河道 + 锯齿状两岸浮冰 + 河心覆雪卵石**、实测坐标与方位的 **禾木老木桥**（`way/80111959`）与 **禾木河人行桥**（`way/1467196277`）、清晰贴地的 **美丽峰路 / 友谊峰路清雪深灰村道带**、沿河木栈道与北岸山肩 **哈登观景台覆雪木亭**。

### 2. A–E 五类 22 栋全手工精雕建筑 & 建筑档案面板（`B` 键）
- **A 类 · 传统图瓦木刻楞民居（5 栋）**：单层圆木横叠、转角咬合出头、石块地基、厚实奶油雪檐与院落柴垛围栏；含可入室 **Hero 1「图瓦火炉老屋」（`HM-A-01`）**。
- **B 类 · 现代民宿 / 客栈（3 栋）**：两层全四面出头原木构外观、宽景玻璃窗、二层斜撑悬挑木露台、暖光灯笼与屋顶覆雪老虎窗（`HM-B-01 友谊峰两层观景民宿`、`HM-B-02 白桦林精品客栈`、`HM-B-03 禾间别院风情客栈`）。
- **C 类 · 经营性建筑（4 栋）**：四面原木咬合、临街木柱雨棚、木质招牌与暖光橱窗；含可入室留白硬装 **Hero 2「河畔茶屋」（`HM-C-01`）**、**桥头图瓦餐馆（`HM-C-02`）**、**桥北马队售票处（`HM-C-03`）**、**美丽峰路手工艺咖啡馆（`HM-C-04`）**。
- **D 类 · 附属建筑（5 处）**：马队牲畜棚圈与雪地马厩（2 匹动态雪地马 + 饮水槽 + 爬犁）、架空干草棚与柴垛、高脚原木仓房、南院牲畜木棚圈与院落雪地篝火（带消防合规示意标注）。
- **E 类 · 公共设施（5 处）**：禾木老木桥、禾木河人行桥、哈登观景台覆雪木亭、桥头木构公共卫生间（OSM `amenity=toilets`）、美丽峰路游客服务点与导览路标。

### 3. 四季天时、接触阴影、暖光晕与极致合批性能
- **四季 × 天时**：冬雪（默认）/ 金秋 / 春日 / 盛夏 × 晴昼 / 晨雾 / 黄昏 / 雪夜；3 色阶苍松（96 棵）+ 冬季纤细三分叉白桦枝桠 + 38 处外围覆雪巨石；建筑门廊、街道路灯与篝火配动态暖金光晕，黄昏与雪夜氛围尤为沉浸。
- **三视角切换**：`1` 沙盘鸟瞰 / `2` 第三人称旅人漫游 / `3` 第一人称沉浸漫游（`WASD` 行走，`E` 交互，`B` 建筑分类档案，`M` 村落地图）。
- **高清与流畅兼顾**：原生 `2×` HiDPI/Retina 锐度 + `8×` 纹理各向异性过滤 + `2048×2048` 按需软阴影 + 全场景 AO 接触阴影；[`src/scene/batcher.ts`](src/scene/batcher.ts) 多材质静态合批将全场景压至约 `235` Draw Call。

## 本地开发与迭代发布

```bash
# 安装依赖
npm install

# 启动本地开发服务器
npm run dev

# 类型检查 + 生产构建 + 同步生成 dist/hemu_village_3d.html 与 docs/index.html
npm run build:standalone
```

## 目录结构

```text
├── index.html                   # 页面入口与 HUD（建筑档案 / 2D 地图 / 示意图声明）
├── scripts/
│   ├── process_hemu_geo.py      # Copernicus 30m DEM + OSM 地理数据切块脚本
│   └── build-standalone.mjs     # 零依赖单文件 HTML & GitHub Pages 自动打包脚本
├── src/
│   ├── main.ts                  # 主循环、按需 2048 阴影、五类建筑档案与 POI 传送
│   ├── data/
│   │   ├── hemu_geo.json        # 40KB 禾木村真实高程/河道/路网数据（R=62）
│   │   └── hemu_buildings.ts    # A–E 五类 22 栋精雕建筑结构化档案与核查状态
│   ├── styles/main.css          # 磨砂玻璃 HUD、左侧档案抽屉与右侧详情卡样式
│   └── scene/
│       ├── batcher.ts           # 多材质静态几何合批器（Draw Call 降 12 倍）
│       ├── terrain.ts           # Copernicus DEM 薄雪圆盘、双峰雪山与斜向禾木河
│       ├── bridge.ts            # OSM 实测方位禾木老桥与禾木河人行木桥
│       ├── cabins.ts            # A–E 五类全精雕原木建筑与 2 栋可入室 Hero 木屋
│       ├── props.ts             # 马厩棚圈、哈登观景亭、OSM 沿河栈道、Instanced 双森林
│       ├── minimap.ts           # 真实地形/河道/五类色标 2D 村落雷达地图
│       ├── player.ts            # 三视角相机、全景圆盘镜头与跨桥/登山碰撞
│       ├── atmosphere.ts        # 四季 × 四天时光照、2048 软阴影、Instanced 炊烟与飘雪
│       └── textures.ts          # 程序化 Canvas PBR 纹理贴图
├── dist/hemu_village_3d.html    # 零依赖单文件离线版本
└── docs/index.html              # GitHub Pages 线上运行入口
```
