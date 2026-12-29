"""Momento em que cada palavra é DITA (29/12/2026), para a legenda andar junto com a voz. [motor]
O faster-whisper (grátis, roda no próprio servidor, sem chave) escuta cada fala gravada. A legenda mostra sempre o texto do
ROTEIRO: o que ele "ouviu" só empresta os horários. Mesmo código do historias/palavras.py do E Você?.
Uso (robo/palavras.js): python3 ferramentas/palavras.py pedido.json  → última linha: [[[começo, fim, palavra], ...] ou null, ...]
pedido.json: [{ "wav", "texto", "ini", "fim", "pausas": [[começo, fim]] }, ...]
Qualquer falha devolve null e a legenda usa a reserva (sincronia.js, pelas pausas do áudio)."""
import difflib, json, re, subprocess, sys, unicodedata

MINIMO_IGUAL = 0.5     # menos da metade das palavras reconhecida = não confia nos horários desta fala
PASSO_MINIMO = 0.08    # uma palavra nunca acende menos que isso depois da anterior

def norm(w):
    w = "".join(c for c in unicodedata.normalize("NFD", w.lower()) if unicodedata.category(c) != "Mn")
    return re.sub(r"[^a-z0-9]", "", w)

def repartir(palavras, ini, fim):
    pesos = [len(p) + 1 for p in palavras]; tot = sum(pesos); t = ini; out = []
    for w in pesos:
        d = max(0.0, fim - ini) * w / tot; out.append([t, t + d]); t += d
    return out

def alinhar(texto, ouvidas, ini, fim, pausas=()):
    """texto do roteiro + [(palavra ouvida, começo, fim)] → [[começo, fim, palavra do roteiro]], ou None se não bater.
    ini/fim: onde a voz começa e termina; pausas: [(começo, fim)] dos silêncios (nenhuma palavra acende dentro deles)."""
    palavras = texto.split()
    ouvidas = [o for o in ouvidas if norm(o[0])]
    if not palavras or not ouvidas: return None
    a, b = [norm(p) for p in palavras], [norm(o[0]) for o in ouvidas]
    tempos = [None] * len(palavras); iguais = 0
    for tipo, i1, i2, j1, j2 in difflib.SequenceMatcher(None, a, b, autojunk=False).get_opcodes():
        if tipo == "equal":
            iguais += i2 - i1
            for k in range(i2 - i1): tempos[i1 + k] = [ouvidas[j1 + k][1], ouvidas[j1 + k][2]]
        elif tipo == "replace":      # ouviu "200" onde está escrito "duzentos": usa o mesmo pedaço do áudio
            tempos[i1:i2] = repartir(palavras[i1:i2], ouvidas[j1][1], ouvidas[j2 - 1][2])
    if iguais < MINIMO_IGUAL * len(palavras): return None
    i = 0
    while i < len(palavras):         # palavra que ele não ouviu: fica entre as vizinhas
        if tempos[i] is not None: i += 1; continue
        j = i
        while j < len(palavras) and tempos[j] is None: j += 1
        tempos[i:j] = repartir(palavras[i:j], tempos[i - 1][1] if i else ini, tempos[j][0] if j < len(palavras) else fim)
        i = j
    out, antes = [], None
    for p, (c, f) in zip(palavras, tempos):
        c, f = max(c, ini), min(f, fim)
        for s0, s1 in pausas:        # o Whisper às vezes "estica" a palavra para dentro do silêncio
            if s0 <= c < s1 and f > s1: c = s1
            if s0 < f <= s1 and c < s0: f = s0
        if antes is not None: c = max(c, antes + PASSO_MINIMO)
        out.append([c, max(f, c + 0.05), p]); antes = c
    return out

def ouvir(wavs, textos, ffmpeg="ffmpeg", modelo="base"):
    """[[(palavra, começo, fim)]] de cada áudio, ou None se o faster-whisper não estiver instalado ou falhar."""
    try:
        import numpy as np
        from faster_whisper import WhisperModel
        m = WhisperModel(modelo, device="cpu", compute_type="int8"); saida = []
        for wav, texto in zip(wavs, textos):
            som = subprocess.run([ffmpeg, "-v", "error", "-i", wav, "-f", "f32le", "-ac", "1", "-ar", "16000", "-"], check=True, capture_output=True).stdout
            trechos, _ = m.transcribe(np.frombuffer(som, dtype=np.float32), language="pt", word_timestamps=True, beam_size=1,
                                      vad_filter=False, condition_on_previous_text=False, initial_prompt=texto[:200])
            saida.append([(w.word.strip(), float(w.start), float(w.end)) for t in trechos for w in (t.words or [])])
        return saida
    except Exception as e:
        print("AVISO: sem o horário exato das palavras (" + str(e)[:150] + "); legenda com horário aproximado", file=sys.stderr)
        return None

if __name__ == "__main__":
    with open(sys.argv[1], encoding="utf-8") as f: pedido = json.load(f)
    ouvidas = ouvir([p["wav"] for p in pedido], [p["texto"] for p in pedido])
    print(json.dumps([alinhar(p["texto"], o, p["ini"], p["fim"], p["pausas"]) for p, o in zip(pedido, ouvidas)] if ouvidas else [None] * len(pedido)))
