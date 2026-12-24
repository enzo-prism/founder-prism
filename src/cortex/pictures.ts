// Turns painted portraits into pictures the renderer can build from points.
// Red is brightness, green is how much colour, blue is which colour.

const HEIGHT = 340;
/** Width over height of a single portrait. */
export const FACE = 1.2;
/** Width over height of a row of people. */
export const rowAspect = (people: number) => 0.52 + people * 0.52;

async function load(url: string) {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}

function ink(canvas: HTMLCanvasElement) {
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  const { width, height } = canvas;
  const picture = context.getImageData(0, 0, width, height);
  const { data } = picture;
  const light = new Float32Array(width * height);
  for (let i = 0; i < light.length; i++) light[i] = data[i * 4 + 1] / 255;
  // Every face gets the same range, however darkly it was painted. Bright
  // shirts lower down don't count.
  const sorted = light.filter((_, i) => i < light.length * 0.55 && Math.abs((i % width) / width - 0.5) < 0.3).sort();
  const white = Math.max(0.3, sorted[Math.floor(sorted.length * 0.975)]);
  const at = (x: number, y: number) =>
    light[Math.min(height - 1, Math.max(0, y)) * width + Math.min(width - 1, Math.max(0, x))];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      // Sharpen, lift the midtones and drop the backdrop to nothing.
      const soft = (at(x - 3, y) + at(x + 3, y) + at(x, y - 3) + at(x, y + 3)) / 4;
      const crisp = light[i] + (light[i] - soft) * 1.7;
      const edge = Math.min(1, x / (width * 0.1), (width - x) / (width * 0.1), (height - y) / (height * 0.26));
      const value = Math.pow(Math.max(0, crisp - 0.085) / (white - 0.085), 0.92) * edge;
      // Cyan where the light turns away on the left, magenta on the right.
      const slope = (at(x + 5, y) - at(x - 5, y)) * 2.6;
      data[i * 4] = Math.min(255, value * 255);
      data[i * 4 + 1] = Math.min(230, Math.max(0, Math.abs(slope) - 0.2) * 255);
      data[i * 4 + 2] = slope > 0 ? 0 : 255;
      data[i * 4 + 3] = 255;
    }
  }
  return picture;
}

export async function portrait(url: string) {
  const image = await load(url);
  const canvas = document.createElement("canvas");
  canvas.height = HEIGHT;
  canvas.width = Math.round(HEIGHT * FACE);
  const width = (HEIGHT / image.naturalHeight) * image.naturalWidth;
  canvas.getContext("2d")!.drawImage(image, (canvas.width - width) / 2, 0, width, HEIGHT);
  return ink(canvas);
}

/** People side by side, the middle one a little closer. */
export async function row(urls: string[]) {
  const images = await Promise.all(urls.map(load));
  const canvas = document.createElement("canvas");
  canvas.height = HEIGHT;
  canvas.width = Math.round(HEIGHT * rowAspect(urls.length));
  const context = canvas.getContext("2d")!;
  context.fillRect(0, 0, canvas.width, HEIGHT);
  context.globalCompositeOperation = "lighten";
  const middle = (urls.length - 1) / 2;
  const step = HEIGHT * 0.52;
  images.forEach((image, i) => {
    const far = Math.abs(i - middle);
    const height = HEIGHT * (1 - far * 0.09);
    const width = (height / image.naturalHeight) * image.naturalWidth;
    context.drawImage(image, canvas.width / 2 + (i - middle) * step - width / 2, HEIGHT - height, width, height);
  });
  return ink(canvas);
}
