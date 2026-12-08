/**
 * What part of the source shows at time t: the crop (or the whole frame), the
 * auto-zoom view inside it, then (for a different output shape in "fill" mode)
 * a window of that view in the output's shape that follows the zoom focus or
 * the cursor. Used by preview and export.
 */

import { FULL_VIEW, fillWindow, type NormRect } from "@/lib/export/aspect";
import { isFullFrame, zoomInCrop } from "@/lib/edit/regions";
import { cameraFor, followFocus, normalisedView, planRenders, type CameraPlan } from "@/lib/zoom/camera-plan";

export interface ViewPlan {
  camera: CameraPlan | null;
  /** Set for "fill" when the output's shape differs from the (cropped) source's. */
  fill: { ratio: number; sourceWidth: number; sourceHeight: number } | null;
  /** Part of the raw frame to keep; null = all of it. */
  crop?: NormRect | null;
}

export function viewPlanRenders(plan: ViewPlan): boolean {
  return planRenders(plan.camera) || plan.fill !== null || !isFullFrame(plan.crop ?? null);
}

export function viewAt(plan: ViewPlan, t: number): NormRect {
  const camera = plan.camera && plan.camera.active.length > 0 ? cameraFor(plan.camera, t) : null;
  const zoomView = camera ? normalisedView(camera) : FULL_VIEW;
  const crop = plan.crop && !isFullFrame(plan.crop) ? plan.crop : null;
  const view = crop ? zoomInCrop(zoomView, crop) : zoomView;
  if (!plan.fill) return view;
  const zoomed = camera && camera.scale > 1.0005;
  const focus = zoomed ? { x: camera.cx, y: camera.cy } : (followFocus(plan.camera, t) ?? { x: 0.5, y: 0.5 });
  return fillWindow(view, plan.fill.sourceWidth, plan.fill.sourceHeight, plan.fill.ratio, focus);
}
