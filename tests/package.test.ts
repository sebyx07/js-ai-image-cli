import { expect, it } from "bun:test";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

it("ships usable declarations, root exports, and both CLI binaries", () => {
  const root = path.resolve(import.meta.dir, "..");
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "ai-media-package-"));
  const project = path.join(temp, "project");
  const consumer = path.join(temp, "consumer");
  const run = (command: string, args: string[], cwd: string) =>
    execFileSync(command, args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  const runShim = (command: string, args: string[], cwd: string) => {
    if (process.platform !== "win32") return run(command, args, cwd);
    const quoted = [command.endsWith(".cmd") ? command : `${command}.cmd`, ...args].map((arg) => `"${arg}"`);
    return execFileSync(process.env.ComSpec || "cmd.exe", ["/d", "/s", "/c", `"${quoted.join(" ")}"`], {
      cwd,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      windowsVerbatimArguments: true,
    }).trim();
  };

  try {
    fs.mkdirSync(project);
    fs.mkdirSync(consumer);
    for (const name of ["package.json", "tsconfig.json", "README.md", "LICENSE", "src"]) {
      fs.cpSync(path.join(root, name), path.join(project, name), { recursive: true });
    }
    fs.symlinkSync(
      path.join(root, "node_modules"),
      path.join(project, "node_modules"),
      process.platform === "win32" ? "junction" : "dir",
    );
    const tsc = path.join(root, "node_modules", ".bin", process.platform === "win32" ? "tsc.exe" : "tsc");
    run(tsc, ["-p", "tsconfig.json"], project);
    const tarball = runShim("npm", ["pack", "--ignore-scripts", "--pack-destination", temp], project).split("\n").pop();
    const commander = runShim(
      "npm",
      ["pack", "--ignore-scripts", "--pack-destination", temp],
      path.join(root, "node_modules", "commander"),
    )
      .split("\n")
      .pop();
    if (!tarball || !commander) throw new Error("npm pack did not return a tarball name");
    fs.writeFileSync(path.join(consumer, "package.json"), '{"private":true}');
    runShim(
      "npm",
      [
        "install",
        "--offline",
        "--ignore-scripts",
        "--no-audit",
        "--no-fund",
        path.join(temp, commander),
        path.join(temp, tarball),
      ],
      consumer,
    );
    fs.writeFileSync(
      path.join(consumer, "consumer.ts"),
      'import { AIImageClient, type ClientOptions } from "ai-media-cli";\nconst options: ClientOptions = { apiKey: "test" };\nconst client: AIImageClient = new AIImageClient(options);\nvoid client;\n',
    );
    fs.writeFileSync(
      path.join(consumer, "tsconfig.json"),
      JSON.stringify({
        compilerOptions: { strict: true, noEmit: true, module: "NodeNext", moduleResolution: "NodeNext", types: [] },
        include: ["consumer.ts"],
      }),
    );
    run(tsc, ["-p", "tsconfig.json"], consumer);
    expect(
      run("node", ["-e", 'if (typeof require("ai-media-cli").AIImageClient !== "function") process.exit(1)'], consumer),
    ).toBe("");
    expect(
      run(
        "node",
        [
          "--input-type=module",
          "-e",
          'import { AIImageClient } from "ai-media-cli"; if (typeof AIImageClient !== "function") process.exit(1)',
        ],
        consumer,
      ),
    ).toBe("");
    const version = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")).version;
    const builtCli = path.join(consumer, "node_modules", "ai-media-cli", "dist", "bin", "cli.js");
    expect(run("node", [builtCli, "--help"], consumer)).toContain("Usage:");
    for (const binary of ["ai-media-cli", "ai-image"]) {
      const executable = path.join(consumer, "node_modules", ".bin", binary);
      expect(runShim(executable, ["--version"], consumer)).toBe(version);
      expect(runShim(executable, ["--help"], consumer)).toContain("Usage:");
    }
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
}, 60000);
