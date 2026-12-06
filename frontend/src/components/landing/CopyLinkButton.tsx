import { useState } from "react";
import { Check, Link2 } from "lucide-react";
import { useTranslation } from "react-i18next";

/** Copy the current public URL, with a brief inline confirmation. */
export function CopyLinkButton() {
  const { t } = useTranslation();
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");

  const copy = async () => {
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(window.location.href);
      setState("copied");
      window.setTimeout(() => setState("idle"), 1800);
    } catch {
      setState("failed");
      window.setTimeout(() => {
        setState((current) => (current === "failed" ? "idle" : current));
      }, 2500);
    }
  };

  return (
    <button
      type="button"
      onClick={copy}
      className="inline-flex items-center gap-1.5 rounded-sm text-[12.5px] text-landing-faint transition-colors hover:text-landing-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-landing-leaf/60"
    >
      {state === "copied" ? (
        <Check className="h-3.5 w-3.5" aria-hidden="true" />
      ) : (
        <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
      )}
      <span aria-live="polite">
        {state === "copied"
          ? t("site.linkCopied", { defaultValue: "Link copied" })
          : state === "failed"
            ? t("site.linkCopyFailed", { defaultValue: "Copy failed" })
            : t("site.copyLink", { defaultValue: "Copy link" })}
      </span>
    </button>
  );
}
