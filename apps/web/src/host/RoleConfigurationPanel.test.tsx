import type { ReactElement, ReactNode } from "react";
import { Children, isValidElement } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  return {
    ...actual,
    useEffect: () => undefined,
    useState(initial: unknown) {
      return [typeof initial === "function" ? (initial as () => unknown)() : initial, vi.fn()];
    }
  };
});

import { RoleConfigurationPanel } from "./RoleConfigurationPanel";

function findElements(node: ReactNode, predicate: (element: ReactElement) => boolean, matches: ReactElement[] = []): ReactElement[] {
  if (!isValidElement(node)) return matches;
  if (predicate(node)) matches.push(node);

  const children = (node.props as { children?: ReactNode }).children;
  for (const child of Children.toArray(children)) {
    findElements(child, predicate, matches);
  }
  return matches;
}

function renderPanel(connected: boolean, onChange = vi.fn(), onTargetPlayerCountChange = vi.fn()) {
  return RoleConfigurationPanel({
    configuration: {
      wolf: 2,
      villager: 3,
      seer: 1,
      witch: 1,
      guard: 0,
      hunter: 0,
      idiot: 0,
      gravekeeper: 0
    },
    readiness: {
      ready: true,
      participantCount: 7,
      configuredRoleCount: 7,
      issues: []
    },
    connected,
    targetPlayerCount: 9,
    onTargetPlayerCountChange,
    onChange,
    onStart: vi.fn()
  });
}

describe("RoleConfigurationPanel quick start", () => {
  it("applies the recommended board for the selected target size", () => {
    const onChange = vi.fn();
    const onTargetPlayerCountChange = vi.fn();
    const panel = renderPanel(true, onChange, onTargetPlayerCountChange);
    const applyButton = findElements(
      panel,
      (element) => element.type === "button" && (element.props as { "data-testid"?: string })["data-testid"] === "apply-recommended"
    )[0];

    (applyButton?.props as { onClick: () => void } | undefined)?.onClick();

    expect(onTargetPlayerCountChange).toHaveBeenCalledWith(9);
    expect(onChange).toHaveBeenCalledWith({
      wolf: 3,
      villager: 3,
      seer: 1,
      witch: 1,
      guard: 0,
      hunter: 1,
      idiot: 0,
      gravekeeper: 0
    });
  });

  it("keeps a single target selector and exposes only one primary quick-start button", () => {
    const onTargetPlayerCountChange = vi.fn();
    const panel = renderPanel(true, vi.fn(), onTargetPlayerCountChange);
    const targetSelect = findElements(
      panel,
      (element) => element.type === "select" && (element.props as { "data-testid"?: string })["data-testid"] === "quick-start-target"
    )[0];
    const quickButtons = findElements(
      panel,
      (element) => element.type === "button" && (element.props as { "className"?: string }).className?.includes("quick-start-apply") === true
    );

    expect(quickButtons).toHaveLength(1);
    (targetSelect?.props as { onChange: (event: { target: { value: string } }) => void } | undefined)?.onChange({
      target: { value: "12" }
    });
    expect(onTargetPlayerCountChange).toHaveBeenCalledWith(12);
  });

  it("keeps manual role inputs editable after quick start", () => {
    const onChange = vi.fn();
    const panel = renderPanel(true, onChange);
    const wolfInput = findElements(
      panel,
      (element) => element.type === "input" && (element.props as { "aria-label"?: string })["aria-label"] === "狼人数量"
    )[0];

    (wolfInput?.props as { onChange: (event: { target: { value: string } }) => void } | undefined)?.onChange({
      target: { value: "4" }
    });

    expect(onChange).toHaveBeenCalledWith({
      wolf: 4,
      villager: 3,
      seer: 1,
      witch: 1,
      guard: 0,
      hunter: 0,
      idiot: 0,
      gravekeeper: 0
    });
  });

  it("exposes wolf king as a single selectable role", () => {
    const onChange = vi.fn();
    const panel = renderPanel(true, onChange);
    const wolfKingInput = findElements(
      panel,
      (element) => element.type === "input" && (element.props as { "aria-label"?: string })["aria-label"] === "狼王数量"
    )[0];

    expect(wolfKingInput).toBeDefined();
    expect((wolfKingInput?.props as { value?: number }).value).toBe(0);
    (wolfKingInput?.props as { onChange: (event: { target: { value: string } }) => void }).onChange({
      target: { value: "2" }
    });

    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ wolfKing: 1 }));
  });
});
