# DESIGN BRIEF — Cheng's Playable Systems Workshop

> 2026-08-18 · 首轮定稿

## 创意方向（3 选 1）

### A. Playable Systems Workshop / 可玩的系统工房 ✅ 推荐并采用
- **核心隐喻**：暗色精密温暖的数字工作台。每个项目是一件有轮廓、有材质、可拿起拆开的作品模块。
- **Hero 交互**：Three.js Workbench Core——掌机/开发板/机关盒混合体，由 4 个项目模块组成；idle 呼吸 + 指示灯；pointer 视差；点击模块直达项目；首次下滚时模块沿结构散开落到 Featured 网格上方，空间关系转成信息架构。
- **项目浏览**：模块 → 详情页；详情页允许项目子色域短暂接管舞台。
- **视觉风险**：3D 工作台做不好会像"学了 Three.js 的人秀 Three.js"——靠克制动效和排版先行规避。
- **性能风险**：WebGL 首屏成本——poster 先出、bundle 按路由拆、移动端降 DPR/几何、可无 WebGL 完整降级。

### B. Night Shift Desk / 深夜值班桌
- **核心隐喻**：雨夜窗边的书桌，每件作品是桌上的物件（礼盒、收音机、掌机、文件夹）。
- **Hero 交互**：2.5D 视差场景，物件 hover 亮起、点击展开。
- **风险**：氛围强但工程感弱，偏向"会做游戏美术的人"；物件叙事难以承载 B2B 系统项目。不采用。

### C. Blueprint Table / 图纸拆解台
- **核心隐喻**：工程图纸 + 爆炸图，项目以结构分解呈现。
- **Hero 交互**：滚动驱动爆炸图，零件标注能力点。
- **风险**：冷、像 dashboard，丢掉独立游戏面的温暖与角色感；与他"反感 sterile"冲突。不采用。

**结论：A。** 唯一能同时装下"复杂可靠的前端系统"与"有个性的游戏体验"的隐喻，且 3D 对象天然承担导航职责而非背景装饰。

## 视觉语言

- **外壳**：workshop black `#101010`，微细颗粒 + 金属倒角，大面积材质同一 viewport 内受控。
- **色彩职责**：coral `#FF6363` = 主 CTA / 当前位置 / 能量流；green `#59D499` = live / available；magenta `#CF2F98` = 稀有点缀（404、彩蛋）。三色不同时抢镜。
- **字体**：Fraunces（display，软性衬线带出独立游戏的手作感）/ Inter（UI）/ JetBrains Mono（metadata）。
- **材质签名**：纸张颗粒、糖霜高光（Sugar Spire 接管时）、湿玻璃暖光（Night Shift 接管时）、刻度板（系统项目）。

## Motion Language

| 层级 | 时长 | 用途 |
|------|------|------|
| pressed | 90–120ms | 按钮/卡片下沉 |
| hover/focus | 150–200ms | 边缘光、位移 2–4px |
| panel/路由 | 280–380ms | 详情页接管、筛选重排 |
| 叙事镜头 | 600–900ms | Hero 模块拆解/复位（仅首次滚动） |

reduced-motion：停 idle/视差/镜头，保留即时状态变化。

## 交互状态纪律

所有可交互元素必须有 hover / focus-visible / active / disabled 表现；触控不依赖 hover；触控目标 ≥44px；focus ring 用 coral 双色外发光，融入视觉语言且可见。

## 信息架构

`/` Home（Hero + Featured + About 循环 + Skills Map + Contact）→ `/work/:slug`（统一 case study 模板，主题接管）→ `/lab`（实验场）→ `*`（404 可玩状态）。访客 ≤2 次交互进任一 Featured case study。

## 资产清单

hero poster（兼 OG）、sugar-spire 封面、night-shift 封面、platform 抽象图、portal 抽象图、orbital 实验图、工房精灵 sprite——全部由 imagegen 生成，落 `public/assets/`。
