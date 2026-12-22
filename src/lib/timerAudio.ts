type TimerCue = "start" | "countdown" | "work" | "rest" | "complete";

let audioContext: AudioContext | null = null;

function getAudioContext() {
  if (audioContext) return audioContext;
  const AudioContextClass =
    window.AudioContext ||
    (window as typeof window & { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioContextClass) return null;
  audioContext = new AudioContextClass();
  return audioContext;
}

function tone(
  context: AudioContext,
  frequency: number,
  startsIn: number,
  duration: number,
  volume = 0.3,
  oscillatorType: OscillatorType = "square",
) {
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  const start = context.currentTime + startsIn;
  const end = start + duration;

  oscillator.type = oscillatorType;
  oscillator.frequency.setValueAtTime(frequency, start);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, end);
  oscillator.connect(gain);
  gain.connect(context.destination);
  oscillator.start(start);
  oscillator.stop(end + 0.02);
}

export async function playTimerCue(cue: TimerCue) {
  try {
    const context = getAudioContext();
    if (!context) return;
    if (context.state === "suspended") await context.resume();

    if (cue === "countdown") tone(context, 1040, 0, 0.16, 0.34);
    if (cue === "start" || cue === "work") {
      tone(context, 740, 0, 0.18, 0.36);
      tone(context, 1120, 0.22, 0.3, 0.4);
    }
    if (cue === "rest") {
      tone(context, 680, 0, 0.18, 0.34);
      tone(context, 420, 0.22, 0.32, 0.38);
    }
    if (cue === "complete") {
      tone(context, 760, 0, 0.2, 0.4);
      tone(context, 980, 0.25, 0.2, 0.4);
      tone(context, 1240, 0.5, 0.55, 0.44);
    }

    if ("vibrate" in navigator) {
      navigator.vibrate(cue === "complete" ? [180, 90, 180, 90, 320] : cue === "countdown" ? 100 : [120, 60, 180]);
    }
  } catch {
    // Le chronomètre reste utilisable si le navigateur bloque l'audio.
  }
}
