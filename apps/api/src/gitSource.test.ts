import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { execa } from "execa";
import { inspectRepository, loadGraph } from "./gitSource.js";

let tempDir: string;

beforeEach(async () => {
  tempDir = await mkdtemp(path.join(os.tmpdir(), "repoview-api-"));
});

afterEach(async () => {
  await rm(tempDir, { recursive: true, force: true });
  await rm(`${tempDir}-bare.git`, { recursive: true, force: true });
});

describe("gitSource", () => {
  it("loads a graph from a working tree", async () => {
    await createFixtureRepo(tempDir);

    const inspect = await inspectRepository(tempDir);
    const graph = await loadGraph(tempDir, 50);

    expect(inspect.sourceType).toBe("working-tree");
    expect(graph.commits.length).toBeGreaterThanOrEqual(2);
    expect(graph.edges.length).toBeGreaterThanOrEqual(1);
  });

  it("loads a graph from a bare repository", async () => {
    await createFixtureRepo(tempDir);
    const barePath = `${tempDir}-bare.git`;
    await execa("git", ["clone", "--bare", tempDir, barePath]);

    const inspect = await inspectRepository(barePath, "bare");
    const graph = await loadGraph(barePath, 50, "bare");

    expect(inspect.sourceType).toBe("bare");
    expect(graph.commits.length).toBeGreaterThanOrEqual(2);
  });
});

async function createFixtureRepo(repoPath: string) {
  await execa("git", ["init", repoPath]);
  await execa("git", ["-C", repoPath, "config", "user.name", "Repoview Test"]);
  await execa("git", ["-C", repoPath, "config", "user.email", "test@example.test"]);
  await execa("git", ["-C", repoPath, "commit", "--allow-empty", "-m", "Initial commit"]);
  await execa("git", ["-C", repoPath, "checkout", "-b", "feature"]);
  await execa("git", ["-C", repoPath, "commit", "--allow-empty", "-m", "Feature commit"]);
  await execa("git", ["-C", repoPath, "checkout", "master"]);
  await execa("git", ["-C", repoPath, "merge", "--no-ff", "feature", "-m", "Merge feature"]);
}
