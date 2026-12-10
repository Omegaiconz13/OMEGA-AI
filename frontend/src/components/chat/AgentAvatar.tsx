import { BrandMark } from "@/components/common/BrandMark";

/** The app mark in conversation surfaces. Decorative: the message author is
 *  already named in the surrounding markup. */
export function AgentAvatar() {
  return (
    <div className="mt-0.5 h-9 w-9 shrink-0" aria-hidden="true">
      <BrandMark className="h-9 w-9" />
    </div>
  );
}
