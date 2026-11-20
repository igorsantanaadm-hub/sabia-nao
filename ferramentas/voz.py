#!/usr/bin/env python3
# 🎙️ Gera a narração com Kokoro-82M (roda na CPU, sem internet depois de baixar o modelo).
# Uso: python3 ferramentas/voz.py pedido.json
# O pedido.json tem: { "modelo": "...", "vozes": "...", "voz": "pf_dora", "velocidade": 1.0,
#                      "trechos": [ { "texto": "...", "destino": "/tmp/a1.wav" }, ... ] }
# Devolve no terminal um JSON com a duração de cada trecho.
import json
import sys
import time

import numpy as np
import soundfile as sf
from kokoro_onnx import Kokoro

PAUSA_FIM = 0.3    # respiro no fim de cada bloco (gancho, cena), como a pausa natural entre parágrafos


def main(caminho_pedido):
    with open(caminho_pedido, encoding='utf-8') as f:
        p = json.load(f)
    k = Kokoro(p['modelo'], p['vozes'])
    saida = []
    for i, t in enumerate(p['trechos']):
        inicio = time.time()
        audio, sr = k.create(t['texto'], voice=p.get('voz', 'pf_dora'),
                             speed=float(p.get('velocidade', 1.0)), lang='pt-br')
        audio = np.concatenate([audio, np.zeros(int(sr * PAUSA_FIM), dtype=audio.dtype)])
        sf.write(t['destino'], audio, sr)
        dur = len(audio) / sr
        saida.append({'destino': t['destino'], 'duracao': round(dur, 3)})
        print('  trecho %d/%d: %.2f s de áudio (gerado em %.1f s)' % (i + 1, len(p['trechos']), dur, time.time() - inicio),
              file=sys.stderr)
    print(json.dumps(saida))


if __name__ == '__main__':
    main(sys.argv[1])
