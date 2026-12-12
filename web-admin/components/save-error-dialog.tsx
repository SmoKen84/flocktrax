"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useId, useRef } from "react";

type SaveErrorDialogProps = {
  message?: string | null;
  attempt?: object;
  onDismiss?: () => void;
};

export function SaveErrorDialog({ message, attempt, onDismiss }: SaveErrorDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const messageId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (message && dialog && !dialog.open) dialog.showModal();
  }, [message, attempt]);

  if (!message) return null;

  function dismiss() {
    dialogRef.current?.close();
    onDismiss?.();
  }

  return (
    <dialog
      aria-describedby={messageId}
      aria-labelledby={titleId}
      className="save-error-dialog"
      onCancel={(event) => {
        event.preventDefault();
        dismiss();
      }}
      ref={dialogRef}
      role="alertdialog"
    >
      <h2 id={titleId}>Save failed</h2>
      <p id={messageId}>{message}</p>
      <button autoFocus className="button-secondary" onClick={dismiss} type="button">
        OK
      </button>
    </dialog>
  );
}

export function ActionSaveErrorDialog({ result }: { result: { status: string; message?: string | null } }) {
  return <SaveErrorDialog message={result.status === "error" ? result.message : null} attempt={result} />;
}

export function RedirectSaveErrorDialog({ message }: { message?: string }) {
  const error = useSearchParams().get("error");

  function dismiss() {
    const url = new URL(window.location.href);
    if (url.searchParams.get("error") === error) {
      url.searchParams.delete("error");
      window.history.replaceState(null, "", url);
    }
  }

  return <SaveErrorDialog message={error ? message ?? error : null} onDismiss={dismiss} />;
}
