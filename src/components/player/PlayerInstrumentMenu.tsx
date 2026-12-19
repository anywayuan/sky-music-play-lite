// SPDX-FileCopyrightText: 2026 Whitewind0987 and contributors
// SPDX-License-Identifier: GPL-3.0-only

import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Check, SlidersHorizontal } from "lucide-react";
import type { customInstrumentText } from "../../i18n/customInstrumentText";
import type { UiText } from "../../i18n/uiText";
import type { CustomInstrument } from "../../lib/customInstruments";
import { previewInstruments, type PreviewInstrument } from "../../lib/previewInstrumentSamples";

export type PlayerCustomInstrumentMenu = {
  items: CustomInstrument[];
  text: (typeof customInstrumentText)[keyof typeof customInstrumentText];
  onManage: () => void;
};

type PlayerInstrumentMenuProps = {
  customInstrumentMenu?: PlayerCustomInstrumentMenu;
  onPreviewInstrumentChange: (instrument: PreviewInstrument | CustomInstrument) => void;
  previewInstrument: string;
  text: UiText["bottomPlayer"];
};

export function renderPlayerInstrumentMenu({
  customInstrumentMenu,
  onPreviewInstrumentChange,
  previewInstrument,
  text,
}: PlayerInstrumentMenuProps) {
  const selectedBuiltIn = previewInstruments.find(item => item === previewInstrument);
  const instrumentLabel = selectedBuiltIn ? text.previewInstruments[selectedBuiltIn]
    : customInstrumentMenu?.items.find(item => item.id === previewInstrument)?.name ?? text.previewInstruments.piano;

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          className="player-icon-button player-icon-button-secondary bottom-player-instrument-button"
          type="button"
          aria-label={`${text.previewInstrument}: ${instrumentLabel}`}
          title={text.previewInstrument}
        >
          <SlidersHorizontal className="player-icon" aria-hidden="true" />
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content className="library-sort-menu" side="top" align="end" sideOffset={6} collisionPadding={8}>
          <DropdownMenu.Label className="library-sort-note">{text.previewInstrument}</DropdownMenu.Label>
          <DropdownMenu.RadioGroup value={previewInstrument} onValueChange={value => {
            const instrument = previewInstruments.find(candidate => candidate === value);
            const custom = customInstrumentMenu?.items.find(item => item.id === value);
            const selection = instrument ?? custom;
            if (selection) onPreviewInstrumentChange(selection);
          }}>
            {previewInstruments.map(instrument => (
              <DropdownMenu.RadioItem key={instrument} value={instrument} asChild>
                <button type="button">
                  <span className="library-sort-check">
                    <DropdownMenu.ItemIndicator><Check aria-hidden="true" /></DropdownMenu.ItemIndicator>
                  </span>
                  {text.previewInstruments[instrument]}
                </button>
              </DropdownMenu.RadioItem>
            ))}
            {customInstrumentMenu?.items.length ? <>
              <DropdownMenu.Label className="library-sort-note">{customInstrumentMenu.text.custom}</DropdownMenu.Label>
              {customInstrumentMenu.items.map(item => (
                <DropdownMenu.RadioItem key={item.id} value={item.id} asChild>
                  <button type="button">
                    <span className="library-sort-check">
                      <DropdownMenu.ItemIndicator><Check aria-hidden="true" /></DropdownMenu.ItemIndicator>
                    </span>
                    <span className="custom-instrument-menu-name">{item.name}</span>
                  </button>
                </DropdownMenu.RadioItem>
              ))}
            </> : null}
          </DropdownMenu.RadioGroup>
          {customInstrumentMenu && (
            <DropdownMenu.Item asChild onSelect={customInstrumentMenu.onManage}>
              <button type="button">{customInstrumentMenu.text.manage}</button>
            </DropdownMenu.Item>
          )}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
