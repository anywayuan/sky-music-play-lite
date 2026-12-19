// SPDX-FileCopyrightText: 2026 Whitewind0987 and contributors
// SPDX-License-Identifier: GPL-3.0-only

import type { UiText } from "../../i18n/uiText";
import type { ExitConfirmationDialogState } from "../../lib/exitConfirmationFlow";
import { ConfirmDialog } from "../ConfirmDialog";

type AppExitConfirmDialogProps = {
  dialog: ExitConfirmationDialogState;
  isConfirming: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  onDoNotAskAgainChange: (checked: boolean) => void;
  onOpenChange: (open: boolean) => void;
  text: UiText["closeConfirm"];
};

export function AppExitConfirmDialog({
  dialog,
  isConfirming,
  onCancel,
  onConfirm,
  onDoNotAskAgainChange,
  onOpenChange,
  text,
}: AppExitConfirmDialogProps) {
  return (
    <ConfirmDialog
      cancelLabel={text.cancel}
      confirmLabel={text.confirm}
      description={text.description}
      isConfirming={isConfirming}
      open={dialog.isOpen}
      title={text.title}
      onCancel={onCancel}
      onConfirm={onConfirm}
      onOpenChange={onOpenChange}
    >
      <label className="confirm-dialog-option">
        <input
          checked={dialog.doNotAskAgain}
          disabled={isConfirming}
          type="checkbox"
          onChange={(event) => {
            onDoNotAskAgainChange(event.target.checked);
          }}
        />
        <span>{text.doNotAskAgain}</span>
      </label>
    </ConfirmDialog>
  );
}
