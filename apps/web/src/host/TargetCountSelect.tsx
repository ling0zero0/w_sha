import { ChevronDown } from "lucide-react";
import { type CSSProperties, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import "./quick-start.css";

export function nextTargetOptionIndex(currentIndex: number, key: string, optionCount: number): number | null {
  if (optionCount <= 0) return null;
  const lastIndex = optionCount - 1;
  switch (key) {
    case "ArrowDown":
      return currentIndex >= lastIndex ? 0 : currentIndex + 1;
    case "ArrowUp":
      return currentIndex <= 0 ? lastIndex : currentIndex - 1;
    case "Home":
      return 0;
    case "End":
      return lastIndex;
    default:
      return null;
  }
}

function computeMenuPlacement(trigger: HTMLButtonElement | null) {
  if (!trigger) return null;
  const rect = trigger.getBoundingClientRect();
  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;
  const width = Math.max(rect.width, 112);
  const left = Math.min(Math.max(12, rect.left), Math.max(12, viewportWidth - width - 12));
  const spaceBelow = viewportHeight - rect.bottom - 14;
  const spaceAbove = rect.top - 14;
  const below = spaceBelow >= 180 || spaceBelow >= spaceAbove;
  const available = Math.max(120, (below ? spaceBelow : spaceAbove) - 6);
  return {
    left,
    width,
    below,
    offset: below ? rect.bottom + 6 : viewportHeight - rect.top + 6,
    maxHeight: Math.min(300, available)
  };
}

export function TargetCountSelect({
  value,
  options,
  disabled,
  onChange,
  testId,
  ariaLabel
}: {
  value: number;
  options: number[];
  disabled: boolean;
  onChange: (value: number) => void;
  testId: string;
  ariaLabel: string;
}) {
  const [open, setOpen] = useState(false);
  const selectedIndex = Math.max(0, options.indexOf(value));
  const [activeIndex, setActiveIndex] = useState(selectedIndex);
  const [placement, setPlacement] = useState<{
    left: number;
    width: number;
    below: boolean;
    offset: number;
    maxHeight: number;
  } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const listboxId = useId();

  useEffect(() => {
    if (!open) return;
    function handlePointerDown(event: PointerEvent) {
      const target = event.target as Node;
      if (wrapperRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    }
    function handleViewportChange() {
      const nextPlacement = computeMenuPlacement(triggerRef.current);
      if (nextPlacement) setPlacement(nextPlacement);
    }
    document.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("resize", handleViewportChange);
    window.addEventListener("scroll", handleViewportChange, true);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("resize", handleViewportChange);
      window.removeEventListener("scroll", handleViewportChange, true);
    };
  }, [open]);

  function openList() {
    setActiveIndex(selectedIndex);
    const nextPlacement = computeMenuPlacement(triggerRef.current);
    if (nextPlacement) setPlacement(nextPlacement);
    setOpen(true);
  }

  function selectOption(option: number) {
    onChange(option);
    setOpen(false);
    triggerRef.current?.focus();
  }

  const menuStyle: CSSProperties | undefined = placement
    ? {
        left: placement.left,
        width: placement.width,
        maxHeight: placement.maxHeight,
        ...(placement.below ? { top: placement.offset } : { bottom: placement.offset })
      }
    : undefined;

  const menu = open ? (
    <div
      ref={menuRef}
      className="quick-start-target-menu"
      id={listboxId}
      role="listbox"
      aria-label={`${ariaLabel}选项`}
      style={menuStyle}
    >
      {options.map((option, index) => (
        <button
          key={option}
          type="button"
          id={`${listboxId}-option-${index}`}
          role="option"
          aria-selected={option === value}
          data-active={index === activeIndex ? "true" : undefined}
          onClick={() => selectOption(option)}
          onMouseDown={(event) => event.preventDefault()}
          onMouseEnter={() => setActiveIndex(index)}
        >
          {option} 人
        </button>
      ))}
    </div>
  ) : null;

  return (
    <div className="quick-start-target-select" ref={wrapperRef}>
      <button
        ref={triggerRef}
        type="button"
        role="combobox"
        className="quick-start-target-trigger"
        data-testid={testId}
        data-value={value}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-activedescendant={open ? `${listboxId}-option-${activeIndex}` : undefined}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : openList())}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            if (open) {
              event.preventDefault();
              setOpen(false);
            }
            return;
          }
          if (event.key === "Tab") {
            if (open) setOpen(false);
            return;
          }
          if (event.key === "Enter" && open) {
            event.preventDefault();
            selectOption(options[activeIndex] ?? value);
            return;
          }
          const nextIndex = nextTargetOptionIndex(activeIndex, event.key, options.length);
          if (nextIndex === null) return;
          event.preventDefault();
          if (!open) {
            openList();
            return;
          }
          setActiveIndex(nextIndex);
        }}
      >
        <span>{value} 人</span>
        <ChevronDown size={16} aria-hidden="true" />
      </button>
      {menu ? (typeof document === "undefined" ? menu : createPortal(menu, document.body)) : null}
    </div>
  );
}
