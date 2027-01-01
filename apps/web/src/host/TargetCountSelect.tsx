import { ChevronDown } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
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
  const triggerRef = useRef<HTMLButtonElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const listboxId = useId();

  useEffect(() => {
    if (!open) return;
    function handlePointerDown(event: PointerEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [open]);

  function openList() {
    setActiveIndex(selectedIndex);
    setOpen(true);
  }

  function selectOption(option: number) {
    onChange(option);
    setOpen(false);
    triggerRef.current?.focus();
  }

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
      {open ? (
        <div className="quick-start-target-menu" id={listboxId} role="listbox" aria-label={`${ariaLabel}选项`}>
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
      ) : null}
    </div>
  );
}
