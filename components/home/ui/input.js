// v3 input and field (DESIGN.md "Controls"). Label above, helper or error below, never a placeholder
// as label. Control edge --border-strong; error: --bad edge plus a written message (never colour
// alone). Server-safe.
import { useId } from "react";
import { cn } from "@/lib/ui/cn";

export function Input({ className, ...props }) {
  return (
    <input
      className={cn(
        "h-10 w-full rounded-2 border border-border-strong bg-bg px-3 text-small text-fg",
        "transition-[border-color] duration-1 ease-out disabled:cursor-not-allowed disabled:opacity-60",
        "aria-[invalid=true]:border-bad [@media(pointer:coarse)]:h-11",
        className,
      )}
      {...props}
    />
  );
}

export function Label({ className, ...props }) {
  return <label className={cn("text-small font-medium text-fg", className)} {...props} />;
}

// `error` is the written message; `helper` is the quiet line. Both are linked with aria-describedby.
export function Field({ label, helper, error, id, className, inputProps = {}, ...props }) {
  const auto = useId();
  const inputId = id || auto;
  const helperId = `${inputId}-helper`;
  const errorId = `${inputId}-error`;
  const described = [error ? errorId : null, helper ? helperId : null].filter(Boolean).join(" ") || undefined;
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <Label htmlFor={inputId}>{label}</Label>
      <Input
        id={inputId}
        aria-invalid={error ? "true" : undefined}
        aria-describedby={described}
        {...inputProps}
        {...props}
      />
      {helper ? <p id={helperId} className="text-caption text-fg-muted">{helper}</p> : null}
      {error ? <p id={errorId} className="text-caption text-bad">{error}</p> : null}
    </div>
  );
}
