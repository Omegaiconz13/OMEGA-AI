import { BrandMark } from "@/components/common/BrandMark";

/** The app mark in conversation surfaces. Decorative: the message author is
 *  already named in the surrounding markup. */
export function AgentAvatar() {
  return (
    <div className="mt-0.5 h-8 w-8 shrink-0" aria-hidden="true">
      <BrandMark className="h-8 w-8" />
    </div>
  );
}
