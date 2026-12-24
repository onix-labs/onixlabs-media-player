/** Channels in a packed colour. */
const CHANNELS: number = 3;

/** Degrees in the colour wheel, and in each of its six sectors. */
const WHEEL_DEGREES: number = 360;
const SECTOR_DEGREES: number = 60;

/** Sectors in the wheel, and in half of it. */
const SECTORS: number = 6;
const HALF_SECTORS: number = 3;

/** Where each channel peaks on the wheel, in sectors: red, green, blue. */
const CHANNEL_PEAKS: readonly number[] = [0, 2, 4];

/**
 * Finds a colour's place on the wheel.
 *
 * @returns The hue in sectors, zero for a grey
 */
function hueOf(red: number, green: number, blue: number, highest: number, chroma: number): number {
  if (chroma === 0) return 0;
  if (highest === red) return (green - blue) / chroma;
  if (highest === green) return CHANNEL_PEAKS[1] + (blue - red) / chroma;
  return CHANNEL_PEAKS[2] + (red - green) / chroma;
}

/**
 * Turns every colour of a palette round the wheel.
 *
 * Keeping each colour's strongest and weakest channels where they were keeps its
 * saturation and lightness, so a dark-to-light ramp stays one.
 *
 * @param palette - Packed RGB bytes
 * @param degrees - How far to turn
 * @param output - Receives the turned colours, and is as long as the palette
 */
export function shiftHue(palette: Uint8Array, degrees: number, output: Uint8Array): void {
  const turn: number = (degrees % WHEEL_DEGREES) / SECTOR_DEGREES;

  for (let entry: number = 0; entry < palette.length; entry += CHANNELS) {
    const red: number = palette[entry];
    const green: number = palette[entry + 1];
    const blue: number = palette[entry + 2];
    const highest: number = Math.max(red, green, blue);
    const lowest: number = Math.min(red, green, blue);
    const chroma: number = highest - lowest;
    const hue: number = hueOf(red, green, blue, highest, chroma) + turn;

    for (let channel: number = 0; channel < CHANNELS; channel++) {
      const offset: number = (((hue - CHANNEL_PEAKS[channel]) % SECTORS) + SECTORS) % SECTORS;
      const distance: number = Math.min(offset, SECTORS - offset);
      const strength: number = Math.min(1, Math.max(0, HALF_SECTORS - 1 - distance));
      output[entry + channel] = Math.round(lowest + chroma * strength);
    }
  }
}
