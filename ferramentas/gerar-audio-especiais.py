# Gera as gravações que faltam das frases especiais (e missões) com voz neural Kokoro.
import json, sys, subprocess, numpy as np
from kokoro_onnx import Kokoro
lang = sys.argv[1]
VOZ = {'en': ('af_heart', 'en-us'), 'pt': ('pm_alex', 'pt-br')}[lang]
R = '/home/claude/ponte-repo/'
d = json.load(open(R + 'conteudo/pessoal.json'))
ip = R + f'audio/indice-{lang}.json'; indice = json.load(open(ip)); fr = indice['frases']
lim = lambda s: ' '.join(p.strip() for p in s.split('|') if p.strip())
textos = []
for f in d['frasesEspeciais'] + d['missoes']:
    for t in [lim(f[lang])] + ([p.strip() for p in f[lang].split('|') if p.strip()] if '|' in f[lang] else []):
        if t not in fr and t not in textos: textos.append(t)
k = Kokoro('/tmp/tts/kokoro-v1.0.int8.onnx', '/tmp/tts/voices-v1.0.bin')
SR = 24000; pausa = np.zeros(int(0.35 * SR), np.float32)
partes = [np.zeros(int(0.3 * SR), np.float32)]; pos = 0.3
for i, t in enumerate(textos):
    a, sr = k.create(t.replace('…', '...'), voice=VOZ[0], speed=1.0, lang=VOZ[1])
    a = a.astype(np.float32)
    # corta silêncio das pontas
    nz = np.where(np.abs(a) > 0.01)[0]
    if len(nz): a = a[max(0, nz[0] - int(.03 * SR)): nz[-1] + int(.06 * SR)]
    fr[t] = ['especiais', round(pos, 3), round(pos + len(a) / SR, 3)]
    partes += [a, pausa]; pos += len(a) / SR + len(pausa) / SR
    print(i + 1, len(textos), t, flush=True)
x = np.concatenate(partes); x = x / max(1e-6, np.abs(x).max()) * 0.89
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-ar', '22050', '-b:a', '48k',
                R + f'audio/{lang}/especiais.mp3'], input=x.astype(np.float32).tobytes(), check=True)
json.dump(indice, open(ip, 'w'), ensure_ascii=False, separators=(',', ':'))
print('ok', lang, round(pos, 1), 's')
