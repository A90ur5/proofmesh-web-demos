# /// script
# dependencies = ["fonttools", "brotli"]
# ///
"""用法: uv run tools/subset.py <字体源目录> <demo 目录>...
读取 demo/fonts.json：{"输出名.woff2": "源文件.ttf"}，按 demo 与 shared/ 实际用到的字符生成 woff2 子集。"""
import json, sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
from fontTools import subset

BASE = Path(__file__).resolve().parent.parent

def chars(demo):
    files = [p for p in demo.iterdir() if p.suffix in {'.html', '.css', '.js'}] + [BASE / 'shared/data.js']
    text = ''.join(p.read_text('utf-8') for p in files)
    return ''.join(sorted(set(text) | {chr(c) for c in range(0x20, 0x7F)} | set('，。、；：？！（）「」“”…—–·×−')))

def build(job):
    src, out, text = job
    opts = subset.Options(flavor='woff2', layout_features=['*'], drop_tables=['DSIG'], notdef_outline=True)
    font = subset.load_font(src, opts)
    cmap = font.getBestCmap()
    s = subset.Subsetter(opts); s.populate(text=text); s.subset(font)
    out.parent.mkdir(exist_ok=True); subset.save_font(font, str(out), opts)
    missing = ''.join(c for c in text if ord(c) > 0x7F and ord(c) not in cmap)
    return f'{out.relative_to(BASE)} {out.stat().st_size // 1024} KB; 源字体缺字: {missing[:60] or "无"}'

if __name__ == '__main__':
    src_dir = Path(sys.argv[1]); jobs = []
    for d in sys.argv[2:]:
        demo = Path(d).resolve(); text = chars(demo)
        for out, src in json.loads((demo / 'fonts.json').read_text()).items():
            jobs.append((str(src_dir / src), demo / 'fonts' / out, text))
    with ProcessPoolExecutor(max_workers=2) as ex:
        for line in ex.map(build, jobs): print(line)
