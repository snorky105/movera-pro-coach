export type Rest = { exercise: string; endsAt: number };

let audio: AudioContext | undefined;

/** Va chiamata dentro un clic: i browser non lasciano suonare una pagina che nessuno ha toccato. */
export function startRest(exercise: string, seconds: number): Rest {
  try {
    audio ??= new AudioContext();
    void audio.resume();
  } catch {
    // Senza audio resta l'avviso a schermo.
  }
  return { exercise, endsAt: Date.now() + seconds * 1000 };
}

/** Tre bip e una vibrazione, dove il dispositivo lo permette. */
export function alarm() {
  navigator.vibrate?.([300, 150, 300]);
  if (!audio) return;
  for (const at of [0, 0.35, 0.7]) {
    const tone = audio.createOscillator();
    const volume = audio.createGain();
    volume.gain.value = 0.2;
    tone.frequency.value = 880;
    tone.connect(volume).connect(audio.destination);
    tone.start(audio.currentTime + at);
    tone.stop(audio.currentTime + at + 0.2);
  }
}
