import { Toaster as Sonner, toast } from "sonner";

type ToasterProps = React.ComponentProps<typeof Sonner>;

const Toaster = ({ ...props }: ToasterProps) => {
  return (
    <Sonner
      className="toaster group"
      toastOptions={{
        classNames: {
          toast:
            "group toast group-[.toaster]:bg-neutral-900 group-[.toaster]:text-white group-[.toaster]:border-neutral-800 group-[.toaster]:shadow-xl group-[.toaster]:rounded-xl font-sans text-xs",
          description: "group-[.toast]:text-neutral-400 text-xs",
          actionButton: "group-[.toast]:bg-white group-[.toast]:text-black font-bold text-xs",
          cancelButton: "group-[.toast]:bg-neutral-800 group-[.toast]:text-neutral-300 text-xs",
          success: "group-[.toaster]:bg-neutral-900 group-[.toaster]:text-white group-[.toaster]:border-neutral-800",
          error: "group-[.toaster]:bg-neutral-900 group-[.toaster]:text-white group-[.toaster]:border-neutral-800",
          info: "group-[.toaster]:bg-neutral-900 group-[.toaster]:text-white group-[.toaster]:border-neutral-800",
          warning: "group-[.toaster]:bg-neutral-900 group-[.toaster]:text-white group-[.toaster]:border-neutral-800",
        },
      }}
      {...props}
    />
  );
};

export { Toaster, toast };
