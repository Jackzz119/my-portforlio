# R2 · WebGPU 与 three.js 技术调研（沉浸式作品集比稿用）

> 调研日期：2026-12-06（以下结论均为 as of 该日，除非另注）
> 范围：(a) 浏览器支持 (b) three.js r180–r187 WebGPU 成熟度与 WebGL2 降级 (c) WebGPU 独有能力与预算 (d) 生产上线清单
> 标注约定：**未核实** = 没找到一手来源或没打开原文；**估算** = 由规格 / 官方示例默认值推算，未在 GTX 1080 或手机上实测；**源码核对** = 直接读了 three.js r187 tag 的源码
> 来源编号 [S#] 见文末

---

## 结论先行（10 行）

1. **桌面主流已可用**：Chrome / Edge 113+（Windows D3D12、macOS、ChromeOS）、Safari 26+（仅 macOS Tahoe 26 / iOS 26 / iPadOS 26 / visionOS 26）默认开启 WebGPU；Firefox 只在 Windows（141+）和 Apple Silicon Mac（145 / 147+）开启，Linux、Android、Intel Mac 到 Firefox 161（2026-11-24）仍没上稳定版 [S1][S2][S13]。
2. **移动与 Linux 是缺口**：Chrome Android 只对 Android 12+ 的高通 / ARM GPU（121+）和 Android 16+ 的 Imagination GPU（139+）开启，三星 Xclipse 未开；Chrome Linux 只开了 Intel Gen12+（144）和 NVIDIA 535.183+ 且 Wayland（147）；Windows ARM64 仍要 flag [S1][S6][S7][S9]。
3. **访客占比**：按浏览器版本算 88.5%（caniuse，StatCounter 2026-11）；按"真的拿到可用 adapter"算 83.2%（web3dsurvey；Android 72%、Linux 19%）；WebGL2 为 97.3%。规划口径：**约 15–20% 访客走 WebGL2 fallback，约 3% 需要纯 2D** [S2][S3][S4]。
4. **three.js r187（2026-10-30，当前最新正式版）官方仍称 WebGPURenderer 处于 experimental**；r180–r187 几乎每版都有破坏性改动（r181 async 方法弃用、r183 `PostProcessing` 改名 `RenderPipeline`、r187 struct storage 一律按数组访问），锁版本是硬要求 [S15][S16][S17]。
5. **WebGL2 fallback 下 compute 是用 transform feedback 模拟的**（源码核对）：每个线程只能写自己那一格；atomics、indirect、subgroups、storage texture、shared memory 都不可用，`workgroupBarrier()` 会被静默替换成一行注释；r187 官方 243 个 webgpu 示例中 28 个直接拒绝在 WebGL2 上运行 [S19][S20]。
6. **所以"简单粒子"（雨、雪、花瓣：每粒只更新自己）两个后端都能跑**；WebGPU 真正独占的是"要读写邻居 / 散射写"的东西：空间网格 boids、MLS-MPM 流体、GPU 排序、indirect / GPU-driven 渲染、compute 写 3D 纹理、render bundles [S20][S24]。
7. **预算（估算，未实测）**：GTX 1080 上百万级小 sprite 粒子约 3–5 ms/帧可行；O(N²) boids 官方示例是 8,192 只，2 万只要么吃掉 4–8 ms，要么上空间网格（只能 WebGPU）；近年手机按桌面的 1/5–1/10 规划（10–30 万粒子、DPR ≤ 2、半分辨率后处理）[S20][S29][S30]。
8. **已知坑**：WebGPURenderer 在"大量独立 mesh"场景下 CPU 开销约为 WebGLRenderer 的 2 倍（论坛 r183 实测 4,000 个 mesh：9.7 ms 对 4.5 ms）→ 世界要靠 instancing / 合批构建，不能堆独立 mesh；three.js 默认请求 compat adapter，compat 设备 vertex 阶段的 storage buffer 上限默认为 0（推断风险）[S19][S23][S27]。
9. **首屏与编译**：`three/webgpu` 运行时三个模块原始约 3.9 MB、jsDelivr brotli 传输约 566 KB（实测）；必须在开场期间用 `compileAsync` / `compileComputeAsync` 预热 pipeline，否则新材质第一次出现时会卡一下 [S19][S31]。
10. **体验层底线**：AudioContext 必须在点击里创建或 `resume()`；无障碍按 prefers-reduced-motion + WCAG 2.2.2（自动运动超过 5 秒要能暂停）+ 键盘可达 + HTML 2D 列表；SEO 与链接预览只能靠服务端 HTML + OG 标签，canvas 里的内容爬虫看不到 [S32][S34][S35][S36][S37][S38]。

---

## (a) 浏览器支持现状（as of 2026-12-06）

### a.1 逐浏览器 × 平台

| 浏览器 | 平台 | 默认开启版本 | 条件 / 备注 | 来源 |
| --- | --- | --- | --- | --- |
| Chrome / Edge | Windows（x86/x64，D3D12）、macOS、ChromeOS | 113（2023-05） | GTX 1080 走 D3D12，属于这一行 | [S1][S5] |
| Chrome / Edge | Windows ARM64 | **仍需 flag** | `chrome://flags/#enable-unsafe-webgpu`；骁龙 X 笔记本默认拿不到 | [S1] |
| Chrome | Linux | 144（2026-01）起 Intel Gen12+；147（2026-04）起 NVIDIA 驱动 535.183.01+ 且 Wayland | 其他配置（AMD、X11 上的 NVIDIA 等）仍要命令行 flag；caniuse 注："Support on Linux depends on hardware and drivers" | [S1][S7][S9][S2] |
| Chrome | Android | 121（2024-01）起 Android 12+ 且高通 / ARM GPU；139 起 Android 16+ 的 Imagination GPU | 三星 Xclipse（Exynos）wiki 标 TBD；Chrome 146 起支持 **compatibility mode**（跑在 OpenGL ES 3.1 上，需页面 opt-in，three.js r187 会 opt-in，见 b.4） | [S1][S6][S8] |
| Safari | macOS | 26.0（2025-09-15） | **只在 macOS Tahoe 26+ 默认开**；Safari 26 装在 Sequoia / Sonoma 上 `navigator.gpu` 不存在（WebKit bug 299237：WebKit 工程师确认需要 macOS Tahoe / iOS 26 / visionOS 26；2025-10-17 提交修复，讨论方向是在旧系统上把该开关隐藏）。caniuse 因此把桌面 Safari 标 partial | [S11][S12][S2] |
| Safari | iOS / iPadOS / visionOS | 26.0 | caniuse 列 iOS Safari 26.0–27.2 全支持。Safari 27 已于 2026-09 随 iOS/macOS 27 发布（二手来源；WebGPU 增量**未核实**） | [S2][S11] |
| iOS 上的其他浏览器 / 内置浏览器 | iOS | — | iOS 上 Chrome / Edge 也是 WebKit 内核；**WKWebView（微信、LinkedIn 等 App 内浏览器）是否默认开 WebGPU：未核实**（Apple 论坛与 WebKit bug 说法不一致），必须真机测 | — |
| Firefox | Windows | 141（2025-07） | | [S1][S5] |
| Firefox | macOS Apple Silicon | 145 起（仅 macOS 26+）；147 起所有 macOS 版本 | caniuse 注释仍写"仅 macOS 26 Tahoe+"，比 wiki 保守 | [S1][S2] |
| Firefox | macOS Intel | 仅 Nightly | | [S1] |
| Firefox | Linux | 仅 Nightly | Mozilla 原计划 2026 年发布；查 Firefox 159 / 160 / 161 开发者发行说明均无 Linux 启用条目 | [S1][S13] |
| Firefox | Android | 默认关 | Beta / Nightly 可在 about:config 设 `gfx.webgpu.ignore-blocklist` | [S1][S2] |
| Samsung Internet | Android | 24+（caniuse） | 实际能否拿到 adapter 取决于 GPU，Xclipse 机型风险同上；web3dsurvey 该浏览器只有 74.7% | [S2][S4] |
| Opera | 桌面 | 99+ | Chromium 系 | [S2] |

### a.2 真实访客里多少人能用 WebGPU

| 口径 | 数值 | 说明 | 来源 |
| --- | --- | --- | --- |
| caniuse（按浏览器版本份额，StatCounter 2026-11） | 完整 86.74% + 部分 1.72% = **88.46%** | 只看"浏览器版本是否支持"，不管 GPU / 驱动 / blocklist，所以偏乐观。caniuse 原始数据仓库同日为 86.54% + 3.25%，口径更新时间不同，取页面值 | [S2] |
| caniuse WebGL2 | **97.26%** | 用来估"连 WebGL2 都没有"的比例 ≈ 3% | [S3] |
| web3dsurvey（按"真的拿到可用 adapter"） | **83.24%**；ChromeOS 92.8 / macOS 90.4 / iOS 88.7 / Windows 88.2 / **Android 72.0** / **Linux 18.6**；Edge 92.5 / Chrome 84.5 / Safari 83.5 / Samsung 74.7 / **Firefox 61.1** | 页面未写时间窗和样本量（2026-12-06 抓取）；样本来自接入该统计的网站，偏开发者人群 | [S4] |

**推断（给比稿用的口径）**：桌面访客 85–90% 走 WebGPU；手机访客约 70–85%（iPhone 好、Android 差）；整体约 **15–20% 走 WebGL2 fallback、约 3% 需要纯 2D**。作品集的典型访客（招聘方、同行）经常从 App 内置浏览器点开链接，这一块**未核实**，必须真机测。

### a.3 平台层面的坑

- **"浏览器支持"不等于"拿到 adapter"**：`navigator.gpu` 存在但 `requestAdapter()` 返回 null 的情况（blocklist、驱动太旧、远程桌面等）照样存在。three.js 会把这种情况当成"WebGPU 不可用"自动降到 WebGL2（见 b.4）[S19]。
- **GTX 1080 本机**：Windows 11 + Chrome 走 D3D12，属于 113 起就支持的配置。具体 feature（`shader-f16`、`subgroups`、`timestamp-query`）以 `adapter.features` 实测为准（**未核实**）。
- **Compatibility mode（兼容模式）**：Chrome 146 起允许页面用 `featureLevel: "compatibility"` 在 OpenGL ES 3.1 上跑"略受限的 WebGPU 子集"，主要覆盖较老的 Android 设备；Windows D3D11 仍在探索中 [S8][S27]。

---

## (b) three.js r180–r187 的 WebGPU 成熟度

### b.1 版本时间线与要点（GitHub Releases + Migration Guide）[S15][S16]

| 版本 | 发布日期 | 和本项目相关的变化 |
| --- | --- | --- |
| r180 | 2025-09-03 | subgroup 函数节点 + compute reduction 示例；`DepthOfFieldNode` 换新实现、新 API；给一批"WebGL 跑不了"的 compute 示例加上 WebGPU 检测 |
| r181 | 2025-11-19 | **`renderAsync()` / `computeAsync()` 等 async 方法弃用**：先 `await renderer.init()`（或用 `setAnimationLoop` 自动初始化），之后直接用同步的 `render()` / `compute()`；新增 `dispatchWorkgroupsIndirect`；GTAO 只写 r 通道；`PassNode.setResolution()` 改名 `setResolutionScale()`；`KTX2Loader.detectSupportAsync()` 弃用 |
| r182 | 2025-12-10 | 官方加了 WebGPURenderer 与 WebGPU 后处理两篇 manual；`colorBufferType` 改名 `outputBufferType`；修了手机 GPU 上的 compute water |
| r183 | 2026-02-20 | **`PostProcessing` 改名 `RenderPipeline`**（旧名保留为弃用别名，会 warnOnce）；SSR 混合方式改变；`Clock` 弃用改用 `Timer`；StorageTexture 支持 TSL 读写；修了"作为 fallback 时与 WebGLBackend 的兼容性" |
| r184 | 2026-04-16 | FSR 1 上采样移植；compute shader 越界检查；float32 StorageTexture |
| r185 | 2026-07-01 | WebXR 支持 WebGPU；`storageTexture3D`；**新增 ClusteredLighting（Forward+ 分簇光照）、删除 TiledLighting**；SSR 新 API + 时空降噪；删 `AnamorphicNode`；premultiplied alpha 处理改变 |
| r186 | 2026-09-24 | **新增 `compileComputeAsync()`**；允许非 compute 阶段使用 read_write storage 和 atomics（WebGPU 后端）；`DirectRenderPipeline`；GTAO 两个参数作废 |
| r187 | 2026-10-30 | TSL 数学运算隐式类型提升；**struct storage buffer 一律按数组绑定（`storage.element(0).get(...)`）**；自定义光源注册 API 改变；PMREM 改用 cube render target；一次 compute pass 完成完整排序；VXGI 相关更新 |
| r188 | 开发中 | Migration Guide 已有 187→188 条目（环境光开始贡献高光、AO 多次弹射等），说明 0.187.0 是目前最新正式版 |

### b.2 各模块成熟度

- **WebGPURenderer**：官方 manual 原话大意是"渲染器本身仍处于实验状态，但这几年成熟度大幅提高；视应用和场景不同，你可能遇到缺失的功能，或者 WebGLRenderer 反而更快"。`ShaderMaterial`、`RawShaderMaterial`、`onBeforeCompile()` 和 `EffectComposer` 都不支持，必须改写成 node material + TSL [S17]。
- **TSL（three.js 着色语言）**：同一份 JS 写法编译成 WGSL（WebGPU）或 GLSL（WebGL2）。r183 起有正式的 TSL 规范文档（TSL.md）。缺点是 API 仍在频繁改名（r179 `label()`→`setName()`，r181 `PI2`→`TWO_PI`，r185 `directionToColor()`→`packNormalToRGB()` 等）[S16]。
- **Compute**：`instancedArray(count, type)` 底层是 `StorageInstancedBufferAttribute`，`attributeArray()` 底层是 `StorageBufferAttribute`（源码核对）；有 `compute()`、`compileComputeAsync()`、workgroup / subgroup / atomic / barrier 全套节点；r181 起支持 indirect dispatch [S15][S19]。
- **RenderPipeline（原 PostProcessing）**：用 `pass(scene, camera)` 出场景图，再把效果节点组合起来赋给 `renderPipeline.outputNode`；内建 MRT（一次渲染输出多张图，如颜色 + 速度 + 法线），会自动合并能合并的 pass；MRT 附件默认 RGBA16F，官方建议能压就压到 RGBA8 省带宽 [S18]。
- **Display nodes（`three/addons/tsl/display/`，r187 实有文件）**：AfterImage、Anaglyph、BilateralBlur、BleachBypass、**Bloom**、**CRT**、ChromaticAberration、Denoise、**DepthOfField**、DotScreen、**FSR1**、FXAA、Film、**GTAO**、GaussianBlur、**Godrays**、Lensflare、Lut3D、**MotionBlur**、OITPass、Outline、Pixelation、RGBShift、RecurrentDenoise、Retro、SMAA、SSAA、SSAO、**SSGI**、**SSR**、**SSS**（屏幕空间阴影）、Sharpen、Sobel、Stereo、**TAAU**、**TRAA**、TemporalReproject、Transition、radialBlur、lensDirt 等 [S21]。

### b.3 已知限制与坑

1. **多独立 mesh 的 CPU 开销**：论坛 2026-05-29 帖子（r183，Chrome 148，Win11，RTX 4090 笔记本）：4,000 个 mesh / 约 800 万三角形，CPU 渲染 WebGLRenderer 4.5 ms，WebGPURenderer（WebGPU 后端）9.7 ms，`forceWebGL` 10.3 ms；冷启动首帧 32 ms / 167 ms / 344 ms。作者把原因指向 issue #30560（每个物体的 UBO / bind group 管理）。r184–r187 是否已修：**未核实** [S23]。对策：instancing、`BatchedMesh`、render bundles（WebGPU 独有）[S28]。
2. **API 变动频繁**：见 b.1；任何"从网上抄来"的 TSL 代码都要对照 0.187 的 Migration Guide 检查 [S16]。
3. **Compatibility mode 的隐性风险（推断，未实测）**：r187 的 WebGPUBackend 请求 adapter 时固定带 `featureLevel: 'compatibility'`，再把 adapter 支持的 feature 全部请求上（所以桌面 GPU 拿到的仍是完整 core 设备）；但在只支持 compat 的设备上，three.js 会把 MSAA 关掉（`_samples = 0`），而 compat 规范规定 `maxStorageBuffersInVertexStage` 默认是 **0** [S19][S27]。如果在顶点着色器里直接绑定 storage buffer，管线验证会失败，而且这时 init 已经成功，**不会自动降到 WebGL2**。规避：渲染端用 `buffer.toAttribute()` 把粒子位置当实例属性喂给顶点阶段（官方 compute 粒子示例就是这么写的）；启动后检查 `renderer.backend.compatibilityMode`；需要更多时像 birds 示例那样传 `requiredLimits: { maxStorageBuffersInVertexStage: N }` [S20]。
4. **浏览器侧回归**：论坛报告 Firefox 145 上 three.js WebGPU + TSL 报 `this.cNode.getNodeType is not a function`（GitHub #32255）；Mozilla bug 2029256 报告 WebGPU 页面逐渐掉到 5 fps，标为 Firefox 150/151 已修。两条都来自搜索摘要，**未打开原帖核实**。结论：Firefox 要单独回归测。
5. **Firefox 159** 修正了 `GPUDevice.limits` 对 `maxStorageBuffersInVertexStage` 等限制的上报值（之前报的是请求值）——依赖这些值做降级判断时要注意版本差异 [S13]。

### b.4 WebGL2 fallback 下到底会怎样（源码核对，r187）

**触发方式** [S19]：
- `new WebGPURenderer()` 默认用 WebGPUBackend，并挂一个 `getFallback`。`await renderer.init()` 时如果 WebGPU 初始化抛错（`navigator.gpu` 不存在、`requestAdapter()` 返回 null 等），就换成 WebGLBackend 重试，控制台 warn `WebGPU is not available, running under WebGL2 backend.`
- `forceWebGL: true` 直接用 WebGL2（比稿的 `?forceWebGL=1` 就是这个）。
- **WebGL2 也失败时 `init()` 直接 reject，three.js 不会兜底**——应用必须 catch 后切到 2D 列表。

**逐项对照**：

| 能力 | WebGPU 后端 | WebGL2 后端 |
| --- | --- | --- |
| compute 怎么跑 | 原生 compute pass | 把 compute 编成顶点着色器，开 `RASTERIZER_DISCARD`（不画到屏幕），用 `drawArrays(POINTS, count)` 逐个执行，结果靠 **transform feedback**（GPU 把顶点着色器输出直接写回缓冲区的机制）写回；每次 compute 后两块缓冲互换（ping-pong） |
| storage buffer 写 | 任意下标（scatter） | **只能写当前线程对应的那一格**（输出 varying 被捕获） |
| storage buffer 随机读 | 任意 | 要 `.setPBO(true)`：数据被拷进一张 DataTexture 用纹理采样读；compute 阶段只对 `instancedArray` 生效；每次 compute 后多一次缓冲→纹理拷贝（StorageArrayElementNode / WebGLBackend 源码） |
| atomics | 支持 | 不支持（GLSL ES 3.0 没有 SSBO / atomic；Mugen87 原话：indirect 与 atomics "will only work with WebGPU"，无法用 GLSL 模拟）[S24] |
| `workgroupBarrier()` 等 | 支持 | **生成为一行注释，静默失效**（BarrierNode 源码）——依赖同步的算法会算错而不报错 |
| `workgroupArray()`（共享内存） | 支持 | GLSL 构建器里无实现（具体报错形式未实测） |
| subgroups | 视硬件 | 报错 "WebGLBackend does not support subgroup operations" |
| indirect dispatch / draw | 支持 | 不支持：dispatch 退回 `computeNode.count` 并 warnOnce |
| 二维 / 三维 dispatch | 支持 | 只取第一个数并 warnOnce |
| storage texture（compute 写纹理，含 3D） | 支持 | 不支持（官方 `compute_texture*` 示例直接拒绝运行） |
| render bundles | 支持 | 不支持（官方示例写明 "Only supported with WebGPU"） |
| f16、dual-source blending | 视硬件 | 报错不支持 |
| GPU 计时 | `timestamp-query` feature | 依赖 `EXT_disjoint_timer_query_webgl2` |
| 异步编译 | `createRenderPipelineAsync` / `createComputePipelineAsync` | 依赖 `KHR_parallel_shader_compile`；官方 compile 示例在 WebGL 下把网格数降到 64，注释写"编译更慢" |
| reversed depth | 支持 | 依赖 `EXT_clip_control`，没有就退回普通深度 |
| 后处理节点（Bloom / SSR / GTAO / TRAA / DOF / MotionBlur / SSGI…） | 支持 | 官方后处理示例都没有声明"需要 WebGPU"，即设计上能在 WebGL2 后端跑；画质是否一致、慢多少，**未逐个实测** |
| ClusteredLighting | 支持 | 源码有专门的 WebGL 分支（每次 invocation 只处理 1 块），能跑但更慢（推断） |
| CPU 开销 | 多 mesh 时约为 WebGLRenderer 的 2 倍 | `forceWebGL` 同样慢，首帧更慢（见 b.3） |

**官方示例统计（r187，源码核对）**：`examples/files.json` 里 webgpu 分类共 243 个，其中 **28 个**在没有 WebGPU 时直接报错退出：compute_birds、compute_cloth、compute_particles_fluid、compute_reduce、compute_sort_bitonic、compute_texture、compute_texture_3d、compute_texture_pingpong、compute_water、hdr、lightmap_baking、materials、materials_retroreflection、meshlets（含 _ibl / _instanced / _materials / _meshes）、multiple_canvas、particles、skinning_instancing_individual、struct_drawindirect、tsl_interoperability、tsl_vfx_linkedparticles、tsl_wood、volume_fire、vxgi、vxgi_sponza。其中 birds、cloth、water 三个源码里写着 `// TODO: Fix example with WebGL backend`。其余 215 个至少会尝试在 WebGL2 上跑 [S20]。

---

## (c) WebGPU 能做、WebGL2 做不到或做不到这个规模的

### c.1 能力清单（示例名均为 r187 实有文件，在线地址 `https://threejs.org/examples/#<名字>`）

| 能力 | WebGL2 的状况 | 官方示例与默认规模 |
| --- | --- | --- |
| **通用 compute + storage buffer**（大批量逐元素更新） | 能用 FBO ping-pong 或 transform feedback 做，但每元素只能写自己；规模受纹理和 CPU 开销限制 | `webgpu_compute_particles`（代码 200,000，页面文字写 500k，文字已过时）、`webgpu_compute_points`（300,000）、`webgpu_tsl_compute_attractors_particles`（2^18 = 262,144）、`webgpu_compute_particles_snow`（100,000）、`webgpu_compute_particles_rain`（50,000 + 俯视正交相机渲染 1024² 高度图做碰撞 + 每滴涟漪）。**这几个都不在"拒绝 WebGL"名单里**——简单粒子本身不是 WebGPU 独占，差距在规模与开销 |
| **atomics → 散射写 / 网格** | 做不到 | `webgpu_compute_particles_fluid`：MLS-MPM 流体，最多 8,192×16 = 131,072 粒子，用 `atomicAdd` 做粒子→网格，且用 IndirectStorageBuffer |
| **共享内存 + subgroups**（归约、前缀和、排序） | 做不到 | `webgpu_compute_reduce`（262,144 元素，`subgroupAdd`）、`webgpu_compute_sort_bitonic`（16,384）。排序是"透明粒子正确叠加"和"空间哈希找邻居"的基础 |
| **邻居交互（N-body / boids）** | 只能小规模 | `webgpu_compute_birds`：8,192 只，O(N²) 全量遍历（源码是一个跑满全部鸟的 Loop）。对比 WebGL 经典版 `webgl_gpgpu_birds` 1,024 只、`webgl_gpgpu_protoplanet` 4,096 粒子 |
| **indirect draw / GPU-driven 渲染** | 做不到 | `webgpu_struct_drawindirect`（100,000 实例，GPU 用 `atomicStore` 写绘制数量）；`webgpu_meshlets` 系列（meshlet 管线） |
| **compute 写纹理 / 3D 体积** | 做不到 | `webgpu_compute_texture`、`webgpu_compute_texture_3d`、`webgpu_compute_texture_pingpong`；`webgpu_volume_fire`（3D 网格流体火焰：半拉格朗日平流 + 浮力 + Jacobi 投影，compute 用 `textureStore` 写 `Storage3DTexture`，可拖动茶壶扰动） |
| **布料 / 水面高度场** | 能做简化版 | `webgpu_compute_cloth`（30×30 段，弹簧数据在 storage）、`webgpu_compute_water` |
| **大量动态光源（Forward+ 分簇）** | 能做但开销大 | `webgpu_lights_clustered`（最多 30×30 = 900 盏点光）、**`webgpu_lights_clustered_city`（1,024 盏点光 + 512 盏聚光的霓虹大街，`ClusteredLighting(2048)`）**。注：旧的 `webgpu_lights_tiled` / TiledLighting 已在 r185 删除 |
| **全局光照** | 屏幕空间版可做 | `webgpu_vxgi` / `webgpu_vxgi_sponza`（体素锥追踪，需 WebGPU）、`webgpu_postprocessing_ssgi`（屏幕空间）、`webgpu_renderer_pathtracer`（three-gpu-pathtracer） |
| **降低 CPU 提交开销** | 无对应物 | `webgpu_performance_renderbundle`（"Only supported with WebGPU"） |
| **GPU 处理音频** | 无 | `webgpu_compute_audio`（点击后用 compute 处理音频） |

和三个比稿方向直接相关、但**不是 WebGPU 独占**的示例：`webgpu_portal`（透过门看另一个场景 = 每帧多渲一次到纹理）、`webgpu_caustics` / `webgpu_volume_caustics`（焦散）、`webgpu_postprocessing_godrays` / `webgpu_volume_lighting`（光柱 / 体积光）、`webgpu_backdrop_water` / `webgpu_reflection` / `webgpu_water` / `webgpu_ocean`（水与反射）、`webgpu_postprocessing_ssr`、`webgpu_postprocessing_dof`、`webgpu_postprocessing_bloom`、`webgpu_postprocessing_traa`、`webgpu_postprocessing_motion_blur`、`webgpu_upscaling_fsr1` / `webgpu_upscaling_taau`，以及 display 目录里现成的 `CRT.js` [S20][S21]。

### c.2 预算（全部为**估算，未实测**）

依据：GTX 1080 = 2,560 CUDA 核心、8 GB GDDR5X 10 Gbps × 256-bit（约 320 GB/s）[S30]；TU Wien 2023 本科论文用原生 WebGPU 在 **GTX 1060** 上模拟 + 渲染 1,000 万个贴图四边形粒子约 63 fps（GTX 1080 算力约为 1060 的 2 倍）[S29]；官方示例默认规模 [S20]。带宽推算：100 万粒子每帧读写位置 + 速度约 32–64 MB，按 320 GB/s 理论约 0.1–0.2 ms，所以**瓶颈在渲染（顶点数、填充率、overdraw）而不是模拟**。

| 工作负载 | GTX 1080（1440×900，DPR 1，目标 60 fps = 16.7 ms） | 近年旗舰手机（持续负载，按桌面 1/5–1/10） | 备注 |
| --- | --- | --- | --- |
| 简单粒子（积分 + 小 sprite / 点） | 1–3M；compute < 1 ms，渲染 2–6 ms | 10–30 万 | 大 sprite + 透明叠加会被 overdraw 吃掉，粒子尽量小、用加法混合免排序 |
| 雨 / 雪 / 花瓣（带碰撞高度图、涟漪） | 20 万–100 万 | 5–15 万 | 官方 rain 5 万、snow 10 万是保守默认值 |
| Boids，O(N²) 全量遍历 | 约 ≤ 1.6 万；2 万只约 4–8 ms | ≤ 4–8 千 | 2 万只 = 4 亿次两两比较/帧 |
| Boids + 空间网格（atomics / 排序） | 5–20 万 | 1–3 万 | 只能 WebGPU；r187 已有"一次 pass 完整排序" |
| MLS-MPM 流体 | 6–13 万 | 1.6–3.2 万 | 官方上限 131,072 |
| 动态点光 / 聚光（ClusteredLighting） | 1,000–2,000 盏 | 128–256 盏 | 官方 city 示例 1,024 + 512 |
| 后处理 | Bloom + TRAA + DOF 全分辨率可行；SSR / GTAO / SSGI 建议半分辨率 + 时间累积 | Bloom（半分辨率）+ FXAA / TRAA；SSR、GTAO 默认关 | 各节点毫秒数无一手数据，用 `trackTimestamp` 实测 |
| WebGL2 fallback | 上面各项按 1/2–1/4 规划；需要邻居 / 网格的方案改成简化版或关掉 | 同左 | 见 b.4 |

### c.3 对三个比稿方向的含义（给验收 A3 / A8 参考）

- **A 夜班街区**：10 万雨滴是"每滴只更新自己"的模式，直接放大官方 rain 示例即可，WebGL2 fallback 也能跑（降数量）；霓虹街多光源用 ClusteredLighting，官方 city 示例几乎就是这个题材；CRT 屏幕有现成 `CRT.js`；SSR 最重，fallback 和低画质档关掉。
- **B 梦境回廊**：活画框本质是多次 render-to-texture，WebGL2 也能做，成本 ≈ 画框数 × 场景复杂度 → 用低分辨率 RT、只更新视野内 / 最近的 2 幅；10 万花瓣同雨雪模式；体积光用 `webgpu_volume_lighting` / godrays；`webgpu_compute_audio` 可以做"音乐画廊"的彩蛋。B 的"WebGPU 感"主要靠 compute 花瓣，画框本身证明不了 WebGPU。
- **C 深潜**：2 万 boids 用 O(N²) 在 GTX 1080 上大概能过但吃掉 1/4–1/2 帧预算，正经做法是空间网格（只能 WebGPU）；fallback 建议降到 1–2 千只或换 CPU / 简化方案（官方 birds 的 WebGL 路径标着 TODO 未修）；100 万海雪在 GTX 1080 上估约 3–5 ms 可行，手机降到 20 万左右；焦散用 `webgpu_caustics` / `webgpu_volume_caustics`。C 是最能体现 WebGPU 独占能力的一版，也是 fallback 落差最大的一版。

---

## (d) 沉浸式 WebGPU 作品集的生产清单

### d.1 加载与拆包

- [ ] **首屏不等 3D**：HTML / CSS 的海报和文字作为 LCP（最大内容绘制）；3D 层用动态 `import()` 在首屏之后加载。
- [ ] **体积心里有数（2026-12-06 实测）**：three@0.187.0 的 `three.webgpu.js` 1.35 MB + `three.tsl.js` 1.07 MB + `three.core.js` 1.47 MB = 原始约 3.9 MB；jsDelivr brotli 传输约 193 + 162 + 211 ≈ **566 KB** [S31]。
- [ ] **避免瀑布**：`three.webgpu.js` 内部再 import `./three.tsl.js` 和 `./three.core.js`，浏览器解析完第一个文件才发现后两个 → 给三个文件都加 `<link rel="modulepreload">`，并 `preconnect` 到 CDN。
- [ ] **别混用 jsDelivr 自动压缩版**：jsDelivr 现场生成的 `.min.js` 内部仍 import 未压缩的 `./three.core.js`、`./three.tsl.js`（实测），混用会重复下载；零构建原型就用未压缩版，正式站用 Vite 打包压缩。
- [ ] 版本化 CDN 地址返回 `Cache-Control: public, max-age=31536000, immutable`（实测），回访几乎零成本。
- [ ] 资产：KTX2 纹理（r181 起在 `await renderer.init()` 之后用 `KTX2Loader.detectSupport(renderer)`）[S16]；Draco / Meshopt 压缩几何；按区域 / 作品懒加载。
- [ ] 大缓冲：默认 `maxStorageBufferBindingSize` 128 MiB、`maxBufferSize` 256 MiB，超出要显式 `requiredLimits` [S28]。

### d.2 Shader / pipeline 编译卡顿与预热

- [ ] **机制**：three.js 在物体或材质第一次被渲染时同步创建 pipeline，这一帧会卡；`await renderer.compileAsync(scene, camera)` 走 `createRenderPipelineAsync`，`await renderer.compileComputeAsync([...])`（r186 新增）走 `createComputePipelineAsync`，可以提前在后台编好（源码核对）[S19]。官方演示：`webgpu_compile_async`。
- [ ] 把预编译放进开场演出期间做；要动态加进场景的物体，用 `compileAsync(object, camera, scene)` 的第三个参数先编。
- [ ] 画质档位、阴影开关、雾、MRT 配置、透明与否等都会产生新的 shader 变体 → 各档位在加载时预编译，或只在加载时定档。
- [ ] WebGL2 fallback 编译明显更慢（依赖 `KHR_parallel_shader_compile`）→ fallback 档同时减少材质种类。
- [ ] r181 起不要再用 `renderAsync()` / `computeAsync()`；用 `await renderer.init()` 或 `setAnimationLoop()` [S16]。

### d.3 自适应画质与 DPR

- [ ] **测什么**：rAF 帧间隔（CPU + GPU 综合）；`new WebGPURenderer({ trackTimestamp: true })` + `await renderer.resolveTimestampsAsync()`，读 `renderer.info.render.timestamp` 拿 GPU 时间（WebGPU 需 `timestamp-query` feature，WebGL2 需 `EXT_disjoint_timer_query_webgl2`）；`renderer.info.render.drawCalls` 盯 draw call 数 [S19]。
- [ ] **调什么**：`renderer.setPixelRatio(Math.min(devicePixelRatio, 上限))`；`scenePass.setResolutionScale(0.5–0.75)` 再用 `FSR1Node` / `TAAUNode` 上采样（官方 upscaling 示例默认 0.5）[S20]；compute 粒子数分档；重型后处理分档。
- [ ] **怎么调**：降档快、升档慢（滞回），避免在两档之间来回跳；切档只改 uniform / 分辨率 / 实例数，不触发新 shader 变体（否则又会卡，见 d.2）。
- [ ] 多 mesh 场景先合批：instancing、`BatchedMesh`、render bundles（WebGPU 独有）[S23][S28]。

### d.4 移动端发热降频

- [ ] 真机连续跑 5–10 分钟看帧率曲线（降频通常几分钟后才出现）；手机默认用中档、DPR ≤ 1.5–2（经验值）。
- [ ] 作品卡片全屏盖住 3D 时暂停渲染和 compute；`visibilitychange` 隐藏时停 loop。
- [ ] 提供 30 fps 档，帧时间长期超标时自动切过去。
- [ ] Compute Pressure API（`PressureObserver`）：Chrome 125 起可用，Chrome 文档称目前只支持 `cpu` 源（MDN 另列了 `thermals` 源，支持情况因浏览器而异），Safari / Firefox 没有 → 只能当 Chromium 上的附加信号 [S39]。
- [ ] iOS 低电量模式下 rAF 可能被限到 30 fps：**未核实**，真机确认。

### d.5 WebAudio 与自动播放策略

- [ ] 在用户手势前创建的 AudioContext 处于 `suspended`，必须在手势之后调用 `resume()`；在 click 回调里新建则直接是 `running` [S33][S34]。Chrome 文档指出各浏览器对"哪些事件算用户激活"尚不完全一致，建议以 click 为准 [S34]。
- [ ] 默认静音 + 可见的声音开关（比稿 A9 已要求）；只建一个 AudioContext，各区域音乐用 GainNode 交叉淡入淡出。
- [ ] Firefox 有 `media.autoplay.block-webaudio` 偏好（默认 true：页面有过粘性激活才能出声）[S32]；`navigator.getAutoplayPolicy('audiocontext')` 是实验性 API，各浏览器支持情况**未核实**，只能做特性检测 [S32][S40]。
- [ ] iOS 静音键对 Web Audio 的影响：**未核实**，真机确认。

### d.6 无障碍

- [ ] `prefers-reduced-motion: reduce`：用 `matchMedia` 监听，减弱镜头运动、关掉自动漂移和视差、缩短开场。系统开关路径：Windows 11 设置 > 辅助功能 > 视觉效果 > 动画效果；macOS 26 系统设置 > 辅助功能 > 动态效果 > 减弱动态效果；iOS 设置 > 辅助功能 > 动态效果；Android 9+ 设置 > 无障碍 > 移除动画 [S35]。
- [ ] **WCAG 2.2.2 暂停、停止、隐藏（A 级）**：自动开始、持续超过 5 秒、且和其他内容同时呈现的运动内容，必须提供暂停 / 停止 / 隐藏的方法 → 3D 场景要有"暂停动效"开关 [S36]。
- [ ] 键盘：所有 3D 热点在 DOM 里有对应的按钮或链接，可以 Tab 到、有可见焦点框、Esc 关闭卡片并把焦点还回去（WCAG 2.1.1 键盘，A 级；2.3.3 交互触发动画可关闭，AAA 级——编号与级别凭既有知识，**本次未打开原文核对**）。
- [ ] canvas 加文字替代（如 `role="img"` + `aria-label`），并在 reduced-motion 下停掉持续动画（Chrome 大场景渲染指南的建议）[S28]。
- [ ] "跳到作品列表（2D）"入口是真 HTML，不依赖 WebGL / WebGPU。
- [ ] 第一人称漫游（B 方向）的晕动控制：限制加速度和视角转速、不加镜头晃动——经验做法，无一手来源。

### d.7 SEO 与链接预览

- [ ] 正文内容（姓名、角色、6 个作品的标题和简介）写在服务端或预渲染的 HTML 里：Google 会渲染 JS，但官方仍推荐 SSR / 预渲染，理由是"不是所有爬虫都能运行 JavaScript"；canvas 里画的字对爬虫不存在 [S37]。
- [ ] 每个作品一个真实 URL（History API，不用 `#/` 路由），用 `<a href>` 链接，Google 只认带 href 的 `<a>`；每页唯一的 title 和 meta description [S37]。
- [ ] Open Graph 四个必填：`og:title`、`og:type`、`og:image`、`og:url`；再补 `og:image:width` / `height` / `alt` [S38]。预览图用静态海报（1200×630 是常用尺寸，各平台规格**未逐一核实**）。
- [ ] 聊天软件 / 社交平台的预览抓取器一般只读静态 HTML 的 head、不执行 JS（业内惯例，**未逐平台核实**）→ OG 标签必须在服务端 HTML 里，不能靠 JS 注入。
- [ ] 现网站已做 metadata / OG / JSON-LD / robots（`ai/TODO.md` M2 已勾）；沉浸版要保住这些，不能因为改成单 canvas 页而丢掉。

### d.8 后端探测与降级流程（建议骨架）

```js
const renderer = new THREE.WebGPURenderer({ antialias: true, forceWebGL, trackTimestamp: debug });
try {
  await renderer.init();                       // WebGPU 失败会自动换 WebGL2；两者都失败才 reject
} catch (e) {
  show2DList();                                // three.js 不会兜底，2D 列表必须自己给
  return;
}
const backend = renderer.backend.isWebGPUBackend ? 'webgpu' : 'webgl2';
const compat  = renderer.backend.compatibilityMode === true;   // WebGPU 兼容模式设备：MSAA 已被关、vertex 阶段 storage 可能为 0
const tier    = backend === 'webgl2' ? 'low' : compat ? 'mid' : pickTierByProbe();
await renderer.compileAsync(scene, camera);    // 开场期间预热
await renderer.compileComputeAsync(computeNodes);
renderer.onDeviceLost = (info) => show2DList(); // GPU 设备丢失（驱动重置等）时的退路
```

---

## 来源

（访问日期均为 2026-12-06；"源码核对"指直接读取 `mrdoob/three.js` 的 `r187` tag；编号跳过 S10、S14）

- [S1] gpuweb Implementation Status wiki（最后编辑 2026-10-02）— https://github.com/gpuweb/gpuweb/wiki/Implementation-Status
- [S2] caniuse WebGPU（StatCounter 2026-11）— https://caniuse.com/webgpu ；原始数据 https://github.com/Fyrd/caniuse/blob/main/features-json/webgpu.json
- [S3] caniuse WebGL 2.0 — https://caniuse.com/webgl2
- [S4] Web3D Survey · WebGPU — https://web3dsurvey.com/webgpu
- [S5] web.dev, "WebGPU is now supported in major browsers"（2025-11-25）— https://web.dev/blog/webgpu-supported-major-browsers
- [S6] Chrome, What's New in WebGPU (Chrome 121) — https://developer.chrome.com/blog/new-in-webgpu-121
- [S7] Chrome, What's New in WebGPU (Chrome 144)（2026-01-07）— https://developer.chrome.com/blog/new-in-webgpu-144
- [S8] Chrome, What's New in WebGPU (Chrome 146)（2026-02-25）— https://developer.chrome.com/blog/new-in-webgpu-146
- [S9] Chrome, What's New in WebGPU (Chrome 147–148)（2026-04-22）— https://developer.chrome.com/blog/new-in-webgpu-147-148 ；索引 https://developer.chrome.com/docs/web-platform/webgpu/news
- [S11] WebKit, "WebKit Features in Safari 26.0"（2025-09-15）— https://webkit.org/blog/17333/webkit-features-in-safari-26-0/
- [S12] WebKit Bugzilla 299237（Safari 26 在 macOS 15 上 navigator.gpu 不存在）— https://bugs.webkit.org/show_bug.cgi?id=299237
- [S13] MDN Firefox 开发者发行说明 158（2026-10-13）/ 159（2026-10-27）/ 160（2026-11-10）/ 161（2026-11-24）— https://developer.mozilla.org/en-US/docs/Mozilla/Firefox/Releases/161 （其余把末尾数字换掉）
- [S15] three.js GitHub Releases r180–r187 — https://github.com/mrdoob/three.js/releases
- [S16] three.js Migration Guide — https://github.com/mrdoob/three.js/wiki/Migration-Guide
- [S17] three.js manual: WebGPURenderer — https://threejs.org/manual/#en/webgpurenderer （源文件 `manual/pages/webgpurenderer.html` @r187）
- [S18] three.js manual: Post-Processing with WebGPURenderer — https://threejs.org/manual/#en/webgpu-postprocessing
- [S19] three.js r187 源码：`src/renderers/webgpu/WebGPURenderer.js`、`src/renderers/common/Renderer.js`、`src/renderers/webgpu/WebGPUBackend.js`、`src/renderers/webgpu/utils/WebGPUPipelineUtils.js`、`src/renderers/webgl-fallback/WebGLBackend.js`、`src/renderers/webgl-fallback/nodes/GLSLNodeBuilder.js`、`src/nodes/accessors/StorageBufferNode.js`、`src/nodes/utils/StorageArrayElementNode.js`、`src/nodes/gpgpu/BarrierNode.js`、`src/nodes/accessors/Arrays.js` — https://github.com/mrdoob/three.js/tree/r187/src
- [S20] three.js r187 示例：`examples/files.json` 与各 `examples/webgpu_*.html` 源码 — https://github.com/mrdoob/three.js/tree/r187/examples ；在线 https://threejs.org/examples/
- [S21] three.js r187 `examples/jsm/tsl/display/` 目录 — https://github.com/mrdoob/three.js/tree/r187/examples/jsm/tsl/display
- [S22] three.js r187 `examples/jsm/tsl/lighting/ClusteredLightsNode.js` — https://github.com/mrdoob/three.js/blob/r187/examples/jsm/tsl/lighting/ClusteredLightsNode.js
- [S23] three.js 论坛，"WebGPURenderer ~2× slower CPU and ~5–10× slower first frame than WebGLRenderer on many-mesh scenes (r183)"（2026-05-29）— https://discourse.threejs.org/t/webgpurenderer-2x-slower-cpu-and-5-10x-slower-first-frame-than-webglrenderer-on-many-mesh-scenes-r183-same-on-both-backends/91904
- [S24] three.js 论坛，"TSL and webgl2 vs webgpu"（Mugen87 回复，2025-11-07）— https://discourse.threejs.org/t/tsl-and-webgl2-vs-webgpu/87974
- [S25] three.js 论坛，"New Firefox version 145 broken Three.js WebGPU and TSL"（仅搜索摘要，未打开）— https://discourse.threejs.org/t/new-firefox-version-145-broken-three-js-webgpu-and-tsl/88092
- [S26] Mozilla Bugzilla 2029256（仅搜索摘要，未打开）— https://bugzilla.mozilla.org/show_bug.cgi?id=2029256
- [S27] gpuweb 提案：WebGPU Compatibility Mode — https://github.com/gpuweb/gpuweb/blob/main/proposals/compatibility-mode.md
- [S28] Chrome, Large scene rendering 指南 — https://developer.chrome.com/docs/modern-web-guidance/guides/performance/large-scene-rendering
- [S29] Benedikt Peter, "Particle System in WebGPU"，TU Wien 本科论文（2023-02）— https://www.cg.tuwien.ac.at/research/publications/2023/PETER-2023-PSW/
- [S30] NVIDIA, GeForce GTX 1080 deep dive — https://www.nvidia.com/en-us/geforce/news/geforce-gtx-1080-gaming-perfected/ （320 GB/s 由 10 Gbps × 256-bit 推得）
- [S31] jsDelivr three@0.187.0（文件体积 API + curl 实测传输大小与缓存头）— https://data.jsdelivr.com/v1/packages/npm/three@0.187.0 ；https://cdn.jsdelivr.net/npm/three@0.187.0/build/
- [S32] MDN, Autoplay guide for media and Web Audio APIs — https://developer.mozilla.org/en-US/docs/Web/Media/Guides/Autoplay
- [S33] MDN, Web Audio API best practices — https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API/Best_practices
- [S34] Chrome, Autoplay policy in Chrome — https://developer.chrome.com/blog/autoplay
- [S35] MDN, prefers-reduced-motion — https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion
- [S36] W3C, Understanding SC 2.2.2 Pause, Stop, Hide (WCAG 2.2) — https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide.html
- [S37] Google Search Central, JavaScript SEO basics — https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics
- [S38] The Open Graph protocol — https://ogp.me/
- [S39] MDN, Compute Pressure API — https://developer.mozilla.org/en-US/docs/Web/API/Compute_Pressure_API ；Chrome 文档 https://developer.chrome.com/docs/web-platform/compute-pressure
- [S40] MDN, Navigator.getAutoplayPolicy() — https://developer.mozilla.org/en-US/docs/Web/API/Navigator/getAutoplayPolicy
