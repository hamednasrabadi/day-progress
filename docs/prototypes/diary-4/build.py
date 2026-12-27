"""One file that opens anywhere: python build.py out.html"""
import base64, json, os, sys
H = os.path.dirname(os.path.abspath(__file__)); rd = lambda p: open(f'{H}/{p}', encoding='utf-8').read()
def uri(p, mime): return f"data:{mime};base64,{base64.b64encode(open(f'{H}/{p}', 'rb').read()).decode()}"
css = ''.join(f"@font-face{{font-family:Dawn;font-weight:{w};src:url({uri(f'fonts/dawn-{w}.woff2', 'font/woff2')})}}" for w in (300, 400, 500, 600, 700, 800)) + rd('src/p.css')
icons = json.loads(rd('src/icons.json'))
icons['refresh-cw'] = '<path d="M23 4v6h-6"/><path d="M1 20v-6h6"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>'
icons['rotate-ccw'] = '<polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/>'
icons['lock'] = '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>'
icons['grid'] = '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/>'
icons['maximize-2'] = '<polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/>'
icons['share'] = '<path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><path d="M16 6l-4-4-4 4M12 2v13"/>'
icons['bell'] = '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>'
js = ('window.LABBUILD=true;' if 'lab' in sys.argv[2:] else '') + f"const IC={json.dumps(icons)};" + rd('src/p.js')
js = js.replace('</script', '<\\/script')
html = f"""<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>روزنوشت، دور چهارم</title><style>{css}</style></head>
<body><nav id="sw"></nav><div id="stage"><div id="protoBox"></div><div id="phone"></div></div><script>{js}</script></body></html>"""
open(sys.argv[1], 'w', encoding='utf-8').write(html); print(sys.argv[1], len(html) // 1024, 'KB')
