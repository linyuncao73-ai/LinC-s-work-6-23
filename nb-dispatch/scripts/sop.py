"""把一份 SOP 的 PDF 放上网站的「书签和链接」。

SOP 写在 Claude 文档里，员工没有账号打不开，所以导成 PDF 放在 public/sop/。改了文档就重新导出、再跑一遍，同名的直接换掉：

    pip install pymupdf
    python3 scripts/sop.py nb --zh 中文.pdf --en English.pdf   # 现在这一份还要加 --hide，见 README
    python3 scripts/sop.py 新的英文短名 --zh 中文.pdf --title-zh "标题" --title-en "Title"   # 以后别的 SOP

网站和仓库都是公开的：电话、邮箱、标题下面的作者全名会从 PDF 里真的删掉（不是盖住），
删不干净就不写文件。别的同事的名字脚本认不出来，用 --hide '名字=缩写' 换掉。
"""
import argparse, datetime, json, pathlib, re
from zoneinfo import ZoneInfo
import pymupdf

ROOT = pathlib.Path(__file__).resolve().parent.parent
LIST, OUT = ROOT / 'src/data/sop.json', ROOT / 'public/sop'
PRIVATE = re.compile(r'\+?1?[-. (]*\d{3}[-. )]+\d{3}[-. ]\d{4}|[\w.+-]+@[\w-]+\.[\w.]+')
BYLINE = re.compile(r'(?:\d{4}年\d+月\d+日|[A-Z][a-z]+ \d{1,2}, \d{4}) · (\S[^\n]*)')


def clean(src: str, lang: str, hide: dict[str, str]) -> tuple[bytes, int]:
    doc = pymupdf.open(src)
    names = [m.group(1).strip() for m in BYLINE.finditer(doc[0].get_text())]
    font = pymupdf.Font('cjk')  # 会跟着 PDF 走，员工电脑上没有中文字体也看得见
    for i, page in enumerate(doc):
        swaps = []
        for hit in {m.group(0).strip(' (') for m in PRIVATE.finditer(page.get_text())}:
            swaps += [(r, '（号码问同事）' if lang == 'zh' else '(ask the team)') for r in page.search_for(hit)]
        for name, say in hide.items():
            swaps += [(r, say) for r in page.search_for(name)]
        for name in names if i == 0 else []:
            swaps += [(r, 'Lin') for r in page.search_for(name)[:1]]
        for r, _ in swaps:
            page.add_redact_annot(r, fill=False)
        page.apply_redactions(images=pymupdf.PDF_REDACT_IMAGE_NONE, graphics=pymupdf.PDF_REDACT_LINE_ART_NONE)
        for r, say in swaps:
            w = pymupdf.TextWriter(page.rect); size = min(r.height * 0.75, r.width / font.text_length(say, 1)); w.append((r.x0, r.y1 - r.height * 0.24), say, font=font, fontsize=size); w.write_text(page)
    doc.subset_fonts()
    doc.set_metadata({'title': '', 'author': ''}); doc.del_xml_metadata()
    data = doc.tobytes(garbage=4, deflate=True)
    left = '\n'.join(p.get_text() for p in pymupdf.open(stream=data))
    bad = [m.group(0) for m in PRIVATE.finditer(left)] + [n for n in [*names, *hide] if n in left]
    if bad:
        raise SystemExit(f'{src} 里还有 {len(bad)} 处电话、邮箱或人名没删掉，没有放上去')
    return data, len(doc)


def main():
    p = argparse.ArgumentParser()
    p.add_argument('id'); p.add_argument('--zh'); p.add_argument('--en'); p.add_argument('--title-zh'); p.add_argument('--title-en')
    p.add_argument('--hide', action='append', default=[], metavar='名字=换成什么', help='别的同事的名字，可以写几次')
    a = p.parse_args()
    if not re.fullmatch(r'[a-z0-9-]+', a.id) or not (a.zh or a.en):
        p.error('短名只用小写英文、数字和横线，至少给一份 PDF')
    rows = json.loads(LIST.read_text('utf8')) if LIST.exists() else []
    row = next((r for r in rows if r['id'] == a.id), None)
    if row is None:
        if not (a.title_zh and a.title_en):
            p.error('新的 SOP 要写 --title-zh 和 --title-en')
        row = {'id': a.id, 'files': {}}; rows.append(row)
    row.update({k: v for k, v in (('zh', a.title_zh), ('en', a.title_en)) if v})
    done = {lang: clean(src, lang, dict(h.split('=', 1) for h in a.hide)) for lang, src in (('zh', a.zh), ('en', a.en)) if src}
    OUT.mkdir(parents=True, exist_ok=True)
    for lang, (data, pages) in done.items():
        (OUT / f'{a.id}-{lang}.pdf').write_bytes(data); row['files'][lang] = pages
        print(f'public/sop/{a.id}-{lang}.pdf  {pages} 页  {len(data) // 1024} KB')
    row['date'] = datetime.datetime.now(ZoneInfo('America/Toronto')).date().isoformat()
    LIST.write_text(json.dumps(rows, ensure_ascii=False, indent=2) + '\n', 'utf8')


if __name__ == '__main__':
    main()
