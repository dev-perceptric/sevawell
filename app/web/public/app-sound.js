/** Turns the microphone's sound into the 16 kHz numbers that live transcription takes, 50 ms at a time. */
const RATE = 16000;
const SIZE = 800;

class Sound extends AudioWorkletProcessor {
  constructor() {
    super();
    this.step = sampleRate / RATE;
    this.at = 0; // how far into the next output sample we are, in input samples
    this.sum = 0;
    this.count = 0;
    this.out = new Int16Array(SIZE);
    this.filled = 0;
  }

  process([input]) {
    const channel = input[0];
    if (!channel) return true;
    for (const sample of channel) {
      // Averaging what falls into one output sample also removes what 16 kHz cannot hold.
      this.sum += sample;
      this.count += 1;
      this.at += 1;
      if (this.at < this.step) continue;
      this.at -= this.step;
      const value = Math.max(-1, Math.min(1, this.sum / this.count));
      this.sum = 0;
      this.count = 0;
      this.out[this.filled] = value * 32767;
      this.filled += 1;
      if (this.filled === SIZE) {
        this.port.postMessage(this.out.buffer, [this.out.buffer]);
        this.out = new Int16Array(SIZE);
        this.filled = 0;
      }
    }
    return true;
  }
}
registerProcessor('sevawell-sound', Sound);
