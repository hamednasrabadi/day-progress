"""Puts src/, fonts/ and media/ into one HTML file that opens anywhere: python build.py <out.html>"""
import base64, json, os, sys
H = os.path.dirname(os.path.abspath(__file__)); rd = lambda p: open(f'{H}/{p}', encoding='utf-8').read()
def uri(p, mime): return f"data:{mime};base64,{base64.b64encode(open(f'{H}/{p}', 'rb').read()).decode()}"
css = f"@font-face{{font-family:Naskh;font-weight:400 700;src:url({uri('fonts/naskh.woff2', 'font/woff2')})}}"
css += ''.join(f"@font-face{{font-family:Dawn;font-weight:{w};src:url({uri(f'fonts/dawn-{w}.woff2', 'font/woff2')})}}" for w in (300, 400, 500, 600, 700, 800))
css += ''.join(rd(f'src/{n}.css') for n in ('base', 'a', 'b', 'c')).replace('url(DYE)', 'var(--dyeimg)')
css += f":root{{--dyeimg:url({uri('media/dye.webp', 'image/webp')});--band:url({uri('media/band.webp', 'image/webp')})}}"
icons = json.loads(rd('../diary/src/icons.json'))
icons['refresh-cw'] = '<path d="M23 4v6h-6"/><path d="M1 20v-6h6"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>'
icons['calendar'] = '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>'
img = {k: uri(f'media/{k}.jpg', 'image/jpeg') for k in ('rain', 'tea', 'cake')}
js = f"const IMG={json.dumps(img)},IC={json.dumps(icons)};" + ''.join(rd(f'src/{n}.js') for n in ('base', 'a', 'b', 'c', 'boot'))
js = js.replace('</script', '<\\/script')
html = f"""<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>روزنوشت، دور دوم</title><style>{css}</style></head>
<body><nav id="sw"></nav><div id="stage"><div id="phone"></div></div><script>{js}</script></body></html>"""
open(sys.argv[1], 'w', encoding='utf-8').write(html); print(sys.argv[1], len(html) // 1024, 'KB')
