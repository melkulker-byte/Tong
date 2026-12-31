// Turns the microphone into 16 kHz, 16-bit pieces for the recap. Runs on the audio thread.
class Recorder extends AudioWorkletProcessor {
	constructor() {
		super();
		this.step = sampleRate / 16000;
		this.size = 32000; // 2 seconds
		this.out = new Int16Array(this.size);
		this.n = 0;
		this.sum = 0;
		this.count = 0;
		this.left = this.step;
		this.on = true;
		this.port.onmessage = () => { this.flush(); this.port.postMessage('done'); this.on = false; };
	}
	flush() {
		if (!this.n) return;
		const part = this.out.slice(0, this.n);
		this.port.postMessage({ pcm: part.buffer, ms: this.n / 16 }, [part.buffer]);
		this.n = 0;
	}
	process([input]) {
		const x = input[0];
		if (!x) return this.on;
		// Average the samples that fall into each 1/16000 of a second.
		for (const v of x) {
			this.sum += v;
			this.count++;
			if (--this.left <= 0) {
				this.left += this.step;
				const s = Math.max(-1, Math.min(1, this.sum / this.count));
				this.out[this.n++] = s * 32767;
				this.sum = this.count = 0;
				if (this.n === this.size) this.flush();
			}
		}
		return this.on;
	}
}
registerProcessor('recorder', Recorder);
