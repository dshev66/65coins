import type { CSSProperties, ReactNode } from "react";
import { appendCalcToken } from "../../lib/calculator";

type Props = {
  value: string;
  onChange: (next: string) => void;
  onSubmit: () => void;
  onOpenDate?: () => void;
  submitDisabled?: boolean;
};

export function CalculatorKeypad({
  value,
  onChange,
  onSubmit,
  onOpenDate,
  submitDisabled,
}: Props) {
  function press(token: string) {
    if (token === "ok" || token === "=") {
      onSubmit();
      return;
    }
    if (token === "cal") {
      onOpenDate?.();
      return;
    }
    onChange(appendCalcToken(value, token === "back" ? "back" : token));
  }

  const keys: Array<{
    id: string;
    label: ReactNode;
    token: string;
    className?: string;
    style?: CSSProperties;
    ariaLabel?: string;
  }> = [
    { id: "div", label: "÷", token: "÷", className: "keypad__key--op" },
    { id: "1", label: "1", token: "1" },
    { id: "2", label: "2", token: "2" },
    { id: "3", label: "3", token: "3" },
    { id: "back", label: "⌫", token: "back" },
    { id: "mul", label: "×", token: "×", className: "keypad__key--op" },
    { id: "4", label: "4", token: "4" },
    { id: "5", label: "5", token: "5" },
    { id: "6", label: "6", token: "6" },
    {
      id: "cal",
      label: (
        <svg
          className="keypad__icon"
          viewBox="0 0 24 24"
          width="20"
          height="20"
          aria-hidden
        >
          <path
            fill="currentColor"
            d="M7 2a1 1 0 0 1 1 1v1h8V3a1 1 0 1 1 2 0v1h1a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h1V3a1 1 0 0 1 1-1Zm12 8H5v10h14V10Zm-2-4H7v1a1 1 0 0 1-2 0V6H5v2h14V6h-1v1a1 1 0 1 1-2 0V6Z"
          />
        </svg>
      ),
      token: "cal",
      className: "keypad__key--muted",
      ariaLabel: "Calendar",
    },
    { id: "sub", label: "−", token: "−", className: "keypad__key--op" },
    { id: "7", label: "7", token: "7" },
    { id: "8", label: "8", token: "8" },
    { id: "9", label: "9", token: "9" },
    {
      id: "ok",
      label: "✓",
      token: "ok",
      className: "keypad__key--ok",
      style: { gridRow: "3 / span 2", gridColumn: 5 },
    },
    { id: "add", label: "+", token: "+", className: "keypad__key--op" },
    { id: "comma", label: ",", token: "," },
    { id: "0", label: "0", token: "0" },
    { id: "eq", label: "=", token: "=" },
  ];

  return (
    <div className="keypad" role="group" aria-label="Calculator">
      {keys.map((k) => (
        <button
          key={k.id}
          type="button"
          className={["keypad__key", k.className].filter(Boolean).join(" ")}
          style={k.style}
          disabled={k.token === "ok" && submitDisabled}
          aria-label={k.ariaLabel}
          onClick={() => press(k.token)}
        >
          {k.label}
        </button>
      ))}
    </div>
  );
}
