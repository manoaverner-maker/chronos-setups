"""Verbrauch je Auto und Strecke -> data/config/fuel.json.

Quelle: Feld fuelPerLap in oeffentlichen ACC-Setups (github.com/Lon3035/ACC_Setups). ACC schreibt dort
den zuletzt gefahrenen Verbrauch hinein. Wer ein Setup nur kopiert, behaelt aber den Wert der alten
Strecke; darum fallen Werte weg, die beim selben Auto auf drei oder mehr Strecken stehen oder vom Streckenmittel
aller Autos stark abweichen. Vom Rest zaehlt der Median.

Aufruf: python3 scripts/build_fuel.py <Klon von ACC_Setups>
"""
import glob, json, os, sys
from collections import defaultdict
from statistics import median

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
CARS = ['ferrari_296_gt3', 'mercedes_amg_gt3_evo', 'amr_v8_vantage_gt3', 'porsche_992_gt3_r', 'ford_mustang_gt3']
TRACKS = {'nurburgring_24h': 'nbr_24h', 'nurburgring': 'nbr_gp'}

tracks = {t['id']: t['lengthKm'] for t in json.load(open(f'{ROOT}/data/config/tracks.json'))['tracks']}
raw = defaultdict(lambda: defaultdict(set))  # Strecke -> Auto -> {Werte}
for f in glob.glob(os.path.join(sys.argv[1], '*_gt3*', '**', '*.json'), recursive=True):
    try:
        j = json.load(open(f, encoding='utf-8-sig'))
        v = float(j['basicSetup']['strategy']['fuelPerLap'])
        wet = j['basicSetup']['tyres']['tyreCompound'] == 1
    except (ValueError, KeyError, UnicodeDecodeError, TypeError):
        continue
    folder = os.path.relpath(f, sys.argv[1]).split(os.sep)[1].lower()
    tid = TRACKS.get(folder, folder)
    if tid not in tracks:
        raw['?' + tid]
        continue
    if not wet and 0.4 < v / tracks[tid] < 0.8:
        raw[tid][j['carName']].add(round(v, 2))

# Derselbe Wert auf drei oder mehr Strecken ist eine Kopie, keine Messung.
seen = defaultdict(set)
for t in tracks:
    for c in raw[t]:
        for v in raw[t][c]:
            seen[c, v].add(t)
real = {t: {c: [v for v in vs if len(seen[c, v]) < 3] for c, vs in raw[t].items()} for t in tracks}

# Streckenmittel ueber alle GT3 (ein Wert je Auto), Autofaktor = Verhaeltnis dazu.
mid = {t: median([median(vs) for vs in real[t].values() if vs]) for t in tracks if any(real[t].values())}
perkm_all = median(mid[t] / tracks[t] for t in mid if t != 'nbr_24h')
out, est = {c: {} for c in CARS}, {c: {} for c in CARS}
for t in mid:
    for c in CARS:
        ok = [v for v in real[t].get(c, ()) if abs(v / mid[t] - 1) <= 0.12]
        if ok:
            out[c][t] = round(median(ok), 2)
factor = {c: median(v / mid[t] for t, v in out[c].items()) for c in CARS}
for t in tracks:
    for c in CARS:
        if t not in out[c]:
            est[c][t] = round(mid.get(t, perkm_all * tracks[t]) * factor[c], 1)
unknown = [t for t in raw if t.startswith('?')]
print('unbekannt:', unknown)
for t in tracks:
    print(f'{t:15} {tracks[t]:6.3f} Mittel {mid.get(t, 0):5.2f} ({mid.get(t,0)/tracks[t]:.2f} L/km)', [str(out[c].get(t) or f'~{est[c][t]}') for c in CARS], [sorted(raw[t].get(c, ())) for c in CARS] if '-v' in sys.argv else '')
print({c: round(f, 3) for c, f in factor.items()}, {c: len(out[c]) for c in CARS}, round(perkm_all, 3))
json.dump({
    '_comment': 'Verbrauch in Litern pro Runde (trocken). Erzeugt von scripts/build_fuel.py aus dem Feld fuelPerLap oeffentlicher ACC-Setups (github.com/Lon3035/ACC_Setups). estimated: kein eigener Wert, geschaetzt aus dem Mittel aller GT3 auf der Strecke mal Verhaeltnis des Autos. defaultPerKm: Mittel aller Autos und Strecken.',
    'defaultPerKm': round(perkm_all, 2), 'perLap': out, 'estimated': est,
}, open(f'{ROOT}/data/config/fuel.json', 'w'), indent=2)
