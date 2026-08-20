# TODO — Portfolio / Playable Systems Workshop

## Epics & Milestones

- **Epic: 个人作品集平台上线**
  - M1 Vertical Slice（Hero + 导航 + Sugar Spire 模块与详情 + fallback）— 2026-08-18
  - M2 Full Build（Featured/Lab/About/Skills/Contact + NSM case study）— 2026-08-18
  - M3 Polish & 视觉 QA（桌面/移动/reduced-motion/无 WebGL 截图验收）— 2026-08-18

## Bugs

（暂无）

## M1 — Vertical Slice

- [x] 读取 Master Prompt，确立 PLAYABLE SYSTEMS WORKSHOP 核心创意
- [x] 输出 3 个创意方向 + 定稿 DESIGN_BRIEF.md
- [x] 脚手架：Vite + React + TS strict + Router + R3F
- [x] 设计 token + 全局样式（dark workshop，颗粒材质，focus ring 融入视觉语言）
- [x] Hero：排版先行（不依赖 WebGL）+ Workbench Core 3D（idle 呼吸/视差/点击进项目/滚动拆解）
- [x] 无 WebGL / reduced-motion / 移动端降级：静态 poster + 2D 模块网格
- [x] Sugar Spire 旗舰 case study（暖可可水粉配色接管）

## M2 — Full Build

- [x] Featured Work 4 个 + 分类筛选（Game / Web / Platform / Experiment）
- [x] Night Shift Monsters 完整 case study（雨夜店铺色域）
- [x] NDA 匿名 case study ×2（Real-time Game Platform / Operator Portal）
- [x] Lab / Playground（Double Shot Lab 叙事骨架 + 实验项目）
- [x] About 工作循环可视化 + Skills System Map（非 logo cloud）
- [x] Contact（配置驱动，占位链接 + mailto）
- [x] 工房小精灵 Companion（可关闭、不挡 CTA、reduced-motion 静止）
- [x] 404 可玩小状态
- [x] 美术素材批次生成与集成（hero poster / 项目图 / OG / sprite）
- [x] SEO：metadata / OG / JSON-LD / robots

## M3 — Polish & QA

- [x] typecheck + build 零错误
- [x] 截图 QA：桌面 1440 / 移动 390 / reduced-motion / 3D 非空白像素检测
- [x] hover/focus/pressed 状态 + 键盘导航 + 触控目标 ≥44px 巡检
- [x] Ai/PROJECT.md 首轮落盘
- [x] 全站统一默认箭头光标（无 I 型文本光标/手型），仅输入框保留 caret，3D 场景无 cursor 改写
- [x] git init + 首轮 commit + 推送 GitHub（Jackzz119/my-portforlio, main）

## 待用户提供（阻塞上线，非阻塞开发）

- [ ] 真实社交链接 / 邮箱 / Resume（填入 `src/config/site.config.ts` TODO 处）
- [ ] 各项目公开链接（填入 `src/content/projects.ts` 的 `links`，当前为占位）
- [ ] availability 状态确认（默认 "Selective availability"）
- [ ] `docs/CONTENT_QUESTIONS.md` 逐项回答（NDA 边界、Orbital 作者范围、可公开素材清单）
- [ ] 部署目标确认（Vercel / Cloudflare Pages / 自有域名）

## 协议合并（中断待续，新 session 接续）

- [ ] 【先修】AGENTS.md 当前工作区内容只剩一行 `@CLAUDE.md`（无效，Codex 不展开 @引入）——从 git 恢复：`git show HEAD:AGENTS.md`
- [ ] 合并 AGENTS.md + CLAUDE.md 为一份通用协议（用户已批准方案 A），工具专属段落分侧标注：Claude 扫 `.claude/skills/`，Codex 只认 `~/.codex/skills/`
- [ ] 软链接：CLAUDE.md 为真身，`ln -sf CLAUDE.md AGENTS.md`，验证 codex exec 能读到暗号测试

## 后续候选（Brain Dump → 待定）

- [ ] 中英双语切换
- [ ] 项目 Web 原型 iframe 内嵌 playable
- [ ] OG 图自动生成脚本
- [ ] 案例页 before/after 过程对比滑块

## M3.5 — Art pipeline follow-up (2026-08-19)

- [x] imagegen 服务重试：仍 404，CLI fallback 缺 OPENAI_API_KEY → 程序化管线转正为 v1
- [x] 新增 1200×630 OG 分享卡（og.jpg，og:image 尺寸元数据补齐）
- [x] sprite 修复：body/eyes/mouth 改不透明，小尺寸可读（favicon + companion + 404）
- [x] 确认：k3 无可用生图能力（内置端点 404 + 无 API key + 无替代工具）
- [x] 美术收敛为占位态，交接清单 docs/ART_PROMPTS.md（8 张图 prompt/尺寸/压缩命令齐全）
- [ ] 【换 Codex 做】按 docs/ART_PROMPTS.md 用 imagegen 原位替换 public/assets/*（代码零改动）
