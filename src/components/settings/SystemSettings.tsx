// SPDX-FileCopyrightText: 2026 Whitewind0987 and contributors
// SPDX-License-Identifier: GPL-3.0-only

import { useRef, type KeyboardEvent as ReactKeyboardEvent } from "react";
import {
  languageOptions,
  type LanguageCode,
  type UiText,
} from "../../i18n/uiText";
import { isValidAccentColor } from "../../lib/accentColor";
import { uiScalePresets, type UiScale } from "../../lib/uiScale";
import { themeModes, type ThemeMode } from "../../lib/themeMode";
import { PanelHeader } from "../PanelHeader";

type SystemSettingsProps = {
  accentColor: string;
  accentColorDraft: string;
  confirmBeforeExit: boolean;
  isConfirmBeforeExitSaving: boolean;
  language: LanguageCode;
  onAccentColorChange: (accentColor: string) => void;
  onAccentColorDraftChange: (accentColorDraft: string) => void;
  onAccentColorReset: () => void;
  onConfirmBeforeExitChange: (confirmBeforeExit: boolean) => void;
  onLanguageChange: (language: LanguageCode) => void;
  onThemeModeChange: (themeMode: ThemeMode) => void;
  onUiScaleChange: (uiScale: UiScale) => void;
  text: UiText["settings"];
  themeMode: ThemeMode;
  uiScale: UiScale;
};

export function SystemSettings({
  accentColor,
  accentColorDraft,
  confirmBeforeExit,
  isConfirmBeforeExitSaving,
  language,
  onAccentColorChange,
  onAccentColorDraftChange,
  onAccentColorReset,
  onConfirmBeforeExitChange,
  onLanguageChange,
  onThemeModeChange,
  onUiScaleChange,
  text,
  themeMode,
  uiScale,
}: SystemSettingsProps) {
  const themeOptionRefs = useRef<Record<ThemeMode, HTMLButtonElement | null>>({
    dark: null,
    light: null,
    system: null,
  });

  function handleThemeKeyDown(
    event: ReactKeyboardEvent<HTMLButtonElement>,
    currentMode: ThemeMode,
  ) {
    const currentIndex = themeModes.indexOf(currentMode);
    let nextIndex: number | null = null;

    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      nextIndex = (currentIndex + 1) % themeModes.length;
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      nextIndex =
        (currentIndex - 1 + themeModes.length) % themeModes.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = themeModes.length - 1;
    }

    if (nextIndex === null) {
      return;
    }

    const nextMode = themeModes[nextIndex];
    if (nextMode === undefined) {
      return;
    }

    event.preventDefault();
    onThemeModeChange(nextMode);
    themeOptionRefs.current[nextMode]?.focus();
  }

  return (
    <article className="panel settings-panel settings-system-panel">
      <PanelHeader
        id="settings-system-title"
        title={text.systemTitle}
      />
      <div className="setting-placeholder-list">
        <div className="setting-row">
          <span>{text.language}</span>
          <div className="language-options">
            {languageOptions.map((option) => (
              <button
                className={`language-option${
                  language === option.code ? " is-selected" : ""
                }`}
                key={option.code}
                type="button"
                aria-pressed={language === option.code}
                onClick={() => onLanguageChange(option.code)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
        <div className="setting-row">
          <div>
            <span>{text.confirmBeforeExit}</span>
            <p className="experimental-setting-description">
              {text.confirmBeforeExitDescription}
            </p>
          </div>
          <button
            className={`experimental-toggle${
              confirmBeforeExit ? " is-on" : ""
            }`}
            type="button"
            aria-label={text.confirmBeforeExit}
            aria-pressed={confirmBeforeExit}
            aria-busy={isConfirmBeforeExitSaving}
            disabled={isConfirmBeforeExitSaving}
            onClick={() => onConfirmBeforeExitChange(!confirmBeforeExit)}
          >
            <span className="visually-hidden">{text.confirmBeforeExit}</span>
          </button>
        </div>
        <div className="setting-row">
          <span id="settings-theme-label">{text.theme}</span>
          <div
            className="ui-scale-segment"
            role="radiogroup"
            aria-labelledby="settings-theme-label"
          >
            {themeModes.map((mode) => (
              <button
                className={`ui-scale-option${
                  themeMode === mode ? " is-active" : ""
                }`}
                key={mode}
                type="button"
                role="radio"
                aria-checked={themeMode === mode}
                tabIndex={themeMode === mode ? 0 : -1}
                title={text.themeOptions[mode]}
                onClick={() => onThemeModeChange(mode)}
                onKeyDown={(event) => handleThemeKeyDown(event, mode)}
                ref={(element) => {
                  themeOptionRefs.current[mode] = element;
                }}
              >
                {text.themeOptions[mode]}
              </button>
            ))}
          </div>
        </div>
        <div className="setting-row">
          <span id="settings-ui-scale-label">{text.uiScale}</span>
          <div
            className="ui-scale-segment"
            role="radiogroup"
            aria-labelledby="settings-ui-scale-label"
          >
            {uiScalePresets.map((preset) => (
              <button
                className={`ui-scale-option${
                  preset === uiScale ? " is-active" : ""
                }`}
                key={preset}
                type="button"
                role="radio"
                aria-checked={preset === uiScale}
                title={text.uiScaleOptions[String(preset) as keyof typeof text.uiScaleOptions]}
                onClick={() => onUiScaleChange(preset)}
              >
                {Math.round(preset * 100)}%
              </button>
            ))}
          </div>
        </div>
        <div className="setting-row">
          <span>{text.accentColor}</span>
          <div className="accent-color-controls">
            <input
              className="accent-color-picker"
              type="color"
              aria-label={text.accentColorPicker}
              value={accentColor}
              onChange={(event) => onAccentColorChange(event.target.value)}
            />
            <input
              className="accent-color-hex-input"
              type="text"
              aria-label={text.accentColorHex}
              value={accentColorDraft}
              maxLength={7}
              spellCheck={false}
              autoComplete="off"
              onChange={(event) => {
                const value = event.target.value;
                onAccentColorDraftChange(value);
                if (isValidAccentColor(value)) {
                  onAccentColorChange(value);
                }
              }}
              onBlur={() => {
                if (isValidAccentColor(accentColorDraft)) {
                  onAccentColorDraftChange(accentColorDraft.toUpperCase());
                  return;
                }
                onAccentColorDraftChange(accentColor.toUpperCase());
              }}
              onKeyDown={(event) => {
                if (event.nativeEvent.isComposing) {
                  return;
                }
                if (event.key === "Enter") {
                  event.preventDefault();
                  if (isValidAccentColor(accentColorDraft)) {
                    onAccentColorChange(accentColorDraft);
                    onAccentColorDraftChange(accentColorDraft.toUpperCase());
                  } else {
                    onAccentColorDraftChange(accentColor.toUpperCase());
                  }
                  event.currentTarget.blur();
                } else if (event.key === "Escape") {
                  onAccentColorDraftChange(accentColor.toUpperCase());
                  event.currentTarget.blur();
                }
              }}
            />
            <button
              className="accent-color-reset"
              type="button"
              onClick={onAccentColorReset}
            >
              {text.accentColorReset}
            </button>
          </div>
        </div>
        <div className="setting-row">
          <span>{text.defaultPage}</span>
          <span className="fake-select">{text.home}</span>
        </div>
      </div>
    </article>
  );
}
