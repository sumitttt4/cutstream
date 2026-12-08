import { Coffee01Icon, GithubIcon } from "@hugeicons/core-free-icons";
import { AnimatedIcon } from "@/components/ui/animated-icons";
import { buttonLinkProps } from "@/components/ui/button";
import { SOURCE_URL, SPONSOR_URL } from "@/lib/site";

/**
 * CutStream is free and open source. When a sponsor page is set this asks for
 * a coffee; otherwise it points at the source code.
 */
export function SupportLink({ className }: { className?: string }) {
  if (SPONSOR_URL) {
    return (
      <a {...buttonLinkProps("outline", "lg", className)} href={SPONSOR_URL} target="_blank" rel="noopener">
        <AnimatedIcon icon={Coffee01Icon} animation="lift" size={16} aria-hidden />
        Buy me a coffee
      </a>
    );
  }
  return (
    <a {...buttonLinkProps("outline", "lg", className)} href={SOURCE_URL} target="_blank" rel="noopener">
      <AnimatedIcon icon={GithubIcon} animation="nudge" size={16} aria-hidden />
      GitHub
    </a>
  );
}
