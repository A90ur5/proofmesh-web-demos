# ProofMesh 网页样式演示

八种样式的静态演示，不需要构建。入口是 `index.html`，每个子目录是一种样式。

- `shared/data.js`：八种样式共用的示例数据
- `shared/Demo.lean`：演示用证明，可用 `lean Demo.lean` 编译（Lean 4.36.0）
- `tools/subset.py`：按页面实际用到的字生成字体子集，改过文字后要重跑

本地预览：`python3 -m http.server`，再打开 <http://localhost:8000/>。

字体（Noto Sans SC、LXGW WenKai、Smiley Sans、Instrument Sans、Overpass、IBM Plex Sans、JetBrains Mono、JuliaMono、Michroma、Oxanium、Saira、抖音美好体（Douyin Sans））均按 SIL Open Font License 1.1 授权，各 `fonts/` 目录里是子集文件，授权全文见 `licenses/`。

`6-cyberpunk/img` 与 `7-esports/img` 里的场景图是为本演示用 Blender 原创建模渲染的，没有使用任何游戏或厂商的素材。抖音美好体源文件的 GSUB 表有损坏，重跑子集前需先去掉该表（`fonts.json` 中的 `DouyinSans-nogsub.ttf`）。
