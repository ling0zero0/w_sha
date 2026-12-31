import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { VillageInvitation } from "./SceneAtmosphere";

describe("VillageInvitation", () => {
  it("keeps the ornamental emblem hidden from assistive technology", () => {
    const html = renderToStaticMarkup(<VillageInvitation />);
    expect(html).toContain('class="village-emblem" aria-hidden="true"');
    expect(html).not.toContain("<h1");
  });
});
