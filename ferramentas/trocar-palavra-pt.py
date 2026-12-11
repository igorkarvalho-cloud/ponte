# Troca uma palavra brasileira (feijoada, açaí, saudade, São Paulo) dentro de um áudio em inglês
# pela pronúncia em português (XTTS v2, licença só NÃO comercial), escolhendo o ponto de corte
# que o Whisper entende como a frase certa. Usado uma vez em 10/12/2026; fica como referência.
import json,re,numpy as np,soundfile as sf,librosa,unicodedata,itertools
from faster_whisper import WhisperModel
m=WhisperModel('small',device='cpu',compute_type='int8')
SR=24000; info=json.load(open('info.json'))
n=lambda s:re.sub(r"[^a-z0-9']",'',unicodedata.normalize('NFD',s.lower()).encode('ascii','ignore').decode())
def rms(x): return float(np.sqrt(np.mean(x**2))+1e-9)
def vales(y,a,b):
  w=int(.01*SR); a=max(0,int(a*SR)); b=min(len(y),int(b*SR)); pts=[]
  e=[(rms(y[i:i+w]),i+w//2) for i in range(a,max(a+1,b-w),w//2)]
  for k in range(1,len(e)-1):
    if e[k][0]<=e[k-1][0] and e[k][0]<=e[k+1][0]: pts.append(e[k])
  pts.sort(); return [p[1]/SR for p in pts[:4]] or [(a+b)/2/SR]
def lcs(a,b):
  L=[[0]*(len(b)+1) for _ in range(len(a)+1)]
  for i in range(len(a)-1,-1,-1):
    for j in range(len(b)-1,-1,-1): L[i][j]=L[i+1][j+1]+1 if a[i]==b[j] else max(L[i+1][j],L[i][j+1])
  return L[0][0]
NUM={'10':'ten'}
for k,x in enumerate(info):
  y,_=sf.read(f'{k}.wav',dtype='float32'); pal=x['pal']; ws=x['ws']
  ing=[n(t) for t in x['k'].replace(pal,' ').replace(pal.lower(),' ').split() if n(t)]
  run=[]
  for i,(w,s,e) in enumerate(ws):
    if n(w) and n(w) not in ing: run.append(i)
    elif run: break
  i0,i1=run[0],run[-1]
  S=[0.0] if i0==0 else vales(y,ws[i0-1][2]-.06,ws[i0][1]+.08)
  E=[len(y)/SR] if i1==len(ws)-1 else vales(y,ws[i1][2]-.08,ws[i1+1][1]+(.22 if k==1 else .08))
  pw0,_=sf.read(f'w-{pal}.wav',dtype='float32')
  esperado=[n(t) for t in x['k'].split() if n(t)]
  palt=[n(t) for t in pal.split()]
  melhor=None
  for s,e in itertools.product(S,E):
    if e-s<.15: continue
    ini,fim=int(s*SR),int(e*SR); tr=y[ini:fim]; voz=tr[np.abs(tr)>0.01]
    pw=pw0*(rms(voz)/rms(pw0[np.abs(pw0)>0.01])) if len(voz) else pw0
    f=int(.012*SR); r=np.linspace(0,1,f,dtype=np.float32); esq=y[:ini].copy(); dr=y[fim:].copy()
    if len(esq)>f: esq[-f:]*=r[::-1]
    if len(dr)>f: dr[:f]*=r
    g=np.zeros(int(.04*SR),np.float32)
    z=np.concatenate([esq,g if len(esq) else g[:0],pw,g if len(dr) else g[:0],dr])
    o=' '.join(t.text for t in m.transcribe(librosa.resample(z,orig_sr=SR,target_sr=16000),language='en',beam_size=1)[0])
    ouv=[NUM.get(n(t),n(t)) for t in o.split() if n(t)]
    ing_ouv=[t for t in ouv]; ing_esp=[t for t in esperado if t not in palt]
    # quantas palavras em inglês batem, menos palavras sobrando (pedaço da pronúncia antiga)
    sc=lcs(ing_esp,ing_ouv)*2 - max(0,len(ouv)-len(esperado))*3 - (len(ing_esp)-lcs(ing_esp,ing_ouv))*3
    if melhor is None or sc>melhor[0]: melhor=(sc,z,o,s,e)
  sc,z,o,s,e=melhor; sf.write(f'novo-{k}.wav',z,SR)
  print(x['k'],'|',o.strip(),'| corte',round(s,2),round(e,2),'score',sc,flush=True)
