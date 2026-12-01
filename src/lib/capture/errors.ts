export type CaptureErrorCode = "dismissed" | "denied" | "unavailable" | "failed";

export class CaptureError extends Error {
  readonly code: CaptureErrorCode;

  constructor(message: string, code: CaptureErrorCode) {
    super(message);
    this.name = "CaptureError";
    this.code = code;
  }
}

export function captureErrorMessage(error: unknown): string {
  if (error instanceof CaptureError) return error.message;
  if (error instanceof DOMException) return domMessage(error);
  if (error instanceof Error && error.message) return error.message;
  return "Capture failed.";
}

function domMessage(error: DOMException): string {
  switch (error.name) {
    case "AbortError":
      return "Screen sharing was dismissed.";
    case "NotAllowedError":
      return "Permission was denied.";
    case "NotFoundError":
      return "No capture device was found.";
    case "NotReadableError":
      return "The capture device could not be read.";
    case "SecurityError":
      return "Capture needs localhost or https.";
    case "NotSupportedError":
      return "This browser cannot capture that source.";
    default:
      return error.message || "Capture failed.";
  }
}
