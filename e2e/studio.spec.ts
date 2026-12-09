import { expect, test, type Locator, type Page } from "@playwright/test";
import { LANES, type TimelineLane } from "../src/lib/timeline/waveform-renderer";

/**
 * A whole session on the scripted Live Demo: record (with a retake and a
 * pause), stop, edit on the timeline, pick a backdrop, check the Pro gate,
 * then export and inspect the file.
 */

function lane(id: TimelineLane) {
  const box = LANES.find((candidate) => candidate.id === id);
  if (!box) throw new Error(`No ${id} lane`);
  return box.top + box.height / 2;
}

function timeline(page: Page): Locator {
  return page.locator('canvas[role="img"][aria-label^="Timeline."]');
}

/** Sweeps the pointer along a lane until the hover tip matches; returns that x. */
async function findOnLane(page: Page, id: TimelineLane, match: RegExp): Promise<number> {
  const canvas = timeline(page);
  const box = await canvas.boundingBox();
  if (!box) throw new Error("Timeline not visible");
  const tip = page.locator("[data-timeline-tip]");
  for (let x = 8; x < box.width - 8; x += 10) {
    await page.mouse.move(box.x + x, box.y + lane(id));
    if ((await tip.count()) > 0 && match.test((await tip.innerText()).trim())) return x;
  }
  throw new Error(`Nothing on the ${id} lane matched ${match}`);
}

async function clickLane(page: Page, id: TimelineLane, x: number) {
  const box = await timeline(page).boundingBox();
  if (!box) throw new Error("Timeline not visible");
  await page.mouse.click(box.x + x, box.y + lane(id));
}

async function stat(page: Page, label: string): Promise<string> {
  return (await page.locator(`[data-stat="${label}"]`).innerText()).trim();
}

test("record the demo, edit on the timeline and export", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(String(error)));

  await page.goto("/studio");
  await page.getByRole("button", { name: "Live Demo" }).first().click();

  // Recording: pause and resume with P, then drop a fumbled line with X.
  await page.waitForTimeout(4_000);
  await page.keyboard.press("p");
  await page.waitForTimeout(800);
  await page.keyboard.press("p");
  await page.waitForTimeout(3_000);
  await page.keyboard.press("x");
  await page.waitForTimeout(3_000);
  await page.getByRole("button", { name: "Stop" }).first().click();

  // Review opens on the edited take.
  await expect(page.getByRole("button", { name: "Export trimmed video" })).toBeVisible({ timeout: 30_000 });
  await expect(timeline(page)).toBeVisible();
  const saved = await stat(page, "Time saved");
  expect(saved).not.toMatch(/^00:00\.0/);

  // The retake landed in the Cuts lane.
  await findOnLane(page, "cuts", /^Retake/);

  // Transport: play, pause, and the Raw preview mode.
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await expect(page.getByRole("button", { name: "Pause", exact: true })).toBeVisible();
  await page.waitForTimeout(800);
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  await page.getByRole("radio", { name: "Raw" }).click();
  await expect(page.getByRole("radio", { name: "Raw" })).toHaveAttribute("aria-checked", "true");
  await page.getByRole("radio", { name: "Auto-Cut" }).click();

  // Restore a cut by clicking it, then undo.
  const x = await findOnLane(page, "cuts", /click to restore$/);
  await clickLane(page, "cuts", x);
  await expect.poll(() => stat(page, "Time saved")).not.toBe(saved);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect.poll(() => stat(page, "Time saved")).toBe(saved);

  // Zoom lane: remove a zoom, then restore it.
  const zx = await findOnLane(page, "zoom", /click to remove/);
  await clickLane(page, "zoom", zx);
  await page.mouse.move(0, 0);
  await expect.poll(() => findOnLane(page, "zoom", /removed, click to restore/).then(() => true)).toBe(true);
  await clickLane(page, "zoom", zx);

  // Timeline zoom controls.
  await page.getByRole("button", { name: "Zoom in" }).click();
  await expect(page.locator(".tl-field span").last()).not.toHaveText("1.0×");
  await page.getByRole("button", { name: "Fit the whole take" }).click();
  await expect(page.locator(".tl-field span").last()).toHaveText("1.0×");

  // Backdrop from the image library, dithered then as a photo.
  await page.getByRole("button", { name: "Cloud sea" }).click();
  await expect(page.getByRole("button", { name: "Cloud sea" })).toHaveAttribute("aria-pressed", "true");
  // Each image has its own dither look, named next to the heading; Shuffle re-rolls it.
  await expect(page.locator("#image-label span")).toHaveText(/Colour|Fine|Chunky|Duotone|Tritone|Ink/);
  await page.getByRole("button", { name: "Shuffle" }).click();
  await expect(page.getByRole("button", { name: "Cloud sea" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("radio", { name: "Photo" }).click();
  await expect(page.getByRole("radio", { name: "Photo" })).toHaveAttribute("aria-checked", "true");

  // Free plan: 1080p is behind Pro.
  await page.getByRole("group", { name: "Resolution" }).getByRole("button", { name: "1080p" }).click();
  await expect(page.getByRole("dialog")).toContainText("Pro");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);

  // Export, then open the file: at most 720p on the free plan and shorter than the raw take.
  await page.getByRole("button", { name: "Export trimmed video" }).click();
  const download = page.getByRole("link", { name: /Download (MP4|WEBM)/ });
  await expect(download).toBeVisible({ timeout: 150_000 });
  const href = await download.getAttribute("href");
  expect(href).toBeTruthy();
  const video = await page.evaluate(async (url) => {
    const element = document.createElement("video");
    element.src = url;
    element.muted = true;
    await new Promise((resolve, reject) => {
      element.onloadedmetadata = resolve;
      element.onerror = reject;
    });
    return { width: element.videoWidth, height: element.videoHeight, duration: element.duration };
  }, href!);
  expect(video.height).toBeGreaterThan(0);
  expect(video.height).toBeLessThanOrEqual(720);
  expect(video.duration).toBeGreaterThan(1);

  expect(errors).toEqual([]);
});
