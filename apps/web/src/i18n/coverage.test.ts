import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { id } from "./id";

const root = join(__dirname, "..");
const skip = /(\.test\.tsx?$|schema\.d\.ts$|\/mocks\/|\/i18n\/|\/app\/dev\/)/;

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.tsx?$/.test(name) && !skip.test(path) ? [path] : [];
  });
}

const call = /\bt\(\s*(["'`])((?:\\.|(?!\1).)*)\1/g;

describe("Indonesian dictionary", () => {
  it("has a translation for every t() key in the source", () => {
    const missing: string[] = [];
    for (const file of sources(root)) {
      for (const match of readFileSync(file, "utf8").matchAll(call)) {
        if (match[1] === "`" && match[2].includes("${")) {
          missing.push(`${file}: template literal key ${match[2]}`);
          continue;
        }
        const key = match[2].replace(/\\(["'`\\])/g, "$1");
        if (!(key in id)) missing.push(`${file.replace(root, "")}: ${key}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("keeps placeholders in translations", () => {
    const broken = Object.entries(id).filter(([en, idText]) => {
      const names = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join();
      return names(en) !== names(idText);
    });
    expect(broken).toEqual([]);
  });
});
