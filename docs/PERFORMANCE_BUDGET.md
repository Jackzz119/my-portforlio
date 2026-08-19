# PERFORMANCE BUDGET

| 项 | 预算 |
|----|------|
| 首屏 LCP（文字排版） | 不等待 3D bundle，< 2.5s on 4G |
| JS 初始 bundle（不含 three） | ≤ 250KB gzip |
| three/R3F chunk | 路由级拆分，仅 Home 加载，≤ 600KB gzip |
| 单张项目图 | ≤ 300KB（webp/png 压缩），响应式尺寸 |
| Hero 3D | 桌面 DPR ≤ 2，移动 DPR ≤ 1.5；模块几何 ≤ 5k tris；无 bloom/后处理 |
| 动效 | 60fps 桌面；reduced-motion 全量降级 |
| 图片 | lazy load，`loading="lazy"` + 明确宽高防 CLS |
