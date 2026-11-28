import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PrivateIdentityGate, shouldCollapsePrivacyReveal } from "./PlayerPrivacy";

describe("player privacy", () => {
  it("collapses revealed identity only when the page is hidden", () => {
    expect(shouldCollapsePrivacyReveal("hidden")).toBe(true);
    expect(shouldCollapsePrivacyReveal("visible")).toBe(false);
    expect(shouldCollapsePrivacyReveal("prerender")).toBe(false);
  });

  it("renders a generic gate without role, faction, teammate, or action copy", () => {
    const html = renderToStaticMarkup(<PrivateIdentityGate onReveal={() => undefined} />);

    expect(html).toContain("身份已遮挡");
    expect(html).toContain("查看身份");
    expect(html).not.toContain("狼人");
    expect(html).not.toContain("预言家");
    expect(html).not.toContain("队友");
    expect(html).not.toContain("查验");
    expect(html).not.toContain("猎人技能");
  });
});
