import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 rounded-full text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#289c81] disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        default: "bg-[#45b29b] text-[#073c37] hover:bg-[#3ba18b]",
        secondary: "bg-[#a2dccb] text-[#123d34] hover:bg-[#8dceb9]",
        outline:
          "border border-[#a5bbb2] bg-transparent text-[#123d34] hover:bg-white/50",
        ghost: "text-[#123d34] hover:bg-[#e5f2ec]",
      },
      size: { default: "min-h-11 px-5", lg: "min-h-12 px-6", icon: "size-11" },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

function Button({
  className,
  variant,
  size,
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
