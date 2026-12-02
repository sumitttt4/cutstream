/**
 * What part of the source shows at time t: the auto-zoom view, then (for a
 * different output shape in "fill" mode) a crop of that view in the output's
 * shape that follows the zoom focus or the cursor. Used by preview and export.
 */

import { FULL_VIEW, fillWindow, type NormRect } from "@/lib/export/aspect";
import { cameraFor, followFocus, normalisedView, planRenders, type CameraPlan } from "@/lib/zoom/camera-plan";

export interface ViewPlan {
  camera: CameraPlan | null;
  /** Set for "fill" when the output's shape differs from the source's. */
  fill: { ratio: number; sourceWidth: number; sourceHeight: number } | null;
}

export function viewPlanRenders(plan: ViewPlan): boolean {
  return planRenders(plan.camera) || plan.fill !== null;
}

export function viewAt(plan: ViewPlan, t: number): NormRect {
  const camera = plan.camera && plan.camera.active.length > 0 ? cameraFor(plan.camera, t) : null;
  const view = camera ? normalisedView(camera) : FULL_VIEW;
  if (!plan.fill) return view;
  const zoomed = camera && camera.scale > 1.0005;
  const focus = zoomed ? { x: camera.cx, y: camera.cy } : (followFocus(plan.camera, t) ?? { x: 0.5, y: 0.5 });
  return fillWindow(view, plan.fill.sourceWidth, plan.fill.sourceHeight, plan.fill.ratio, focus);
}
