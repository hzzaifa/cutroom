const HEADER_SIZE = 44;
const CHANNELS = 2;
const BYTES_PER_SAMPLE = 2;
const FRAME_SIZE = CHANNELS * BYTES_PER_SAMPLE;

/** 16-bit stereo. */
export function encodeWav(
  [left, right]: readonly [Float32Array, Float32Array],
  sampleRate: number,
  gain = 1,
): Uint8Array {
  const dataSize = left.length * FRAME_SIZE;
  const bytes = new Uint8Array(HEADER_SIZE + dataSize);
  const view = new DataView(bytes.buffer);
  const writeText = (offset: number, text: string) =>
    bytes.set(new TextEncoder().encode(text), offset);

  writeText(0, "RIFF");
  view.setUint32(4, HEADER_SIZE - 8 + dataSize, true);
  writeText(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, CHANNELS, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * FRAME_SIZE, true);
  view.setUint16(32, FRAME_SIZE, true);
  view.setUint16(34, BYTES_PER_SAMPLE * 8, true);
  writeText(36, "data");
  view.setUint32(40, dataSize, true);

  for (let index = 0; index < left.length; index++) {
    const offset = HEADER_SIZE + index * FRAME_SIZE;
    view.setInt16(offset, (left[index] ?? 0) * gain * 32767, true);
    view.setInt16(offset + BYTES_PER_SAMPLE, (right[index] ?? 0) * gain * 32767, true);
  }
  return bytes;
}

/** In pieces: a function call can't take millions of arguments. */
const PIECE = 32_768;

export function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += PIECE) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + PIECE));
  }
  return btoa(binary);
}
