import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { RoleGuideDrawer, roleGuideRoles } from "./RoleGuide";
import { roleGuides } from "./role-guide-data";
import { roleLabels } from "./role-meta";

describe("role guide", () => {
  it("provides complete summaries for every role currently supported by the game", () => {
    expect(roleGuideRoles.toSorted()).toEqual(Object.keys(roleLabels).toSorted());

    for (const role of roleGuideRoles) {
      expect(roleGuides[role].ability.trim(), roleLabels[role]).not.toBe("");
      expect(roleGuides[role].timing.trim(), roleLabels[role]).not.toBe("");
      expect(roleGuides[role].rules.length, roleLabels[role]).toBeGreaterThan(0);
    }
  });

  it("includes the settled white-wolf-king and knight day-skill outcomes", () => {
    expect(roleGuides["white-wolf-king"].rules.join(" ")).toContain("最后一名存活狼人不能发动");
    expect(roleGuides["white-wolf-king"].rules.join(" ")).toContain("进入下一夜再判定胜负");
    expect(roleGuides.knight.rules.join(" ")).toContain("目标属于好人阵营时，骑士死亡");
    expect(roleGuides.knight.rules.join(" ")).toContain("不会公开具体角色");
  });

  it("explains tied wolf votes and the timeout outcome for every wolf role", () => {
    for (const role of ["wolf", "wolf-king", "white-wolf-king"] as const) {
      const rules = roleGuides[role].rules.join(" ");

      expect(rules).toContain("要求重新协商");
      expect(rules).toContain("超时平票时视为空刀");
    }
  });

  it("shows a role list and the selected role details inside an accessible drawer", () => {
    const html = renderToStaticMarkup(<RoleGuideDrawer open selectedRole="knight" onSelectRole={() => undefined} onClose={() => undefined} />);

    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain('aria-label="项目角色列表"');
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain("骑士");
    expect(html).toContain("day-speech 阶段任意时刻");
    expect(html).toContain("项目角色图鉴");
  });
});
