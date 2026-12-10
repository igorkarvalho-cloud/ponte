# Gera áudios com XTTS v2 (licença só NÃO comercial), conferindo cada frase com Whisper.
# Retomável: cada frase pronta vira um .wav em CLIPS/<idioma>/; rodar de novo continua de onde parou.
#   gerar: python3 gerar-audio-xtts.py gerar <pt|en> <ref.wav> <segundos> <arquivo-com-textos.json>
#   montar: python3 gerar-audio-xtts.py montar <pt|en> <pacote-novo> <arquivo-com-textos.json>
# O ponto final não é enviado à voz (o XTTS lê "ponto"). Aceita a tentativa que o Whisper transcreve
# sem palavra a mais/faltando e com velocidade de fala normal.
import hashlib, json, os, re, subprocess, sys, time, unicodedata
import numpy as np, librosa, soundfile as sf

R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))) + '/'
CLIPS = '/home/claude/clips/'
SR = 24000
modo, lang = sys.argv[1], sys.argv[2]
nome = lambda t: hashlib.md5(t.encode()).hexdigest()[:16]
os.makedirs(CLIPS + lang, exist_ok=True)

if modo == 'gerar':
    ref, limite, lista = sys.argv[3], float(sys.argv[4]), json.load(open(sys.argv[5]))
    inicio = time.time()
    falta = [t for t in lista if not os.path.exists(CLIPS + f'{lang}/{nome(t)}.json')]
    if not falta: print('nada a fazer'); sys.exit(0)
    os.environ['COQUI_TOS_AGREED'] = '1'
    from TTS.api import TTS
    from faster_whisper import WhisperModel
    tts = TTS('tts_models/multilingual/multi-dataset/xtts_v2')
    asr = WhisperModel('small', device='cpu', compute_type='int8')
    EQUIV = {'para': 'pra', 'está': 'tá', 'estou': 'tô', 'estão': 'tão', 'peraí': 'pera', 'want': 'wanna'}
    norm = lambda s: [EQUIV.get(w, w) for w in re.sub(r"[^\w\s']", ' ', unicodedata.normalize('NFC', s.lower())).split()]

    def para_voz(t):
        t = t.strip().replace('…', ',')
        t = re.sub(r'\.+$', '', t)
        return re.sub(r'\.\s+', ', ', t)

    def aparar(a):  # corte suave nas pontas, sem engolir o começo da primeira palavra
        nz = np.where(np.abs(a) > 0.004)[0]
        return a[max(0, nz[0] - int(.1 * SR)): nz[-1] + int(.1 * SR)] if len(nz) else a

    for i, t in enumerate(falta):
        if time.time() - inicio > limite: break
        melhor = None
        for tent in range(6):
            a = aparar(np.array(tts.tts(text=para_voz(t), speaker_wav=ref, language=lang, speed=1.12 + .04 * tent), np.float32))
            segs, _ = asr.transcribe(librosa.resample(a, orig_sr=SR, target_sr=16000), language=lang, beam_size=1)
            ouvido = ' '.join(s.text for s in segs).strip()
            esp, ouv = norm(t), norm(ouvido)
            erros = sum(abs(esp.count(w) - ouv.count(w)) for w in set(esp) | set(ouv))
            iv = librosa.effects.split(a, top_db=35); voz = sum(b - x for x, b in iv) / SR
            vel = len(re.sub(r'\W', '', t)) / max(voz, .1)
            score = erros * 10 + max(0, 11.5 - vel)
            if melhor is None or score < melhor[0]: melhor = (score, a, ouvido, vel, erros)
            if erros == 0 and vel >= 11.5: break
        _, a, ouvido, vel, erros = melhor
        sf.write(CLIPS + f'{lang}/{nome(t)}.wav', a, SR)
        json.dump({'texto': t, 'ouvido': ouvido, 'erros': erros, 'vel': round(vel, 1)},
                  open(CLIPS + f'{lang}/{nome(t)}.json', 'w'), ensure_ascii=False)
        print(f'e={erros} v={vel:.1f} | {t} | {ouvido}', flush=True)
    restam = sum(not os.path.exists(CLIPS + f'{lang}/{nome(t)}.json') for t in lista)
    print('RESTAM', restam)

elif modo == 'montar':
    novo, lista = sys.argv[3], json.load(open(sys.argv[4]))
    ip = R + f'audio/indice-{lang}.json'; ind = json.load(open(ip)); fr = ind['frases']
    pausa = np.zeros(int(.35 * SR), np.float32); partes = [np.zeros(int(.3 * SR), np.float32)]; pos = .3
    for t in lista:
        a, _ = sf.read(CLIPS + f'{lang}/{nome(t)}.wav', dtype='float32')
        fr[t] = [novo, round(pos, 3), round(pos + len(a) / SR, 3)]
        partes += [a, pausa]; pos += (len(a) + len(pausa)) / SR
    x = np.concatenate(partes); x = x / max(1e-6, np.abs(x).max()) * .89
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-ar', '22050', '-b:a', '48k',
                    R + f'audio/{lang}/{novo}.mp3'], input=x.tobytes(), check=True)
    if novo not in ind['pacotes']: ind['pacotes'].append(novo)
    json.dump(ind, open(ip, 'w'), ensure_ascii=False, separators=(',', ':'))
    print('montado', lang, novo, len(lista), round(pos, 1), 's')
