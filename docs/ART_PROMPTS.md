# ART PROMPTS — AI 位图替换清单（交接给 Codex / imagegen）

> 当前 `public/assets/` 全部为 `tools/generate-art.mjs` 生成的程序化占位图。
> imagegen 恢复后：按下表逐张生成，**覆盖同名文件即可，代码零改动**。
> 生成后记得压缩（预算见 docs/PERFORMANCE_BUDGET.md：单图 ≤300KB）：
> `sips -s format jpeg -s formatOptions 80 --resampleWidth 960 <in.png> --out <out.jpg>`
> sprite 例外：保留 PNG + alpha，`--resampleWidth 256`。

## 通用约束（每张都带）

深色工作台世界观；no text, no logos, no watermark；与网站 token 协调（bg #101010, coral #FF6363, green #59D499, magenta #CF2F98 稀有）。禁止：紫蓝渐变、玻璃拟态卡、星空粒子、赛博朋克发光网格。

## 1. hero-workbench.jpg（960 宽，Hero poster + 无 WebGL fallback）

Cinematic product photograph of a small handcrafted tabletop device between a handheld game console, a development board, and a wooden puzzle mechanism box. Four distinct modular panels docked in a dark charcoal metal frame: warm cocoa-cream gouache panel, tiny rainy shop window panel with warm amber light, brushed metal panel with engraved tick marks, dark glass panel with a faint green status LED. Warm coral indicator lights. Dark charcoal workshop background, subtle paper grain, soft key light from upper left, shallow depth of field, generous dark negative space on the left.

## 2. sugar-spire.jpg（960×540，Sugar Spire 卡 + case 封面）

Cozy mobile puzzle game key art: a tall whimsical dessert tower of stacked cocoa, cream, caramel, berry and mint gouache layers rising into a deep midnight-blue sky. Hand-painted gouache texture, soft edges, visible paper grain, glossy sugar-frosting highlights, warm candle-like light from below, tiny glowing windows on some layers. Storybook warmth, no 3D plastic look.

## 3. night-shift.jpg（960×540，Night Shift Monsters 卡 + case 封面）

Cozy game key art: two small tired monsters behind the counter of a late-night convenience store on a rainy night, warm amber light spilling from the shop window, rain streaks and condensation on the glass, hand-painted gouache style, deep blue night exterior against warm interior. Quiet, gentle, slightly sleepy mood.

## 4. platform-realtime.jpg（960×540，匿名 RT Platform 卡）

Abstract technical illustration: a dark precision instrument panel with fine engraved tick marks and a single glowing coral waveform signal trace, small green status LEDs along one edge. Minimal engineering aesthetic, dark charcoal, precise and restrained. No brand, no UI screenshots, no text.

## 5. portal-console.jpg（960×540，匿名 Ops Portal 卡）

Abstract modular systems illustration: dark rounded blocks connected by thin green lines, small status lights, faint blueprint grid on charcoal. Calm B2B infrastructure mood, ordered and maintainable. No brand, no UI screenshots, no text.

## 6. orbital.jpg（960×540，Lab 实验卡）

Hydrogen atom electron orbital probability cloud visualization: a luminous teal and coral 3D density cloud with visible lobes, faint orbit rings, dark background, scientific-visualization aesthetic, real-time render feel.

## 7. og.jpg（1200×630，社交分享卡）

与 hero-workbench 同构图，宽幅 1200×630，工作台居右，左侧留暗色负空间（OG 裁切安全区）。Same prompt as #1, wide 1200×630 composition, device right-of-center.

## 8. sprite.png（512×512 → 压到 256，**必须透明背景**）

Tiny round workshop spirit mascot: a small glowing ember creature, warm coral-orange gradient body with soft inner glow, two simple dark dot eyes with warm catchlights, tiny neutral mouth. Sticker-style game sprite, genuinely transparent background, centered with 15% padding, no text.

## 替换后验收

1. `npm run build && node tools/visual-qa.mjs`（需要 `vite preview` 在 4173）应仍 14/14
2. 逐张目检：无文字、无水印、色调与页面协调、移动端裁切安全
3. 勾选 Ai/TODO.md「M3.5」最后一条
