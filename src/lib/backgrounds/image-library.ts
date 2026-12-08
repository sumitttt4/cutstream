/**
 * Image backdrops from the dither-assets library (github.com/designeraashish/ditther-assets),
 * bundled under /public/backgrounds/library at up to 1920 px. Each can be used
 * as a photo or dithered in the browser like an upload. Pure data and paths.
 */

export type ImageFinish = "dither" | "photo";

export interface LibraryImage {
  id: string;
  label: string;
}

export const LIBRARY_IMAGES: readonly LibraryImage[] = [
  { id: "daisy-hills", label: "Daisy hills" },
  { id: "cloud-sea", label: "Cloud sea" },
  { id: "galaxy", label: "Galaxy" },
  { id: "velvet", label: "Velvet" },
  { id: "red-mirror", label: "Red mirror" },
  { id: "green-dunes", label: "Green dunes" },
  { id: "earth", label: "Earth" },
  { id: "cactus-lake", label: "Cactus lake" },
  { id: "petal", label: "Petal" },
  { id: "rose-river", label: "Rose river" },
  { id: "monolith", label: "Monolith" },
  { id: "snow-dunes", label: "Snow dunes" },
  { id: "staircase", label: "Staircase" },
  { id: "archway", label: "Archway" },
  { id: "green-mound", label: "Green mound" },
  { id: "wanderer", label: "Wanderer" },
  { id: "glass-flower", label: "Glass flower" },
  { id: "glow-arch", label: "Glow arch" },
  { id: "coral-bloom", label: "Coral bloom" },
  { id: "carnation", label: "Carnation" },
  { id: "cotton-trees", label: "Cotton trees" },
  { id: "ridge", label: "Ridge" },
  { id: "blue-dome", label: "Blue dome" },
  { id: "pastel-planet", label: "Pastel planet" },
  { id: "rings", label: "Rings" },
  { id: "open-door", label: "Open door" },
  { id: "lily", label: "Lily" },
  { id: "chrome-flower", label: "Chrome flower" },
  { id: "spiral", label: "Spiral" },
  { id: "red-giant", label: "Red giant" },
  { id: "candy-hills", label: "Candy hills" },
];

/** How many show before "Show all". */
export const LIBRARY_PREVIEW_COUNT = 8;

export function libraryImage(id: string): LibraryImage | null {
  return LIBRARY_IMAGES.find((image) => image.id === id) ?? null;
}

export function libraryImageSrc(id: string): string {
  return `/backgrounds/library/${encodeURIComponent(id)}.jpg`;
}

export function libraryThumbSrc(id: string): string {
  return `/backgrounds/library/thumbs/${encodeURIComponent(id)}.jpg`;
}
