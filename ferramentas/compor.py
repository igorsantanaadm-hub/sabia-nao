#!/usr/bin/env python3
# 🎼 Trilhas próprias do Sabia Não?, compostas por código (sem direito autoral: nada é baixado, tudo é sintetizado aqui).
# Mesma ideia do Robô Jararaca (ferramentas/compor.py de lá), mas no clima do canal: tom MAIOR, leve e curioso.
# Uso: python3 ferramentas/compor.py <pasta_saida> [estilo ...]
# Gera um WAV de ~64 s por estilo (o robô repete em loop se o vídeo for maior, e a música abaixa quando a voz fala).
# Estilos: curioso, alegre, descoberta, espaco, saltitante.
import sys

import numpy as np
import soundfile as sf

SR = 44100
rng = np.random.default_rng(2611)


# ------------------------------------------------------------------ utilidades (iguais às do Jararaca)
def hz(nota):
    """nota MIDI → frequência"""
    return 440.0 * 2 ** ((nota - 69) / 12)


def filtro(x, corte_baixo=None, corte_alto=None):
    """passa-faixa suave pelo espectro (FFT): bom o bastante para música de fundo"""
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    g = np.ones_like(f)
    if corte_alto:
        g *= 1 / (1 + (f / corte_alto) ** 4)
    if corte_baixo:
        g *= 1 / (1 + (corte_baixo / np.maximum(f, 1)) ** 4)
    return np.fft.irfft(X * g, len(x))


def eco(x, tamanho=1.4, mistura=0.2):
    """reverberação: convolução com ruído que decai (sala), via FFT"""
    n = int(tamanho * SR)
    ir = rng.standard_normal(n) * np.exp(-np.arange(n) / (n / 5))
    ir = filtro(ir, 200, 7000)
    ir /= np.sqrt(np.sum(ir ** 2))
    m = len(x) + n
    tam = 1 << (m - 1).bit_length()
    molhado = np.fft.irfft(np.fft.rfft(x, tam) * np.fft.rfft(ir, tam), tam)[:len(x)]
    return x * (1 - mistura) + molhado * mistura * 1.6


def por(mix, pos, som, vol=1.0):
    p = int(pos * SR)
    if p >= len(mix):
        return
    k = min(len(som), len(mix) - p)
    mix[p:p + k] += som[:k] * vol


def fim_suave(s, ms=8):
    k = min(len(s), int(ms / 1000 * SR))
    s[-k:] *= np.linspace(1, 0, k)
    return s


# ------------------------------------------------------------------ instrumentos (leves e "fofos")
def marimba(nota, vol=0.35):
    """barra de madeira: fundamental + parciais 4x e 10x que somem rápido"""
    n = int(0.9 * SR)
    t = np.arange(n) / SR
    f = hz(nota)
    s = np.sin(2 * np.pi * f * t) * np.exp(-t * 6) + 0.35 * np.sin(2 * np.pi * f * 4 * t) * np.exp(-t * 30) \
        + 0.1 * np.sin(2 * np.pi * f * 10 * t) * np.exp(-t * 60)
    s[:int(0.002 * SR)] *= np.linspace(0, 1, int(0.002 * SR))
    return fim_suave(s * vol)


def pizzicato(nota, vol=0.3):
    """corda beliscada curtinha (Karplus-Strong simplificado)"""
    n = int(0.6 * SR)
    periodo = max(2, int(SR / hz(nota)))
    buf = rng.uniform(-1, 1, periodo)
    s = np.zeros(n)
    for i in range(n):
        s[i] = buf[i % periodo]
        buf[i % periodo] = 0.5 * (buf[i % periodo] + buf[(i + 1) % periodo]) * 0.994
    t = np.arange(n) / SR
    return fim_suave(filtro(s, 120, 4000) * np.exp(-t * 7) * vol)


def ukulele(acorde, vol=0.22, para_baixo=True):
    """batida de ukulele: as 4 cordas beliscadas com 12 ms entre elas"""
    notas = acorde if para_baixo else list(reversed(acorde))
    n = int(0.8 * SR)
    s = np.zeros(n)
    for i, nota in enumerate(notas):
        p = pizzicato(nota, 1.0)
        d = int(i * 0.012 * SR)
        k = min(len(p), n - d)
        s[d:d + k] += p[:k]
    return s * vol / len(notas)


def sininho(nota, vol=0.12):
    """glockenspiel: senoides agudas e inarmônicas, brilho longo"""
    n = int(1.6 * SR)
    t = np.arange(n) / SR
    f = hz(nota)
    s = np.sin(2 * np.pi * f * t) * np.exp(-t * 2.5) + 0.4 * np.sin(2 * np.pi * f * 2.76 * t) * np.exp(-t * 5) \
        + 0.2 * np.sin(2 * np.pi * f * 5.4 * t) * np.exp(-t * 9)
    return fim_suave(s * vol)


def baixo(nota, dur, vol=0.35):
    """baixo redondinho (seno + um pouco de 2ª harmônica), curto e saltitante"""
    n = int(dur * SR)
    t = np.arange(n) / SR
    f = hz(nota)
    s = np.sin(2 * np.pi * f * t) + 0.25 * np.sin(2 * np.pi * 2 * f * t)
    e = np.exp(-t * 5)
    e[:int(0.004 * SR)] *= np.linspace(0, 1, int(0.004 * SR))
    return fim_suave(s * e * vol)


def pad(notas, dur, vol=0.07, brilho=1800):
    """acorde longo e macio (dente-de-serra desafinado, filtrado), entrada lenta"""
    n = int(dur * SR)
    t = np.arange(n) / SR
    s = np.zeros(n)
    for nota in notas:
        for d in (-0.06, 0.0, 0.05):
            f = hz(nota + d)
            s += 2 * ((f * t) % 1) - 1
    s = filtro(s / (3 * len(notas)), 150, brilho)
    e = np.minimum(1, t / 0.6) * np.minimum(1, (dur - t) / 0.5).clip(0, 1)
    return s * e * vol


def palma(vol=0.3):
    n = int(0.25 * SR)
    t = np.arange(n) / SR
    r = filtro(rng.standard_normal(n), 900, 6000)
    e = np.exp(-t * 28) + 0.6 * np.exp(-((t - 0.011) * 300) ** 2) + 0.5 * np.exp(-((t - 0.022) * 300) ** 2)
    return r * e * vol


def chocalho(vol=0.12):
    n = int(0.09 * SR)
    t = np.arange(n) / SR
    r = filtro(rng.standard_normal(n), 5000, 12000)
    return r * np.minimum(1, t / 0.01) * np.exp(-t * 45) * vol


def bumbo_leve(vol=0.45):
    n = int(0.3 * SR)
    t = np.arange(n) / SR
    f = 55 + 70 * np.exp(-t * 35)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 12) * vol


def estalo(vol=0.18):
    """"toc" de bloco de madeira"""
    n = int(0.08 * SR)
    t = np.arange(n) / SR
    return np.sin(2 * np.pi * 1100 * t) * np.exp(-t * 80) * vol


# ------------------------------------------------------------------ harmonia (tom maior, notas MIDI)
# Cada acorde dura 1 compasso. I–V–vi–IV e variações: o clima "alegre e curioso" dos vídeos de curiosidade.
DO = [[60, 64, 67], [55, 59, 62], [57, 60, 64], [53, 57, 60]]           # C G Am F
SOL = [[55, 59, 62], [50, 54, 57], [52, 55, 59], [48, 52, 55]]          # G D Em C
FA = [[53, 57, 60], [48, 52, 55], [50, 53, 57], [46, 50, 53]]           # F C Dm Bb
RE = [[50, 54, 57], [55, 59, 62], [57, 61, 64], [50, 54, 57]]           # D G A D


def compasso_loop(bpm, segundos, fn):
    batida = 60 / bpm
    total = int(segundos * SR)
    mix = np.zeros(total)
    c = 0
    while c * 4 * batida < segundos:
        fn(mix, c, c * 4 * batida, batida)
        c += 1
    return mix


def curioso(seg):
    """pizzicato "na ponta dos pés" + marimba respondendo (clima de investigação divertida)"""
    def f(mix, c, t0, b):
        a = DO[c % 4]
        por(mix, t0, pad([x - 12 for x in a], 4 * b, 0.05))
        for i in range(4):
            por(mix, t0 + i * b, baixo(a[0] - 12 if i % 2 == 0 else a[2] - 12, b * 0.6))
            por(mix, t0 + (i + 0.5) * b, estalo(), 0.7)
        passos = [a[0], a[1], a[2], a[1], a[0] + 12, a[2], a[1], a[2]]
        for i, nota in enumerate(passos):
            por(mix, t0 + i * b / 2, pizzicato(nota + 12, 0.22))
        if c % 2 == 1:
            for i, nota in enumerate([a[2] + 12, a[1] + 12, a[0] + 12]):
                por(mix, t0 + (2.5 + i * 0.5) * b, marimba(nota, 0.28))
    return compasso_loop(104, seg, f)


def alegre(seg):
    """ukulele com palmas: o "sol de domingo" clássico"""
    def f(mix, c, t0, b):
        a = SOL[c % 4]
        ac = [a[0] + 12, a[1] + 12, a[2] + 12, a[0] + 24]
        padrao = [(0, True), (1, True), (1.5, False), (2.5, False), (3, True), (3.5, False)]   # baixo-baixo-cima…
        for pos, desce in padrao:
            por(mix, t0 + pos * b, ukulele(ac, 0.3, desce))
        por(mix, t0, bumbo_leve())
        por(mix, t0 + 2 * b, bumbo_leve(0.35))
        por(mix, t0 + b, palma())
        por(mix, t0 + 3 * b, palma())
        por(mix, t0, baixo(a[0] - 12, 1.5 * b))
        por(mix, t0 + 2 * b, baixo(a[2] - 12, 1.5 * b))
        if c >= 4:
            for i, nota in enumerate([a[2] + 24, a[1] + 24, a[2] + 24, a[0] + 24]):
                por(mix, t0 + i * b, sininho(nota, 0.07))
    return compasso_loop(116, seg, f)


def descoberta(seg):
    """sininhos em arpejo sobre cordas macias: "olha que coisa incrível" """
    def f(mix, c, t0, b):
        a = FA[c % 4]
        por(mix, t0, pad(a, 4 * b, 0.07, 2200))
        por(mix, t0, baixo(a[0] - 12, 2 * b, 0.3))
        por(mix, t0 + 2 * b, baixo(a[0] - 12, 2 * b, 0.25))
        arp = [a[0], a[1], a[2], a[0] + 12, a[2], a[1]]
        for i, nota in enumerate((arp * 2)[:8]):
            por(mix, t0 + i * b / 2, sininho(nota + 24, 0.09))
        if c % 2 == 0:
            por(mix, t0, marimba(a[2] + 12, 0.2))
        for i in range(8):
            por(mix, t0 + i * b / 2, chocalho(), 0.6 if i % 2 else 0.3)
    return compasso_loop(92, seg, f)


def espaco(seg):
    """flutuante e brilhante, para temas de espaço e natureza"""
    def f(mix, c, t0, b):
        a = DO[(c // 1) % 4]
        por(mix, t0, pad([a[0] - 12, a[1], a[2], a[0] + 12], 4 * b, 0.09, 1500))
        for i, nota in enumerate([a[2] + 24, a[0] + 24, a[1] + 24, a[2] + 24]):
            por(mix, t0 + i * b + 0.03 * i, sininho(nota, 0.06))
        por(mix, t0, baixo(a[0] - 24, 3.5 * b, 0.22))
        if c % 2 == 1:
            por(mix, t0 + 2 * b, marimba(a[0] + 12, 0.15))
    return compasso_loop(78, seg, f)


def saltitante(seg):
    """baixo pulando + marimba e palma no contratempo: mais energia para fatos "uau" """
    def f(mix, c, t0, b):
        a = RE[c % 4]
        for i in range(4):
            por(mix, t0 + i * b, bumbo_leve(0.4 if i % 2 == 0 else 0.25))
            por(mix, t0 + i * b, baixo(a[0] - 12 + (7 if i % 2 else 0), b * 0.45, 0.38))
            por(mix, t0 + (i + 0.5) * b, chocalho(), 0.8)
        por(mix, t0 + b, palma(0.25))
        por(mix, t0 + 3 * b, palma(0.25))
        mel = [a[2], a[1], a[2], a[0] + 12, a[2], a[1], a[0], a[1]]
        for i, nota in enumerate(mel):
            if i % 3 != 2:
                por(mix, t0 + i * b / 2, marimba(nota + 12, 0.26))
    return compasso_loop(122, seg, f)


ESTILOS = {'curioso': curioso, 'alegre': alegre, 'descoberta': descoberta, 'espaco': espaco, 'saltitante': saltitante}


def finalizar(x):
    x = eco(x, 1.4, 0.18)
    fade = int(1.5 * SR)
    x[:int(0.05 * SR)] *= np.linspace(0, 1, int(0.05 * SR))
    x[-fade:] *= np.linspace(1, 0, fade)
    x /= max(1e-6, np.max(np.abs(x))) / 0.85
    d = int(0.012 * SR)
    dir_ = np.concatenate([np.zeros(d), x[:-d]])
    return np.stack([x, 0.7 * x + 0.3 * dir_], axis=1)


if __name__ == '__main__':
    pasta = sys.argv[1]
    nomes = sys.argv[2:] or list(ESTILOS)
    for nome in nomes:
        sf.write(pasta + '/' + nome + '.wav', finalizar(ESTILOS[nome](64)), SR)
        print('ok', nome)
