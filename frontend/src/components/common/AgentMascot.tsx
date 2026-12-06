import { cn } from "@/lib/utils";

/**
 * The Omega agent portrait for the public landing hero. The app shell uses the
 * compact BrandMark instead, so the character stays a landing-page story rather
 * than an app logo.
 *
 * Both files are pre-cropped WebP derivatives of the single supplied portrait.
 * The avatar is 320px, the portrait 1024×1536 with a transparent backdrop so it
 * sits directly on the page background.
 */
export function AgentMascot({
  variant = "avatar",
  alt = "",
  className,
  loading = "lazy",
  sizes,
  fetchPriority,
}: {
  variant?: "avatar" | "portrait";
  alt?: string;
  className?: string;
  loading?: "eager" | "lazy";
  sizes?: string;
  fetchPriority?: "high" | "low" | "auto";
}) {
  const isAvatar = variant === "avatar";

  return (
    <img
      src={isAvatar ? "/images/mascot-avatar.webp" : "/images/mascot.webp"}
      alt={alt}
      width={isAvatar ? 320 : 1024}
      height={isAvatar ? 320 : 1536}
      loading={loading}
      decoding="async"
      sizes={sizes}
      fetchPriority={fetchPriority}
      className={cn(
        "object-cover",
        isAvatar
          ? "agent-look rounded-full"
          : "agent-look-deep agent-mascot-portrait",
        className,
      )}
    />
  );
}
