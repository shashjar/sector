/** Play only Sector's own mono PCM recordings. Prefer HTML audio for
 * pitch-preserving speed changes. Some browsers can capture audio through
 * Web Audio even when their separate media decoder is unavailable. */
export function createClipPlayer(url: string, speed: number, offset: number, ended: (failed: boolean) => void) {
  const audio = new Audio(url);
  audio.defaultPlaybackRate = speed;
  audio.playbackRate = speed;
  if (offset > 0) audio.currentTime = offset;
  let closed = false;
  let context: AudioContext | undefined;
  let source: AudioBufferSourceNode | undefined;
  let buffer: AudioBuffer | undefined;
  let started = 0;

  function position() {
    if (!context) return audio.currentTime;
    return source ? offset + (context.currentTime - started) * speed : offset;
  }

  function disconnect() {
    if (!source) return;
    source.onended = null;
    source.stop();
    source.disconnect();
    source = undefined;
  }

  function dispose() {
    if (closed) return;
    closed = true;
    audio.onended = audio.onerror = audio.onpause = null;
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
    disconnect();
    void context?.close().catch(() => {});
    buffer = undefined;
  }

  function finish(failed = false) {
    if (closed) return;
    dispose();
    ended(failed);
  }

  function playBuffer() {
    if (!context || !buffer || closed) return;
    disconnect();
    if (offset >= buffer.duration) return finish();
    source = context.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = speed;
    source.connect(context.destination);
    source.onended = () => finish();
    started = context.currentTime;
    source.start(0, offset);
  }

  async function fallback() {
    if (closed || context) return;
    audio.onpause = audio.onended = audio.onerror = null;
    offset = audio.currentTime || offset;
    audio.pause();
    try {
      context = new AudioContext();
      const [, data] = await Promise.all([
        context.resume(), fetch(url).then(response => response.arrayBuffer()),
      ]);
      if (closed) return;
      // Fixed 44-byte header from encodeWav. Decode signed little-endian
      // samples directly, avoiding another call to the failed decoder.
      const view = new DataView(data);
      const length = view.getUint32(40, true);
      if (!length || length % 2 || length + 44 !== data.byteLength) return finish(true);
      buffer = context.createBuffer(1, length / 2, view.getUint32(24, true));
      const mono = buffer.getChannelData(0);
      for (let i = 0; i < mono.length; i++) mono[i] = view.getInt16(44 + i * 2, true) / 32768;
      playBuffer();
    } catch {
      finish(true);
    }
  }

  return {
    play() {
      audio.onended = () => finish();
      audio.onpause = () => { if (!audio.error) finish(); };
      audio.onerror = () => void fallback();
      void audio.play().catch(error => {
        if (context || closed) return;
        if (audio.error || error?.name === "NotSupportedError") void fallback();
        else finish(true);
      });
    },
    get currentTime() { return position(); },
    pause() { finish(); },
    setSpeed(value: number) {
      if (speed === value || closed) return;
      if (context) {
        offset = position();
        started = context.currentTime;
        if (source) source.playbackRate.value = value;
      } else audio.playbackRate = value;
      speed = value;
    },
    seek(time: number) {
      if (closed) return;
      offset = time;
      if (context) playBuffer();
      else audio.currentTime = time;
    },
    dispose,
  };
}

export type ClipPlayer = ReturnType<typeof createClipPlayer>;
