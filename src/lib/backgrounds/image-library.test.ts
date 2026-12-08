import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { LIBRARY_IMAGES, libraryImage, libraryImageSrc, libraryThumbSrc } from "./image-library";

const PUBLIC = join(process.cwd(), "public");

describe("image library", () => {
  it("has unique ids and labels", () => {
    expect(new Set(LIBRARY_IMAGES.map((image) => image.id)).size).toBe(LIBRARY_IMAGES.length);
    expect(new Set(LIBRARY_IMAGES.map((image) => image.label)).size).toBe(LIBRARY_IMAGES.length);
  });

  it("ships every image and thumbnail", () => {
    for (const { id } of LIBRARY_IMAGES) {
      expect(existsSync(join(PUBLIC, libraryImageSrc(id))), id).toBe(true);
      expect(existsSync(join(PUBLIC, libraryThumbSrc(id))), id).toBe(true);
    }
  });

  it("looks images up by id", () => {
    expect(libraryImage("galaxy")?.label).toBe("Galaxy");
    expect(libraryImage("nope")).toBeNull();
  });
});
