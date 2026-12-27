import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

/** Lo script scrive in `../components`: qui gira in una copia, fuori dal progetto */
describe("npm run create:component", () => {
  let root = "";
  const run = (...args: string[]) =>
    spawnSync(process.execPath, [join(root, "scripts/create.mjs"), ...args], {
      encoding: "utf8",
    });
  /** Non "esce con 1": su macOS 27 Node 24.7 a volte va in crash dentro a process.exit() */
  const refuses = (...args: string[]) => {
    const { status, stderr } = run(...args);
    expect(status, args.join()).not.toBe(0);
    expect(stderr, args.join()).toContain("Errore:");
  };
  const made = () =>
    readdirSync(root, { recursive: true, encoding: "utf8" }).sort();

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "componente-"));
    mkdirSync(join(root, "scripts"));
    mkdirSync(join(root, "components"));
    copyFileSync(
      join(import.meta.dirname, "../../src/scripts/createComponent.js"),
      join(root, "scripts/create.mjs"),
    );
  });
  afterEach(() => rmSync(root, { recursive: true }));

  it("crea i quattro file", () => {
    expect(run("Prova").status).toBe(0);
    expect(readdirSync(join(root, "components/Prova")).sort()).toEqual([
      "Prova.astro",
      "Prova.client.ts",
      "Prova.scss",
      "Prova.ts",
    ]);
  });
  it("rifiuta i nomi sbagliati senza scrivere nulla", () => {
    const before = made();
    for (const name of [[], ["prova"], ["../Fuori"], ["Due Parole"]])
      refuses(...name);
    expect(made()).toEqual(before);
  });
  it("non tocca un componente che c'è già", () => {
    const file = join(root, "components/Prova/Prova.astro");
    mkdirSync(join(root, "components/Prova"));
    writeFileSync(file, "mio");
    refuses("Prova");
    expect(readFileSync(file, "utf8")).toBe("mio");
    expect(readdirSync(join(root, "components/Prova"))).toEqual([
      "Prova.astro",
    ]);
  });
});
