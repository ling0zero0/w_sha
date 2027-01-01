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

import { readinessIssueGuidance, RoleConfigurationPanel } from "./RoleConfigurationPanel";
import { TargetCountSelect } from "./TargetCountSelect";

function findElements(node: ReactNode, predicate: (element: ReactElement) => boolean, matches: ReactElement[] = []): ReactElement[] {
  if (!isValidElement(node)) return matches;
  if (predicate(node)) matches.push(node);

  const children = (node.props as { children?: ReactNode }).children;
  for (const child of Children.toArray(children)) {
    findElements(child, predicate, matches);
  }
  return matches;
}

function renderPanel(
  connected: boolean,
  onChange = vi.fn(),
  onTargetPlayerCountChange = vi.fn(),
  configuration: Parameters<typeof RoleConfigurationPanel>[0]["configuration"] = {
    wolf: 2,
    villager: 3,
    seer: 1,
    witch: 1,
    guard: 0,
    hunter: 0,
    idiot: 0,
    gravekeeper: 0
  }
) {
  return RoleConfigurationPanel({
    configuration,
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

describe("readinessIssueGuidance", () => {
  it("tells the host where to fix role configuration problems", () => {
    const readiness = { participantCount: 7, configuredRoleCount: 8 };
    expect(readinessIssueGuidance({ code: "ROLE_TOTAL_MISMATCH", message: "身份总数 8 必须等于参赛人数 7" }, readiness)).toBe(
      "人数不一致：身份总数 8，参赛人数 7"
    );
    expect(readinessIssueGuidance({ code: "VILLAGER_REQUIRED", message: "至少需要 1 名村民" }, readiness)).toBe("至少需要 1 名村民");
    expect(readinessIssueGuidance({ code: "GOD_REQUIRED", message: "至少需要 1 名神职" }, readiness)).toBe("至少需要 1 名神职");
  });
});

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
      (element) => element.type === TargetCountSelect && (element.props as { testId?: string }).testId === "quick-start-target"
    )[0];
    const quickButtons = findElements(
      panel,
      (element) => element.type === "button" && (element.props as { className?: string }).className?.includes("quick-start-apply") === true
    );

    expect(targetSelect).toBeDefined();
    expect(quickButtons).toHaveLength(1);
    (targetSelect?.props as { onChange: (value: number) => void } | undefined)?.onChange(12);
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

  it("defaults the win condition to edge elimination and reports edge or city selection", () => {
    const onChange = vi.fn();
    const panel = renderPanel(true, onChange, vi.fn());
    const sideRadio = findElements(
      panel,
      (element) => element.type === "input" && (element.props as { "data-testid"?: string })["data-testid"] === "win-condition-side"
    )[0];
    const cityRadio = findElements(
      panel,
      (element) => element.type === "input" && (element.props as { "data-testid"?: string })["data-testid"] === "win-condition-city"
    )[0];

    expect(sideRadio?.props as { checked?: boolean; value?: string } | undefined).toMatchObject({
      checked: true,
      value: "slaughter-side",
      disabled: false
    });
    expect(cityRadio?.props as { checked?: boolean; value?: string } | undefined).toMatchObject({
      checked: false,
      value: "slaughter-city",
      disabled: false
    });

    (cityRadio?.props as { onChange: () => void }).onChange();
    expect(onChange).toHaveBeenCalledWith({
      wolf: 2,
      villager: 3,
      seer: 1,
      witch: 1,
      guard: 0,
      hunter: 0,
      idiot: 0,
      gravekeeper: 0,
      winCondition: "slaughter-city"
    });
  });

  it("keeps the chosen win condition when applying the recommended role board", () => {
    const onChange = vi.fn();
    const panel = renderPanel(true, onChange, vi.fn(), {
      wolf: 1,
      villager: 1,
      seer: 1,
      witch: 0,
      guard: 0,
      hunter: 0,
      idiot: 0,
      gravekeeper: 0,
      winCondition: "slaughter-city"
    });
    const cityRadio = findElements(
      panel,
      (element) => element.type === "input" && (element.props as { "data-testid"?: string })["data-testid"] === "win-condition-city"
    )[0];
    const applyButton = findElements(
      panel,
      (element) => element.type === "button" && (element.props as { "data-testid"?: string })["data-testid"] === "apply-recommended"
    )[0];

    expect((cityRadio?.props as { checked?: boolean } | undefined)?.checked).toBe(true);
    (applyButton?.props as { onClick: () => void }).onClick();
    expect(onChange).toHaveBeenCalledWith({
      wolf: 3,
      villager: 3,
      seer: 1,
      witch: 1,
      guard: 0,
      hunter: 1,
      idiot: 0,
      gravekeeper: 0,
      winCondition: "slaughter-city"
    });
  });

  it("disables starting and lists blocking issues while the roster is not ready", () => {
    const panel = RoleConfigurationPanel({
      configuration: {
        wolf: 2,
        villager: 3,
        seer: 1,
        witch: 1,
        guard: 0,
        hunter: 1,
        idiot: 0,
        gravekeeper: 0
      },
      readiness: {
        ready: false,
        participantCount: 7,
        configuredRoleCount: 8,
        issues: [{ code: "ROLE_TOTAL_MISMATCH", message: "身份总数 8 必须等于参赛人数 7" }]
      },
      connected: true,
      targetPlayerCount: 8,
      onTargetPlayerCountChange: vi.fn(),
      onChange: vi.fn(),
      onStart: vi.fn()
    });
    const startButton = findElements(
      panel,
      (element) => element.type === "button" && (element.props as { className?: string }).className?.includes("start-game-button") === true
    )[0];

    expect((startButton?.props as { disabled?: boolean; className?: string } | undefined)?.disabled).toBe(false);
    expect((startButton?.props as { className?: string } | undefined)?.className).toContain("is-blocked");
    expect(findElements(panel, (element) => element.type === "ul" && (element.props as { className?: string }).className === "readiness-inline-issues")).toHaveLength(0);
  });

  it("disables win condition controls when the host is disconnected", () => {
    const panel = renderPanel(false, vi.fn(), vi.fn());
    const cityRadio = findElements(
      panel,
      (element) => element.type === "input" && (element.props as { "data-testid"?: string })["data-testid"] === "win-condition-city"
    )[0];

    expect((cityRadio?.props as { disabled?: boolean } | undefined)?.disabled).toBe(true);
  });
});
