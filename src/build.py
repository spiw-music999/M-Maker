import re,json,base64,glob,os,subprocess
H=os.path.dirname(os.path.abspath(__file__))+'/'
R=lambda p:open(H+p,encoding='utf-8').read()
D=H+'drums/'
wav={os.path.basename(f)[:-4]:base64.b64encode(open(f,'rb').read()).decode() for f in sorted(glob.glob(D+'*.wav'))}
assert len(wav)==11
gno=R('GUIDE_NO').strip(); guide=R('guide.md').replace('/*GNO*/',gno); samples=[json.loads(x) for x in re.findall(r'```json\n(.*?)```',guide,re.S)]
js=lambda o:json.dumps(o,ensure_ascii=False).replace('<','\\u003c')
app=R('app.js')
d="const $=id=>document.getElementById(id);\n"; assert d in app; app=app.replace(d,'')
code='{\n'+R('core.js')+'\n'+d+R('hum.js')+'\n'+app.replace('/*SFJS*/',R('sf.js')).replace('/*RECJS*/',R('rec.js'))
lame=R('lamejs.iife.js'); assert '</script' not in lame and '</script' not in code
libs='<script>/* lamejs (@breezystack/lamejs 1.2.7) LGPL-3.0 */\n'+lame+'\n</script>\n<script>\nconst DRUM_WAV='+js(wav)+';\nconst AI_GUIDE='+js(guide)+';\nconst AI_GUIDE_NO='+js(gno)+';\nconst SAMPLES='+js(samples)+';\n</script>\n<script>\n'+code+'\n</script>'
import gzip
sf=base64.b64encode(open(H+'TimGM6mb.sf2.gz','rb').read()).decode()
h=R('page.html').replace('/*VER*/',R('VERSION').strip()).replace('/*SF*/',sf); assert h.count('/*LIBS*/')==1
open(''+H+'../index.html','w',encoding='utf-8').write(h.replace('/*LIBS*/',libs))
print('ok')
open(H+'../M-Maker_AI用説明書-'+gno+'.md','w',encoding='utf-8').write(guide)
