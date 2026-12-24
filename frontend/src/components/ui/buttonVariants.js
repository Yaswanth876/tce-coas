import { cva } from "class-variance-authority";

export const buttonVariants = cva(
  "inline-flex items-center justify-center whitespace-nowrap rounded-md text-sm font-medium transition-all disabled:pointer-events-none disabled:opacity-50 outline-none focus-visible:ring-2 focus-visible:ring-red-400/40",
  {
    variants: {
      variant: {
        default: "bg-red-900 text-white hover:bg-red-800",
        ghost: "bg-transparent hover:bg-red-50 text-red-900",
        outline: "border border-slate-200 bg-white hover:bg-slate-100 hover:text-slate-900 text-slate-700",
        destructive: "bg-red-600 text-white hover:bg-red-700",
      },
      size: {
        default: "h-10 px-4 py-2 md:min-h-[44px]",
        sm: "h-8 rounded-md px-3 text-xs md:min-h-[44px]",
        lg: "h-11 px-6 text-base md:min-h-[44px]",
        xl: "h-12 px-8 md:min-h-[44px]",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);
