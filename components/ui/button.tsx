import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"

// Styled to design/DESIGN.md "Button": 32px (md) and 28px (sm), radius-md, 13px medium.
// One `primary` (alias `default`) per view; `secondary` for other real choices;
// `outline` on busy surfaces; `ghost` inside cards; `danger-ghost` for Reject;
// `destructive` only as the confirm inside a destructive modal.
const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-md border border-transparent text-[13px] leading-[18px] font-medium whitespace-nowrap transition-colors duration-[var(--duration-instant)] ease-out select-none disabled:cursor-not-allowed disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground hover:not-disabled:bg-primary-hover",
        primary:
          "bg-primary text-primary-foreground hover:not-disabled:bg-primary-hover",
        secondary:
          "bg-secondary text-secondary-foreground hover:not-disabled:bg-selected aria-expanded:bg-selected",
        outline:
          "border-border bg-card shadow-xs hover:not-disabled:bg-accent aria-expanded:bg-accent",
        ghost: "hover:not-disabled:bg-accent aria-expanded:bg-accent",
        "danger-ghost": "text-danger-fg hover:not-disabled:bg-danger-bg",
        destructive:
          "bg-danger-solid text-white hover:not-disabled:bg-danger-fg",
        link: "text-foreground underline underline-offset-3 decoration-border hover:decoration-current",
      },
      size: {
        default: "h-8 gap-2 px-3",
        sm: "h-7 gap-1.5 px-2 [&_svg:not([class*='size-'])]:size-3.5",
        lg: "h-9 gap-2 px-3",
        xs: "h-6 gap-1 px-1.5 text-xs [&_svg:not([class*='size-'])]:size-3",
        icon: "size-8",
        "icon-sm": "size-7 [&_svg:not([class*='size-'])]:size-3.5",
        "icon-xs": "size-6 [&_svg:not([class*='size-'])]:size-3",
        "icon-lg": "size-9",
      },
    },
    defaultVariants: {
      variant: "secondary",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "secondary",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
