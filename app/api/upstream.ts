const services = {
  traffic: "adsb.lol",
  trafficCache: "upstash",
  metar: "aviationweather.gov",
  taf: "aviationweather.gov",
  transcription: "ai-gateway",
  grounding: "ai-gateway",
};

// Never print the thrown value, its message, arbitrary provider codes or a
// request URL. Even a network error can include coordinates or credentials.
const networkCodes = new Set([
  "ECONNREFUSED", "ECONNRESET", "ENOTFOUND", "EAI_AGAIN", "ENETUNREACH",
  "EHOSTUNREACH", "EPIPE", "ETIMEDOUT", "UND_ERR_SOCKET", "UND_ERR_CONNECT_TIMEOUT",
  "UND_ERR_HEADERS_TIMEOUT", "UND_ERR_BODY_TIMEOUT", "CERT_HAS_EXPIRED",
  "UNABLE_TO_VERIFY_LEAF_SIGNATURE",
]);

function failureDetails(error: unknown) {
  // AI SDK retries keep the final failure in lastError. Node fetch often
  // wraps a network code inside cause. Bound traversal even for cyclic errors.
  for (let depth = 0; depth < 5 && error && typeof error === "object"; depth++) {
    if ("lastError" in error) {
      error = error.lastError;
      continue;
    }
    if (error instanceof Error && error.name === "AbortError") return null;
    if (error instanceof Error && error.name === "TimeoutError") return { code: "ETIMEDOUT" };
    if (error instanceof SyntaxError) return { code: "INVALID_RESPONSE" };
    const status = error instanceof Response ? error.status : "statusCode" in error && error.statusCode;
    if (typeof status === "number" && Number.isInteger(status) && status >= 100 && status <= 599) {
      return { status };
    }
    if ("code" in error && typeof error.code === "string" && networkCodes.has(error.code)) {
      return { code: error.code };
    }
    error = "cause" in error && error.cause;
  }
  return { code: "UNKNOWN" };
}

// Only log Gateway model IDs from server configuration, never provider output.
function modelId(model: string) {
  const key = process.env.AI_GATEWAY_API_KEY?.trim();
  if (key && model.includes(key)) return "redacted";
  return /^[a-z0-9_-]{1,32}\/[a-z0-9._-]{1,96}$/i.test(model) ? model : "unrecognized";
}

/**
 * One monitor per operation in a warm server instance. Only an actual
 * successful upstream reply ends the outage. Older in-flight requests must
 * not reopen or clear it when they finish out of order.
 */
export function monitorUpstream(operation: keyof typeof services, model?: string) {
  let sequence = 0;
  let latest = 0;
  let outage = false;

  return function begin() {
    const id = ++sequence;
    const started = performance.now();
    return {
      success() {
        if (id <= latest) return;
        latest = id;
        outage = false;
      },
      failure(error: unknown, signal?: AbortSignal) {
        if (id <= latest || signal?.aborted) return;
        const details = failureDetails(error);
        if (!details) return;
        latest = id;
        if (outage) return;
        outage = true;
        console.warn("[upstream] request failed", {
          service: services[operation],
          operation,
          elapsedMs: Math.round(performance.now() - started),
          ...(model !== undefined && { model: modelId(model) }),
          ...details,
          timedOut: details.status === 408 || details.status === 504 ||
            details.code === "ETIMEDOUT" || details.code?.endsWith("_TIMEOUT") === true,
          rateLimited: details.status === 429,
        });
      },
    };
  };
}
