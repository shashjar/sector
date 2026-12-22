// A single local take. Never mix with live radio or monitor the microphone.
// The output stays silent. Transfer the buffer once, even on a stop race.
class Readback extends AudioWorkletProcessor {
  constructor({ processorOptions: { seconds } }) {
    super();
    this.samples = new Float32Array(sampleRate * seconds);
    this.count = 0;
    this.port.onmessage = () => this.finish();
  }

  finish() {
    if (!this.samples) return;
    const take = this.samples.subarray(0, this.count);
    this.port.postMessage(take, [take.buffer]);
    this.samples = null;
  }

  process(inputs) {
    if (!this.samples) return false;
    const input = inputs[0]?.[0];
    if (input) {
      const count = Math.min(input.length, this.samples.length - this.count);
      this.samples.set(input.subarray(0, count), this.count);
      this.count += count;
      if (this.count === this.samples.length) this.finish();
    }
    return !!this.samples;
  }
}

registerProcessor("readback", Readback);
