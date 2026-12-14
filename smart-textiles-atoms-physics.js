// smart-textiles-atoms-physics.js — the laws the labs on /smart-textiles-atoms.html draw. Pure functions; no DOM.
// tools/smart-textiles/verify-atoms.mjs restates every one of them and compares, so a change here that is not a
// change in the physics fails the gate. Numbers and their sources: docs/atoms-to-electrons-accuracy.md.

export const K_B = 8.617e-5;                 // Boltzmann constant, eV per kelvin
export const ROOM_K = 300;
export const SI_GAP = 1.12;                  // eV at 300 K
export const SI_NI = 1e10;                   // intrinsic carriers per cm^3, silicon, 300 K
export const SI_ATOMS = 5e22;                // atoms per cm^3, silicon
export const METAL_N = 8.5e22;               // free electrons per cm^3, copper (8.47e28 per m^3)
const A = SI_NI / (ROOM_K ** 1.5 * Math.exp(-SI_GAP / (2 * K_B * ROOM_K)));

// Intrinsic carriers: n_i = A · T^1.5 · exp(−Eg / 2kT), scaled so silicon at 300 K gives 1e10 per cm^3.
export const intrinsic = (gap, T) => T <= 0 ? 0 : A * T ** 1.5 * Math.exp(-gap / (2 * K_B * T));

// The band-gap lab. gap 0 means the bands overlap: a metal, whose carrier count heat does not change.
// dope: 'none' | 'n' | 'p'; ppm: dopant atoms per million host atoms.
export function bandCalc(gap, T, dope = 'none', ppm = 0) {
  if (gap <= 0) return { metal: true, ni: METAL_N, n: METAL_N, p: 0, total: METAL_N, rel: METAL_N / (2 * SI_NI), verdict: 'conducts', N: 0 };
  const ni = intrinsic(gap, T), N = dope === 'none' ? 0 : ppm * 1e-6 * SI_ATOMS;
  const major = N / 2 + Math.sqrt((N / 2) ** 2 + ni * ni), minor = major > 0 ? ni * ni / major : 0;
  const n = dope === 'p' ? minor : major, p = dope === 'p' ? major : minor, total = n + p;
  return { metal: false, ni, N, n, p, total, rel: total / (2 * SI_NI), verdict: verdictOf(total) };
}
export const verdictOf = total => total >= 1e20 ? 'conducts' : total >= 1e8 ? 'a little, and it depends' : 'barely at all: an insulator';

// An electron falling across the gap gives off light of that energy: wavelength (nm) ≈ 1240 ÷ gap (eV).
export const wavelengthNm = gap => gap > 0 ? 1240 / gap : Infinity;
export const bandOf = nm => nm < 380 ? 'ultraviolet' : nm > 780 ? 'infrared' : 'visible';
// The colour of visible light, as sRGB (the usual piecewise approximation). Drawn only inside the lab's light
// element (data-light): real colour, as content (Eva's ruling R5).
export function lightRGB(nm) {
  if (!(nm >= 380 && nm <= 780)) return null;
  let r = 0, g = 0, b = 0;
  if (nm < 440) { r = (440 - nm) / 60; b = 1; } else if (nm < 490) { g = (nm - 440) / 50; b = 1; }
  else if (nm < 510) { g = 1; b = (510 - nm) / 20; } else if (nm < 580) { r = (nm - 510) / 70; g = 1; }
  else if (nm < 645) { r = 1; g = (645 - nm) / 65; } else r = 1;
  const k = nm < 420 ? 0.3 + 0.7 * (nm - 380) / 40 : nm > 700 ? 0.3 + 0.7 * (780 - nm) / 80 : 1;
  const c = v => Math.round(255 * (v * k) ** 0.8);
  return `rgb(${c(r)}, ${c(g)}, ${c(b)})`;
}

// Resistance against temperature, each relative to its own value at room temperature (293 K; the thermistor's
// datasheet reference is 298 K).
export const TCR_COPPER = 0.0039;            // per K
export const TCR_NICHROME = 1.25e-4;         // per K (Nikrothal 80: factor 1.01 at 100 °C)
export const THERM_B = 3380;                 // K, a common NTC B constant
export const TC_YBCO = 93;                   // K
export const RT = {
  metal: T => Math.max(0.02, 1 + TCR_COPPER * (T - 293)),
  nichrome: T => 1 + TCR_NICHROME * (T - 293),
  thermistor: T => Math.exp(THERM_B * (1 / T - 1 / 298)),
  super: T => T < TC_YBCO ? 0 : 0.3 * (1 + TCR_COPPER * (T - TC_YBCO)),   // illustrative normal state
};

// Resistivity of the wire in the collisions figure, Ω·m.
export const RHO = { copper: 1.68e-8, nichrome: 1.10e-6 };
export const rhoAt = (alloy, T) => alloy ? RHO.nichrome * (1 + TCR_NICHROME * (T - 293)) : RHO.copper * (1 + TCR_COPPER * (T - 293));

// No. 09's capacitive pad: 2 cm × 2 cm plates, 3 mm apart. C = ε0 εr A / d, in pF.
export const EPS0 = 8.854e-12;
export const EPS_R = { air: 1, polyester: 3, water: 80 };
export const capPF = epsR => EPS0 * epsR * 4e-4 / 3e-3 * 1e12;

// Electricity as electron movement (copper): random speed, drift at 1 A/mm², signal in a cable.
export const SPEEDS = { random: 1.57e6, drift: 7.4e-5, signal: 2e8 };   // m/s

// Material map: resistivity in Ω·m, a range [lo, hi] where it depends on the product. mech names the mechanism.
export const MATERIALS = [
  { name: 'Silver', rho: [1.59e-8], mech: 'metal' },
  { name: 'Copper', rho: [1.68e-8], mech: 'metal' },
  { name: 'Gold', rho: [2.44e-8], mech: 'metal' },
  { name: 'EGaIn', rho: [2.94e-7], mech: 'liquid' },
  { name: 'Stainless', rho: [7.2e-7], mech: 'alloy' },
  { name: 'Nichrome', rho: [1.10e-6], mech: 'alloy' },
  { name: 'Carbon fibre', rho: [1.5e-5], mech: 'semimetal' },
  { name: 'PEDOT:PSS', rho: [2.3e-6, 1e-2], mech: 'polymer' },
  { name: 'Carbon black mix', rho: [1e-2, 1e1], mech: 'composite' },
  { name: 'Pure silicon', rho: [3.2e3], mech: 'semiconductor' },
  { name: 'Nylon 6,6', rho: [1e9, 1e11], mech: 'insulator' },
  { name: 'PET film', rho: [1e16], mech: 'insulator' },
];
export const MECH = {
  metal: 'Metallic sea: one or two free electrons per atom.',
  liquid: 'A metal that is liquid: free electrons, no fixed grid.',
  alloy: 'A metal, but mixed atoms scatter the electrons.',
  semimetal: 'Graphite sheets: free electrons along each sheet, but few.',
  polymer: 'A conjugated chain, doped: holes passed along it. Processing moves it ten-thousandfold.',
  composite: 'Carbon islands in an insulator: it conducts only where they touch.',
  semiconductor: 'A 1.12 eV gap: heat frees very few electrons.',
  insulator: 'Every electron held in a bond: a wide gap.',
};
