# PROJECT — Cheng Zheng 个人作品集（Playable Systems Workshop）

> 最后更新：2026-08-19
> 状态：Full Build 完成；Hero 已重构为滚动叙事电影（HeroCinema）

## 一句话定位

Frontend Engineer × Game Developer × Interaction-obsessed Builder 的个人作品展示平台。
核心隐喻：**可玩的系统工房**——暗色、精密、温暖的数字工作台，每个项目是一件可拿起、拆开、运行的作品模块。

## 技术栈

- Vite + React 19 + TypeScript（strict）+ React Router
- Three.js + @react-three/fiber + @react-three/drei（Hero Cinema 滚动叙事，体验层，不污染路由）
- 纯 CSS variables 设计 token，无 Tailwind，无 UI 框架
- 内容数据化：`src/content/projects.ts`（typed Project schema）、`src/config/site.config.ts`（TODO 占位）

## 目录结构

```
src/
├── config/site.config.ts     # 身份、链接、availability（含 TODO 占位）
├── content/projects.ts       # Project schema + 6 个项目数据
├── content/profile.ts        # 工作循环、技能图谱数据
├── components/               # Nav / Footer / ProjectCard / Companion / Reveal ...
├── three/HeroCinemaScene.tsx # Hero 滚动叙事 3D 电影（五节拍：磁带→开机→作品上映→落座）
├── three/cinema/tracks.ts    # keyframe 轨道工具（纯函数 f(p)，倒退免费）
├── pages/ Home / ProjectDetail / Lab / NotFound
└── styles/tokens.css + global.css
docs/
├── DESIGN_BRIEF.md           # 创意方向 ×3 + 定稿视觉语言
├── PROJECT_INVENTORY.md      # 本机作品线索只读盘点
├── CONTENT_QUESTIONS.md      # 待用户确认清单
├── PERFORMANCE_BUDGET.md     # 性能预算
└── ART_PROMPTS.md            # AI 位图替换交接清单（当前为程序化占位图）
```

## 设计 Token（外壳）

- bg `#101010` / text `#FEFEFE` / coral `#FF6363`（主 CTA、当前位置）/ green `#59D499`（live 状态）/ magenta `#CF2F98`（稀有点缀）
- 字体：Inter（UI）+ JetBrains Mono（metadata/code）+ Fraunces（display 标题，有性格不浮夸）
- 各项目详情页允许项目子色域短暂接管舞台（CSS var 注入 theme）

## 项目内容策略

- Featured：Sugar Spire（旗舰 case study）、Night Shift Monsters、Real-time Game Platform（NDA 匿名）、Operator Portal（NDA 匿名）
- Lab：Quantum Orbital Visualizer（待确认作者范围）、Double Shot Lab 母品牌
- 商业项目一律匿名，不编造数字；未确认信息集中进 `docs/CONTENT_QUESTIONS.md`
- 项目链接全部为 `null` 占位 → UI 显示 "Link coming"，等用户提供后填入

## 已验证事实来源

仅来自用户提供的 Master Prompt 文本；未做本机其他项目目录的侵入式读取。

## Brain Dump

- 后续可接：中英双语切换（数据结构已留扩展位）、OG 图自动生成管线、Web 原型 iframe 内嵌 playable demo
- Companion（工房小精灵）目前是生成 sprite + CSS 动效，可升级为 Rive/骨骼动画
