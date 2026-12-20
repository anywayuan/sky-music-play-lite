import * as Toast from "@radix-ui/react-toast";

type AppNoticeToastProps = {
  message: string | null;
  noticeKey: number;
  onOpenChange: (open: boolean) => void;
  open: boolean;
};

export function AppNoticeToast({
  message,
  noticeKey,
  onOpenChange,
  open,
}: AppNoticeToastProps) {
  return (
    <Toast.Provider duration={3000} swipeDirection="down">
      {message ? (
        <Toast.Root
          key={noticeKey}
          className="app-notice w-full px-[14px] py-[10px] border border-solid border-[color:var(--app-separator)] rounded-[var(--app-radius-lg)] text-[color:var(--app-label)] bg-[color:var(--app-surface)] shadow-[var(--app-shadow-floating)] text-[14px] leading-[1.4]"
          open={open}
          onOpenChange={onOpenChange}
        >
          <Toast.Description>{message}</Toast.Description>
        </Toast.Root>
      ) : null}
      <Toast.Viewport className="app-notice-viewport fixed left-1/2 bottom-[96px] z-[80] w-[min(520px,calc(100vw_-_32px))] m-0 p-0 list-none -translate-x-1/2" />
    </Toast.Provider>
  );
}
