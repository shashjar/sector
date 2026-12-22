import { channel } from "node:diagnostics_channel";
import { findFeed } from "@/lib/feeds";

/**
 * Proxy a LiveATC feed.
 */

const UPSTREAM = "https://d.liveatc.net";
const USER_AGENT = "Sector/0.1 (non-commercial personal project; +https://sector-sandy.vercel.app)";

export const maxDuration = 300;

export async function GET(
  request: Request,
  { params }: { params: Promise<{ mount: string }> },
) {
  const { mount } = await params;
  const feed = findFeed(mount);

  if (!feed) {
    return Response.json({ error: "unknown feed" }, { status: 404 });
  }

  const startedAt = Date.now();
  let url = new URL(`${UPSTREAM}/${feed.mount}`);
  let stage = "fetch";
  // Temporary diagnostics for the handshake. Never inspect headers or bodies.
  const events: string[] = [];
  const unsubscribe = [
    "request:create", "client:beforeConnect", "client:connected",
    "client:connectError", "client:sendHeaders", "request:headers", "request:error",
  ].map((name) => {
    const stream = channel("undici:" + name);
    const capture = (message: unknown) => {
      const info = message as {
        request?: { origin?: string; path?: string };
        connectParams?: { hostname?: string };
        socket?: { authorized?: boolean };
      };
      if (info.request?.origin === url.origin && info.request.path === url.pathname + url.search ||
          info.connectParams?.hostname === url.hostname) {
        events.push(url.hostname + " " + name + (info.socket?.authorized ? " TLS verified" : ""));
      }
    };
    stream.subscribe(capture);
    return () => stream.unsubscribe(capture);
  });
  try {
    // Temporary diagnostic: separate the directory lookup from the audio host.
    let upstream: Response;
    for (let hop = 0; ; hop++) {
      upstream = await fetch(url.href, {
        headers: { "user-agent": USER_AGENT },
        signal: request.signal,
        cache: "no-store",
        redirect: "manual",
      });
      if (![301, 302, 303, 307, 308].includes(upstream.status)) break;
      void upstream.body?.cancel().catch(() => {});
      const location = upstream.headers.get("location");
      if (!location || hop >= 3) throw new Error("Invalid stream redirect");
      const next = new URL(location, url);
      if (next.protocol !== "https:" || !next.hostname.endsWith(".liveatc.net") ||
          next.username || next.password || next.port) {
        throw new Error("Unexpected stream destination");
      }
      url = next;
      stage = "redirected fetch";
    }
    stage = "response";

    if (!upstream.ok || !upstream.body) {
      console.warn("[stream] LiveATC returned no audio", {
        mount,
        status: upstream.status,
        host: url.hostname,
        elapsedMs: Date.now() - startedAt,
      });
      // A listed feed answering 404 is offline, not broken. Volunteer receivers
      // go down, and the interface says so rather than reporting a failure.
      return Response.json(
        { error: "feed offline", mount: feed.mount, label: feed.label },
        { status: 503 },
      );
    }

    return new Response(upstream.body, {
      headers: {
        "content-type": upstream.headers.get("content-type") ?? "audio/mpeg",
        "cache-control": "no-store",
        // Surfaced so the client can show what LiveATC calls this receiver
        // rather than only what our catalog calls it.
        "x-feed-label": upstream.headers.get("icy-name") ?? feed.label,
      },
    });
  } catch (error) {
    // The client going away aborts the upstream fetch; that is the normal end
    // of a stream, not a failure worth reporting.
    if (error instanceof DOMException && error.name === "AbortError") {
      return new Response(null, { status: 499 });
    }
    // Node's fetch wraps DNS, TCP and TLS errors in TypeError("fetch failed").
    // Keep the cause in server logs and keep the public error generic.
    const cause = error instanceof Error ? error.cause : undefined;
    console.error("[stream] LiveATC request failed", {
      mount,
      stage,
      host: url.hostname,
      events,
      elapsedMs: Date.now() - startedAt,
      error: error instanceof Error ? error.message : "unknown error",
      cause: cause instanceof Error ? cause.message : undefined,
      code: (cause as NodeJS.ErrnoException | undefined)?.code,
    });
    return Response.json({ error: "feed unreachable" }, { status: 502 });
  } finally {
    for (const stop of unsubscribe) stop();
  }
}
