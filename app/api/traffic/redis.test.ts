import { execFile, spawn, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdtempSync, rmdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Real Redis scripts, two independently loaded handlers and synthetic traffic.
// No TCP listener and no credentials or network connections to a hosted store.
const run = promisify(execFile);
const childEnv = { NODE_ENV: process.env.NODE_ENV, PATH: process.env.PATH };
const endpoint = "https://sector-test.upstash.io";
const request = (lat = 37) => new Request(`http://localhost/api/traffic?lat=${lat}&lon=-122&radius=38`);
const aircraft = { ac: [{ hex: "ab1234", flight: "TEST", lat: 37, lon: -122 }] };
const upstream = vi.fn<typeof fetch>();
const prefix = "sector:{traffic}:v1:";
let directory: string;
let socket: string;
let server: ChildProcess;
let first: typeof import("./route").GET;
let second: typeof first;

async function redis(...args: string[]) {
  const { stdout } = await run("redis-cli", ["-s", socket, "--json", ...args], {
    env: childEnv, timeout: 2000, encoding: "utf8",
  });
  return JSON.parse(stdout);
}

describe.runIf(process.env.SECTOR_TEST_REDIS === "1")("private Redis traffic store", () => {
  beforeEach(async () => {
    directory = mkdtempSync(join(tmpdir(), "sector-"));
    socket = join(directory, "redis.sock");
    server = spawn("redis-server", [
      "--port", "0", "--unixsocket", socket, "--unixsocketperm", "700",
      "--save", "", "--appendonly", "no", "--dir", directory,
    ], { stdio: "ignore", env: childEnv });
    await once(server, "spawn");
    await vi.waitFor(() => expect(existsSync(socket)).toBe(true));
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubEnv("TRAFFIC_REDIS_REST_URL", endpoint);
    vi.stubEnv("TRAFFIC_REDIS_REST_TOKEN", "redis-only");
    vi.stubEnv("ADSB_LOL_API_KEY", "provider-only");
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      if (url !== endpoint) return upstream(url, init);
      const command = JSON.parse(String(init.body)).map(String);
      return Response.json({ result: await redis(...command) });
    });
    vi.resetModules();
    first = (await import("./route")).GET;
    vi.resetModules();
    second = (await import("./route")).GET;
  });

  afterEach(async () => {
    upstream.mockReset();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    if (server.pid && server.exitCode === null) {
      const closed = once(server, "close");
      server.kill("SIGTERM");
      await closed;
    }
    rmdirSync(directory);
  });

  it("atomically fills one shared snapshot and preserves the original observation time", async () => {
    upstream.mockImplementation(async () => Response.json(aircraft));
    const [a, b] = await Promise.all([first(request()), second(request())]);
    expect([a.status, b.status]).toEqual([200, 200]);
    const picture = await a.json();
    expect(picture.aircraft[0].callsign).toBe("TEST");
    expect(await b.json()).toEqual(picture);
    expect(upstream).toHaveBeenCalledOnce();
    const [url, init] = upstream.mock.calls[0];
    expect(url).toMatch(/^https:\/\/api\.adsb\.lol\//);
    expect(new Headers(init?.headers).get("x-api-key")).toBe("provider-only");
    expect(new Headers(init?.headers).has("authorization")).toBe(false);
    const keys: string[] = await redis("KEYS", prefix + "*");
    const cached = keys.find((key) => /:[a-f0-9]{64}$/.test(key))!;
    expect(JSON.parse(await redis("GET", cached))).toEqual(picture);
    expect(await redis("PTTL", cached)).toBeLessThanOrEqual(5000);
    expect(await redis("PTTL", cached)).toBeGreaterThan(0);
    expect((await second(request(38))).status).toBe(429);
    expect(upstream).toHaveBeenCalledOnce();
  });

  it("shares Retry-After and exponential backoff across different areas until recovery", async () => {
    upstream.mockResolvedValueOnce(new Response(null, { status: 429, headers: { "retry-after": "45" } }))
      .mockResolvedValueOnce(new Response(null, { status: 429 }))
      .mockResolvedValueOnce(Response.json(aircraft));
    expect((await first(request())).headers.get("retry-after")).toBe("45");
    expect((await second(request(39))).headers.get("retry-after")).toBe("45");
    expect(upstream).toHaveBeenCalledOnce();
    // Expire only this private gate and simulate cold starts between probes.
    await redis("DEL", prefix + "gate");
    vi.resetModules();
    const probe = (await import("./route")).GET;
    expect((await probe(request(39))).headers.get("retry-after")).toBe("60");
    await redis("DEL", prefix + "gate");
    vi.resetModules();
    const recovered = (await import("./route")).GET;
    expect((await recovered(request())).status).toBe(200);
    expect(await redis("EXISTS", prefix + "backoff")).toBe(0);
  });

  it("prevents a late owner overwriting a replacement after lease expiry", async () => {
    let release!: (result: Response) => void;
    upstream.mockImplementationOnce(() => new Promise((resolve) => { release = resolve; }))
      .mockResolvedValueOnce(Response.json(aircraft));
    const late = first(request());
    await vi.waitFor(() => expect(upstream).toHaveBeenCalledOnce());
    const ttl = await redis("PTTL", prefix + "owner");
    expect(ttl).toBeGreaterThan(8000);
    expect(ttl).toBeLessThanOrEqual(15000);
    await redis("DEL", prefix + "owner");
    expect((await second(request())).status).toBe(200);
    release(Response.json({ ac: [] }));
    expect((await late).status).toBe(503);
    expect((await (await first(request())).json()).aircraft[0].callsign).toBe("TEST");
    expect(upstream).toHaveBeenCalledTimes(2);
  });

  it("keeps a global reservation across areas and observes spacing after failure", async () => {
    let release!: (result: Response) => void;
    upstream.mockImplementationOnce(() => new Promise((resolve) => { release = resolve; }));
    const pending = first(request());
    await vi.waitFor(() => expect(upstream).toHaveBeenCalledOnce());
    expect((await second(request(38))).status).toBe(429);
    release(new Response(null, { status: 503 }));
    expect((await pending).status).toBe(502);
    expect(await redis("EXISTS", prefix + "owner")).toBe(0);
    expect(await redis("PTTL", prefix + "gate")).toBeGreaterThan(0);
    expect((await first(request(38))).status).toBe(429);
    expect(upstream).toHaveBeenCalledOnce();
  });
});
