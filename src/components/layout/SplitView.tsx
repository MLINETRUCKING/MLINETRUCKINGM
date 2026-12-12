import { GripVertical, X } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Panel, PanelGroup, PanelResizeHandle } from "react-resizable-panels";

import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer";

/**
 * List on the left, selected item on the right, with a draggable divider.
 * Widths are remembered per page (localStorage). On small screens the detail stacks under the list.
 */
const PHONE = "(max-width: 767px)";

/** True only on phone-width screens; false during SSR so desktop never mounts the drawer. */
function useIsPhone() {
  const [phone, setPhone] = useState(false);
  useEffect(() => {
    const m = window.matchMedia(PHONE);
    const on = () => setPhone(m.matches);
    on();
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return phone;
}

export function SplitView({
  id,
  left,
  right,
  title,
  onClose,
}: {
  id: string;
  left: ReactNode;
  right: ReactNode | null;
  title?: ReactNode;
  onClose?: () => void;
}) {
  const isPhone = useIsPhone();
  const detail = (
    <div className="h-full overflow-y-auto rounded-[16px] bg-card p-5">
      {right ? (
        <>
          <div className="mb-4 flex items-start justify-between gap-2">
            <div className="display text-[26px] leading-tight">{title}</div>
            {onClose ? (
              <button
                type="button"
                aria-label="Close"
                onClick={onClose}
                className="icon-btn shrink-0"
              >
                <X className="size-4" />
              </button>
            ) : null}
          </div>
          {right}
        </>
      ) : (
        <div className="grid h-full min-h-[240px] place-items-center text-center text-[13px] text-muted-foreground">
          Select a row to see it here.
        </div>
      )}
    </div>
  );
  return (
    <>
      {/* Desktop: both panels fill the screen height and scroll on their own. */}
      <div className="hidden h-[calc(100vh-8.5rem)] min-h-[420px] md:block lg:h-auto lg:min-h-[420px] lg:flex-1 lg:basis-0">
        {right === null ? (
          <div className="h-full overflow-y-auto rounded-[16px]">{left}</div>
        ) : (
          <PanelGroup direction="horizontal" autoSaveId={`split2:${id}`} className="h-full">
            <Panel defaultSize={60} minSize={30}>
              <div className="h-full overflow-y-auto rounded-[16px]">{left}</div>
            </Panel>
            <PanelResizeHandle className="group mx-1.5 flex w-3 items-center justify-center rounded-full hover:bg-secondary data-[resize-handle-state=drag]:bg-secondary">
              <GripVertical className="size-4 text-faint group-hover:text-foreground" />
            </PanelResizeHandle>
            <Panel defaultSize={40} minSize={32}>
              {detail}
            </Panel>
          </PanelGroup>
        )}
      </div>
      <div className="md:hidden">
        {left}
        {/* Phones: the selected item slides up in a drawer. */}
        <Drawer open={isPhone && right !== null} onOpenChange={(o) => !o && onClose?.()}>
          <DrawerContent className="max-h-[90vh] border-0 bg-background">
            <div className="overflow-y-auto px-4 pb-6 pt-2">
              <DrawerTitle className="display mb-4 text-[24px] font-light">
                {title}
              </DrawerTitle>
              {right}
            </div>
          </DrawerContent>
        </Drawer>
      </div>
    </>
  );
}
