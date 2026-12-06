import { readFileSync, readdirSync } from "node:fs";
import { SITE, copyrightLine } from "../site";

const pkg = JSON.parse(readFileSync("package.json", "utf8")) as { version: string };
const localeDir = "src/i18n/locales";

describe("release identity", () => {
  it("reports the package version in every locale", () => {
    expect(SITE.version).toBe(pkg.version);
    for (const file of readdirSync(localeDir).filter(
      (name) => name.endsWith(".json") && name !== "tsconfig.json",
    )) {
      const locale = JSON.parse(readFileSync(`${localeDir}/${file}`, "utf8")) as {
        app?: { version?: string };
      };
      expect(locale.app?.version, file).toBe(`v${SITE.version}`);
    }
  });

  it("keeps upstream attribution separate from the fork's support channel", () => {
    expect(SITE.upstream.name).toBe("Vibe-Trading");
    expect(SITE.upstream.repository).toBe("https://github.com/HKUDS/Vibe-Trading");
    expect(SITE.repository).toBe("https://github.com/Omegaiconz13/Vibe-Trading");
    expect(SITE.support).toBe("https://github.com/Omegaiconz13/Vibe-Trading/issues");
    expect(SITE.sourceIsUpstream).toBe(false);
  });

  it("names the fork, not upstream, in the copyright line", () => {
    expect(copyrightLine()).toContain("Omega AI");
    expect(copyrightLine()).not.toContain("Vibe-Trading Contributors");
  });
});
