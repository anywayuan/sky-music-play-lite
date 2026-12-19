// SPDX-FileCopyrightText: 2026 Whitewind0987 and contributors
// SPDX-License-Identifier: GPL-3.0-only

import { Minus, Plus } from "lucide-react";
import { useEffect, useState } from "react";

function formatNumberInputValue(value: number) {
  return Number(value.toFixed(2)).toString();
}

type PlayerStepperProps = {
  buttonStep: number;
  inputStep: number;
  label: string;
  max: number;
  min: number;
  normalizeValue: (value: number) => number;
  onChange: (value: number) => void;
  unit: string;
  value: number;
};

export function PlayerStepper({
  buttonStep,
  inputStep,
  label,
  max,
  min,
  normalizeValue,
  onChange,
  unit,
  value,
}: PlayerStepperProps) {
  const [draftValue, setDraftValue] = useState(formatNumberInputValue(value));

  useEffect(() => {
    setDraftValue(formatNumberInputValue(value));
  }, [value]);

  function commitDraftValue() {
    if (draftValue.trim() === "") {
      setDraftValue(formatNumberInputValue(value));
      return;
    }

    const parsedValue = Number(draftValue);

    if (!Number.isFinite(parsedValue)) {
      setDraftValue(formatNumberInputValue(value));
      return;
    }

    const nextValue = normalizeValue(parsedValue);

    onChange(nextValue);
    setDraftValue(formatNumberInputValue(nextValue));
  }

  function handleStepClick(direction: -1 | 1) {
    const nextValue = normalizeValue(value + buttonStep * direction);

    onChange(nextValue);
    setDraftValue(formatNumberInputValue(nextValue));
  }

  return (
    <div className="player-stepper">
      <button
        className="player-stepper-button"
        type="button"
        aria-label={`${label} -`}
        onClick={() => handleStepClick(-1)}
      >
        <Minus aria-hidden="true" focusable="false" />
      </button>
      <div className="player-stepper-value">
        <input
          className="player-stepper-input"
          type="number"
          aria-label={label}
          max={max}
          min={min}
          step={inputStep}
          value={draftValue}
          onBlur={commitDraftValue}
          onChange={(event) => setDraftValue(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              commitDraftValue();
              event.currentTarget.blur();
            }

            if (event.key === "Escape") {
              setDraftValue(formatNumberInputValue(value));
            }
          }}
        />
        <span className="player-stepper-unit">{unit}</span>
      </div>
      <button
        className="player-stepper-button"
        type="button"
        aria-label={`${label} +`}
        onClick={() => handleStepClick(1)}
      >
        <Plus aria-hidden="true" focusable="false" />
      </button>
    </div>
  );
}
