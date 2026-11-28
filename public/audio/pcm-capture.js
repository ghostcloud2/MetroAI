const targetRate = 16_000;
const frameSamples = 640;

class PcmCapture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.remaining = sampleRate;
    this.sum = 0;
    this.frame = new DataView(new ArrayBuffer(frameSamples * 2));
    this.offset = 0;
  }

  process(inputs) {
    const channel = inputs[0]?.[0];
    if (!channel) return true;

    // Integer interval widths keep 44.1 and 48 kHz input aligned over time.
    for (const sample of channel) {
      let duration = targetRate;
      while (duration > 0) {
        const used = Math.min(duration, this.remaining);
        this.sum += sample * used;
        this.remaining -= used;
        duration -= used;
        if (this.remaining === 0) {
          const value = Math.max(-1, Math.min(1, this.sum / sampleRate));
          this.frame.setInt16(this.offset, value < 0 ? value * 32_768 : value * 32_767, true);
          this.offset += 2;
          this.sum = 0;
          this.remaining = sampleRate;
          if (this.offset === this.frame.byteLength) {
            this.port.postMessage(this.frame.buffer, [this.frame.buffer]);
            this.frame = new DataView(new ArrayBuffer(frameSamples * 2));
            this.offset = 0;
          }
        }
      }
    }
    return true;
  }
}

registerProcessor('metroai-pcm-capture', PcmCapture);
