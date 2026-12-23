// Reifendruck-Temperatur-Engine (deterministisch).
//
// Ein Baseline-Setup ist fuer eine Referenztemperatur gebaut: dort landet jedes Rad im
// Zielfenster — ungleiche Kaltdruecke gleichen aus, dass die Raeder verschieden heiss
// werden. Bei anderer Temperatur wird der KALTDRUCK nachgefuehrt:
//
//   kalt = baseline - psiPerDegC * dT + psiPerDuctClick * dKanal(Achse)
//   dT   = wTrack*(trackTemp - refTrack) + wAir*(airTemp - refAir)
//
// dKanal ist die empfohlene Aenderung der Bremsluft: weiter offen kuehlt die Raeder mit,
// der Kaltdruck muss dafuer wieder hoch. Beide Faktoren sind an oeffentlichen Setups
// gemessen (pressure_model.json, _reasoning).

import { roundTo } from '../lib/setupUtils.js';

const WHEELS = ['fl', 'fr', 'rl', 'rr'];

/**
 * Bremsluftkanal-Empfehlung: pro `degPerClick` Grad gewichteter Temperaturabweichung
 * 1 Klick (waermer -> oeffnen, kaelter -> schliessen), auf den Spielbereich geklemmt.
 * Den Einfluss auf den Reifendruck rechnet computePressures ein.
 */
export function computeBrakeDucts({ baseline, model, weightedDelta }) {
  const cfg = model?.brakeDucts;
  const ae = baseline?.advancedSetup?.aeroBalance;
  if (!cfg || typeof ae?.brakeDuctFront !== 'number' || typeof ae?.brakeDuctRear !== 'number') return null;
  const [lo, hi] = cfg.range ?? [0, 6];
  // Math.round rundet -0.5 nach oben; symmetrisch runden, damit +5 und -5 Grad gleich behandelt werden.
  const raw = weightedDelta / (cfg.degPerClick ?? 10);
  const clicks = Math.sign(raw) * Math.round(Math.abs(raw));
  const rec = (b) => Math.min(hi, Math.max(lo, b + clicks));
  const st = baseline?.basicSetup?.strategy ?? {};
  const padF = st.frontBrakePad === 2 ? 2 : 1;
  const padR = st.rearBrakePad === 2 ? 2 : 1;
  const win = cfg.brakeTempWindows ?? {};
  return {
    clicks,
    front: { baseline: ae.brakeDuctFront, recommended: rec(ae.brakeDuctFront), pad: padF, tempWindow: win[`pad${padF}`]?.front ?? null },
    rear: { baseline: ae.brakeDuctRear, recommended: rec(ae.brakeDuctRear), pad: padR, tempWindow: win[`pad${padR}`]?.rear ?? null },
    degPerClick: cfg.degPerClick ?? 10,
  };
}

export function classForCar(carId, model) {
  return model?.carClassMap?.[carId] ?? null;
}

/**
 * @returns { available, reason?, ...details, wheels: { fl|fr|rl|rr: {...} } }
 */
export function computePressures({ baseline, model, carId, airTemp, trackTemp }) {
  const cls = classForCar(carId, model);
  const base = model?.classes?.[cls];
  if (!base) {
    return { available: false, reason: `Kein Druckmodell fuer Klasse "${cls}" (Auto ${carId}).` };
  }
  // Regenreifen haben ein eigenes Zielfenster (~30 psi statt 26.5) — die
  // compound-spezifischen Werte ueberlagern die Klassen-Defaults.
  const compound = baseline?.basicSetup?.tyres?.compound === 'wet' ? 'wet' : 'dry';
  const params = { ...base, ...(base.compounds?.[compound] ?? {}) };

  const cold = baseline?.basicSetup?.tyres?.coldPressure;
  const ref = baseline?.referenceTemp;
  if (!cold || ref?.air == null || ref?.track == null) {
    return { available: false, reason: 'Baseline ohne Kaltdruck oder Referenztemperatur - Berechnung nicht moeglich.' };
  }

  const wTrack = params.tempWeights?.track ?? 0.75;
  const wAir = params.tempWeights?.air ?? 0.25;
  const k = params.psiPerDegC;
  const [winLo, winHi] = params.hotPressureWindow;

  const weightedDelta = wTrack * (trackTemp - ref.track) + wAir * (airTemp - ref.air);

  const brakeDucts = computeBrakeDucts({ baseline, model, weightedDelta });
  const psiPerDuctClick = model.brakeDucts?.psiPerDuctClick ?? 0;
  const ductClicks = (d) => (d ? d.recommended - d.baseline : 0);

  // Im Spiel einstellbarer Kaltdruck (Klick-Basis wie im Import: dry 20.3, wet 24.0; max 35.0).
  const [pMin, pMax] = compound === 'wet' ? [24.0, 35.0] : [20.3, 35.0];

  const wheels = {};
  for (const w of WHEELS) {
    const baseCold = cold[w];
    if (typeof baseCold !== 'number') continue;
    const tempDrift = k * weightedDelta; // Heissdruck-Aenderung durch die Temperatur
    const ductDrop = psiPerDuctClick * ductClicks(w[0] === 'f' ? brakeDucts?.front : brakeDucts?.rear);
    const recommendedCold = roundTo(Math.min(pMax, Math.max(pMin, baseCold - tempDrift + ductDrop)), 1);
    // Weicht nur dann vom Ziel ab, wenn der Kaltdruck an die Spiel-Grenze stoesst.
    const expectedHot = roundTo(params.targetHotPressure + (recommendedCold - baseCold) + tempDrift - ductDrop, 1);
    wheels[w] = {
      baselineCold: baseCold,
      recommendedCold,
      expectedHot,
      // Kaltdruck und Kanaele wie in der Baseline: so weit driftet der Heissdruck.
      expectedHotIfUnchanged: roundTo(params.targetHotPressure + tempDrift, 1),
      inWindow: expectedHot >= winLo && expectedHot <= winHi,
    };
  }

  return {
    available: true,
    compound,
    carClass: cls,
    compoundWindows: Object.fromEntries(
      Object.entries(base.compounds ?? {}).map(([c, v]) => [c, { target: v.targetHotPressure, window: v.hotPressureWindow }]),
    ),
    brakeDucts,
    psiPerDuctClick,
    targetHotPressure: params.targetHotPressure,
    hotPressureWindow: params.hotPressureWindow,
    psiPerDegC: k,
    tempWeights: { track: wTrack, air: wAir },
    referenceTemp: { air: ref.air, track: ref.track },
    requestedTemp: { air: airTemp, track: trackTemp },
    weightedDelta: roundTo(weightedDelta, 2),
    wheels,
  };
}
