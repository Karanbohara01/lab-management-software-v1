import { useEffect, useState, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';

interface DropdownPortalProps {
  open: boolean;
  anchorRef: RefObject<HTMLElement>;
  portalRef?: RefObject<HTMLDivElement>;
  minWidth?: number;
  maxHeightEstimate?: number;
  children: ReactNode;
}

interface Coords {
  top?: number;
  bottom?: number;
  left: number;
  width: number;
}

/**
 * Renders dropdown popovers in document.body so they never get clipped by
 * overflow-hidden cards, tables, or scrollable modals.
 */
export function DropdownPortal({
  open,
  anchorRef,
  portalRef,
  minWidth = 180,
  maxHeightEstimate = 280,
  children,
}: DropdownPortalProps) {
  const [coords, setCoords] = useState<Coords | null>(null);

  useEffect(() => {
    if (!open) {
      setCoords(null);
      return;
    }

    const update = () => {
      const el = anchorRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const width = Math.max(rect.width, minWidth);
      const left = Math.max(8, Math.min(rect.left, vw - width - 8));
      const spaceBelow = vh - rect.bottom - 8;
      const spaceAbove = rect.top - 8;

      if (spaceBelow < maxHeightEstimate && spaceAbove > spaceBelow) {
        setCoords({
          bottom: vh - rect.top + 4,
          left,
          width,
        });
      } else {
        setCoords({
          top: rect.bottom + 4,
          left,
          width,
        });
      }
    };

    update();
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [open, anchorRef, minWidth, maxHeightEstimate]);

  if (!open || typeof document === 'undefined' || !coords) return null;

  return createPortal(
    <div
      ref={portalRef}
      data-dropdown-portal="true"
      style={{
        position: 'fixed',
        top: coords.top,
        bottom: coords.bottom,
        left: coords.left,
        width: coords.width,
        zIndex: 80,
      }}
    >
      {children}
    </div>,
    document.body,
  );
}
