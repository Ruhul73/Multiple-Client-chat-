import React, { useEffect, useId, useRef } from "react";
import { X } from "lucide-react";

interface DialogModalProps {
  open: boolean;
  title: string;
  onClose: () => void;
  lightDismiss?: boolean;
  children: React.ReactNode;
}

/**
 * Accessible modal backed by native <dialog>.showModal().
 * Applies modern-web-guidance dialog & light-dismiss-a-dialog patterns
 * with pointer-outside fallback where `closedBy` is unsupported.
 */
export function DialogModal({
  open,
  title,
  onClose,
  lightDismiss = true,
  children,
}: DialogModalProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();
  const pressedOutsideRef = useRef(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.returnValue = "";
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = "";
      onClose();
    };

    const handleCancel = (event: Event) => {
      event.preventDefault();
      onClose();
    };

    dialog.addEventListener("close", handleClose);
    dialog.addEventListener("cancel", handleCancel);

    // Fallback for browsers without HTMLDialogElement.prototype.closedBy (e.g. Safari)
    const supportsClosedBy = "closedBy" in HTMLDialogElement.prototype;
    const isOutside = (e: PointerEvent) => {
      const rect = dialog.getBoundingClientRect();
      return (
        e.clientX < rect.left ||
        e.clientX > rect.right ||
        e.clientY < rect.top ||
        e.clientY > rect.bottom
      );
    };

    const onPointerDown = (e: PointerEvent) => {
      if (!lightDismiss || supportsClosedBy) return;
      pressedOutsideRef.current = isOutside(e);
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!lightDismiss || supportsClosedBy) return;
      if (pressedOutsideRef.current && isOutside(e)) {
        onClose();
      }
      pressedOutsideRef.current = false;
    };

    dialog.addEventListener("pointerdown", onPointerDown);
    dialog.addEventListener("pointerup", onPointerUp);

    return () => {
      dialog.removeEventListener("close", handleClose);
      dialog.removeEventListener("cancel", handleCancel);
      dialog.removeEventListener("pointerdown", onPointerDown);
      dialog.removeEventListener("pointerup", onPointerUp);
    };
  }, [lightDismiss, onClose]);

  const dialogProps: Record<string, unknown> = lightDismiss
    ? { closedby: "any" }
    : { closedby: "closerequest" };

  return (
    <dialog
      ref={dialogRef}
      className="ch-dialog"
      aria-labelledby={titleId}
      {...(dialogProps as React.DialogHTMLAttributes<HTMLDialogElement>)}
    >
      {open ? (
        <div className="ch-dialog-surface">
          <div className="ch-dialog-header">
            <h1 id={titleId} className="ch-dialog-title">
              {title}
            </h1>
            <button
              type="button"
              className="icon-btn"
              onClick={onClose}
              aria-label={`Close ${title}`}
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>
          <div className="ch-dialog-body">{children}</div>
        </div>
      ) : null}
    </dialog>
  );
}
