import { GripVertical, X } from "lucide-react";
import type { ReactNode } from "react";
import { Panel, PanelGroup, PanelResizeHandle } from "react-resizable-panels";

import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer";

/**
 * List on the left, selected item on the right, with a draggable divider.
 * Widths are remembered per page (localStorage). On small screens the detail stacks under the list.
 */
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
      <div className="hidden lg:block">
        {right === null ? (
          left
        ) : (
          <PanelGroup
            direction="horizontal"
            autoSaveId={`split:${id}`}
            className="!overflow-visible"
          >
            <Panel defaultSize={62} minSize={30} className="!overflow-visible">
              {left}
            </Panel>
            <PanelResizeHandle className="group mx-1.5 flex w-3 items-center justify-center rounded-full hover:bg-secondary data-[resize-handle-state=drag]:bg-secondary">
              <GripVertical className="size-4 text-faint group-hover:text-foreground" />
            </PanelResizeHandle>
            <Panel defaultSize={38} minSize={25}>
              <div className="sticky top-4 h-[calc(100vh-7rem)]">{detail}</div>
            </Panel>
          </PanelGroup>
        )}
      </div>
      <div className="lg:hidden">
        {left}
        {/* Phones: the selected item slides up in a drawer. */}
        <Drawer open={right !== null} onOpenChange={(o) => !o && onClose?.()}>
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
