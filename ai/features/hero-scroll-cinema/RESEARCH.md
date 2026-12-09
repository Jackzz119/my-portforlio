# 调研：怎么用 3D 做「滚动即播放」的电影动画效果

> 2026-08-19 · 为 Hero 滚动叙事重构做的技术调研
> 结论先行：**sticky 舞台 + 进度驱动的 scrub 时间轴 + 阻尼平滑**是行业标准解法，倒退播放天然免费。

---

## 1. 核心心智模型：滚动条 = 播放头

电影感的关键不是动画本身，而是**时间轴完全由滚动位置决定**：

```
scrollProgress p ∈ [0,1]  →  场景所有状态 = f(p)
```

- 向下滚 → p 增大 → 正放；向上滚 → p 减小 → 严格倒退（同一函数，无需额外代码）
- 对比「进入视口触发一次动画」（IntersectionObserver / Reveal）：那是单向的，倒退不了，也没有"表演"感

参考：Codrops《How to Build Cinematic 3D Scroll Experiences with GSAP》(2025-11)、GSAP 官方 ScrollTrigger 文档、MengTo 的 gsap-scrolltrigger-storytelling 规范。

## 2. 舞台结构：sticky 钉住，滚动行程即时长

```css
.cinema { height: 400vh; }            /* 滚动行程 = 片长 */
.cinema-stage { position: sticky; top: 0; height: 100vh; }  /* 画布钉住不动 */
```

- 行程换算：每 beat 约 60–100vh 滚动，太短会"赶"，太长会"困"
- GSAP 做法 `pin: true` 等价；手写 sticky 零依赖且 SSR/降级更可控
- **避坑**：不要 pin 太久（>600vh 用户会觉得页面坏了）；结尾让 sticky 自然滚出，不要硬切

## 3. 相机运镜：位置 + lookAt 双轨道

电影镜头 = 相机位置轨道 + 注视点轨道，分开打关键帧：

```ts
// 每个 beat 一对关键帧，区间内按 easing 插值
tl.to(cameraAnim, { x: 0, y: 5, z: 5, duration: 1, ease: "power1.inOut" }, beatStart)
tl.to(targetAnim, { x: 0, y: 0.5, z: 0, ... }, beatStart)
// 渲染循环：camera.position.set(...); camera.lookAt(target)
```

运镜词汇表（本片用到）：

| 手法 | 用途 | 本片位置 |
|---|---|---|
| 推镜 dolly-in | 聚焦、仪式感 | Beat 1 插磁带 |
| 环绕 arc/orbit | 展示、欣赏 | Beat 3 作品上映 |
| 拉远 pull-back | 收尾、换气 | Beat 4 落座 |
| 手持微晃 | 生气、呼吸感 | 全程 idle |
| 震动 impulse | 物理反馈 | 磁带咔哒瞬间 |

## 4. 电影感的真正来源：阻尼，不是缓动

直接 `p = scrollY / height` 会硬、会抖。加一层追赶：

```ts
// 渲染循环里：当前值以 λ=4 的速率追目标值
p = THREE.MathUtils.damp(p, target, 4, dt)
```

效果：猛滚时画面晚半拍跟上、停滚后还有半秒余韵滑完——这就是「胶片感」。GSAP 里等价物是 `scrub: 0.5~1`（数字 = 追赶秒数）。

## 5. 文案章节：HTML overlay，不进 3D

- 每个章节一个绝对定位层，按 p 的窗口算 opacity/translateY，只动 transform+opacity（不触发 layout）
- 章节时序用「淡入 20% → 停留 60% → 淡出 20%」窗口模板
- 进阶可用 SplitText 逐字 stagger（本片未用，保持克制）

## 6. 候选方案对比

| 方案 | 代表 | 适合 | 本项目取舍 |
|---|---|---|---|
| GSAP ScrollTrigger | Codrops 教程、业界标配 | 复杂补间链、多库混排 | ❌ 场景节拍 <10 个，手写足够；省 ~70KB bundle |
| drei ScrollControls / useScroll | pmndrs 官方 | 全 R3F 生态、HTML 混排 | ❌ 它自己接管滚动容器，与现有文档流布局冲突 |
| Theatre.js | 可视化时间轴编辑器 | 需要反复手调运镜的大场景 | ❌ 引入编辑器依赖，杀鸡用牛刀 |
| **手写 keyframe 轨道** | 自研 ~80 行 | 节拍少、要求可预测 | ✅ 采用。纯函数 f(p)，倒退免费，降级好做 |

## 7. 性能与降级清单

- DOM 动画只碰 `transform` / `opacity`；`will-change` 只加在真正动的元素上
- 贴图预载（drei `useTexture` + `useTexture.preload`），避免滚动中途解码卡顿
- DPR clamp [1, 1.5~2]；粒子数移动端减半；`frameloop` 保持 "always"（scrub 场景不能只 on-demand，否则阻尼余韵播不完）
- `prefers-reduced-motion`：整段演出换静态 poster + 章节平铺，**内容不藏起来**
- 无 WebGL：同上降级路径
- 键盘/读屏：sticky 区首帧放「skip to work」链接，H1 必须在首屏 DOM（SEO + a11y + 现有 QA 断言）

## 8. 参考来源

1. Codrops — How to Build Cinematic 3D Scroll Experiences with GSAP（2025-11）：相机/文案双时间轴、分章节窗口淡入淡出
   https://tympanus.net/codrops/2025/11/19/how-to-build-cinematic-3d-scroll-experiences-with-gsap/
2. MengTo — gsap-scrolltrigger-storytelling skill：sticky 叙事节拍密度、pin 时长、scrub 手感调参表
   https://tessl.io/registry/skills/github/MengTo/Skills/gsap-scrolltrigger-storytelling
3. buildwithmatija — Scroll-Driven Timeline with GSAP & React：scrollDistance 换算、gsap.context 清理
   https://www.buildwithmatija.com/blog/gsap-scrolltrigger-react-timeline
4. GSAP Forum — Cinematic scroll-controlled experience（ScrollTrigger + Lenis 实例，五段式进度编排）
   https://gsap.com/community/forums/topic/45457-cinematic-scroll-controlled-experience-with-gsap-scrolltrigger-and-lenis/
