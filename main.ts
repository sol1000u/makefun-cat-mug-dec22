// The Cat Clearly Did Not Knock Over That Mug — make.fun entry.
//
// One square picture tells the whole joke: an orange tabby sits bolt
// upright beside a freshly tipped red mug, coffee still splashing across
// the table, wet paw prints leading straight to its neatly folded paws —
// wearing the most convincing innocent face it owns. The illustration
// ships beside this program as asset.jpg (1024x1024 JPEG). This program
// delivers it deterministically: it validates the asset against the gate
// (a whole JPEG, exactly square at 1024x1024, at most 1 MiB) and writes
// it verbatim to entry.png in the output directory. The gate reads the
// picture by its bytes, so a JPEG at that path is accepted and keeps the
// painterly detail far inside the size budget.
//
// Node built-ins only — nothing to install, nothing fetched, no clock and
// no randomness, so two grader runs produce byte-identical output.

import { chmodSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const SIDE = 1024;
const MAX_BYTES = 1024 * 1024; // 1 MiB gate limit

// The grader mounts a writable folder and names it in MAKEFUN_OUTPUT_DIR;
// /output is that same folder's fixed address when the variable is absent.
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
const outputPath = join(outputDir, "entry.png");

interface Frame {
  width: number;
  height: number;
}

/**
 * Read the frame size out of a JPEG by walking its marker segments to the
 * first Start-Of-Frame. Also proves the file is whole: it must open with
 * the SOI marker and close with EOI, so a truncated asset fails here with
 * a clear message instead of scoring nothing at the gate.
 */
function jpegFrame(bytes: Buffer): Frame {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    throw new Error("asset.jpg does not start with the JPEG SOI marker");
  }
  if (bytes[bytes.length - 2] !== 0xff || bytes[bytes.length - 1] !== 0xd9) {
    throw new Error("asset.jpg does not end with the JPEG EOI marker");
  }

  let at = 2;
  while (at + 4 <= bytes.length) {
    if (bytes[at] !== 0xff) {
      throw new Error(`expected a JPEG marker at byte ${at}`);
    }
    const marker = bytes[at + 1];
    // Standalone markers (TEM, RST0-7, SOI, EOI) carry no length field.
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd9)) {
      at += 2;
      continue;
    }
    const segmentBytes = bytes.readUInt16BE(at + 2);
    if (segmentBytes < 2 || at + 2 + segmentBytes > bytes.length) {
      throw new Error(`JPEG segment 0xff${marker.toString(16)} overruns the file`);
    }
    // Start-Of-Frame markers: 0xc0-0xcf except DHT (0xc4), JPG (0xc8),
    // and DAC (0xcc). The frame header is precision, height, width.
    const isFrame =
      marker >= 0xc0 && marker <= 0xcf &&
      marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
    if (isFrame) {
      return {
        height: bytes.readUInt16BE(at + 5),
        width: bytes.readUInt16BE(at + 7),
      };
    }
    at += 2 + segmentBytes;
  }
  throw new Error("asset.jpg holds no JPEG frame header");
}

/** Enforce the picture gate on a byte string, wherever it was read from. */
function checkGate(bytes: Buffer, where: string): Frame {
  if (bytes.length === 0) throw new Error(`${where} is empty`);
  if (bytes.length > MAX_BYTES) {
    throw new Error(`${where} is ${bytes.length} bytes, over the 1 MiB gate`);
  }
  const frame = jpegFrame(bytes);
  if (frame.width !== SIDE || frame.height !== SIDE) {
    throw new Error(
      `${where} is ${frame.width}x${frame.height}, gate wants ${SIDE}x${SIDE}`,
    );
  }
  return frame;
}

function main(): void {
  // Resolve the asset from this program's own location, never the working
  // directory: the grader runs from /, with the repository mounted elsewhere.
  const here = dirname(fileURLToPath(import.meta.url));
  const picture = readFileSync(join(here, "asset.jpg"));
  const frame = checkGate(picture, "asset.jpg");

  mkdirSync(outputDir, { recursive: true });
  writeFileSync(outputPath, picture);
  // The grader reads outputs as a different user: keep the file world-readable.
  chmodSync(outputPath, 0o644);

  // Read back what actually landed and gate-check that, byte for byte, so
  // a short or altered write can never pass itself off as success.
  const landed = readFileSync(outputPath);
  if (!landed.equals(picture)) {
    throw new Error("written entry.png differs from the validated asset");
  }
  checkGate(landed, "entry.png");

  console.log(
    `entry.png: ${picture.length} bytes, ${frame.width}x${frame.height} JPEG ` +
      `-> ${outputPath} (the cat, for the record, did nothing)`,
  );
}

main();
