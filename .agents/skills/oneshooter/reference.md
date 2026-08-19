# Oneshooter 参考手册

## A. Codex 美术批次 Prompt 模板

```
$imagegen
你是《<游戏名>》的专职美术协作者。<一句话游戏定位>。你只负责生成位图素材，
不修改任何业务代码（只写入 <项目>/public/assets/generated/ 及其 manifest）。

美术方向（首批时定义为"本项目画风基准"；续批改为"严格保持本线程画风锁定关键词"）：
- <主题一句话>
- <质感关键词：手绘软边/水粉/纸张颗粒/拒绝塑料3D 等>
- 色板：<4-5 个具体 hex 值 + 用途>
- 与 <参考作> 明确区分：<我们的差异点>
- 不出现任何文字、数字、Logo、按钮、HUD、水印。

本批素材（<N> 张）：
1. <文件名>.webp —— <内容描述，含轮廓/剪影要求>
...

硬性要求：
- 尺寸：<像素>；背景：<真透明 Alpha / 不透明>；格式 webp。
- <小尺寸可辨要求，如"34px 剪影互认">
- <构图安全区/锚点，如"主体占 85%+、底边贴齐作锚点">
- 输出路径：<项目>/public/assets/generated/<分类>/ 按上述文件名。

完成后：
1. 逐一确认文件存在、尺寸正确、透明通道真实。
2. <自检要求，如"缩到 34px 做互认性自检">
3. 更新 manifest.json，回复文件清单。
（首批追加：在最终回复给出画风锁定关键词总结，供本线程后续批次使用。）
```

调用方式：
- 首批：`codex exec --cd <repo> --sandbox workspace-write --skip-git-repo-check - < prompt.txt`
- 续批：`codex exec ... resume <threadId> - < prompt.txt`
- 均用 run_in_background，从日志 `session id:` 抓 threadId

## B. 项目结构模板

```
<demo-name>/
├── ai/<Name>Design.md     # 设计文档与报告（范围/非目标/数值/验收/threadId/进度）
├── public/assets/generated/ # Codex 素材 + manifest.json
├── src/
│   ├── config/    # 全部数值与文案（balance/levels/items...）
│   ├── engine/    # 纯函数核心算法 + smoke.ts 冒烟测试
│   ├── game/      # types + reducer（useReducer 状态机）+ fx 事件队列
│   ├── audio/     # WebAudio 合成音效（sfx.ts，无外部资源）
│   ├── assets/artMap.ts  # 素材映射，null=占位
│   └── components/
└── index.html     # 中文 title + lang=zh-CN
```

## C. Juice 特效标准件（CSS 即可，不引库）

| 时机 | 演出 | 实现 |
|---|---|---|
| 正确操作 | 果冻弹跳+短音（音调随连击升高） | keyframes scale + WebAudio triangle |
| 完成单元/里程碑 | 整体爆闪+轻屏震+飞分 | 单元格 flash 类 + 容器 shake 0.35s |
| 数值增长 | tick-up 滚动数字（带 tick 音） | rAF 缓动组件 TickNumber |
| 大结算 | 逐行入账 + 总分滚动 | settle-row 序列 |
| 胜利 | 全屏下落粒子 + 号角琶音 | 固定 span 池 + animationDelay 错开 |
| 失败/错误 | 摇头+红晕淡出，文案温和 | shake keyframes，禁止刺眼红屏 |

原则：窄风格深打磨——全项目共用同一套缓动/粒子语言；prefers-reduced-motion 全部关闭。

## D. 验收清单模板

- [ ] 首个正反馈出现时间 ≤ 目标（如 5s）
- [ ] 每个系统在单次试玩内至少可触发一次（必要时加"模拟"按钮）
- [ ] 失败/重试路径可用且无惩罚感
- [ ] 关卡/内容可复现（种子化）
- [ ] 全部道具/交互各验证一次
- [ ] 375×812 手机全流程 + 桌面
- [ ] prefers-reduced-motion
- [ ] tsc --noEmit ✅ / vite build ✅ / 控制台零错误
- [ ] 存档-重载-重置（如有存档）
- [ ] git push + ai/ 文档验收记录

## E. 自动化试玩脚本模式

1. Node 侧用引擎算出答案/最优路径：`npx tsx` 一次性输出 JSON
2. 浏览器注入 `window.__auto = setInterval(...)`：优先级处理弹层（draft>结算>失败重试），再执行填充/点击
3. 点击间隔 ≥80ms（等 React 渲染）；两个相互依赖的点击拆到不同 interval tick
4. 验证读 DOM（分数/心/类名），不猜
5. 测试完 `clearInterval` 并恢复正常速度

## F. 时间预算参考（单轮迭代）

| 阶段 | 预算 |
|---|---|
| 调研+设计文档 | 30-45 min |
| 美术批次1（后台并行） | 5-15 min/批 |
| 引擎+冒烟 | 30-60 min |
| 占位可玩 | 60-90 min |
| 素材集成+UI两轮扫描 | 45-60 min |
| 验收+文档+推送 | 30 min |

美术全程后台并行，总计一个工作日内交付一个类型验证 Demo。
