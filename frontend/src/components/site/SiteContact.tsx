import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { createPortal } from "react-dom";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clipboard,
  ExternalLink,
  Loader2,
  MessageSquare,
  X,
} from "lucide-react";
import { SITE } from "@/lib/site";
import { formatUtmDetails } from "@/lib/utm";
import { cn } from "@/lib/utils";

type FieldName = "name" | "email" | "message";
type FieldErrors = Partial<Record<FieldName, string>>;

const FIELD_CLASS =
  "mt-1.5 min-h-11 w-full rounded-lg border border-landing-line-strong bg-landing-bg px-3 py-2.5 text-[14px] text-landing-fg placeholder:text-landing-faint focus-visible:border-landing-leaf focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-landing-leaf/40";

function validate(name: string, email: string, message: string): FieldErrors {
  const errors: FieldErrors = {};
  if (!name.trim()) errors.name = "Please add your name.";
  if (!email.trim()) {
    errors.email = "Please add an email address.";
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    errors.email = "Please use a valid email address.";
  }
  if (message.trim().length < 10) {
    errors.message = "Please add at least 10 characters so we can help.";
  }
  return errors;
}

async function copyText(value: string): Promise<void> {
  if (!navigator.clipboard?.writeText) throw new Error("Clipboard is unavailable");
  await navigator.clipboard.writeText(value);
}

/**
 * A support composer, not a pretend inbox. There is no contact endpoint in
 * this project, so a valid submission prepares the message and copies it to
 * the clipboard; the visitor then pastes it into the project's own support
 * tracker. That keeps the success state honest and still gives the form a
 * complete error -> submitting -> success flow.
 */
export function SiteContact({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [attempted, setAttempted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [preparedText, setPreparedText] = useState("");
  const [copyFailed, setCopyFailed] = useState(false);
  const [copied, setCopied] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const messageRef = useRef<HTMLTextAreaElement>(null);
  const dirty = Boolean(name.trim() || email.trim() || message.trim()) && !success;

  useEffect(() => {
    const returnFocus = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const timer = window.setTimeout(() => nameRef.current?.focus(), 0);
    return () => {
      window.clearTimeout(timer);
      document.body.style.overflow = previousOverflow;
      returnFocus?.focus();
    };
  }, []);

  useEffect(() => {
    if (!success) return;
    document.getElementById("site-contact-success")?.focus();
  }, [success]);

  const requestClose = () => {
    if (dirty) {
      setConfirmClose(true);
      return;
    }
    onClose();
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      if (confirmClose) {
        setConfirmClose(false);
        return;
      }
      if (success || !dirty) onClose();
      else setConfirmClose(true);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [confirmClose, dirty, onClose, success]);

  const onTabKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Tab") return;
    const focusable = dialogRef.current?.querySelectorAll<HTMLElement>(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
    );
    if (!focusable || focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const composeMessage = () => {
    const campaign = formatUtmDetails();
    return [
      `Name: ${name.trim()}`,
      `Email: ${email.trim()}`,
      "",
      message.trim(),
      "",
      `Page: ${window.location.href}`,
      ...(campaign ? [campaign] : []),
    ].join("\n");
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const nextErrors = validate(name, email, message);
    setErrors(nextErrors);
    setAttempted(true);
    if (Object.keys(nextErrors).length > 0) {
      if (nextErrors.name) nameRef.current?.focus();
      else if (nextErrors.email) emailRef.current?.focus();
      else messageRef.current?.focus();
      return;
    }

    setSubmitting(true);
    const text = composeMessage();
    setPreparedText(text);
    try {
      await copyText(text);
      setCopyFailed(false);
    } catch {
      setCopyFailed(true);
    }
    setCopied(false);
    setSuccess(true);
    setSubmitting(false);
  };

  const copyAgain = async () => {
    try {
      await copyText(preparedText);
      setCopyFailed(false);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopyFailed(true);
    }
  };

  const clearError = (field: FieldName) => {
    if (!errors[field]) return;
    setErrors((current) => {
      const next = { ...current };
      delete next[field];
      return next;
    });
  };

  return createPortal(
    <div
      data-site-dialog
      className="fixed inset-0 z-[100] overflow-y-auto bg-black/70 p-4 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) requestClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="site-contact-title"
        className="site-dialog mx-auto my-[6vh] w-full max-w-xl rounded-2xl border border-landing-line-strong bg-landing-panel shadow-[0_24px_90px_rgb(0_0_0/0.65)]"
        onKeyDown={onTabKeyDown}
      >
        <div className="flex items-start justify-between gap-4 border-b border-landing-line px-5 py-4 sm:px-6">
          <div className="flex items-start gap-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-landing-line text-landing-leaf-text">
              <MessageSquare className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2 id="site-contact-title" className="text-[16px] font-medium text-landing-fg">
                Contact support
              </h2>
              <p className="mt-1 text-[12.5px] leading-relaxed text-landing-muted">
                This form prepares a support request. It does not send email.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={requestClose}
            aria-label="Close contact form"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-landing-line text-landing-muted transition-colors hover:border-landing-line-strong hover:text-landing-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-landing-leaf/60"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {success ? (
          <div className="px-5 py-7 sm:px-6">
            <div
              id="site-contact-success"
              role="status"
              tabIndex={-1}
              className="rounded-xl border border-landing-leaf/30 bg-landing-leaf-soft p-4 outline-none"
            >
              <CheckCircle2 className="h-5 w-5 text-landing-leaf-text" aria-hidden="true" />
              <h3 className="mt-3 text-[16px] font-medium text-landing-fg">Your note is ready.</h3>
              <p className="mt-2 text-[13.5px] leading-relaxed text-landing-soft">
                {copyFailed
                  ? "Your browser blocked clipboard access. Select the message below and copy it manually."
                  : "It was copied to your clipboard. Open a support request and paste it in."}
              </p>
            </div>

            {copyFailed && (
              <label className="mt-4 grid gap-2 text-[13px] text-landing-soft">
                Prepared message
                <textarea
                  readOnly
                  value={preparedText}
                  rows={7}
                  className={cn(FIELD_CLASS, "resize-y text-[12.5px] leading-relaxed")}
                  onFocus={(event) => event.currentTarget.select()}
                />
              </label>
            )}

            <div className="mt-5 flex flex-col gap-2 sm:flex-row">
              <a
                href={SITE.support}
                target="_blank"
                rel="noopener noreferrer"
                className="landing-btn landing-btn-convert h-11 px-5 text-[13.5px] font-medium"
              >
                Open support tracker
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
              </a>
              <button
                type="button"
                onClick={copyAgain}
                className="landing-btn landing-btn-ghost h-11 px-4 text-[13.5px]"
              >
                {copied ? <Check className="h-4 w-4" aria-hidden="true" /> : <Clipboard className="h-4 w-4" aria-hidden="true" />}
                {copied ? "Copied" : "Copy message"}
              </button>
              <button
                type="button"
                onClick={() => setSuccess(false)}
                className="landing-btn landing-btn-ghost h-11 px-4 text-[13.5px]"
              >
                Edit message
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="mt-4 text-[12.5px] text-landing-muted underline underline-offset-4 hover:text-landing-fg"
            >
              Close
            </button>
          </div>
        ) : (
          <form onSubmit={submit} noValidate className="px-5 py-5 sm:px-6">
            {attempted && Object.keys(errors).length > 0 && (
              <div
                role="alert"
                className="mb-4 flex gap-2.5 rounded-lg border border-landing-signal/40 bg-landing-signal/10 p-3 text-[12.5px] leading-relaxed text-landing-soft"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-landing-signal" aria-hidden="true" />
                Please fix the highlighted fields.
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1 text-[13px] text-landing-soft">
                <span>Name</span>
                <input
                  ref={nameRef}
                  value={name}
                  onChange={(event) => {
                    setName(event.target.value);
                    clearError("name");
                  }}
                  aria-invalid={Boolean(errors.name)}
                  aria-describedby={errors.name ? "site-contact-name-error" : undefined}
                  className={cn(FIELD_CLASS, errors.name && "border-landing-signal")}
                  autoComplete="name"
                />
                {errors.name && <span id="site-contact-name-error" className="text-[11.5px] text-landing-signal">{errors.name}</span>}
              </label>

              <label className="grid gap-1 text-[13px] text-landing-soft">
                <span>Email</span>
                <input
                  ref={emailRef}
                  type="email"
                  value={email}
                  onChange={(event) => {
                    setEmail(event.target.value);
                    clearError("email");
                  }}
                  aria-invalid={Boolean(errors.email)}
                  aria-describedby={errors.email ? "site-contact-email-error" : undefined}
                  className={cn(FIELD_CLASS, errors.email && "border-landing-signal")}
                  autoComplete="email"
                />
                {errors.email && <span id="site-contact-email-error" className="text-[11.5px] text-landing-signal">{errors.email}</span>}
              </label>
            </div>

            <label className="mt-3 grid gap-1 text-[13px] text-landing-soft">
              <span>What can we help with?</span>
              <textarea
                ref={messageRef}
                value={message}
                onChange={(event) => {
                  setMessage(event.target.value);
                  clearError("message");
                }}
                rows={5}
                aria-invalid={Boolean(errors.message)}
                aria-describedby={errors.message ? "site-contact-message-error" : undefined}
                className={cn(FIELD_CLASS, "resize-y", errors.message && "border-landing-signal")}
              />
              {errors.message && <span id="site-contact-message-error" className="text-[11.5px] text-landing-signal">{errors.message}</span>}
            </label>

            <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
              <button
                type="submit"
                disabled={submitting}
                className="landing-btn landing-btn-convert h-11 px-5 text-[13.5px] font-medium disabled:cursor-wait disabled:opacity-70"
              >
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Clipboard className="h-4 w-4" aria-hidden="true" />}
                {submitting ? "Preparing…" : "Prepare message"}
              </button>
              <a
                href={SITE.support}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center gap-1.5 text-[12.5px] text-landing-muted underline-offset-4 hover:text-landing-fg hover:underline"
              >
                Or open the support tracker
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>
            <p className="mt-3 text-[11.5px] leading-relaxed text-landing-faint">
              Your draft stays in this browser until you copy it. Campaign details are included only if
              you arrived from a UTM link.
            </p>
          </form>
        )}
      </div>

      {confirmClose && (
        <div
          className="fixed inset-0 z-[110] grid place-items-center bg-black/70 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setConfirmClose(false);
          }}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="site-contact-discard-title"
            className="site-dialog w-full max-w-sm rounded-xl border border-landing-line-strong bg-landing-panel p-5 shadow-2xl"
          >
            <h3 id="site-contact-discard-title" className="text-[16px] font-medium text-landing-fg">
              Discard this message?
            </h3>
            <p className="mt-2 text-[13px] leading-relaxed text-landing-muted">
              Your draft has not been copied yet. Closing now will lose it.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                autoFocus
                onClick={() => setConfirmClose(false)}
                className="landing-btn landing-btn-ghost h-10 px-4 text-[13px]"
              >
                Keep editing
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmClose(false);
                  onClose();
                }}
                className="landing-btn landing-btn-convert h-10 px-4 text-[13px] font-medium"
              >
                Discard
              </button>
            </div>
          </div>
        </div>
      )}
    </div>,
    document.body,
  );
}
