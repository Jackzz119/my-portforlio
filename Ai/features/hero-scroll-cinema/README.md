# Hero 滚动叙事 3D 电影化重构 — 功能设计文档

> 最后更新：2026-08-19
> 关联文档：[RESEARCH.md](RESEARCH.md)（调研）、[mockups/](mockups/)（三方案设计稿，浏览器直接打开可滚动预览）

---

## 一、功能目标

把首页 Hero 从「排版 + 旁边一个 3D 摆件」重构为**全屏滚动叙事电影**：

- 用户进入页面第一眼就是一场「表演」的开幕，而非静态首屏
- **向下滚动 = 正放，向上滚动 = 倒退**（ scrub 时间轴，无单向触发）
- 故事线：**插入磁带 → 世界启动 → 关于我的章节 → 落到作品浏览**
- 中途穿插与 Cheng 相关的内容（四个项目模块的 AI 主视觉直接贴进 3D 场景当"屏幕"）
- 演出结束无缝衔接下方 Featured Work 列表，不困住用户

## 二、调研结论摘要（全文见 RESEARCH.md）

核心模式 = **sticky/pin 舞台 + 进度驱动的总时间轴**：

1. 外层容器给 `400vh` 高度，内层 `position: sticky; top: 0; height: 100vh`，滚动行程即播放头
2. 相机位 + lookAt 目标存可变 ref，每个故事节拍（beat）对应进度区间，区间内按 easing 插值
3. scrub 加 0.5–1 的平滑（或用阻尼 lerp），电影感来自"追赶"而非硬贴
4. HTML 文案章节按进度窗口淡入淡出，DOM 只动 transform/opacity
5. 倒退天然免费：所有状态都是 progress 的纯函数
6. 降级：reduced-motion / 无 WebGL → 静态 poster + 全部章节平铺

候选库：GSAP ScrollTrigger（业界标准）、drei ScrollControls/useScroll、Theatre.js、手写时间轴。
**本项目选择手写进度时间轴**：场景节拍 < 10 个、无复杂补间链，手写 keyframe 轨道零依赖、可预测、bundle 不增（当前 chunk 已超 500KB 警告线）。

## 三、方案比稿（mockups/ 内有可交互设计稿）

| 方案 | 概念 | 故事性 | 实现成本 | 风险 |
|---|---|---|---|---|
| **A · INSERT TAPE 磁带开机** | 手持磁带 → 推入插槽 → 世界点亮 → 模块屏幕亮起展示作品 → 拉远落到列表 | ★★★ 最贴用户描述 | 中（复用现有模块模型 + 贴图） | 低 |
| B · ONE SHOT 镜头下潜 | 一镜到底穿过工作台三层空间，每层一个章节 | ★★☆ 电影感最强 | 高（三套场景资产） | 中（镜头晕眩、移动端性能） |
| C · BOOT SEQUENCE 开机自检 | 复古主机 BIOS 启动，诊断日志逐行滚动，模块依次上线 | ★★☆ 极客趣味 | 低（以 UI 为主） | 中（3D 存在感弱，像终端不像电影） |

**决定：实施方案 A。** 理由：用户原话就是"插入磁带，世界启动"；现有四模块本就被用户看成"游戏磁带"，叙事与资产完全同源；四张新 AI 主视觉正好当模块屏幕贴图，「跟我有关的动图」自然嵌入。

## 四、方案 A 分镜（故事板）

滚动行程 400vh，进度 p ∈ [0,1]：

| Beat | p 区间 | 3D 画面 | 文案章节 |
|---|---|---|---|
| 0 黑场开场 | 0.00–0.12 | 暗场，一枚磁带悬浮微光中，呼吸浮动，镜头静止 | 「a cartridge, a bench, a promise」+ 滚动提示 |
| 1 插入磁带 | 0.12–0.32 | 镜头推近机箱，磁带下沉入槽，咔哒（轻微镜头震动），插槽 LED 由红转绿 | 「insert the tape」 |
| 2 世界启动 | 0.32–0.55 | 电源灯亮起，四模块从机箱弹出列队，底光渐强，尘埃粒子升起 | 「the world powers on」 |
| 3 我的作品上映 | 0.55–0.82 | 模块面板逐一点亮为四张作品主视觉（贴图渐入），镜头环绕半周 | 「every module is a story I shipped」 |
| 4 落座 | 0.82–1.00 | 镜头拉远归位，场景退为背景板，sticky 结束滑入作品列表 | 「now pick one ↓」 |

技术要点：

- `damp()` 阻尼：渲染循环里 `p = damp(p, scrollTarget, 4, dt)`，滚动停止后画面还有半秒余韵——电影感的来源
- 每个 beat 一条 keyframe 轨道：相机位置 / lookAt / 磁带 y / LED 亮度 / 贴图透明度，纯函数 `f(p)`
- 贴图用 drei `useTexture` 预载四张 960×540 JPEG（全部 ≤101KB）
- 文案用 HTML overlay（不走 3D 文字），按 p 窗口算 opacity，只动 transform/opacity
- 镜头震动 = 咔哒瞬间给相机加一个 2 帧衰减的正弦偏移
- 结尾不 pin 死：sticky 容器自然滚出，手感无断崖

## 五、降级与边界

- `prefers-reduced-motion` / 无 WebGL：静态 poster 图 + 五个章节文案平铺成普通段落（不隐藏内容）
- 移动端：保留演出但缩短行程（300vh）、DPR 降 1.5、关粒子
- 键盘/读屏：sticky 区内放「Skip the show, jump to work」跳转链接；H1 始终在首屏 DOM 中
- visual-qa 兼容：canvas 非空白、H1 首屏、no-WebGL poster —— 三条现有断言都要保住

## 实现计划

进度：5 / 6 subtasks 完成（83%）

- [x] ST-1: 调研 + 功能文档 + 三方案 mockup 设计稿
   - 产出：`ai/features/hero-scroll-cinema/RESEARCH.md`、`mockups/A/B/C .html`
- [x] ST-2: 滚动驱动骨架 — 400vh sticky 舞台 + 阻尼 progress + keyframe 轨道工具
   - 影响文件：`src/components/HeroCinema.tsx`（新）、`src/three/cinema/tracks.ts`（新）
- [x] ST-3: 3D 场景五节拍（磁带/插槽/四模块贴图/灯光/粒子/相机）
   - 影响文件：`src/three/HeroCinemaScene.tsx`（新）
- [x] ST-4: Home.tsx 接入 + 章节文案 overlay + 降级路径 + CSS
   - 影响文件：`src/pages/Home.tsx`、`src/styles/global.css`、（退役 `Hero` 内联组件与 `WorkbenchScene` 的首页用法）
- [x] ST-5: build + visual-qa 14/14 + 截图目检五节拍
- [ ] ST-6: 用户比稿确认（若改选 B/C 再迭代）

## 测试记录

- 2026-08-19 ST-5：build 零错误；visual-qa 14/14（含 reduced-motion / no-WebGL 降级）；桌面 1440 / 移动 390 截图目检通过
