"""Schreibt die Kurvennamen mit Lage nach data/config/tracks.json.

Je Eintrag: Nummer (leer = keine gaengige) | Name | Lage als Anteil der Runde ab Start/Ziel.
'~' statt Nummer = Gerade. Die Lage ist der Scheitelpunkt, gemessen am OSM-Layout der App
(staerkste Kruemmung bzw. Mitte einer Kombination). Namen aus OpenStreetMap und den
Streckenplaenen, Reihenfolge und Lage gegen die Kurventabellen von Race Element geprueft.
Nach einer Aenderung am Layout (Start/Ziel, Variante) die Lage neu messen.

Aufruf: python3 scripts/set_track_corners.py
"""
import json, pathlib

C = {
'imola': '2–4|Variante Tamburello|.157;5–6|Variante Villeneuve|.280;7|Tosa|.345;8–9|Piratella|.474;11–13|Acque Minerali|.578;14–15|Variante Alta|.685;17–18|Rivazza|.855;|Variante Bassa|.980',
'kyalami': '1|The Kink|.060;2|Crowthorne|.149;3–4|Jukskei Sweep|.193;5|Barbeque|.228;6|Sunset|.356;7|Clubhouse|.428;8–9|The Esses|.518;10–11|Leeukop|.632;12|Mineshaft|.754;13–14|The Crocodiles|.830;15|Cheetah|.880;16|Ingwe|.940',
'nbr_24h': '|Yokohama-S|.026;|Valvoline-Kurve|.045;|Ford-Kurve|.052;|Dunlop-Kehre|.077;|Schumacher-S|.094;|Michelin-Kurve|.113;|Bilstein-Kurve|.121;|Advan-Bogen|.140;|NGK-Schikane|.158;|Sabine-Schmitz-Kurve|.178;|Hatzenbach|.212;|Hocheichen|.229;|Quiddelbacher Höhe|.247;|Flugplatz|.263;|Schwedenkreuz|.311;|Aremberg|.322;|Fuchsröhre|.345;|Adenauer Forst|.375;|Metzgesfeld|.407;|Kallenhard|.424;|Spiegelkurve|.437;|Dreifach-Rechts|.449;|Wehrseifen|.462;|Breidscheid|.482;|Ex-Mühle|.490;|Lauda-Links|.511;|Bergwerk|.522;|Kesselchen|.559;|Klostertal|.584;|Mutkurve|.597;|Steilstrecke|.628;|Karussell|.644;|Hohe Acht|.682;|Hedwigshöhe|.695;|Wippermann|.703;|Eschbach|.718;|Brünnchen|.734;|Eiskurve|.750;|Pflanzgarten|.774;|Sprunghügel|.788;|Stefan-Bellof-S|.800;|Schwalbenschwanz|.825;|Kleines Karussell|.838;|Galgenkopf|.858;~|Döttinger Höhe|.905;|Antoniusbuche|.950;|Tiergarten|.964;|Hohenrain-Schikane|.980',
'nbr_gp': '1|Yokohama-S|.125;2–4|Mercedes-Arena|.205;5|Valvoline-Kurve|.327;6|Ford-Kurve|.358;7|Dunlop-Kehre|.474;8–9|Schumacher-S|.566;10|Michelin-Kurve|.665;11|Bit-Kurve|.702;12|Advan-Bogen|.791;13–14|NGK-Schikane|.891;15|Coca-Cola-Kurve|.944',
'spa': '1|La Source|.037;2–3|Eau Rouge|.137;4|Raidillon|.165;~|Kemmel|.250;5–6|Les Combes|.334;7|Malmedy|.360;8|Rivage (Bruxelles)|.411;9|Speaker\'s Corner|.454;10–11|Pouhon|.538;12–13|Fagnes|.637;14|Campus (Stavelot)|.688;15|Paul Frère|.723;16–17|Blanchimont|.845;18–19|Bus Stop|.948',
'valencia': '1|Aspar|.144;2|Doohan|.236;3||.277;4|Nico Terol|.321;5||.361;6|Ángel Nieto|.439;7|Curva de la Afición|.523;8||.585;9||.625;10||.653;11||.685;12|Champi Herreros|.774;13||.838;14|Adrián Campos|.908',
'barcelona': '1–2|Elf|.167;3|Renault|.223;4|Repsol|.338;5|Seat|.433;7–8|Würth|.531;9|Campsa|.600;10|La Caixa|.725;11–12|Banc de Sabadell|.790;13|Europcar|.838;14–15|Chicane RACC|.871;16|New Holland|.899',
'red_bull_ring': '1|Niki Lauda|.076;3|Remus|.294;4|Schlossgold|.481;5||.543;6|Rauch|.591;7|Würth|.689;8||.706;9|Rindt|.841;10|Red Bull Mobile|.896',
'laguna_seca': '1||.067;2|Andretti Hairpin|.149;3||.224;4||.298;5||.429;6||.542;~|Rahal Straight|.620;8|Corkscrew|.691;9|Rainey Curve|.769;10||.833;11||.913',
'donington': '1|Redgate|.098;2|Hollywood|.143;3|Craner Curves|.203;4|Old Hairpin|.281;5|Starkey\'s Bridge|.335;6|Schwantz Curve|.402;7|McLeans|.444;8|Coppice|.524;9|Fogarty Esses|.713;10|Melbourne Hairpin|.839;11|Goddards|.934',
'mount_panorama': '|Hell Corner|.049;~|Mountain Straight|.137;|Griffins Bend|.228;|The Cutting|.302;|Reid Park|.350;|Sulman Park|.427;|McPhillamy Park|.476;|Skyline|.521;|The Esses|.538;|The Dipper|.560;|Forrest\'s Elbow|.615;~|Conrod Straight|.730;|The Chase|.880;|Murray\'s Corner|.969',
'monza': '1–2|Variante del Rettifilo|.112;3|Curva Grande|.191;4–5|Variante della Roggia|.322;6|Lesmo 1|.387;7|Lesmo 2|.443;|Serraglio|.519;8–10|Variante Ascari|.642;11|Parabolica (Alboreto)|.834',
'zolder': '1|Eerste Links|.062;2|Sterrenwachtbocht|.146;3|Kanaalbocht|.190;4|Lucien Bianchibocht|.275;5–6|Kleine Chicane|.434;7|Butte|.523;8–9|Villeneuve-Chicane|.575;10–11|Terlamenbocht|.609;12|Bolderberg|.752;13–14|Jochen Rindtbocht|.780;15–16|Jacky Ickxbocht|.902',
'brands_hatch': '1|Paddock Hill Bend|.074;2|Druids|.160;3|Graham Hill Bend|.227;4|Surtees|.331;5|Hawthorn Bend|.528;6|Westfield|.609;7|Dingle Dell|.665;8|Sheene Curve|.710;9|Stirlings|.773;10|Clark Curve (Clearways)|.885',
'silverstone': '1|Abbey|.587;2|Farm Curve|.620;3|Village|.671;4|The Loop|.697;5|Aintree|.731;~|Wellington Straight|.800;6|Brooklands|.861;7|Luffield|.889;8|Woodcote|.950;9|Copse|.037;10–11|Maggotts|.143;12–13|Becketts|.188;14|Chapel|.231;~|Hangar Straight|.300;15|Stowe|.368;16|Vale|.457;17–18|Club|.485',
'paul_ricard': '|S de la Verrerie|.120;|Virage de l\'Hôtel|.233;|Virage du Camp|.264;|Sainte-Baume|.283;|L\'École|.327;~|Mistral|.480;|Signes|.668;|Double Droite du Beausset|.773;|Bendor|.829;|Garlaban|.864;|Virage du Lac|.925;|Virage du Pont|.945',
'misano': '1–3|Variante del Parco|.101;4–5|Rio|.213;6||.252;8|Quercia|.411;10|Tramonto|.523;11|Curvone|.678;12||.744;13||.784;14|Carro|.828;15||.875;16|Misano|.936',
'hungaroring': '1||.084;2||.190;3||.245;4||.352;5||.409;6–7|Schikane|.488;8||.533;9||.564;10||.613;11||.646;12||.746;13||.803;14||.870',
'zandvoort': '1|Tarzanbocht|.102;2|Gerlachbocht|.179;3|Hugenholtzbocht|.209;4|Hunserug|.259;5–6|Slotemakerbocht|.329;7|Scheivlak|.417;8|Mastersbocht|.500;9||.547;10||.609;11–12|Hans Ernst Bocht|.756;13||.842;14|Arie Luyendijkbocht|.904',
'suzuka': '1–2|First Curve|.090;3–5|S Curves|.172;6|Gyaku Bank|.237;7|Dunlop|.270;8|Degner 1|.355;9|Degner 2|.382;10||.435;11|Hairpin|.461;12|200R|.510;13–14|Spoon|.640;15|130R|.814;16–17|Casio Triangle|.893;18|Last Curve|.925',
'snetterton': '1|Riches|.075;2|Montreal|.174;3|Palmer|.255;4|Agostini|.357;5|Hamilton|.425;6|Oggies|.474;7|Williams|.533;~|Bentley Straight|.620;8|Brundle|.707;9|Nelson|.727;10|Bomb Hole|.774;11|Coram|.850;12|Murrays|.901',
'oulton_park': '|Old Hall|.067;|Denton\'s|.138;|Cascades|.186;~|Lakeside|.255;|Island Bend|.320;|Shell Oils|.385;|Britten\'s|.482;|Hilltop|.550;|Hislop\'s|.611;|Knickerbrook|.643;|Clay Hill|.703;|Druids|.800;|Lodge|.924;|Deer Leap|.970',
'watkins_glen': '1|The 90|.063;2–4|The Esses|.180;|Inner Loop (Bus Stop)|.366;5|Outer Loop|.430;6|The Chute|.520;7|The Toe|.601;8|The Heel|.732;9||.807;10||.865;11||.922',
'cota': '1||.061;2||.102;3–6|Esses|.180;7||.254;8||.280;9||.302;10||.338;11||.411;~|Back Straight|.520;12||.628;13||.671;14||.688;15||.700;16||.721;17||.779;18||.795;19||.859;20||.914',
'indianapolis': '1||.169;2||.198;3||.234;4||.271;5||.326;6||.334;~|Hulman Straight|.430;7||.536;8||.576;9||.591;10||.623;11||.695;12||.790;13||.833;14||.872',
}

p = pathlib.Path(__file__).resolve().parent.parent / 'data/config/tracks.json'
d = json.loads(p.read_text())
for t in d['tracks']:
    out = []
    for e in C[t['id']].split(';'):
        nr, name, at = e.split('|')
        c = {'at': float(at)}
        if nr == '~': c['straight'] = True
        elif nr: c['nr'] = nr
        if name: c['name'] = name
        out.append(c)
    t['corners'] = sorted(out, key=lambda c: c['at'])
d['_comment'] = d['_comment'].split(' corners = ')[0] + " corners = Kurven mit Lage 'at' (Anteil der Runde ab Start/Ziel), gepflegt in scripts/set_track_corners.py."
p.write_text(json.dumps(d, indent=2, ensure_ascii=False) + '\n')
print('ok', sum(len(t['corners']) for t in d['tracks']), 'Kurven')
