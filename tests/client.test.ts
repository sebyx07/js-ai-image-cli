import { afterEach, beforeEach, describe, expect, it, mock } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { AIImageClient } from "../src/client";
import { APIError, TimeoutError } from "../src/errors";

const TEST_API_KEY = "sk_test_1234567890";
const BASE_URL = "https://api.kubeez.com";

function mockFetchResponse(data: unknown, status = 200) {
  return mock(() =>
    Promise.resolve({
      ok: status >= 200 && status < 300,
      status,
      json: () => Promise.resolve(data),
      text: () => Promise.resolve(JSON.stringify(data)),
    }),
  );
}

describe("AIImageClient", () => {
  let originalFetch: typeof globalThis.fetch;

  beforeEach(() => {
    originalFetch = globalThis.fetch;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("should create client with api key", () => {
    const client = new AIImageClient({ apiKey: TEST_API_KEY });
    expect(client).toBeDefined();
  });

  it("should create client with custom base url", () => {
    const client = new AIImageClient({ apiKey: TEST_API_KEY, baseUrl: "https://custom.api.com" });
    expect(client).toBeDefined();
  });

  it("should send default headers (User-Agent, X-Client)", async () => {
    const mockData = { models: [] };
    globalThis.fetch = mockFetchResponse(mockData) as unknown as typeof fetch;

    const client = new AIImageClient({ apiKey: TEST_API_KEY });
    await client.getModels();

    expect(globalThis.fetch).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        headers: expect.objectContaining({
          "User-Agent": expect.stringContaining("ai-image-cli/"),
          "X-Client": "ai-image-cli",
          "X-Client-Version": expect.any(String),
        }),
      }),
    );
  });

  it("should merge custom headers from constructor", async () => {
    const mockData = { models: [] };
    globalThis.fetch = mockFetchResponse(mockData) as unknown as typeof fetch;

    const client = new AIImageClient({
      apiKey: TEST_API_KEY,
      headers: { "X-Custom": "my-app", "X-Request-Id": "abc-123" },
    });
    await client.getModels();

    expect(globalThis.fetch).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        headers: expect.objectContaining({
          "X-Custom": "my-app",
          "X-Request-Id": "abc-123",
          "X-API-Key": TEST_API_KEY,
        }),
      }),
    );
  });

  describe("getModels", () => {
    it("should fetch models without filter", async () => {
      const mockData = { models: [{ model_id: "model-1", display_name: "Test Model", model_type: "image" }] };
      globalThis.fetch = mockFetchResponse(mockData) as unknown as typeof fetch;

      const client = new AIImageClient({ apiKey: TEST_API_KEY });
      const result = await client.getModels();

      expect(result).toEqual(mockData);
      expect(globalThis.fetch).toHaveBeenCalledWith(
        `${BASE_URL}/v1/models`,
        expect.objectContaining({
          headers: expect.objectContaining({ "X-API-Key": TEST_API_KEY }),
        }),
      );
    });

    it("should fetch models with type filter", async () => {
      const mockData = { models: [] };
      globalThis.fetch = mockFetchResponse(mockData) as unknown as typeof fetch;

      const client = new AIImageClient({ apiKey: TEST_API_KEY });
      await client.getModels("image");

      expect(globalThis.fetch).toHaveBeenCalledWith(`${BASE_URL}/v1/models?model_type=image`, expect.anything());
    });
  });

  describe("generateMedia", () => {
    it("should send generate media request", async () => {
      const mockData = { generation_id: "gen-123", status: "pending" };
      globalThis.fetch = mockFetchResponse(mockData) as unknown as typeof fetch;

      const client = new AIImageClient({ apiKey: TEST_API_KEY });
      const result = await client.generateMedia({
        prompt: "a beautiful sunset",
        model: "flux-schnell",
      });

      expect(result).toEqual(mockData);
      expect(globalThis.fetch).toHaveBeenCalledWith(
        `${BASE_URL}/v1/generate/media`,
        expect.objectContaining({
          method: "POST",
        }),
      );
    });
  });

  describe("getMediaStatus", () => {
    it("should fetch media generation status", async () => {
      const mockData = { id: "gen-123", status: "completed", outputs: [{ url: "https://example.com/image.png" }] };
      globalThis.fetch = mockFetchResponse(mockData) as unknown as typeof fetch;

      const client = new AIImageClient({ apiKey: TEST_API_KEY });
      const result = await client.getMediaStatus("gen-123");

      expect(result).toEqual(mockData);
      expect(globalThis.fetch).toHaveBeenCalledWith(`${BASE_URL}/v1/generate/media/gen-123`, expect.anything());
    });
  });

  describe("generateMusic", () => {
    it("should send generate music request", async () => {
      const mockData = { generation_id: "music-123", status: "pending" };
      globalThis.fetch = mockFetchResponse(mockData) as unknown as typeof fetch;

      const client = new AIImageClient({ apiKey: TEST_API_KEY });
      const result = await client.generateMusic({
        prompt: "upbeat electronic track",
        instrumental: true,
        model: "V5",
      });

      expect(result).toEqual(mockData);
    });
  });

  describe("getMusicStatus", () => {
    it("should fetch music generation status", async () => {
      const mockData = {
        id: 123,
        status: "completed",
        songs: [{ title: "Song", audio_url: "https://example.com/a.mp3" }],
      };
      globalThis.fetch = mockFetchResponse(mockData) as unknown as typeof fetch;

      const client = new AIImageClient({ apiKey: TEST_API_KEY });
      const result = await client.getMusicStatus("music-123");

      expect(result).toEqual(mockData);
    });
  });

  describe("generateDialogue", () => {
    it("defaults dialogue arrays to a compatible provider and preserves explicit choices", async () => {
      globalThis.fetch = mockFetchResponse({ generation_id: "dial-123" }) as unknown as typeof fetch;
      const client = new AIImageClient({ apiKey: TEST_API_KEY });
      await client.generateDialogue({ dialogue: [{ text: "Hello", voice: "Liam" }] });
      expect(globalThis.fetch).toHaveBeenLastCalledWith(
        `${BASE_URL}/v1/generate/dialogue`,
        expect.objectContaining({
          body: JSON.stringify({ dialogue: [{ text: "Hello", voice: "Liam" }], provider: "elevenlabs-v4" }),
        }),
      );
      await client.generateDialogue({ dialogue: [], provider: "elevenlabs-v4-turbo" });
      expect(globalThis.fetch).toHaveBeenLastCalledWith(
        `${BASE_URL}/v1/generate/dialogue`,
        expect.objectContaining({ body: JSON.stringify({ dialogue: [], provider: "elevenlabs-v4-turbo" }) }),
      );
    });
    it("should send dialogue generation request", async () => {
      const mockData = { generation_id: "dial-123", status: "pending" };
      globalThis.fetch = mockFetchResponse(mockData) as unknown as typeof fetch;

      const client = new AIImageClient({ apiKey: TEST_API_KEY });
      const result = await client.generateDialogue({
        dialogue: [
          { text: "Hello there!", voice: "Adam" },
          { text: "Hi! How are you?", voice: "Emily" },
        ],
      });

      expect(result).toEqual(mockData);
    });
  });

  describe("generateAdCopy", () => {
    it("should send ad copy generation request", async () => {
      const mockData = { generation_id: "ad-123", status: "pending" };
      globalThis.fetch = mockFetchResponse(mockData) as unknown as typeof fetch;

      const client = new AIImageClient({ apiKey: TEST_API_KEY });
      const result = await client.generateAdCopy({
        reference_ad_url: "https://example.com/ad.png",
        language: "en",
        variant_count: 2,
      });

      expect(result).toEqual(mockData);
    });
  });

  describe("uploadMedia", () => {
    it("normalizes a legacy single URL", async () => {
      const wire = { url: "https://example.com/a", success: true, bucket: "media-inputs", uploaded: 1 };
      globalThis.fetch = mockFetchResponse(wire) as unknown as typeof fetch;
      expect(await new AIImageClient({ apiKey: TEST_API_KEY }).uploadMedia("README.md")).toEqual({
        ...wire,
        urls: [wire.url],
      });
    });

    it("rejects responses without a usable URL", async () => {
      for (const wire of [{ urls: [] }, { urls: ["", "  "] }, {}, null]) {
        globalThis.fetch = mockFetchResponse(wire) as unknown as typeof fetch;
        await expect(new AIImageClient({ apiKey: TEST_API_KEY }).uploadMedia("README.md")).rejects.toBeInstanceOf(
          APIError,
        );
        expect(globalThis.fetch).toHaveBeenCalledTimes(1);
      }
    });

    it("preserves documented urls and adds a legacy first-url alias", async () => {
      const wire = {
        success: true,
        urls: ["https://example.com/a", "https://example.com/b"],
        bucket: "media-inputs",
        uploaded: 2,
      };
      globalThis.fetch = mockFetchResponse(wire) as unknown as typeof fetch;
      const result = await new AIImageClient({ apiKey: TEST_API_KEY }).uploadMedia("README.md");
      expect(result).toEqual({ ...wire, url: wire.urls[0] });
      expect(globalThis.fetch).toHaveBeenCalledWith(
        `${BASE_URL}/v1/upload/media`,
        expect.objectContaining({ method: "POST", body: expect.any(FormData) }),
      );
    });
  });

  describe("getBalance", () => {
    it("should fetch account balance", async () => {
      const mockData = { credits: 100, message: "You have 100 credits.", purchase_url: "https://kubeez.com" };
      globalThis.fetch = mockFetchResponse(mockData) as unknown as typeof fetch;

      const client = new AIImageClient({ apiKey: TEST_API_KEY });
      const result = await client.getBalance();

      expect(result).toEqual(mockData);
      expect(result.credits).toBe(100);
    });
  });

  describe("getGenerations", () => {
    it("should fetch generations without filters", async () => {
      const mockData = { generations: [] };
      globalThis.fetch = mockFetchResponse(mockData) as unknown as typeof fetch;

      const client = new AIImageClient({ apiKey: TEST_API_KEY });
      const result = await client.getGenerations();

      expect(result).toEqual(mockData);
    });

    it("should fetch generations with filters", async () => {
      const mockData = { generations: [] };
      globalThis.fetch = mockFetchResponse(mockData) as unknown as typeof fetch;

      const client = new AIImageClient({ apiKey: TEST_API_KEY });
      await client.getGenerations({ status: "completed", model: "flux-schnell" });

      expect(globalThis.fetch).toHaveBeenCalledWith(expect.stringContaining("status=completed"), expect.anything());
    });
  });

  describe("healthCheck", () => {
    it("should check API health", async () => {
      const mockData = { status: "ok" };
      globalThis.fetch = mockFetchResponse(mockData) as unknown as typeof fetch;

      const client = new AIImageClient({ apiKey: TEST_API_KEY });
      const result = await client.healthCheck();

      expect(result).toEqual(mockData);
    });
  });

  describe("error handling", () => {
    it("should throw APIError on 401", async () => {
      globalThis.fetch = mockFetchResponse({ detail: "Unauthorized" }, 401) as unknown as typeof fetch;

      const client = new AIImageClient({ apiKey: "bad-key" });
      expect(client.getModels()).rejects.toThrow();
    });

    it("should throw APIError on 422 validation error", async () => {
      globalThis.fetch = mockFetchResponse({ detail: "Validation failed" }, 422) as unknown as typeof fetch;

      const client = new AIImageClient({ apiKey: TEST_API_KEY });
      expect(client.generateMedia({ prompt: "", model: "" })).rejects.toThrow();
    });
  });

  describe("retry logic", () => {
    it("should retry on 500 and eventually succeed", async () => {
      let callCount = 0;
      globalThis.fetch = mock(() => {
        callCount++;
        if (callCount === 1) {
          return Promise.resolve({
            ok: false,
            status: 500,
            json: () => Promise.resolve({ detail: "Server error" }),
            text: () => Promise.resolve('{"detail":"Server error"}'),
          });
        }
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () => Promise.resolve({ models: [] }),
          text: () => Promise.resolve('{"models":[]}'),
        });
      }) as unknown as typeof fetch;

      const client = new AIImageClient({ apiKey: TEST_API_KEY });
      const result = await client.getModels();

      expect(result).toEqual({ models: [] });
      expect(callCount).toBe(2);
    });

    it("should retry on 429 rate limit and eventually succeed", async () => {
      let callCount = 0;
      globalThis.fetch = mock(() => {
        callCount++;
        if (callCount === 1) {
          return Promise.resolve({
            ok: false,
            status: 429,
            json: () => Promise.resolve({ detail: "Rate limited" }),
            text: () => Promise.resolve('{"detail":"Rate limited"}'),
          });
        }
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () => Promise.resolve({ models: [] }),
          text: () => Promise.resolve('{"models":[]}'),
        });
      }) as unknown as typeof fetch;

      const client = new AIImageClient({ apiKey: TEST_API_KEY });
      const result = await client.getModels();

      expect(result).toEqual({ models: [] });
      expect(callCount).toBe(2);
    });

    it("should throw immediately on 401 without retrying", async () => {
      let callCount = 0;
      globalThis.fetch = mock(() => {
        callCount++;
        return Promise.resolve({
          ok: false,
          status: 401,
          json: () => Promise.resolve({ detail: "Unauthorized" }),
          text: () => Promise.resolve('{"detail":"Unauthorized"}'),
        });
      }) as unknown as typeof fetch;

      const client = new AIImageClient({ apiKey: "bad-key" });
      await expect(client.getModels()).rejects.toThrow();
      expect(callCount).toBe(1);
    });

    it("should retry on network error (TypeError) and eventually succeed", async () => {
      let callCount = 0;
      globalThis.fetch = mock(() => {
        callCount++;
        if (callCount === 1) {
          return Promise.reject(new TypeError("Failed to fetch"));
        }
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () => Promise.resolve({ models: [] }),
          text: () => Promise.resolve('{"models":[]}'),
        });
      }) as unknown as typeof fetch;

      const client = new AIImageClient({ apiKey: TEST_API_KEY });
      const result = await client.getModels();

      expect(result).toEqual({ models: [] });
      expect(callCount).toBe(2);
    });
  });

  describe("pollForCompletion", () => {
    it("should return immediately if already completed", async () => {
      const mockData = { id: "gen-123", status: "completed", outputs: [{ url: "https://example.com/image.png" }] };
      globalThis.fetch = mockFetchResponse(mockData) as unknown as typeof fetch;

      const client = new AIImageClient({ apiKey: TEST_API_KEY });
      const result = await client.pollForCompletion("gen-123", "media", 10, 3);

      expect(result).toEqual(mockData);
    });

    it("should return on failed status", async () => {
      const mockData = { id: "gen-123", status: "failed", error_message: "Model error" };
      globalThis.fetch = mockFetchResponse(mockData) as unknown as typeof fetch;

      const client = new AIImageClient({ apiKey: TEST_API_KEY });
      const result = await client.pollForCompletion("gen-123", "media", 10, 3);

      expect(result.status).toBe("failed");
    });

    it("should poll for music status", async () => {
      const mockData = { id: "music-123", status: "completed" };
      globalThis.fetch = mockFetchResponse(mockData) as unknown as typeof fetch;

      const client = new AIImageClient({ apiKey: TEST_API_KEY });
      const result = await client.pollForCompletion("music-123", "music", 10, 3);

      expect(result.status).toBe("completed");
    });
  });

  describe("pollForCompletion transitions", () => {
    it("should poll through pending -> processing -> completed", async () => {
      let callCount = 0;
      const responses = [
        { id: "gen-456", status: "pending" },
        { id: "gen-456", status: "processing" },
        { id: "gen-456", status: "completed", outputs: [{ url: "https://example.com/done.png" }] },
      ];
      globalThis.fetch = mock(() => {
        const data = responses[callCount] || responses[responses.length - 1];
        callCount++;
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () => Promise.resolve(data),
          text: () => Promise.resolve(JSON.stringify(data)),
        });
      }) as unknown as typeof fetch;

      const client = new AIImageClient({ apiKey: TEST_API_KEY });
      const result = await client.pollForCompletion("gen-456", "media", 10, 10);

      expect(result.status).toBe("completed");
      expect(callCount).toBe(3);
    });

    it("should throw TimeoutError when maxAttempts exceeded", async () => {
      const pendingData = { id: "gen-timeout", status: "pending" };
      globalThis.fetch = mock(() =>
        Promise.resolve({
          ok: true,
          status: 200,
          json: () => Promise.resolve(pendingData),
          text: () => Promise.resolve(JSON.stringify(pendingData)),
        }),
      ) as unknown as typeof fetch;

      const client = new AIImageClient({ apiKey: TEST_API_KEY });
      await expect(client.pollForCompletion("gen-timeout", "media", 10, 2)).rejects.toThrow("did not complete");
    });
  });
});

describe("public method HTTP contracts", () => {
  let originalFetch: typeof globalThis.fetch;
  let dir: string;
  let file: string;

  beforeEach(() => {
    originalFetch = globalThis.fetch;
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "media-upload-"));
    file = path.join(dir, "input.bin");
    fs.writeFileSync(file, Buffer.from([0, 1, 255]));
  });
  afterEach(() => {
    globalThis.fetch = originalFetch;
    fs.rmSync(dir, { recursive: true, force: true });
  });

  const methods: [string, (client: AIImageClient, file: string) => Promise<unknown>][] = [
    ["getModels", (c) => c.getModels()],
    ["generateMedia", (c) => c.generateMedia({ prompt: "test", model: "model" })],
    ["getMediaStatus", (c) => c.getMediaStatus("id")],
    ["uploadMedia", (c, file) => c.uploadMedia(file, "my bucket/a")],
    ["generateMusic", (c) => c.generateMusic({ prompt: "test" })],
    ["getMusicStatus", (c) => c.getMusicStatus("id")],
    ["generateDialogue", (c) => c.generateDialogue({ dialogue: [{ text: "hi", voice: "Adam" }] })],
    ["generateAdCopy", (c) => c.generateAdCopy({ reference_ad_url: "https://example.com" })],
    ["getBalance", (c) => c.getBalance()],
    ["getGenerations", (c) => c.getGenerations()],
    ["healthCheck", (c) => c.healthCheck()],
  ];

  for (const [name, invoke] of methods) {
    const response = { result: "ok", url: "https://example.com/upload" };
    const expected = name === "uploadMedia" ? { ...response, urls: [response.url] } : response;
    it(`${name} returns success and rejects a non-retryable HTTP error`, async () => {
      const client = new AIImageClient({ apiKey: TEST_API_KEY });
      globalThis.fetch = mockFetchResponse(response) as unknown as typeof fetch;
      expect(await invoke(client, file)).toEqual(expected);
      const failingFetch = mockFetchResponse({ detail: "denied" }, 403);
      globalThis.fetch = failingFetch as unknown as typeof fetch;
      try {
        await invoke(client, file);
        throw new Error("expected APIError");
      } catch (error) {
        expect(error).toBeInstanceOf(APIError);
        expect((error as APIError).statusCode).toBe(403);
        expect((error as APIError).responseBody).toBe('{"detail":"denied"}');
      }
      expect(failingFetch).toHaveBeenCalledTimes(1);
    });

    for (const status of [500, 429]) {
      it(`${name} retries ${status} and succeeds`, async () => {
        let calls = 0;
        globalThis.fetch = mock(() => {
          calls++;
          return Promise.resolve(
            new Response(JSON.stringify(calls === 1 ? { detail: "retry" } : response), {
              status: calls === 1 ? status : 200,
            }),
          );
        }) as unknown as typeof fetch;
        const client = new AIImageClient({ apiKey: TEST_API_KEY });
        expect(await invoke(client, file)).toEqual(expected);
        expect(calls).toBe(2);
      }, 5000);
    }
  }

  it("uploads the file as multipart without a manually set content type", async () => {
    const fetchMock = mock((_url: string, _init: RequestInit) => Promise.resolve(new Response('{"url":"ok"}')));
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    await new AIImageClient({ apiKey: TEST_API_KEY }).uploadMedia(file, "my bucket/a");
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${BASE_URL}/v1/upload/media?bucket=my%20bucket%2Fa`);
    expect(init.method).toBe("POST");
    expect(init.headers).toEqual(expect.objectContaining({ "X-API-Key": TEST_API_KEY }));
    expect(init.headers).not.toHaveProperty("Content-Type");
    const uploaded = (init.body as FormData).get("file") as File;
    expect(uploaded.name).toBe("input.bin");
    expect(Array.from(new Uint8Array(await uploaded.arrayBuffer()))).toEqual([0, 1, 255]);
  });

  it("propagates polling HTTP errors and throws a typed timeout", async () => {
    const client = new AIImageClient({ apiKey: TEST_API_KEY });
    globalThis.fetch = mockFetchResponse({ detail: "denied" }, 403) as unknown as typeof fetch;
    await expect(client.pollForCompletion("id", "music", 0, 2)).rejects.toBeInstanceOf(APIError);
    globalThis.fetch = mockFetchResponse({ status: "pending" }) as unknown as typeof fetch;
    try {
      await client.pollForCompletion("id", "media", 0, 2);
      throw new Error("expected TimeoutError");
    } catch (error) {
      expect(error).toBeInstanceOf(TimeoutError);
      expect((error as TimeoutError).generationId).toBe("id");
      expect((error as TimeoutError).attempts).toBe(2);
    }
  });
});
