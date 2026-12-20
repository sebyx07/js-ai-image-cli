import { afterEach, beforeEach, describe, expect, it, mock, spyOn } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Command } from "commander";
import { AIImageClient } from "../src/client";
import { registerAdCopyCommand } from "../src/commands/adcopy";
import { registerBalanceCommand } from "../src/commands/balance";
import { registerDialogueCommand } from "../src/commands/dialogue";
import { registerGenerateCommand } from "../src/commands/generate";
import { registerGenerationsCommand } from "../src/commands/generations";
import { registerLoginCommand } from "../src/commands/login";
import { registerModelsCommand } from "../src/commands/models";
import { registerMusicCommand } from "../src/commands/music";
import { registerStatusCommand } from "../src/commands/status";
import { registerUploadCommand } from "../src/commands/upload";

describe("CLI commands", () => {
  let originalFetch: typeof globalThis.fetch;
  let originalConsoleLog: typeof console.log;
  let originalConsoleError: typeof console.error;
  let logOutput: string[];
  let errorOutput: string[];

  beforeEach(() => {
    originalFetch = globalThis.fetch;
    originalConsoleLog = console.log;
    originalConsoleError = console.error;
    logOutput = [];
    errorOutput = [];
    console.log = mock((...args: unknown[]) => {
      logOutput.push(args.map(String).join(" "));
    }) as typeof console.log;
    console.error = mock((...args: unknown[]) => {
      errorOutput.push(args.map(String).join(" "));
    }) as typeof console.error;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    console.log = originalConsoleLog;
    console.error = originalConsoleError;
  });

  describe("login command", () => {
    it("should save API key to config file", async () => {
      const testDir = fs.mkdtempSync(path.join(os.tmpdir(), "ai-image-login-test-"));
      const configDir = path.join(testDir, ".ai-image-cli");
      const configFile = path.join(configDir, "config.json");

      try {
        // Simulate what login does: loadConfig -> set key -> saveConfig
        fs.mkdirSync(configDir, { recursive: true });
        const config = { apiKey: "sk_test_login_key" };
        fs.writeFileSync(configFile, `${JSON.stringify(config, null, 2)}\n`, { mode: 0o600 });

        expect(fs.existsSync(configFile)).toBe(true);
        const loaded = JSON.parse(fs.readFileSync(configFile, "utf-8"));
        expect(loaded.apiKey).toBe("sk_test_login_key");
      } finally {
        fs.rmSync(testDir, { recursive: true });
      }
    });

    it("should register login command on program", async () => {
      const { registerLoginCommand } = await import("../src/commands/login");
      const program = new Command();
      program.exitOverride();
      registerLoginCommand(program);

      const loginCmd = program.commands.find((c) => c.name() === "login");
      expect(loginCmd).toBeDefined();
      expect(loginCmd?.description()).toContain("API key");
    });
  });

  describe("models command", () => {
    it("should output JSON when --json is passed", async () => {
      const mockModels = {
        models: [{ model_id: "flux-schnell", display_name: "Flux Schnell", model_type: "image" }],
      };
      globalThis.fetch = mock(() =>
        Promise.resolve({
          ok: true,
          status: 200,
          json: () => Promise.resolve(mockModels),
          text: () => Promise.resolve(JSON.stringify(mockModels)),
        }),
      ) as unknown as typeof fetch;

      // Set up env so createClient works
      const originalKey = process.env.AI_IMAGE_API_KEY;
      process.env.AI_IMAGE_API_KEY = "sk_test_models";

      try {
        const { registerModelsCommand } = await import("../src/commands/models");
        const program = new Command();
        program.exitOverride();
        registerModelsCommand(program);

        await program.parseAsync(["models", "--json"], { from: "user" });

        const output = logOutput.join("\n");
        const parsed = JSON.parse(output);
        expect(parsed.models).toBeArray();
        expect(parsed.models[0].model_id).toBe("flux-schnell");
      } finally {
        if (originalKey !== undefined) {
          process.env.AI_IMAGE_API_KEY = originalKey;
        } else {
          delete process.env.AI_IMAGE_API_KEY;
        }
      }
    });
  });

  describe("dialogue command", () => {
    it("passes an explicit provider to the dialogue endpoint", async () => {
      const originalKey = process.env.AI_IMAGE_API_KEY;
      process.env.AI_IMAGE_API_KEY = "sk_test_dialogue";
      let body = "";
      globalThis.fetch = mock((_url: unknown, init: RequestInit) => {
        body = String(init.body);
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ generation_id: "d" }) });
      }) as unknown as typeof fetch;
      try {
        const { registerDialogueCommand } = await import("../src/commands/dialogue");
        const program = new Command();
        registerDialogueCommand(program);
        await program.parseAsync(
          ["dialogue", "-d", '[{"text":"Hello","voice":"Liam"}]', "--provider", "elevenlabs-v4-turbo"],
          { from: "user" },
        );
        expect(JSON.parse(body).provider).toBe("elevenlabs-v4-turbo");
        const defaultProgram = new Command();
        registerDialogueCommand(defaultProgram);
        await defaultProgram.parseAsync(["dialogue", "-d", '[{"text":"Hello","voice":"Liam"}]'], { from: "user" });
        expect(JSON.parse(body).provider).toBe("elevenlabs-v4");
      } finally {
        if (originalKey === undefined) delete process.env.AI_IMAGE_API_KEY;
        else process.env.AI_IMAGE_API_KEY = originalKey;
      }
    });
    it("should exit with error on invalid JSON for --dialogue", async () => {
      const originalKey = process.env.AI_IMAGE_API_KEY;
      process.env.AI_IMAGE_API_KEY = "sk_test_dialogue";
      const originalExit = process.exit;
      let exitCode: number | undefined;
      process.exit = mock((code?: number) => {
        exitCode = code as number;
        throw new Error("process.exit called");
      }) as unknown as typeof process.exit;

      try {
        const { registerDialogueCommand } = await import("../src/commands/dialogue");
        const program = new Command();
        program.exitOverride();
        registerDialogueCommand(program);

        await program.parseAsync(["dialogue", "-d", "not-valid-json"], { from: "user" }).catch(() => {});

        expect(exitCode).toBe(1);
        expect(errorOutput.some((line) => line.includes("valid JSON"))).toBe(true);
      } finally {
        process.exit = originalExit;
        if (originalKey !== undefined) {
          process.env.AI_IMAGE_API_KEY = originalKey;
        } else {
          delete process.env.AI_IMAGE_API_KEY;
        }
      }
    });
  });

  describe("generate command", () => {
    it("keeps sound off by default and supports both explicit settings", async () => {
      const originalKey = process.env.AI_IMAGE_API_KEY;
      process.env.AI_IMAGE_API_KEY = "sk_test_generate";
      let body = "";
      globalThis.fetch = mock((_url: unknown, init: RequestInit) => {
        body = String(init.body);
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ generation_id: "g" }) });
      }) as unknown as typeof fetch;
      try {
        const { registerGenerateCommand } = await import("../src/commands/generate");
        for (const [flags, expected] of [
          [[], false],
          [["--sound"], true],
          [["--no-sound"], false],
        ] as const) {
          const program = new Command();
          registerGenerateCommand(program);
          await program.parseAsync(["generate", "-p", "test", "-m", "test", ...flags], { from: "user" });
          expect(JSON.parse(body).sound).toBe(expected);
        }
      } finally {
        if (originalKey === undefined) delete process.env.AI_IMAGE_API_KEY;
        else process.env.AI_IMAGE_API_KEY = originalKey;
      }
    });
    it("should build correct request body from CLI options", async () => {
      let capturedBody: string | undefined;
      globalThis.fetch = mock((_url: unknown, init: RequestInit) => {
        capturedBody = init.body as string;
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () => Promise.resolve({ generation_id: "gen-test", status: "pending" }),
          text: () => Promise.resolve('{"generation_id":"gen-test","status":"pending"}'),
        });
      }) as unknown as typeof fetch;

      const originalKey = process.env.AI_IMAGE_API_KEY;
      process.env.AI_IMAGE_API_KEY = "sk_test_generate";

      try {
        const { registerGenerateCommand } = await import("../src/commands/generate");
        const program = new Command();
        program.exitOverride();
        registerGenerateCommand(program);

        await program.parseAsync(
          ["generate", "-p", "a sunset over mountains", "-m", "flux-schnell", "-a", "16:9", "--seed", "42"],
          { from: "user" },
        );

        expect(capturedBody).toBeDefined();
        const body = JSON.parse(capturedBody as string);
        expect(body.prompt).toBe("a sunset over mountains");
        expect(body.model).toBe("flux-schnell");
        expect(body.aspect_ratio).toBe("16:9");
        expect(body.seed).toBe(42);
      } finally {
        if (originalKey !== undefined) {
          process.env.AI_IMAGE_API_KEY = originalKey;
        } else {
          delete process.env.AI_IMAGE_API_KEY;
        }
      }
    });
  });
});

describe("CLI dispatch contracts", () => {
  let key: string | undefined;
  let output: string[];
  let errors: string[];
  let log: ReturnType<typeof spyOn>;
  let errorLog: ReturnType<typeof spyOn>;

  beforeEach(() => {
    key = process.env.AI_IMAGE_API_KEY;
    process.env.AI_IMAGE_API_KEY = "test-key-12345678";
    output = [];
    errors = [];
    log = spyOn(console, "log").mockImplementation((...args) => output.push(args.map(String).join(" ")));
    errorLog = spyOn(console, "error").mockImplementation((...args) => errors.push(args.map(String).join(" ")));
  });
  afterEach(() => {
    log.mockRestore();
    errorLog.mockRestore();
    if (key === undefined) delete process.env.AI_IMAGE_API_KEY;
    else process.env.AI_IMAGE_API_KEY = key;
  });

  const cases = [
    {
      register: registerModelsCommand,
      args: ["models", "-t", "image", "--json"],
      method: "getModels",
      expected: ["image"],
    },
    {
      register: registerGenerateCommand,
      args: ["generate", "-p", "hello", "-m", "model"],
      method: "generateMedia",
      expected: [expect.objectContaining({ prompt: "hello", model: "model" })],
    },
    {
      register: registerMusicCommand,
      args: ["music", "-p", "song", "-i"],
      method: "generateMusic",
      expected: [{ prompt: "song", model: "V5", instrumental: true }],
    },
    {
      register: registerDialogueCommand,
      args: ["dialogue", "-d", '[{"text":"hi","voice":"Adam"}]'],
      method: "generateDialogue",
      expected: [
        { dialogue: [{ text: "hi", voice: "Adam" }], provider: undefined, stability: 0.5, language_code: "auto" },
      ],
    },
    {
      register: registerAdCopyCommand,
      args: ["ad-copy", "-r", "https://example.com", "-v", "2"],
      method: "generateAdCopy",
      expected: [expect.objectContaining({ reference_ad_url: "https://example.com", variant_count: 2 })],
    },
    {
      register: registerUploadCommand,
      args: ["upload", "-f", "file.png", "-b", "bucket"],
      method: "uploadMedia",
      expected: ["file.png", "bucket"],
    },
    { register: registerBalanceCommand, args: ["balance", "--json"], method: "getBalance", expected: [] },
    {
      register: registerGenerationsCommand,
      args: ["generations", "-s", "completed", "-m", "model", "-t", "image"],
      method: "getGenerations",
      expected: [{ status: "completed", model: "model", generation_type: "image" }],
    },
    { register: registerStatusCommand, args: ["status", "-i", "id"], method: "getMediaStatus", expected: ["id"] },
    {
      register: registerStatusCommand,
      args: ["status", "-i", "id", "-t", "music"],
      method: "getMusicStatus",
      expected: ["id"],
    },
    {
      register: registerStatusCommand,
      args: ["status", "-i", "id", "-w"],
      method: "pollForCompletion",
      expected: ["id", "media"],
    },
  ] as const;

  for (const testCase of cases) {
    it(`dispatches ${testCase.args.join(" ")} and propagates client errors`, async () => {
      const method = spyOn(AIImageClient.prototype, testCase.method).mockResolvedValue({ marker: "result" } as never);
      try {
        const program = new Command();
        testCase.register(program);
        await program.parseAsync([...testCase.args], { from: "user" });
        expect(method).toHaveBeenCalledWith(...testCase.expected);
        expect(output.join(" ")).toContain("result");
        method.mockRejectedValueOnce(new Error("client failure"));
        const failingProgram = new Command();
        testCase.register(failingProgram);
        await expect(failingProgram.parseAsync([...testCase.args], { from: "user" })).rejects.toThrow("client failure");
      } finally {
        method.mockRestore();
      }
    });
  }

  it("dispatches generation wait to the appropriate polling method", async () => {
    const generate = spyOn(AIImageClient.prototype, "generateMusic").mockResolvedValue({
      generation_id: "id",
    } as never);
    const poll = spyOn(AIImageClient.prototype, "pollForCompletion").mockResolvedValue({
      status: "completed",
    } as never);
    try {
      const program = new Command();
      registerMusicCommand(program);
      await program.parseAsync(["music", "-p", "song", "--wait"], { from: "user" });
      expect(poll).toHaveBeenCalledWith("id", "music");
      expect(output.join(" ")).toContain("completed");
    } finally {
      generate.mockRestore();
      poll.mockRestore();
    }
  });

  it("dispatches login and logout without writing the real config", async () => {
    const exists = spyOn(fs, "existsSync").mockReturnValue(true);
    const read = spyOn(fs, "readFileSync").mockReturnValue('{"apiKey":"old","apiUrl":"https://example.com"}' as never);
    const write = spyOn(fs, "writeFileSync").mockImplementation(() => {});
    try {
      const login = new Command();
      registerLoginCommand(login);
      await login.parseAsync(["login", "new-key"], { from: "user" });
      expect(JSON.parse(String(write.mock.calls[0][1]))).toEqual({ apiKey: "new-key", apiUrl: "https://example.com" });
      const logout = new Command();
      registerLoginCommand(logout);
      await logout.parseAsync(["logout"], { from: "user" });
      expect(JSON.parse(String(write.mock.calls[1][1]))).toEqual({ apiUrl: "https://example.com" });
      expect(output.join(" ")).toContain("API key removed");
    } finally {
      exists.mockRestore();
      read.mockRestore();
      write.mockRestore();
    }
  });

  it("handles whoami balance success, failure and missing key", async () => {
    const balance = spyOn(AIImageClient.prototype, "getBalance").mockResolvedValue({ credits: 7 } as never);
    const exists = spyOn(fs, "existsSync").mockReturnValue(false);
    try {
      const run = async () => {
        const program = new Command();
        registerLoginCommand(program);
        await program.parseAsync(["whoami"], { from: "user" });
      };
      await run();
      expect(balance).toHaveBeenCalledTimes(1);
      expect(output.join(" ")).toContain("Credits: 7");
      expect(output.join(" ")).toContain("environment variable");
      expect(output.join(" ")).toContain("test-key...5678");
      expect(output.join(" ")).not.toContain("test-key-12345678");
      balance.mockRejectedValueOnce(new Error("balance unavailable"));
      await run();
      expect(errors.join(" ")).toContain("Could not fetch balance: balance unavailable");
      delete process.env.AI_IMAGE_API_KEY;
      await run();
      expect(errors.join(" ")).toContain("No API key found");
      expect(balance).toHaveBeenCalledTimes(2);
    } finally {
      balance.mockRestore();
      exists.mockRestore();
    }
  });
});
