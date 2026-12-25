"""Puts src/, fonts/ and media/ into one HTML file that opens anywhere: python build.py <out.html>"""
import base64, json, os, sys
H = os.path.dirname(os.path.abspath(__file__)); rd = lambda p: open(f'{H}/{p}', encoding='utf-8').read()
def uri(p, mime): return f"data:{mime};base64,{base64.b64encode(open(f'{H}/{p}', 'rb').read()).decode()}"
FONTS = [('Dawn', 400, 'dawn-400'), ('Dawn', 500, 'dawn-500'), ('Dawn', 700, 'dawn-700'), ('Dawn', 900, 'dawn-900'), ('Markazi', '400 700', 'markazi'), ('Amiri', 400, 'amiri-400'), ('Nastaliq', '400 700', 'nastaliq')]
css = ''.join(f"@font-face{{font-family:{f};font-weight:{w};src:url({uri(f'fonts/{n}.woff2', 'font/woff2')})}}" for f, w, n in FONTS)
css += ''.join(rd(f'src/{n}.css') for n in ('base', 'a', 'b', 'c', 'd')).replace('GRAIN', uri('media/grain.png', 'image/png'))
img = {k: uri(f'media/{k}.jpg', 'image/jpeg') for k in ('rain', 'tea', 'cake', 'ridge', 'books', 'clip', 'now', 'now-dark')}
js = rd('src/main.js') + f"const IMG={json.dumps(img)};const IC={rd('src/icons.json')};" + rd('src/stickers.js') + ''.join(rd(f'src/{n}.js') for n in ('base', 'a', 'b', 'c', 'd', 'boot'))
js = js.replace("</script", "<\\/script")
html = f"""<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>روزنوشت، چهار مسیر</title><style>{css}</style></head>
<body><nav id="sw"><button data-p="now">الان</button><i id="sp"></i><button id="dk" aria-label="تیره یا روشن"></button></nav><div id="stage"><div id="phone"></div></div><script>{js}</script></body></html>"""
open(sys.argv[1], 'w', encoding='utf-8').write(html); print(sys.argv[1], len(html) // 1024, 'KB')
