"""Build a self-contained review copy. No production redemption, networking or API keys."""
from pathlib import Path
import base64, json, re, sys
root=Path(__file__).resolve().parents[1]/'public'
school='--school-sample' in sys.argv[2:]
def embed(name):
    if school and name in ['now.jpg','then.jpg']:
        fn='park.jpg' if name=='now.jpg' else 'school.jpg'
        return base64.b64encode((root.parent/'dev'/'fixtures'/fn).read_bytes()).decode()
    return base64.b64encode((root/name).read_bytes()).decode()
html=(root/'index.html').read_text()
if school:
    html=html.replace('2002.01.01','1997.01.01')
html=html.replace('<link rel="stylesheet" href="studio.css?v=27">','<style>'+(root/'studio.css').read_text()+'</style>')
html=html.replace('<head>',"""<head>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data: blob:; media-src blob:; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'none'; base-uri 'none'; form-action 'none'">""")
for name in ('now.jpg','then.jpg'):
    html=html.replace('src="'+name+'"','src="data:image/jpeg;base64,'+embed(name)+'"')
def script(m):
    name=m[1].split('?',1)[0]
    s=(root/name).read_text()
    if name=='studio.js':
        s=s[:s.index('async function post(')]+"""
const trial='LOCAL2027';
async function post(operation,data) {
 if(operation!=='redeem'||data.code!==trial)throw Error('离线试用请点「填入测试码」。');
 return {ok:true,aiReady:false,usesLeft:1}
}
$('localTest').hidden=false;
$('localTest').onclick=()=>{$('code-input').value=trial;$('code-error').textContent=''};
"""+s[s.index("$('redeem').onsubmit"):]
        s=s[:s.index('const cache=new Map()')]+"""
const localTracks="""+json.dumps({name:embed(name) for name in ('snow16.pcm','snow16.bin')})+""";
async function bytes(key){return Uint8Array.from(atob(localTracks[key]),s=>s.charCodeAt(0)).buffer}
"""+s[s.index('function sound()'):]
    assert '</script' not in s and 'fetch(' not in s
    return '<script>'+s+'</script>'
html=re.sub(r'<script src="([^"]+)"></script>',script,html)
assert '<script src' not in html and 'http://127.0.0.1' not in html
Path(sys.argv[1]).write_text(html)
