import { Children, isValidElement, type ReactElement, type ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const hookHarness = vi.hoisted(() => ({
  cursor: 0,
  states: [] as unknown[],
  refs: [] as Array<{ current: unknown }>
}));

vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();

  return {
    ...actual,
    useEffect: () => undefined,
    useRef(initial: unknown) {
      const index = hookHarness.cursor++;
      if (!(index in hookHarness.refs)) hookHarness.refs[index] = { current: initial };
      return hookHarness.refs[index];
    },
    useState(initial: unknown) {
      const index = hookHarness.cursor++;
      if (!(index in hookHarness.states)) {
        hookHarness.states[index] = typeof initial === "function" ? (initial as () => unknown)() : initial;
      }

      return [
        hookHarness.states[index],
        (next: unknown) => {
          hookHarness.states[index] = typeof next === "function" ? (next as (current: unknown) => unknown)(hookHarness.states[index]) : next;
        }
      ];
    }
  };
});

import { RoleGuideButton, RoleGuideDrawer, useRoleGuide } from "./RoleGuide";

function findElement(node: ReactNode, predicate: (element: ReactElement) => boolean): ReactElement | undefined {
  if (!isValidElement(node)) return undefined;
  if (predicate(node)) return node;

  const children = (node.props as { children?: ReactNode }).children;
  for (const child of Children.toArray(children)) {
    const match = findElement(child, predicate);
    if (match) return match;
  }
  return undefined;
}

function textContent(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textContent).join("");
  if (!isValidElement(node)) return "";
  return textContent((node.props as { children?: ReactNode }).children);
}

function renderGuide() {
  hookHarness.cursor = 0;
  const guide = useRoleGuide("day-speech");
  return (
    <>
      <RoleGuideButton onClick={() => guide.openGuide()} />
      <RoleGuideDrawer
        open={guide.open}
        selectedRole={guide.selectedRole}
        onSelectRole={guide.selectRole}
        onClose={guide.closeGuide}
      />
    </>
  );
}

describe("role guide interaction", () => {
  beforeEach(() => {
    hookHarness.cursor = 0;
    hookHarness.states.length = 0;
    hookHarness.refs.length = 0;
  });

  it("opens the catalog, selects another role, and closes the drawer", () => {
    let tree = renderGuide();
    const trigger = findElement(tree, (element) => element.type === RoleGuideButton);
    expect(trigger).toBeDefined();
    (trigger?.props as { onClick: () => void }).onClick();

    tree = renderGuide();
    let drawerElement = findElement(tree, (element) => element.type === RoleGuideDrawer);
    expect((drawerElement?.props as { open?: boolean }).open).toBe(true);
    let drawer = RoleGuideDrawer(drawerElement?.props as Parameters<typeof RoleGuideDrawer>[0]);
    const knightButton = findElement(
      drawer,
      (element) => element.type === "button" && textContent((element.props as { children?: ReactNode }).children).includes("骑士")
    );
    expect(knightButton).toBeDefined();
    (knightButton?.props as { onClick: () => void }).onClick();

    tree = renderGuide();
    drawerElement = findElement(tree, (element) => element.type === RoleGuideDrawer);
    expect((drawerElement?.props as { selectedRole?: string }).selectedRole).toBe("knight");
    drawer = RoleGuideDrawer(drawerElement?.props as Parameters<typeof RoleGuideDrawer>[0]);
    expect(textContent(drawer)).toContain("当前白天继续");

    const closeButton = findElement(drawer, (element) => (element.props as { [key: string]: unknown })["aria-label"] === "关闭角色说明");
    (closeButton?.props as { onClick: () => void }).onClick();
    tree = renderGuide();
    drawerElement = findElement(tree, (element) => element.type === RoleGuideDrawer);
    expect((drawerElement?.props as { open?: boolean }).open).toBe(false);
  });
});
