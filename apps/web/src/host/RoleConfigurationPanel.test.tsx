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

function renderPanel(
  connected: boolean,
  onChatModeChange = vi.fn(),
  onChange = vi.fn(),
  onTargetPlayerCountChange = vi.fn()
) {
  return RoleConfigurationPanel({
    configuration: {
      wolf: 2,
      villager: 3,
      seer: 1,
      witch: 1,
      guard: 0,
      hunter: 0,
      idiot: 0
    },
    chatMode: "open",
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
    onChatModeChange,
    onStart: vi.fn()
  });
}

describe("RoleConfigurationPanel chat mode", () => {
  it("renders an accessible segmented radio control and emits a selection", () => {
    const onChatModeChange = vi.fn();
    const panel = renderPanel(true, onChatModeChange);
    const options = findElements(
      panel,
      (element) => element.type === "input" && (element.props as { type?: string }).type === "radio"
    );

    expect(options).toHaveLength(2);
    expect((options[0] as { props: { checked: boolean } }).props.checked).toBe(false);
    expect((options[1] as { props: { checked: boolean } }).props.checked).toBe(true);

    (options[0] as { props: { onChange: () => void } }).props.onChange();
    expect(onChatModeChange).toHaveBeenCalledWith("ordered");
  });

  it("disables both mode options while disconnected", () => {
    const panel = renderPanel(false);
    const options = findElements(
      panel,
      (element) => element.type === "input" && (element.props as { type?: string }).type === "radio"
    );

    expect(options.every((option) => (option as { props: { disabled?: boolean } }).props.disabled)).toBe(true);
  });
});

describe("RoleConfigurationPanel quick start", () => {
  it("applies the recommended board for common target sizes", () => {
    const onChange = vi.fn();
    const onTargetPlayerCountChange = vi.fn();
    const panel = renderPanel(true, vi.fn(), onChange, onTargetPlayerCountChange);
    const presetNine = findElements(
      panel,
      (element) => element.type === "button" && (element.props as { "data-testid"?: string })["data-testid"] === "quick-role-preset-9"
    )[0];

    (presetNine?.props as { onClick: () => void } | undefined)?.onClick();

    expect(onTargetPlayerCountChange).toHaveBeenCalledWith(9);
    expect(onChange).toHaveBeenCalledWith({
      wolf: 3,
      villager: 3,
      seer: 1,
      witch: 1,
      guard: 0,
      hunter: 1,
      idiot: 0
    });
  });

  it("can apply from the seated count and updates the target selector", () => {
    const onChange = vi.fn();
    const onTargetPlayerCountChange = vi.fn();
    const panel = renderPanel(true, vi.fn(), onChange, onTargetPlayerCountChange);
    const seatedButton = findElements(
      panel,
      (element) => element.type === "button" && (element.props as { "data-testid"?: string })["data-testid"] === "apply-seated-recommended"
    )[0];
    const targetSelect = findElements(
      panel,
      (element) => element.type === "select" && (element.props as { "data-testid"?: string })["data-testid"] === "quick-start-target"
    )[0];

    (seatedButton?.props as { onClick: () => void } | undefined)?.onClick();
    (targetSelect?.props as { onChange: (event: { target: { value: string } }) => void } | undefined)?.onChange({
      target: { value: "12" }
    });

    expect(onTargetPlayerCountChange).toHaveBeenNthCalledWith(1, 7);
    expect(onTargetPlayerCountChange).toHaveBeenNthCalledWith(2, 12);
    expect(onChange).toHaveBeenCalledWith({
      wolf: 2,
      villager: 3,
      seer: 1,
      witch: 1,
      guard: 0,
      hunter: 0,
      idiot: 0
    });
  });

  it("keeps manual role inputs editable after quick start", () => {
    const onChange = vi.fn();
    const panel = renderPanel(true, vi.fn(), onChange);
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
      idiot: 0
    });
  });
});
