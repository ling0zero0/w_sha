import { ChevronDown } from "lucide-react";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import "./select-menu.css";

export interface RoundedSelectOption {
  value: string;
  label: string;
}

function nextOptionIndex(currentIndex: number, key: string, optionCount: number): number | null {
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
  const width = Math.max(rect.width, Math.min(280, viewportWidth - 24));
  const left = Math.min(Math.max(12, rect.left), Math.max(12, viewportWidth - width - 12));
  const below = rect.bottom + 8 + 200 <= viewportHeight;
  const offset = below ? rect.bottom + 6 : viewportHeight - rect.top + 6;
  return { left, width, below, offset };
}

export function RoundedSelect({
  id,
  value,
  options,
  disabled,
  onChange,
  testId
}: {
  id: string;
  value: string;
  options: RoundedSelectOption[];
  disabled: boolean;
  onChange: (value: string) => void;
  testId?: string;
}) {
  const [open, setOpen] = useState(false);
  const selectedIndex = Math.max(
    0,
    options.findIndex((option) => option.value === value)
  );
  const [activeIndex, setActiveIndex] = useState(selectedIndex);
  const [placement, setPlacement] = useState<{
    left: number;
    width: number;
    below: boolean;
    offset: number;
  } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuId = `${id}-menu`;
  const selectedLabel = options.find((option) => option.value === value)?.label ?? "";

  function openMenu() {
    setActiveIndex(selectedIndex);
    const nextPlacement = computeMenuPlacement(triggerRef.current);
    if (nextPlacement) setPlacement(nextPlacement);
    setOpen(true);
  }

  function closeMenu() {
    setOpen(false);
  }

  function selectOption(nextValue: string) {
    onChange(nextValue);
    setOpen(false);
    triggerRef.current?.focus();
  }

  useEffect(() => {
    if (!open) return;
    function handlePointerDown(event: PointerEvent) {
      if (!triggerRef.current?.parentElement?.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    function handleViewportChange() {
      const nextPlacement = computeMenuPlacement(triggerRef.current);
      if (nextPlacement) setPlacement(nextPlacement);
    }
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", handleViewportChange);
    window.addEventListener("scroll", handleViewportChange, true);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", handleViewportChange);
      window.removeEventListener("scroll", handleViewportChange, true);
    };
  }, [open]);

  const menuStyle: CSSProperties | undefined = placement
    ? placement.below
      ? { left: placement.left, top: placement.offset, width: placement.width }
      : { left: placement.left, bottom: placement.offset, width: placement.width }
    : undefined;

  const menu = open ? (
    <div className="select-menu-list" id={menuId} role="listbox" style={menuStyle}>
      {options.map((option, index) => (
        <button
          key={option.value}
          type="button"
          id={`${menuId}-option-${index}`}
          role="option"
          aria-selected={option.value === value}
          data-active={index === activeIndex ? "true" : undefined}
          onMouseDown={(event) => event.preventDefault()}
          onMouseEnter={() => setActiveIndex(index)}
          onClick={() => selectOption(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  ) : null;

  return (
    <div className="select-menu">
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        className="select-menu-trigger"
        data-testid={testId}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-activedescendant={open ? `${menuId}-option-${activeIndex}` : undefined}
        disabled={disabled}
        onClick={open ? closeMenu : openMenu}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            if (open) {
              event.preventDefault();
              closeMenu();
            }
            return;
          }
          if (event.key === "Tab") {
            if (open) closeMenu();
            return;
          }
          if (event.key === "Enter" && open) {
            event.preventDefault();
            const option = options[activeIndex];
            if (option) selectOption(option.value);
            return;
          }
          const nextIndex = nextOptionIndex(activeIndex, event.key, options.length);
          if (nextIndex === null) return;
          event.preventDefault();
          if (!open) {
            openMenu();
            return;
          }
          setActiveIndex(nextIndex);
        }}
      >
        <span>{selectedLabel}</span>
        <ChevronDown size={16} aria-hidden="true" />
      </button>
      {menu ? (typeof document === "undefined" ? menu : createPortal(menu, document.body)) : null}
    </div>
  );
}
