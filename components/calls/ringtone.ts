/** Plays a ringtone until the returned function is called. Browsers keep it silent until the page has been clicked once. */
export function startRingtone(incoming: boolean): () => void {
  if (typeof AudioContext === 'undefined') return () => undefined;
  const context = new AudioContext();

  const beep = (frequency: number, delay: number, seconds: number) => {
    const oscillator = context.createOscillator();
    const volume = context.createGain();
    const start = context.currentTime + delay;
    oscillator.frequency.value = frequency;
    volume.gain.setValueAtTime(0, start);
    volume.gain.linearRampToValueAtTime(incoming ? 0.15 : 0.05, start + 0.03);
    volume.gain.setValueAtTime(incoming ? 0.15 : 0.05, start + seconds - 0.03);
    volume.gain.linearRampToValueAtTime(0, start + seconds);
    oscillator.connect(volume).connect(context.destination);
    oscillator.start(start);
    oscillator.stop(start + seconds);
  };
  const ring = () => {
    if (context.state !== 'running') return;
    if (incoming) [660, 880, 660, 880].forEach((frequency, index) => beep(frequency, index * 0.2, 0.18));
    else beep(440, 0, 1);
  };

  void context.resume().then(ring, () => undefined);
  const timer = setInterval(ring, incoming ? 2000 : 3000);
  return () => {
    clearInterval(timer);
    void context.close();
  };
}
