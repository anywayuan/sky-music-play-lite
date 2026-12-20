import * as Dialog from "@radix-ui/react-dialog";
import type { ReactNode } from "react";
import { cn } from "../lib/cn";

type ConfirmDialogVariant = "danger" | "default";

const dialogButtonClassName =
  "min-h-[36px] px-[14px] py-0 rounded-[8px] border border-solid cursor-pointer font-extrabold";
const secondaryButtonClassName =
  `${dialogButtonClassName} border-[#c7d0dc] bg-white text-[#1f2933] hover:bg-[#eef2f6] focus-visible:bg-[#eef2f6] focus-visible:outline-none`;
const primaryButtonDefaultClassName =
  "border-[color:var(--app-primary-hover)] bg-[color:var(--app-primary)] text-[color:var(--app-primary-contrast)] hover:bg-[color:var(--app-primary-hover)] focus-visible:bg-[color:var(--app-primary-hover)] focus-visible:outline-none";
const primaryButtonDangerClassName =
  "border-[#b91c1c] bg-[#dc2626] text-[color:var(--app-primary-contrast)] hover:bg-[#b91c1c] focus-visible:bg-[#b91c1c] focus-visible:outline-none";

type ConfirmDialogProps = {
  cancelLabel: string;
  children?: ReactNode;
  confirmLabel: string;
  description?: string;
  isConfirming?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  onOpenChange?: (open: boolean) => void;
  open: boolean;
  title: string;
  variant?: ConfirmDialogVariant;
};

export function ConfirmDialog({
  cancelLabel,
  children,
  confirmLabel,
  description,
  isConfirming = false,
  onCancel,
  onConfirm,
  onOpenChange,
  open,
  title,
  variant = "default",
}: ConfirmDialogProps) {
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(nextOpen) => {
        if (isConfirming) {
          return;
        }

        if (onOpenChange) {
          onOpenChange(nextOpen);
          return;
        }

        if (!nextOpen) {
          onCancel();
        }
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="library-dialog-backdrop">
          <Dialog.Content
            className="confirm-dialog-card w-[min(420px,100%)] grid gap-[12px] p-[18px] border border-solid border-[#d8dee6] rounded-[8px] text-[#1f2933] bg-white shadow-[0_22px_58px_rgba(15,23,42,0.22)]"
            aria-describedby={
              description ? "confirm-dialog-description" : undefined
            }
          >
            <div className="confirm-dialog-header grid gap-[6px]">
              <Dialog.Title asChild>
                <h3 className="m-0 text-[16px]">{title}</h3>
              </Dialog.Title>
              {description ? (
                <Dialog.Description asChild>
                  <p
                    className="confirm-dialog-description m-0 text-[#52616f] leading-[1.5]"
                    id="confirm-dialog-description"
                  >
                    {description}
                  </p>
                </Dialog.Description>
              ) : null}
            </div>
            {children}
            <div className="confirm-dialog-footer flex flex-wrap justify-end gap-[8px]">
              {isConfirming ? (
                <button
                  className={`confirm-dialog-cancel ${secondaryButtonClassName}`}
                  type="button"
                  disabled
                >
                  {cancelLabel}
                </button>
              ) : (
                <Dialog.Close asChild>
                  <button
                    className={`confirm-dialog-cancel ${secondaryButtonClassName}`}
                    type="button"
                    onClick={onCancel}
                  >
                    {cancelLabel}
                  </button>
                </Dialog.Close>
              )}
              <button
                className={cn(
                  "confirm-dialog-confirm",
                  dialogButtonClassName,
                  variant === "danger"
                    ? primaryButtonDangerClassName
                    : primaryButtonDefaultClassName,
                )}
                type="button"
                disabled={isConfirming}
                onClick={() => {
                  if (!isConfirming) {
                    onConfirm();
                  }
                }}
              >
                {confirmLabel}
              </button>
            </div>
          </Dialog.Content>
        </Dialog.Overlay>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
