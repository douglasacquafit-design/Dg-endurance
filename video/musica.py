"""Gera uma trilha instrumental original (sem direitos de terceiros): python3 musica.py saida.wav [duracao]"""
import sys, wave
import numpy as np

SR = 44100
DUR = float(sys.argv[2]) if len(sys.argv) > 2 else 41.2
BPM = 104
BEAT = 60 / BPM
N = int(SR * DUR)
L = np.zeros(N); R = np.zeros(N)

def hz(m): return 440 * 2 ** ((m - 69) / 12)

def add(sig, t0, pan=0.0, gain=1.0):
    i = int(t0 * SR)
    if i >= N: return
    sig = sig[: N - i] * gain
    L[i:i + len(sig)] += sig * np.sqrt((1 - pan) / 2)
    R[i:i + len(sig)] += sig * np.sqrt((1 + pan) / 2)

def env(n, a, d, sus=0.0, rel=None):
    t = np.arange(n) / SR
    e = np.minimum(t / a, 1.0) * (sus + (1 - sus) * np.exp(-t / d))
    if rel:
        r = int(rel * SR); e[-r:] *= np.linspace(1, 0, r)
    return e

def lowpass(x, cut):
    a = np.exp(-2 * np.pi * cut / SR); y = np.zeros_like(x); s = 0.0
    for k in range(len(x)):
        s = (1 - a) * x[k] + a * s; y[k] = s
    return y

# Progressão em Ré maior: D - A - Bm - G (2 compassos cada)
ACORDES = [[62, 66, 69, 74], [61, 64, 69, 73], [59, 62, 66, 71], [59, 62, 67, 71]]
BAIXOS = [38, 33, 35, 31]
COMP = 4 * BEAT

def pad(notas, dur):
    n = int(dur * SR); t = np.arange(n) / SR; x = np.zeros(n)
    for m in notas:
        for det in (-0.12, 0.12):
            f = hz(m + det)
            x += np.sin(2*np.pi*f*t) + 0.35*np.sin(4*np.pi*f*t) + 0.12*np.sin(6*np.pi*f*t)
    return x * env(n, 0.6, 99, 1.0, 0.5) * 0.035

def pluck(m, dur=0.35):
    n = int(dur * SR); t = np.arange(n) / SR; f = hz(m)
    x = np.sin(2*np.pi*f*t + 0.8*np.sin(2*np.pi*f*2*t) * np.exp(-t*12))
    return x * env(n, 0.003, 0.12) * 0.16

def baixo(m, dur):
    n = int(dur * SR); t = np.arange(n) / SR; f = hz(m)
    x = np.sin(2*np.pi*f*t) + 0.3*np.sin(4*np.pi*f*t)
    return x * env(n, 0.01, 0.5, 0.4, 0.05) * 0.32

def bumbo():
    n = int(0.35 * SR); t = np.arange(n) / SR
    f = 50 + 90 * np.exp(-t * 30)
    return np.sin(2*np.pi*np.cumsum(f)/SR) * np.exp(-t * 9) * 0.8

rng = np.random.default_rng(7)
def chimbal(aberto=False):
    n = int((0.18 if aberto else 0.05) * SR)
    x = rng.standard_normal(n); x = x - lowpass(x, 6000)
    return x * env(n, 0.001, 0.06 if aberto else 0.015) * 0.12

def palma():
    n = int(0.2 * SR); x = rng.standard_normal(n); x = x - lowpass(x, 900)
    e = np.zeros(n)
    for o in (0, 0.012, 0.024):
        i = int(o*SR); e[i:] += np.exp(-np.arange(n-i)/SR/0.05)
    return x * e * 0.12

KICK, HAT, HATO, CLAP = bumbo(), chimbal(), chimbal(True), palma()
ARP = [0, 1, 2, 3, 2, 1, 2, 3]
FIM_MUSICA = DUR - 2.6

t = 0.0; k = 0
while t < FIM_MUSICA:
    ac = ACORDES[(k // 2) % 4]; bx = BAIXOS[(k // 2) % 4]
    intro = t < 4.0           # gancho: só pad + pluck
    cheio = 11.5 <= t < 29.0 or t >= 34.5
    if k % 2 == 0:
        add(pad(ac, 2 * COMP + 0.4), t, gain=1.0)
    for b in range(4):
        tb = t + b * BEAT
        if tb >= FIM_MUSICA: break
        if not intro:
            add(baixo(bx, BEAT * 0.9), tb, gain=1.0 if b % 2 == 0 else 0.7)
            add(KICK, tb, gain=1.0 if cheio or b % 2 == 0 else 0.0)
            if b % 2 == 1: add(CLAP, tb, pan=0.1)
            add(HAT, tb + BEAT / 2, pan=0.35)
            if cheio: add(HAT, tb, pan=0.35, gain=0.6)
        for h in range(2):
            nota = ac[ARP[(b * 2 + h) % 8]] + 12
            add(pluck(nota), tb + h * BEAT / 2, pan=-0.3 if h else 0.3, gain=0.7 if intro else 1.0)
    t += COMP; k += 1

# acorde final
add(pad([62, 66, 69, 74, 78], 2.6) * 2.0, FIM_MUSICA)
add(baixo(38, 2.4), FIM_MUSICA)
add(KICK, FIM_MUSICA)

# eco simples no estéreo
d = int(BEAT * 0.75 * SR)
L[d:] += 0.22 * R[:-d]; R[d:] += 0.22 * L[:-d]
mix = np.stack([L, R], 1)
f = int(0.05 * SR); mix[:f] *= np.linspace(0, 1, f)[:, None]
f = int(1.5 * SR); mix[-f:] *= np.linspace(1, 0, f)[:, None]
mix = np.tanh(mix * 1.2)
mix *= 0.89 / np.abs(mix).max()
with wave.open(sys.argv[1], 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((mix * 32767).astype('<i2').tobytes())
