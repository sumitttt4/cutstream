// Glaze UI button (glazeui.xyz, Apache-2.0). CutStream changes: `lg` matches the studio's 40px
// controls, a `record` variant for the live Stop button, and `buttonLinkProps` for links.
import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-md border border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap transition-all outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary/80",
        outline:
          "border-border bg-background hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:border-input dark:bg-input/30 dark:hover:bg-input/50",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-[color-mix(in_oklab,var(--secondary),var(--foreground)_5%)] aria-expanded:bg-secondary aria-expanded:text-secondary-foreground",
        ghost:
          "hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:hover:bg-muted/50",
        destructive:
          "bg-destructive/10 text-destructive hover:bg-destructive/20 focus-visible:border-destructive/40 focus-visible:ring-destructive/20 dark:bg-destructive/20 dark:hover:bg-destructive/30 dark:focus-visible:ring-destructive/40",
        // A pane of the app's glass: clear fill, lit rim, hairline. Without
        // the base's transparent border, which the fill stops short of and
        // which would leave the hairline standing off it as a ring. `data-
        // strong` is the same pane lit a step brighter, for the one button
        // in a group that asks to be pressed.
        glass:
          "glass-control border-0 bg-(--glass-control) text-foreground hover:bg-foreground/[0.12] data-[strong]:bg-foreground/[0.16] data-[strong]:hover:bg-foreground/[0.22]",
        link: "text-primary underline-offset-4 hover:underline",
        // Live recording only: the one place red appears.
        record: "border-rec/45 bg-rec/12 text-[#ff8a8a] hover:bg-rec/20 focus-visible:ring-rec/40",
      },
      size: {
        default: "h-9 gap-1.5 px-3 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
        xs: "h-6 gap-1 rounded-sm px-2 text-xs in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-7 gap-1 rounded-sm px-2.5 text-[0.8rem] in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3.5",
        lg: "h-10 gap-2 rounded-[10px] px-3.5 font-semibold tracking-[-0.01em] has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
        icon: "size-9",
        "icon-xs": "size-6 rounded-sm in-data-[slot=button-group]:rounded-lg [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-7 rounded-sm in-data-[slot=button-group]:rounded-lg",
        "icon-lg": "size-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

function Button({
  className,
  variant = "default",
  size = "default",
  tone,
  ...props
}: ButtonPrimitive.Props &
  VariantProps<typeof buttonVariants> & {
    tone?: "iris" | "fern" | "clay" | "sun" | "ocean";
  }) {
  return (
    <ButtonPrimitive
      data-slot="button"
      data-tone={tone}
      // The theme gives each kind of button its own glass by this.
      data-variant={variant}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

type ButtonVariant = NonNullable<VariantProps<typeof buttonVariants>["variant"]>;
type ButtonSize = NonNullable<VariantProps<typeof buttonVariants>["size"]>;

/**
 * Props that make a link look like a Glaze button while staying a link
 * (no role="button"): the theme styles it by data-slot and data-variant.
 */
function buttonLinkProps(variant: ButtonVariant = "default", size: ButtonSize = "lg", className?: string) {
  return {
    "data-slot": "button",
    "data-variant": variant,
    className: cn(buttonVariants({ variant, size, className }), "no-underline"),
  } as const;
}

export { Button, buttonVariants, buttonLinkProps };
