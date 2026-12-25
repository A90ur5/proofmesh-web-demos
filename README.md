# ProofMesh 网页样式演示

七种样式的静态演示，不需要构建。入口是 `index.html`，每个子目录是一种样式。

- `shared/data.js`：七种样式共用的示例数据
- `shared/Demo.lean`：演示用证明，可用 `lean Demo.lean` 编译（Lean 4.36.0）
- `tools/subset.py`：按页面实际用到的字生成字体子集，改过文字后要重跑

本地预览：`python3 -m http.server`，再打开 <http://localhost:8000/>。

字体（Noto Sans SC、LXGW WenKai、Smiley Sans、Instrument Sans、Overpass、IBM Plex Sans、JetBrains Mono、JuliaMono、WDXL Lubrifont、ZCOOL QingKe HuangYou、Chakra Petch、Big Shoulders）均按 SIL Open Font License 1.1 授权，各 `fonts/` 目录里是子集文件，授权全文见 `licenses/`。
