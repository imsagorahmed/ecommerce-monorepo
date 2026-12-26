import { execFileSync } from "node:child_process";
import type { TestProject } from "vitest/node";

export default function setup(project: TestProject) {
  const { DATABASE_URL, DIRECT_DATABASE_URL } = project.config.env as Record<string, string>;
  execFileSync("pnpm", ["exec", "prisma", "migrate", "deploy"], {
    env: { ...process.env, DATABASE_URL, DIRECT_DATABASE_URL },
    stdio: "pipe",
  });
}
