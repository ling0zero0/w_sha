import type { CSSProperties } from "react";

/**
 * 本地化的 game-icons SVG 图标。使用 CSS mask + currentColor 着色，
 * 因此图标颜色跟随所在文本/按钮的颜色。
 */
export function GameIcon({
  name,
  className = "",
  style
}: {
  name: string;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <span
      className={`game-icon ${className}`.trim()}
      aria-hidden="true"
      style={{
        ["--icon-url" as string]: `url("/assets/icons/ui/${name}.svg")`,
        ...style
      }}
    />
  );
}
