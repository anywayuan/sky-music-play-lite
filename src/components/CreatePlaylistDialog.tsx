import * as Dialog from "@radix-ui/react-dialog";
import { useState } from "react";
import type { UiText } from "../i18n/uiText";

type CreatePlaylistDialogProps = {
  onClose: () => void;
  onCreate: (playlistName: string) => void;
  text: UiText["library"];
};

export function CreatePlaylistDialog({
  onClose,
  onCreate,
  text,
}: CreatePlaylistDialogProps) {
  const [playlistName, setPlaylistName] = useState("");

  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="library-dialog-backdrop">
          <Dialog.Content asChild aria-describedby={undefined}>
            <form
              className="playlist-editor-dialog w-[min(420px,100%)] grid gap-[12px] p-[18px] border border-solid border-[#d8dee6] rounded-[8px] bg-white shadow-[0_22px_58px_rgba(15,23,42,0.22)]"
              onSubmit={(event) => {
                event.preventDefault();
                onCreate(playlistName.trim() || text.defaultPlaylistName);
              }}
            >
              <div className="playlist-editor-header flex items-center justify-between gap-[12px]">
                <Dialog.Title asChild>
                  <h3 className="text-[17px]">{text.createPlaylistDialogTitle}</h3>
                </Dialog.Title>
                <Dialog.Close asChild>
                  <button
                    className="playlist-editor-close min-h-[34px] px-[10px] py-0 border border-solid border-[#c7d0dc] rounded-[6px] text-[#1f2933] bg-white cursor-pointer hover:bg-[#eef2f6] focus-visible:bg-[#eef2f6] focus-visible:outline-none"
                    type="button"
                    aria-label={text.closeDialog}
                  >
                    x
                  </button>
                </Dialog.Close>
              </div>
              <label className="playlist-editor-field grid gap-[6px] text-[#52616f] text-[13px]">
                <span>{text.playlistTitlePlaceholder}</span>
                <input
                  className="playlist-editor-input min-h-[36px] px-[10px] py-0 border border-solid border-[#c7d0dc] rounded-[6px] text-[#1f2933] bg-white [font:inherit] focus-visible:border-[color:var(--app-primary)] focus-visible:shadow-[0_0_0_3px_rgba(var(--app-primary-rgb),0.14)] focus-visible:outline-none"
                  type="text"
                  value={playlistName}
                  placeholder={text.defaultPlaylistName}
                  autoFocus
                  onChange={(event) => setPlaylistName(event.currentTarget.value)}
                />
              </label>
              <button
                className="playlist-editor-submit min-h-[36px] border border-solid border-[color:var(--app-primary)] rounded-[6px] text-[color:var(--app-primary-contrast)] bg-[color:var(--app-primary)] cursor-pointer hover:bg-[color:var(--app-primary-hover)] focus-visible:bg-[color:var(--app-primary-hover)] focus-visible:outline-none"
                type="submit"
              >
                {text.createPlaylistConfirm}
              </button>
            </form>
          </Dialog.Content>
        </Dialog.Overlay>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
