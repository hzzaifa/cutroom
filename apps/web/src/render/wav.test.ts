import { expect, test } from "vitest";
import { encodeWav, toBase64 } from "./wav.ts";

test("a sound becomes 16-bit stereo, left before right", () => {
  const bytes = encodeWav([new Float32Array([0, 1]), new Float32Array([0, -1])], 48_000);
  const view = new DataView(bytes.buffer);
  expect(new TextDecoder().decode(bytes.subarray(0, 4))).toBe("RIFF");
  expect(view.getUint32(24, true)).toBe(48_000);
  expect(view.getUint32(40, true)).toBe(8);
  expect([48, 50].map((offset) => view.getInt16(offset, true))).toEqual([32_767, -32_767]);
});

test("a sound that is longer than one piece survives base64", () => {
  const bytes = Uint8Array.from({ length: 100_000 }, (_, index) => index % 251);
  expect(Buffer.from(toBase64(bytes), "base64").equals(bytes)).toBe(true);
});
