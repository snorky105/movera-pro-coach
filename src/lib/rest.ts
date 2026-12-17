export type Rest = { exercise: string; endsAt: number };

let audio: AudioContext | undefined;

/** Va chiamata dentro un clic: i browser non lasciano suonare una pagina che nessuno ha toccato. */
export function unlockAudio() {
  try {
    audio ??= new AudioContext();
    void audio.resume();
  } catch {
    // Senza audio resta l'avviso a schermo.
  }
}

export function startRest(exercise: string, seconds: number): Rest {
  unlockAudio();
  return { exercise, endsAt: Date.now() + seconds * 1000 };
}

/** Bip e vibrazione, dove il dispositivo lo permette. */
export function alarm(beeps = 3) {
  navigator.vibrate?.(Array.from({ length: beeps * 2 - 1 }, (_, i) => (i % 2 ? 150 : 250)));
  if (!audio) return;
  for (let i = 0; i < beeps; i++) {
    const start = audio.currentTime + i * 0.35;
    const tone = audio.createOscillator();
    const volume = audio.createGain();
    volume.gain.value = 0.2;
    tone.frequency.value = 880;
    tone.connect(volume).connect(audio.destination);
    tone.start(start);
    tone.stop(start + 0.2);
  }
}
