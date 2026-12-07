# R1 · 沉浸式作品集 / 品牌网页体验拆解（服务于 A / B / C 比稿）

> 调研日期：2026-12-06 · 只读调研，未改动仓库任何文件
> 方法：优先一手资料（官网、Awwwards 站点页与案例、官方博客、GitHub、three.js 官方论坛作者本人帖）；另用内置浏览器对 Jesse Zhou、Bruno Simon、Messenger、Active Theory 四个站做了实测（正文标「实测」）。实测时浏览器窗格处于隐藏状态，页面按后台页被节流，Messenger 与 Active Theory 没能完整走完，相关字段标「未核实」。
> 引用：正文 `[S#]` 对应第四节来源表；凡原页面打不开、只来自搜索索引摘要的，在来源表注明「检索摘要」。
> 版权：除第 2.1 节一句注明出处的短引语外，全部为转述；界面按钮 / 标签文字按原样写出，便于识别。

---

## 〇、结论先行（10 行）

1. 「音乐画廊」无法唯一确认。三个候选：**Two Half Words**（2021，网页，第一人称，每首歌一个房间，进门就换歌）、**Kid A Mnesia Exhibition**（2021，下载版不是网页，「想象中的展馆」+ 随位置变化的环绕声）、**ambient.garden**（2025，网页，走进声源半径就加入一个音）。建议请站主看截图确认 [S5][S7][S8]。
2. 拉面铺实测：主题化加载（煮拉面）→ START → 可旋转的霓虹小店。导航是店前的霓虹路牌；项目藏在自动售货机屏幕里（8 个瓶子 = 8 个项目），致谢在街机屏。「物件即菜单」是它的灵魂，但开场后 DOM 为空，内容只在 canvas 里 [S1]。
3. 2024–2026 标杆的进场公式：**加载页就是第一幕 → 一个明确的「开始」手势（顺手解锁声音）→ 世界从一个点长出来**。例子有 Bruno 的圆形揭示 [S13]，以及 Igloo 用实时开场代替视频 [S22]。
4. 作品多了不迷路靠三件套：**实体化路标 / 地图**（Bruno 的带标签小地图、拉面铺路牌）、**可计数的进度**（Bruno 用成就记「项目区 0/8」）、**永远在的退路**（Go Back、I'm stuck → 重生）[S1][S13]。
5. 最稳的作品陈列是「一件作品一个可辨识的容器」：Igloo 每个项目一块程序化生长、互不相同的冰块；Cartier 六个壁龛各对应一只表；RIRRI'S 用货架 / 冰柜 / 杂志架区分主次与归档 [S22][S32][S39]。
6. 招聘与 SEO 是沉浸站的通病。Awwwards 开发分里，动效拿 8.4–9.6，SEO / 无障碍只有 6.4–8.0。可以学两个做法：Mathis Biabiany 在 WebGPU+TSL 底下压一层静态 HTML，项目列表可读、每个项目有独立 URL；RIRRI'S 另给一页纯文本项目 [S37][S38][S39]。
7. 移动端：截至 2025-11，WebGPU 已覆盖 Chrome/Edge、Safari 26（含 iOS 26）、Firefox（Windows），Linux 与部分安卓仍缺 [S43]。所以 WebGL2 回退必须当一等公民。而且 compute 在 WebGL2 后端不完全兼容 [S46]，三版的 compute 必做项都需要单独的降级实现。
8. 对 A：夜景小店作品集到 2026 年已成流派：原仓库 240 个 fork，论坛上还有雨夜便利店、夜景小店等一批同类 [S3][S39][S40]。A 要靠可钻入的 TSL 活海报、十万级 compute 雨和街区叙事拉开差距，并修掉参考的三处短板：开场朝向、内容只在 canvas、Coming Soon 死路。
9. 对 B：位置驱动音乐有两种成熟做法，**分区切换**（Two Half Words、Kid A Mnesia）和**半径叠加**（ambient.garden）。要做到三点：走廊别留静音带、给自动巡游 / 下一展厅、控制第一人称晕动。活画框是性能大头，远处的画框要降分辨率或降帧 [S5][S7][S8]。
10. 对 C：粒子组字已有获奖先例（Igloo 链接区的粒子随链接变形 [S22]）。WebGPU 水下（体积雾、焦散、鱼群）到 2026 年已不稀奇 [S41]，C 的辨识度只能来自「鱼群为作品排字」的玩法和生物荧光配色。开放海域最易迷路，要学 Bruno 的小地图、计数和重生 [S13]。

---

## 一、站主给的两个参考

### 1.1 拉面铺 · Jesse's Ramen（Jesse Zhou，2022）

- **URL**：https://jesse-zhou.com/ ；源码 https://github.com/enderh3art/Ramen-Shop [S1][S3]
- **身份与荣誉**：一位多伦多管理咨询从业者的个人作品集，Awwwards 荣誉提名（Honorable Mention，2022-03-22），技术标签 3D / WebGL / Three.js / Blender [S2]。
- **前 30 秒（实测 [S1]）**
  1. 黑底，一只冒热气的拉面碗图标 + 「Cooking Your Ramen… %」进度，到 100% 后出现 START 按钮。
  2. 点击后，黑暗中浮出一座霓虹小拉面铺：太阳能板、卫星锅、霓虹路灯、蒸汽粒子，青 / 品红灯光打在地面上。
  3. 我第一眼看到的是店的**背面**，拖拽两次才转到正面。正面有「JESSE'S RAMEN」霓虹招牌、一根霓虹路牌，地面上印着名字和头衔。开场镜头最后会不会自己转到正面：未核实（我在 START 后约 8 秒就开始拖拽了）。
- **核心交互**：拖拽旋转整座小店（转台 / orbit）。点路牌上的四块霓虹牌 projects / articles / about me / credits，镜头会飞到对应的「屏幕」前（实测 [S1]）。
- **作品怎么出现、怎么到达（实测 [S1]）**
  - 点 projects，镜头推到一台写着「うまい!」的自动售货机。屏幕上是 8 个饮料瓶 / 罐，一个瓶子就是一个项目。
  - 点一个瓶子，同一块屏幕翻成项目卡：主图、标题、描述、标签、Learn More 按钮（本次看到的项目是 Coming Soon 状态），再点 Go Back 返回。
  - 售货机旁的街机屏写着 CREDITS / CLICK TO START；上方有滚动的股票行情 LED，屋顶有一块大屏在放图片。
- **美术**：低多边形手办感 × 赛博朋克夜色，青 / 品红霓虹、蒸汽粒子、日文招牌（实测 [S1]），Blender 建模 [S2]。
- **声音**：未核实（实测时没有开声音）。
- **技术**：three.js + WebGL + Blender [S2]。仓库是 `bundler/ src/ static/` 结构，`npm run dev` 起本地服务（webpack 类脚手架），GitHub 1.0k star、240 fork [S3]。屏幕上的 UI 不在 DOM 里：START 之后页面没有任何可读文本，屏上的字既读不出也搜不到（实测 [S1]）。
- **性能与移动端**：未核实。
- **无障碍 / 2D 兜底**：未见。没有 2D 项目列表；全站只有一个 URL，无法深链到某个项目（实测 [S1]）。
- **值得学**
  1. 加载页就是第一幕（煮拉面）。
  2. **物件即菜单**：内容类型和物件一一对应，售货机 = 项目，街机 = 致谢，路牌 = 导航。这正是 A 方案「屏幕 = 入口」的直系祖先。
  3. 先把镜头推到屏幕前，再在屏幕上展开内容，进出都有 Go Back。
- **要避开**
  1. 内容只活在 canvas 里，招聘方和搜索引擎都读不到。
  2. 「Coming Soon」这类死路。
  3. 开场朝向不对时，访客得自己转才找得到入口。
  4. 同质化：这套模型被教程直接复用 [S4]，仓库有 240 个 fork [S3]，2026 年 three.js 论坛上仍在不断出现夜景小店式作品集 [S39][S40]。A 光「像拉面铺」是不够的。

### 1.2 「音乐画廊」是哪一个？（未能唯一确认）

没有找到同时满足五点的作品：第一人称、想象中的画廊、走到不同位置换音乐、极其梦幻鲜艳、而且是网页。按匹配度给三个候选：

| 候选 | 链接 | 为什么像 | 哪里不像 |
| --- | --- | --- | --- |
| **① Two Half Words**（Sam Tudor 的专辑体验，Neilson Koerner-Safrata / SCRN PRNT 制作，2021） | http://scrnprnt.ca/TwoHalfWords/ ；报道 [S5][S6] | 浏览器打开即玩。第一人称：WASD 走、Shift 跑、鼠标看、右键放大。从漂浮的专辑封面出发，走进编号门洞，**每首歌一个房间，一进门就开始播放**。房间里印象派的漩涡随音乐变色、脉动，手绘星星和照片淡入淡出 [S5]。是最贴近「走到哪听到哪」的网页作品 | 质感偏柔和、模拟胶片感，未必称得上「极其鲜艳」[S5]；入口页目录像 Unity WebGL 导出（推断，未核实）[S6] |
| **② Kid A Mnesia Exhibition**（Radiohead × Epic Games，2021） | https://en.wikipedia.org/wiki/Kid_A_Mnesia_Exhibition [S7] | 本身就是一座「想象中的展馆」：原计划办实体展，疫情后改成数字展。Nigel Godrich 把音乐重混成环绕声，**走到 3D 空间的不同位置会听到不同声部**。各空间用强烈的色彩与灯光帮人辨向，路线多但没有死路 [S7] | 不是网页，是 macOS / Windows / PS5 免费下载（UE4）；调子偏超现实、压抑，不是粉彩梦幻 [S7] |
| **③ ambient.garden**（HN 用户 pierrec，2025 年在 Hacker News 走红） | https://ambient.garden ；[S8][S9] | 浏览器里的 three.js 风景，音乐全部由代码实时生成。声源摆在地形里，**走进某个声源的聆听半径就加入一个音**，和声按空间排布；有自动巡游（autopilot），可以只听不操作 [S8][S9] | 是花园 / 风景不是画廊；用点状渲染，不是高饱和色；有评论指出离开树丛就没声音 [S8] |

**看过但不像的**：

- Penderecki's Garden（Huncwot，2021 SOTD）：按章节浏览，色调暗青，没看到位置驱动音乐 [S10]。
- Magical Reflections（makemepulse，2022 SOTM）：一座「梦幻美术馆」，但资料没提音乐 [S11]。
- aorum（2026-06 荣誉提名）：可行走的自画像 + 空间音频，太新，色调也暗 [S12]。

#### 不论最终是哪一个，B 要继承的「感觉」拆开是这几件事

- **位置 → 音乐有两种成熟做法**：
  - 分区切换：Two Half Words 进门换曲 [S5]。清晰。
  - 空间混音 / 半径叠加：Kid A Mnesia 的环绕声 [S7]、ambient.garden 的聆听半径 [S8]。细腻。
  - B 可以展厅内用分区，走廊里按距离叠加。
- **鲜艳色彩兼做导航**：Kid A Mnesia 用每个空间的强色彩辨向 [S7]，对应 B「每厅取作品 accent 色」。
- **音乐和画面联动**：Two Half Words 的漩涡随音乐变色脉动 [S5]，B 的花瓣 / 泡泡可以吃音频频谱。
- **坑**：
  - 两个声源之间的「静音带」会让人出戏 [S8]。
  - 第一人称键鼠有门槛：Two Half Words 以键盘为主 [S5]，手机上怎么操作未核实。

---

## 二、2024–2026 标杆拆解（8 个）

| # | 作品 | 类型 | 为什么选它 | 最相关方向 |
| --- | --- | --- | --- | --- |
| 2.1 | Bruno Simon · Folio 2025 | 个人作品集 / 游戏 | three.js + TSL、WebGPU 优先的代表作 | A（微缩世界）、C（第三人称手感） |
| 2.2 | Messenger · abeto | 工作室作品 / 小游戏 | 粉彩小星球、行走、轻多人 | B（梦幻漫游）、C（小世界不迷路） |
| 2.3 | Igloo Inc · abeto × Bureaux | 品牌站 | Awwwards 2024 年度网站；每个项目一个容器、粒子组形 | C、作品陈列 |
| 2.4 | Oryzo AI · Lusion | 品牌 / 恶搞产品站 | 2026-04 SOTM；把细节预算花在镜头常驻处 | 招聘向叙事、性能 |
| 2.5 | Cartier Watches & Wonders · Immersive Garden | 奢侈品牌 | 一件作品一个世界、声音当叙事层 | B |
| 2.6 | Active Theory 官网（V6 起） | 工作室作品集 | 全站音乐播放器、自研引擎 | B（音乐控制） |
| 2.7 | Mathis Biabiany 作品集（2026） | 个人作品集 | WebGPU+TSL × 静态 HTML 的混合结构 | 招聘 / SEO |
| 2.8 | RIRRI'S · Iris Li（2026） | 个人作品集 | 雨夜便利店，用家具分层陈列作品，附纯文本页 | A |

### 2.1 Bruno Simon · Folio 2025

- **URL / 荣誉**
  - https://bruno-simon.com/ ；源码 https://github.com/brunosimon/folio-2025（MIT，2.1k star）[S16]。
  - 约 2025 年 12 月上线：GeekNews 2025-12-10 收录；确切发布日未核实 [S17]。
  - Awwwards SOTD 2026-01-21 + Developer Award [S15]。另在列表摘要里看到 SOTM 2026-01 与 Portfolio Honors 2025-12，未核实。
- **前 30 秒（实测 [S13]）**
  1. 深色网格地面上一枚发光圆环作 loader。
  2. 圆环收拢后变成一个圆形「揭示窗」，只露出粉色树下的一辆红色越野车，旁边手写「Click to start」+ 一个喇叭图标，提示这里有声音。
  3. 开始后，圆窗扩成整座岛，地上立着巨型 3D 字「BRUNO SIMON」。右上角出现菜单、地图两个 HTML 按钮，弹出「Server connected」提示，空中飘着其他访客留下的短消息（whisper）。
  - 我是按 Enter 进去的。点击没生效，可能和测试环境有关，未核实。
- **核心交互**：开车，物理引擎是 Rapier [S13][S17]。菜单里的 HTML 表格列出三套输入方式 [S13]：
  - 键鼠：WASD / 方向键移动，Shift 加速，Space 跳，Enter 交互，M 地图，L 静音，R 重生，H 鸣笛。
  - 触屏：单指开车，双指转镜头 / 缩放，点车跳跃。
  - 手柄：有完整映射。
- **作品怎么出现、怎么到达**
  - 分两组：客户项目，和叫「the Lab」的实验，都放在 3D 世界里 [S14]。
  - 菜单里的成就清单兼作导航清单：「看完项目区全部项目 0/8」「看完实验室 0/13」「去过所有区域 1/13」[S13]。
  - 小地图上每个区域一个菱形标记，悬停显示名称，例如 CAREER（实测 [S13]）。
  - 菜单首屏是一段欢迎语，告诉你这是作品集、请开车逛 [S13]。
- **美术**
  - 风格化自然：约 78,400 根单三角形草叶，面向镜头的面片配 SDF 树叶贴图，全场随风摆动 [S14]。
  - 昼夜与季节，加上雨、雪、结冰、落叶、闪电 [S14]。
  - 暖橙地面配粉树（实测）。
- **声音**
  - 委托作曲家 Kounine 写了 3 首原创曲，以 CC0 发布 [S13][S14]。
  - 环境和物件音效做了空间化；UI 只用一个点击音，靠变速做变化；有一段开场音 [S14]。
  - 音频库是 Howler.js [S13]。
- **技术**
  - three.js + TSL：站内「Behind the scene」写明 TSL 同时支持 WebGL 与 WebGPU [S13]；我实测时 Options 显示 Renderer = WebGPU [S13]。
  - Blender 用命名约定和 Empty 搭世界 [S14]。
  - 压缩脚本把 GLB 内嵌贴图压成 ETC1S，UI 图转 WebP [S16]；Draco 量化、实例化、视锥剔除、合并几何 + 调色板贴图 [S14]。
  - 「轻多人」：whisper 最多 30 条、全站 cookie 计数、每日赛道排行、38 个成就 [S13][S14]。服务器代码不公开，但没有服务器站点也能跑 [S13]。
- **性能与移动端**
  - 移动端自动切低画质预设：关水面模糊与景深、降阴影分辨率 [S14]；菜单里也能手动选画质 [S13]。
  - 社区反馈 [S17]：loader 走完还要再等几秒才真正可玩；少数 Chrome 标签页卡死；iOS 长按菜单会打断驾驶。
  - 作者原话：「if the experience runs at 10 FPS, no one will stick around」[S14]。
- **无障碍 / 2D 兜底**
  - 菜单、操作说明、选项（静音、重生、重置）都是可读的 HTML [S13]。
  - 没看到 2D 项目列表；每个项目有没有独立 URL 未核实。
  - Awwwards 开发分：Accessibility 6.60、SEO 7.00 [S15]。
- **值得学**
  - 「Click to start + 喇叭图标」把解锁声音变成仪式。
  - 「I'm stuck → Respawn」。
  - 用成就当隐形导航。
  - 开源 + devlog + 案例文章这一套招聘磁铁。
  - 委托原创配乐并以 CC0 发布。
  - 全输入方式都有映射。
- **要避开**
  - 项目内容锁在驾驶里：社区有人觉得 3D 导航不如普通网站高效，希望能拉远看全局 [S17]。
  - 进度条「撒谎」。

### 2.2 Messenger · abeto（2025）

- **URL / 荣誉**：https://messenger.abeto.co 。2025-09-25 发布 [S19]；Awwwards SOTD 2025-11-10 + Developer Award [S18]。开发者是 Vicente Lucendo 与 Michael Sungaila，由 abeto 发行 [S19]。
- **前 30 秒**
  - 评测说打开几秒内就站在星球上了，无需下载和设置 [S21]。
  - 可以换衣服和发型 [S20]。
  - 实测：在隐藏窗格里只看到白 → 黑的斜向擦除转场，随后渲染被节流，没能继续，未核实。
- **核心交互**
  - 第三人称，在一颗小小的球形星球上行走：取信，顺着线索找收件人 [S21]。
  - 每次投递是一个小故事，例如员工写给老板的气话信；地点有电厂、森林、城市 [S19]。
  - 多人：能看到其他玩家，只能用 emoji 交流 [S19][S20]。技术标签里有 WebSockets [S18]。
- **内容组织**：工作室作品 / 小游戏，不是作品集。内容单位是「一次投递 = 一个 NPC 小故事」[S19]。
- **美术**：低多边形、柔和配色、温馨 [S21]，主色 #81BFBC / #C9D5C3 [S18]；评测拿它和 Sable、A Short Hike 比 [S19]。
- **声音**：Kevin Colombin 作曲的 lo-fi 配乐 [S19]，评测形容为舒缓 [S20]。
- **技术**：three.js + WebGL + WebSockets [S18]。有开发者博客称还用了 three-mesh-bvh / Houdini，未核实。
- **性能与移动端**：手机可玩 [S19]；Awwwards 开发分 WPO 8.8、Responsive 8.4 [S18]。
- **无障碍 / 2D 兜底**：页面可读文本几乎只有「Messenger」一个词（WebFetch 读取）；Accessibility 7.6、SEO 7.6 [S18]。
- **值得学**
  - **小而有边界的世界 = 不会迷路**：球形星球走着就能看到大半个世界 [S21]。
  - 内容单位小而有情绪（一封信一个故事）。
  - 只用 emoji 的多人互动，安全又轻量。
  - 刻意做短 [S21]。
- **要避开**：作为作品集不可照搬：没有可检索的内容层。

### 2.3 Igloo Inc · abeto × Bureaux（2024）

- **URL / 荣誉**
  - https://www.igloo.inc/ 。Awwwards SOTD 2024-07-23 + Developer Award [S23]。
  - Awwwards 2024 年度网站 + 年度开发者网站 [S24]：检索摘要，直接抓取 404；abeto 主页显示 2 座 SOTY，与之吻合 [S26]。
  - Webby 2026 Best Visual Design – Aesthetic 获奖，Technical Achievement 提名 [S25]。
  - 案例文章 2024-10-31 [S22]。
- **前 30 秒**：开场是一个户外场景。团队担心它不够未来感，于是加了一段**引擎内实时运行的开场动画**（代码 + 自定义 shader，不是视频），顺滑接进主体验 [S22]。
- **核心交互**：滚动驱动，三段结构；转场用色差、科技感位移和结霜效果 [S22]。评委称赞它在沉浸 3D 里仍然好用的滚动导航 [S24]。
- **作品怎么出现**
  - 每个投资组合项目是一块冰封的 3D 物件。为了滚动时不雷同，每块冰都是程序化生长、独一无二的 [S22]。
  - 外链区是一个可交互的粒子模拟，选中不同链接，粒子会组成不同形状 [S22]。
- **美术**：基于 Bureaux 的情绪板与品牌规范；色差，UI 文字用 shader 做故障和 SDF 乱码效果 [S22]。
- **声音**：音乐与音效由 Bureaux 提供，并和粒子运动同步 [S22]。
- **技术** [S22]
  - three.js、three-mesh-bvh、Svelte、GSAP、Vite；UI 也用 WebGL 渲染。
  - Houdini + Blender。
  - 自研浏览器内实时编辑 shader / 贴图 / 模型的工具。
  - 自研 VDB → 浏览器体积数据导出器（带压缩，比常规图片还小）、几何导出器、流体模拟。
  - 没有提到 WebGPU。
- **性能与移动端**：全程测性能并为低端设备调整；贴图加载和 shader 编译分到首屏和后台进行 [S22]。WPO 8.0、Responsive 8.4 [S23]。
- **无障碍 / 2D 兜底**：案例文章没有提到 [S22]；Accessibility 6.6、SEO 6.6 [S23]，是本组最低之一。
- **值得学**
  - 实时开场：省体积，还能无缝接进场景。
  - 一个项目一个独特容器。
  - 粒子组形当链接视觉（C 的先例）。
  - 自研浏览器内调参工具。
- **要避开**：作者自己提醒，程序化方法要慎选，搭建成本高 [S22]；SEO 和无障碍明显失分。

### 2.4 Oryzo AI · Lusion（2026）

- **URL / 荣誉**：https://oryzo.ai 。Awwwards SOTM 2026-04 + Developer Award [S30]。Lusion 自己的 v3 官网是 2023 年度网站 [S30]。幕后共 7 篇，第 1–3 篇分别发于 2026-03-30、04-02、04-21 [S27][S28][S29]。
- **前 30 秒**：首屏是一张「有人在用的创作桌」，产品（一个软木杯垫）放在正中央 [S29]。二手综述称它是给虚构软木杯垫办的一场假发布会 [S47]；作者自己说是给极客的一次玩笑 [S27]。
- **核心交互**：标准的产品发布页滚动顺序：主视觉 → 核心卖点 → 用法 → 参数 → 评价 → 对比 → 购买 [S29]。软木的微观世界用横向滚动，周期噪声让表面无缝循环 [S28]。
- **内容怎么出现**：UI 刻意让位给 3D 渲染和插画 [S29]。杯垫在浏览器里实时渲染，并缩放、移位成扁平 UI 的一个功能元素 [S31]（检索摘要）。
- **美术**：几乎只用一个字族，四色：奶油、近黑、橄榄、橙。原则是真实图像、产品居中、无缝转场、幽默。Midjourney 只用于早期构图探索，最终主场景是非 AI 的 3D [S29]。
- **声音**：未核实。
- **技术** [S28]
  - Houdini 搭场景，Redshift 渲染，软木用 VDB + 程序化噪声。
  - 混合方案：高斯泼溅只用在道具和桌面反射，桌面约 7.8 万个、手机约 4.5 万个；其余用贴图映射。
  - 贴图预算集中在镜头最常停留的桌面中央：中间 50% 的区域拿到约 90% 的细节。
  - 泼溅采集用半球 / 球面机位，不沿滚动镜头路径拍。
- **性能与移动端**：靠上面这套分档；更多细节在 4–7 篇，未审阅，未核实。
- **无障碍 / 2D 兜底**：未核实。
- **值得学**
  - **把细节花在镜头常驻处**，移动端单独降档。
  - UI 克制，不和内容抢注意力。
  - 7 篇幕后长文本身就是最好的招聘内容。
- **要避开**：它不是一个「世界」，可借的主要是 hero 和方法论。

### 2.5 Cartier Watches & Wonders · Immersive Garden（2025 / 2026）

- **URL / 荣誉**：https://www.cartier.com/en-fr/watchesandwonders 。2025 版有 Awwwards 案例文章（2025-10-08），制作是 Immersive Garden，合作 60fps，声音 Mooders [S32]。2026 版 Awwwards SOTD 2026-05-25 + Developer Award [S33]。
- **前 30 秒**：案例里没写开场，未核实 [S32]。
- **核心交互**：一段穿过六个 3D 场景的旅程，Lenis 管滚动，推断为滚动驱动 [S32]；隐藏的手势会奖励探索，但不打断流程 [S32]。2026 版的标签是滚动、手势交互 [S33]。
- **作品怎么出现**：实体展馆里的「壁龛」被翻译成六个自成一体的 3D 世界，**每个世界对应一只代表表款**，各有身份又同属一个品牌宇宙 [S32]。2026 版另有产品页、播客板块 [S33]。
- **美术**：梦幻、包裹感，靠建筑、光与材质表达工艺诗意 [S32]。
- **声音**：Mooders 定制声景，把声音当叙事层而不是背景，技术是 Web Audio API [S32]。是否每个场景换曲：未核实。
- **技术**：three.js（WebGL）、Blender、GSAP、Lenis、Sass、Web Audio [S32]；2026 版标签是 three.js、GLSL、Blender [S33]。
- **性能与移动端**：案例自述的难点是「高保真 3D + 跨设备流畅」[S32]。2026 版 WPO 7.4，是它各项里最低的 [S33]。
- **无障碍 / 2D 兜底**：Accessibility 7.2、SEO 8.0 [S33]。SEO 是本组最高，因为它嵌在真实的品牌电商站里。
- **值得学**：「一件作品一个世界 + 统一语言」的策展法；隐藏手势作彩蛋；声音当叙事层。
- **要避开**：多个高保真世界会拉低 WPO（加载与性能分）。

### 2.6 Active Theory 官网（V6 起，2024–）

- **URL / 荣誉**：https://activetheory.net 。V6 获 Awwwards SOTD 2024-02-06，官方简介是 V6 带来新的渲染技术、AI 聊天和多人 [S34]。现在线上的是不是 V6：未核实。
- **前 30 秒（实测 [S35]）**
  1. 黑屏，一圈放射状光环 loader 带计数。
  2. 主视觉：虹彩玻璃质感的「a」字标 + 一条环绕的缎带，提示「SCROLL DOWN」，右上角药丸导航 WORK — CONTACT。
  3. 往下滚，字标散成金色粒子。
- **核心交互**：滚动驱动镜头 + 粒子转场（实测 [S35]）。AI 聊天和多人没走到，未核实 [S34]。
- **作品怎么出现**：实测时 Work 区因页面被节流没进入，未核实。
- **美术**：深色底、虹彩玻璃、金色粒子（实测 [S35]）。
- **声音**：DOM 里有全站音乐播放器：开关、上一首 / 下一首，当前曲目「Sergey Azbel – Themis」（实测 [S35]）。
- **技术**：自研 JS 框架 Hydra（WebGL）。v5 时期场景从 3 个做到 8 个，宣称可在笔记本、手机和 VR 头显里打开 [S36]。是否已用 WebGPU：未核实。
- **性能与移动端**：未核实（v5 的跨设备说法见 [S36]）。
- **无障碍 / 2D 兜底**：DOM 只有标题、导航和播放器，没有项目文字（实测 [S35]）；Accessibility 6.4、SEO 7.2 [S34]。
- **值得学**：**把音乐控制权交给访客**（上一首 / 下一首 / 开关）；把官网当研发橱窗；自研引擎带来统一的手感。
- **要避开**：爬虫看不到作品；loader 偏长。

### 2.7 Mathis Biabiany 作品集（2026）

- **URL / 时间**：https://www.mathis-biabiany.fr/ ；作者 2026-08-06 在 three.js 论坛发帖介绍 [S37]。
- **前 30 秒**：首次加载有 loader，开头先做一次性能检测，按 GPU 档位决定加载哪档资源 [S37]。视觉演出：未核实。
- **核心交互**：每个场景一种美术风格，例如赛璐璐描边加「超级赛亚人」气场、致敬 Moebius 的画风 [S37]。MSDF 文字在缩放和运动中保持锐利 [S37]。DOM 导航有 Work / Lab / About / Contact，加一条「Skip to content」[S38]。
- **作品怎么出现**：完整的项目列表以 HTML 文本存在，带技术标签（WebGL / Unity / AR …），**每个项目都有独立 URL `/project/<slug>`**；About 里有自我介绍，联系方式是 mailto [S38]。
- **美术**：分场景各自成风格 [S37]。
- **声音**：Showreel 有配乐署名 [S38]，其余未核实。
- **技术**：WebGPU + TSL；Nuxt 4 静态生成；Prismic 做内容管理；媒体放在 Cloudflare R2 [S37]。
- **性能与移动端**：重资产靠优化 + 懒加载，按 GPU 档位分级 [S37]。移动端专项和非 WebGPU 回退都没提到 [S37]。
- **无障碍 / 2D 兜底**：Skip link + 可读的 HTML 内容 [S38]。
- **值得学**：**DOM 优先 + WebGPU 视觉层**的混合结构，招聘友好、SEO 友好、可深链；用 CMS 管内容，以后加到 20+ 个项目不用动场景。
- **要避开**：没看到明确的 WebGL2 / 非 WebGPU 回退，有风险 [S37]。

### 2.8 RIRRI'S · Iris Li（2026，雨夜便利店作品集）

- **URL / 时间**：https://world.irisli.dev/ ；作者 2026-10-26 在 three.js 论坛发帖 [S39]。
- **前 30 秒**：店铺先出现在画面里，之后才在后台用 compileAsync 编译约 60 个 shader，雨的渲染也提前预热，避免第一次交互卡顿。声音默认静音，右上角有开关 [S39]。
- **核心交互**：点选项目，镜头靠近并显示标签；「拿起」一件商品就打开它的案例 [S39]。有季节、时间、天气；第二座岛上有一栋可步行的小屋，里面的音箱可以切歌 [S39]。
- **作品怎么出现** [S39]
  - 精选作品在熟食甜点货架，6 个项目，**每个包装形状不同**。
  - 实验放在冰淇淋冰柜。
  - 旧作放在杂志架，点开是归档页。
  - **另有一页纯文本项目记录**，给觉得 3D 太多的人。
- **美术**：雨夜的日式便利店，收银台旁有关东煮锅 [S39]。
- **声音**：默认静音，小屋音箱可切歌 [S39]。
- **技术**：three.js r169 + GSAP，不用框架；没提 WebGPU [S39]。
- **性能与移动端** [S39]
  - 手机上按材质和颜色合并静态网格，draw call 从 846 降到 531。
  - 用 Playwright 像素比对做视觉回归：随机数种子固定、时钟固定、特效暂停。
  - 已知问题：竖屏点店铺有时会点中邮筒；手机上切歌不顺手。
- **无障碍 / 2D 兜底**：有纯文本项目页 [S39]。
- **值得学（尤其对 A）**：用家具分主次和归档；用包装形状建立作品辨识度；纯文本页；视觉回归测试；首屏先出画面、shader 后台编译。
- **要避开**：小屏触控热区太小导致误选，要放大命中区域。

### 2.9 附：Awwwards 开发者评分对照（10 分制）

| 站点 | 奖项与日期 | Semantics/SEO | Accessibility | Animations | WPO | Responsive | 来源 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Bruno's Portfolio（2025 版） | SOTD 2026-01-21 | 7.00 | 6.60 | 8.60 | 8.20 | 8.20 | [S15] |
| Messenger | SOTD 2025-11-10 | 7.60 | 7.60 | 9.00 | 8.80 | 8.40 | [S18] |
| Igloo Inc | SOTD 2024-07-23 | 6.60 | 6.60 | 9.60 | 8.00 | 8.40 | [S23] |
| Active Theory V6 | SOTD 2024-02-06 | 7.20 | 6.40 | 9.60 | 8.60 | 8.00 | [S34] |
| Cartier W&W 2026 | SOTD 2026-05-25 | 8.00 | 7.20 | 9.00 | 7.40 | 7.80 | [S33] |
| The Sea We Breathe | SOTD 2021-11-15 | 7.60 | 7.40 | 9.60 | 7.80 | 8.40 | [S42] |
| Penderecki's Garden | SOTD 2021-04-29 | 7.40 | 7.80 | 8.40 | 7.00 | 7.20 | [S10] |

读法：动效 8.4–9.6，SEO 和无障碍普遍 6.4–8.0。SEO 最高的 Cartier 嵌在真实电商站里；无障碍最高的 Penderecki's Garden 有对比度模式、无障碍说明页和跳转链接 [S10]。

---

## 三、横向结论

### 3.1 「进入一个世界」的进场模式

1. **加载页 = 第一幕**：拉面碗冒热气 [S1]、网格地面上的发光圆环 [S13]、Active Theory 的放射光环计数 [S35]。不要用通用 spinner。
2. **一个明确的「开始」手势，顺手解锁声音**：Bruno 的「Click to start」旁边画了喇叭 [S13]，拉面铺用 START [S1]。浏览器要求用户手势之后才能出声，这一步正好做成「推门」仪式，也对上验收 A9（默认静音，用户操作后才建 AudioContext）。
3. **世界从一个点长出来**：Bruno 先在圆窗里只露出车和树，开始后圆窗扩成整座岛 [S13]；Igloo 用引擎内实时开场代替视频，省体积，还能无缝接进主场景 [S22]。
4. **先给画面，后台编译**：RIRRI'S 店铺可见之后才在后台编译约 60 个 shader [S39]；Igloo 把 shader 编译分到首屏和后台 [S22]。反例是 Bruno 站 loader 走完后还要再等几秒 [S17]，进度条别「撒谎」。
5. **3 秒内告诉访客下一步**：Active Theory 写着 SCROLL DOWN [S35]；Bruno 的菜单首屏是欢迎语 + 操作说明 [S13]；拉面铺把导航做成店前路牌 [S1]。
6. **「秒进」也是一种进场**：Messenger 被评价为几秒内就站在星球上 [S21]。验收 A4 要求开场 ≤ 12 秒且能跳过，方向对。

### 3.2 作品多了不迷路

1. **实体化的路标 / 地图**：拉面铺的路牌 [S1]；Bruno 小地图的区域标记，悬停出名字 [S13]；Kid A Mnesia 用每个空间的强色彩辨向 [S7]。
2. **进度可计数**：Bruno 把「项目区 8 个、实验室 13 个、区域 13 个」做成成就 [S13]，等于一份隐形的导航清单。
3. **一件作品一个可辨识的容器**：Igloo 每个项目一块独一无二的冰 [S22]；Cartier 六个壁龛对六只表 [S32]；RIRRI'S 让 6 个精选各有不同的包装形状 [S39]。
4. **用「家具」分主次、做归档**：RIRRI'S 的货架 / 冰柜 / 杂志架（杂志架点开是归档页）[S39]，拉面铺的售货机 / 街机 [S1]。这也回答了评判 C6「第 7、第 20 个项目往哪放」：留一个「容量无限」的物件，比如杂志架、档案柜，接住长尾。
5. **永远有退路**：Go Back [S1]；I'm stuck → Respawn、Reset [S13]；Kid A Mnesia 路线多但没有死路 [S7]。
6. **小世界本身就是导航**：Messenger 的球形小星球走着就能看到大半个世界 [S21]。世界越开放（比如 C 的深海），越需要罗盘和边界。

### 3.3 移动端

1. **WebGPU 覆盖（web.dev，2025-11-25）**[S43]
   - Chrome / Edge 113+：Windows / macOS / ChromeOS。
   - Chrome Android 121+：Android 12+ 且 Qualcomm / ARM GPU。
   - Firefox 141：Windows；Firefox 145：macOS Tahoe（ARM）。
   - Safari 26：macOS / iOS / iPadOS / visionOS。
   - Linux 尚未支持。
   - 结论：覆盖面广但不是全部，WebGL2 回退必须当一等公民。
2. **回退不是免费的**
   - three.js 手册：WebGPURenderer 在不支持 WebGPU 时可自动回退 WebGL2，另有 `forceWebGL` 供测试 [S44]。
   - 维护者在论坛提醒：回退仍是实验性的、走独立代码路径，透明混合和后处理的结果可能不同 [S45]。
   - compute 在 WebGL2 上不完全兼容，indirect draw 和 atomics 只能在 WebGPU 用，需要自己「挑功能集」[S46]。
   - 落到比稿上：三版的 compute 必做项（雨 / 花瓣 / 鱼群 / 海雪）都需要一条单独的 WebGL2 降级实现，两种后端都要截图比对（对应验收 A2）。
3. **自动画质档**：Bruno 在移动端自动降档 [S14]，菜单里也能手动切 [S13]；Mathis 先测 GPU 档位再加载对应资源 [S37]；Magical Reflections 帧率掉了就自动去特效 [S11]；Oryzo 的泼溅数量桌面约 7.8 万、手机约 4.5 万 [S28]。
4. **把细节预算花在镜头常驻处**：Oryzo 桌面中央 50% 的区域拿到约 90% 的贴图细节 [S28]。
5. **合批与压缩**：RIRRI'S 手机 draw call 846 → 531 [S39]；Bruno 用 ETC1S 压贴图、UI 转 WebP、Draco、实例化、调色板贴图合并几何 [S16][S14]；DJDB 用 meshopt 压到约 4.7MB，手机上固定夜间模式减负 [S40]。
6. **触控单独设计**：Bruno 单指开车、双指转镜头 / 缩放、点车跳跃 [S13]。已知坑：iOS 长按菜单会打断操作 [S17]；竖屏误选、手机切歌难 [S39]。对策：放大命中区域、禁用长按菜单，关键操作给实体按钮（推断建议）。

### 3.4 招聘方 / SEO 友好

1. **现状**：沉浸站普遍「动效高、SEO / 无障碍低」，见 2.9 的评分表。
2. **DOM 优先的混合结构最稳**：Mathis 用 Nuxt 4 静态生成，项目列表、标签、简介、联系方式都在 HTML 里，每个项目有 `/project/<slug>`，还有 Skip to content；WebGPU+TSL 只管视觉层 [S37][S38]。
3. **给嫌 3D 太多的人一扇门**：RIRRI'S 的纯文本项目页 [S39]，对应验收 A10 的「跳到作品列表（2D）」。
4. **深链**：每件作品一个可分享的 URL，打开就直达作品卡。拉面铺全站一个 URL、内容只在 canvas 里，是反例 [S1]。建议把 `__pitch.open(slug)` 和 URL（`#work/<slug>` 或 `?open=<slug>`）双向绑定（推断建议）。
5. **首屏时间**：Igloo 用实时开场代替视频 [S22]；DJDB 只在访客打开时才加载场景 [S40]；Bruno 有一套资源压缩脚本 [S16]。
6. **无障碍有现成做法可抄**：Penderecki's Garden 的对比度模式开关、无障碍说明页、跳转链接、建议戴耳机 [S10]；Bruno 把所有输入方式写成 HTML 表格，并给静音键 [S13]。
7. **让作品之外的东西替你说话**：Bruno 开源全部代码和 Blender 文件，还有 devlog 和 Awwwards 案例 [S13][S14]；Lusion 为 Oryzo 写了 7 篇幕后 [S27][S28][S29]。招聘方关心「你怎么做的」，这些内容比场景本身更容易被搜到、被转发。
8. **给一个「俯瞰 / 总览」**：社区对 Bruno 站的主要批评就是 3D 导航效率低、拉不远 [S17]。

### 3.5 对 A / B / C 的具体映射

**A 夜班街区（转台微缩 + 钻进屏幕）**

- **继承拉面铺的三件好东西**：主题 loader（例如雨开始落、咖啡机预热）、店前路牌式导航、物件即菜单 [S1]。
- **修掉参考的三处短板** [S1]：
  - 默认镜头对准「正立面」，并限制方位角，或闲置时自动转回（我实测进场看到的是背面）。
  - 内容同步输出到 DOM，每块屏幕一个深链。
  - 不要出现 Coming Soon 屏。
- **用「家具分层」解决主次与扩展** [S39]：天台广告牌放旗舰轮播，街机放游戏，工作室显示器放平台类项目，再留一个「杂志架 / 档案柜」装第 7–20 个。
- **差异化只能靠 WebGPU 与叙事**：夜景小店作品集已成流派 [S3][S39][S40]。A 的辨识度来自三处：
  - 十万级 compute 雨落在不同材质上的不同反应。
  - 可钻入的 TSL 活海报。
  - 怪物、咖啡机这些「活着」的细节，以及「咖啡吧 = 品牌、小店 = 游戏、工作室 = 工程」的空间叙事。
- **可借的玩具性**：DJDB 的招牌能砸、能倒带复原，手机上固定夜景减负 [S40]；Bruno 的昼夜 / 天气系统可以拿来做「雨夜 / 黎明」风格切换 [S14]。
- **风险**：转台视角下屏幕小、字看不清。拉面铺的解法是先推镜头再展开内容 [S1]；A 的「CRT 开机、铺满视口」方向是对的。

**B 梦境回廊（第一人称 + 走到哪听到哪 + 活画框）**

- **音乐规则**：展厅内分区切换，学 Two Half Words 进门换曲 [S5]；走廊按距离交叉淡入，学 Kid A Mnesia / ambient.garden [S7][S8]。**走廊保留一层铺底，别留静音带** [S8]。
- **让访客能接管音乐**：Active Theory 有上一首 / 下一首和开关 [S35]，Bruno 有静音键 [S13]。B 可以在题牌上加「锁定这首」（推断建议）。
- **给被动型访客一个导览**：ambient.garden 有 autopilot [S8]，Cartier 把六个壁龛串成一条旅程 [S32]。B 已有「下一个展厅」按钮，可以再加「自动巡游」。
- **一件作品一个世界，但共用一套语言**：Cartier 六个场景各有身份、同属一个品牌宇宙，再用隐藏手势奖励探索 [S32]。B 的「每厅取作品 accent 色」同理，还能兼做导航 [S7]。
- **性能是最大风险**：活画框 = 每帧多次渲染到纹理，而 Cartier 这类多世界站的 WPO 最低（7.4）[S33]。建议只让最近的 1–2 幅画框真「活」，远处的降分辨率、降帧或冻结成静帧（推断建议）。
- **舒适度**：Messenger 式的粉彩世界很治愈 [S21]，但第一人称更容易晕。建议默认关闭镜头摇晃、FOV 适中、支持点地面走、尊重 reduced-motion（推断建议，对应验收 A10）。

**C 深潜（第三人称游动 + 鱼群排字）**

- **粒子组字有获奖先例**：Igloo 外链区的粒子会按链接变成不同形状 [S22]，证明「粒子 = 字体 / 图标」在获奖站里看得懂。C 用活的鱼群来排字，辨识度会更高。
- **水下 WebGPU 已不稀奇**：2026-06 论坛上就有 three.js WebGPU + TSL 的水下场景，带体积雾、god rays、焦散、鱼群 [S41]；Unseen Studio 的 The Sea We Breathe 早在 2021 年就以「三段水下旅程」拿过 SOTD [S42]。C 的差异只能来自「玩着找到作品」的交互和生物荧光配色，光有「水下 + 光柱」不够。
- **防迷路**：开放海域比 Messenger 的小星球容易丢方向 [S21]。学 Bruno 的带标签小地图、按区域计数、一键重生 [S13]。C 已规划罗盘 / 小地图，建议再加「上浮回海面」和边界洋流（推断建议）。
- **输入矩阵**：照 Bruno 的做法，为键鼠、触屏、手柄各写一套完整映射 [S13]；触屏优先「点哪游哪」。
- **回退风险最大**：≥2 万 boids、≥100 万海雪都依赖 compute，在 WebGL2 上不能照搬 [S46]，需要单独的低规模实现（例如在顶点着色器里做程序化游动）。A2 要求「WebGL2 下体验仍完整」，只能靠交互撑，不能靠粒子数量撑。

---

## 四、来源（访问日期均为 2026-12-06）

| # | 来源 | 说明 |
| --- | --- | --- |
| S1 | Jesse's Ramen 官网 https://jesse-zhou.com/ | 实测（内置浏览器）+ WebFetch 读取标题与加载文本 |
| S2 | Awwwards · Jesse's Ramen - Portfolio https://www.awwwards.com/sites/jesses-ramen-portfolio | HM 2022-03-22、技术标签、作者简介 |
| S3 | GitHub · enderh3art/Ramen-Shop https://github.com/enderh3art/Ramen-Shop | 1.0k star / 240 fork、目录与脚本 |
| S4 | Medium · Harsh Adwani 教程 https://medium.com/@harshadwani/quickly-create-a-3-d-interactive-responsive-portfolio-website-c1c6ef6c715d | 致谢并复用 Jesse 的模型（检索摘要） |
| S5 | VICE · Two Half Words 报道 https://www.vice.com/en/article/goodbye-album-listening-party-hello-musical-walking-sim | 2021 网页专辑体验、按房间换曲 |
| S6 | Two Half Words 入口页 http://scrnprnt.ca/TwoHalfWords/ | 署名；Unity 推断 |
| S7 | Wikipedia · Kid A Mnesia Exhibition https://en.wikipedia.org/wiki/Kid_A_Mnesia_Exhibition | 平台、环绕声随位置变、色彩辨向 |
| S8 | Hacker News · Ambient Garden https://news.ycombinator.com/item?id=44358148 | 作者 pierrec 回帖与评论（经镜像 hn.svelte.dev 读取） |
| S9 | GitHub · pac-dev/AmbientGarden https://github.com/pac-dev/AmbientGarden | 代码生成音乐、three.js、autopilot |
| S10 | Awwwards · Penderecki's Garden https://www.awwwards.com/sites/pendereckis-garden ；官网 https://pendereckisgarden.pl/en | SOTD 2021-04-29、评分；对比度模式 / 无障碍页 / 跳转链接 |
| S11 | Awwwards · Magical Reflections 获 SOTM 2022-02 https://www.awwwards.com/magical-reflections-by-makemepulse-wins-site-of-the-month-february-2022.html | 梦幻美术馆、动态画质 |
| S12 | Awwwards · aorum https://www.awwwards.com/sites/aorum | HM 2026-06-22 |
| S13 | Bruno Simon 官网 https://bruno-simon.com/ | 实测：进场、HTML 菜单文本（欢迎语、选项、键位、成就、Behind the scene）、小地图 |
| S14 | Awwwards · Bruno's Portfolio Case Study https://www.awwwards.com/brunos-portfolio-case-study.html | Bruno Simon 自述，2026-03-11 |
| S15 | Awwwards · Bruno's Portfolio https://www.awwwards.com/sites/brunos-portfolio | SOTD 2026-01-21、开发分 |
| S16 | GitHub · brunosimon/folio-2025 https://github.com/brunosimon/folio-2025 | MIT、压缩脚本、2.1k star |
| S17 | GeekNews · Bruno Simon 3D 作品集 https://news.hada.io/topic?id=24963 | 2025-12-10 收录与社区评论 |
| S18 | Awwwards · Messenger https://www.awwwards.com/sites/messenger | SOTD 2025-11-10、标签、开发分 |
| S19 | Wikipedia · Messenger (video game) https://en.wikipedia.org/wiki/Messenger_(video_game) | 发布日期、作者、配乐、评测汇总 |
| S20 | 80.lv · Messenger https://80.lv/articles/deliver-mail-on-tiny-colorful-planet-in-this-relaxing-web-game | 2025-09-26 |
| S21 | DEV Community · Messenger https://dev.to/robin-ivi/messenger-a-tiny-planet-big-heart-why-this-browser-game-is-a-hidden-gem-41po | 2025-11-22 |
| S22 | Awwwards · Igloo Inc: Case Study https://www.awwwards.com/igloo-inc-case-study.html | abeto 自述，2024-10-31 |
| S23 | Awwwards · Igloo Inc https://www.awwwards.com/sites/igloo-inc | SOTD 2024-07-23、开发分 |
| S24 | Awwwards 年度奖 2024 · Site of the Year / Developer Site of the Year https://www.awwwards.com/annual-awards-2024/site-of-the-year ；https://www.awwwards.com/annual-awards-2024/developer-site-of-the-year | 检索摘要（直接抓取 404） |
| S25 | Webby Awards 2026 · Igloo Inc https://winners.webbyawards.com/2026/websites-and-mobile-sites/features-design/best-visual-design-aesthetic/361001/igloo-inc | 获奖与提名、团队 |
| S26 | Awwwards · abeto 主页 https://www.awwwards.com/abeto/ | 作品与奖项总数 |
| S27 | Lusion 博客 · Oryzo BTS Part 1 https://blog.lusion.co/oryzo-bts-part-1-7-concept-and-creative-direction | 2026-03-30（正文只读到开头） |
| S28 | Lusion 博客 · Oryzo BTS Part 2 https://blog.lusion.co/oryzo-bts-part-2-7-3d-design-and-motion-graphics | 2026-04-02，管线与泼溅 / 贴图预算 |
| S29 | Lusion 博客 · Oryzo BTS Part 3 https://blog.lusion.co/oryzo-bts-part-3-7-website-ux-ui-and-illustrations | 2026-04-21，UX / UI |
| S30 | Awwwards · Lusion 主页 https://www.awwwards.com/lusion/ | Oryzo SOTM 2026-04、v3 SOTY 2023 |
| S31 | Designrush · Oryzo Website Design https://www.designrush.com/best-designs/websites/oryzo-website-design | 检索摘要 |
| S32 | Awwwards · Watches & Wonders: Immersive Experience for Cartier https://www.awwwards.com/watches-wonders-immersive-experience-for-cartier.html | 2025-10-08 案例 |
| S33 | Awwwards · Cartier Watches & Wonders 2026 https://www.awwwards.com/sites/cartier-watches-wonders-2026 | SOTD 2026-05-25、开发分 |
| S34 | Awwwards · Active Theory V6 https://www.awwwards.com/sites/active-theory-v6 | SOTD 2024-02-06、简介、开发分 |
| S35 | Active Theory 官网 https://activetheory.net/ | 实测（隐藏窗格，部分未走完） |
| S36 | Webby · Crafted with Code: Active Theory https://www.webbyawards.com/crafted-with-code/active-theory | v5、Hydra、WebGL |
| S37 | three.js 论坛 · Mathis Biabiany - New Portfolio https://discourse.threejs.org/t/mathis-biabiany-new-portfolio/93340 | 作者 2026-08-06 自述 |
| S38 | Mathis Biabiany 官网 https://www.mathis-biabiany.fr/ | WebFetch 读取文本与项目链接 |
| S39 | three.js 论坛 · RIRRI'S https://discourse.threejs.org/t/rirris-a-rainy-night-convenience-store-as-a-portfolio/95930 ；站点 https://world.irisli.dev/ | 作者 2026-10-26 自述 |
| S40 | three.js 论坛 · DJDB https://discourse.threejs.org/t/djdb-a-closed-restaurant-in-three-js-a-night-diorama-and-a-sign-you-can-smash-and-rewind/94900 | 作者 2026-10-01 自述 |
| S41 | three.js 论坛 · Deep Abyss — Underwater Experience https://discourse.threejs.org/t/deep-abyss-underwater-experience/92214 | 2026-06-14 |
| S42 | Awwwards · The Sea We Breathe https://www.awwwards.com/sites/the-sea-we-breathe | SOTD 2021-11-15、开发分 |
| S43 | web.dev · WebGPU is now supported in major browsers https://web.dev/blog/webgpu-supported-major-browsers | 2025-11-25 |
| S44 | three.js 手册 · WebGPURenderer https://threejs.org/manual/en/webgpurenderer | 检索摘要（前端渲染页，直接抓取 404） |
| S45 | three.js 论坛 · WebGPURenderer(forceWebGL=true) VS WebGLRenderer https://discourse.threejs.org/t/webgpurenderer-forcewebgl-true-vs-webglrenderer/87805 | donmccurdy 回复，2025-10-29 |
| S46 | three.js 论坛 · TSL and webgl2 vs webgpu https://discourse.threejs.org/t/tsl-and-webgl2-vs-webgpu/87974 | Mugen87 回复，2025-11-07 |
| S47 | Utsubo · 8 Best Three.js Websites of 2026 https://www.utsubo.com/blog/best-threejs-websites-2026 | 二手综述，仅用于发现 Oryzo、Cartier 等 |
