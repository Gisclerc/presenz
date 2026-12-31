"use client";

import { forwardRef, useState } from "react";
import { Eye, EyeOff } from "lucide-react";

export interface PasswordInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "type"> {
  wrapperClassName?: string;
}

const DEFAULT_INPUT_CLASSES =
  "w-full bg-obsidian border border-edge/20 text-clean focus:border-signal rounded-lg px-4 py-2.5 text-sm outline-none transition-colors disabled:opacity-50";

export const PasswordInput = forwardRef<HTMLInputElement, PasswordInputProps>(
  function PasswordInput(
    { className, wrapperClassName, disabled, ...props },
    ref
  ) {
    const [visible, setVisible] = useState(false);

    const inputClassName = className
      ? `${className} pr-11`
      : `${DEFAULT_INPUT_CLASSES} pr-11`;

    return (
      <div className={wrapperClassName ? `relative ${wrapperClassName}` : "relative"}>
        <input
          ref={ref}
          type={visible ? "text" : "password"}
          disabled={disabled}
          className={inputClassName}
          {...props}
        />
        <button
          type="button"
          onClick={() => setVisible((prev) => !prev)}
          disabled={disabled}
          aria-label={visible ? "Hide password" : "Show password"}
          aria-pressed={visible}
          className="absolute inset-y-0 right-0 flex items-center justify-center px-3 text-edge/60 hover:text-clean focus:outline-none focus-visible:text-signal transition-colors disabled:opacity-50"
        >
          {visible ? (
            <EyeOff className="w-4 h-4" aria-hidden="true" />
          ) : (
            <Eye className="w-4 h-4" aria-hidden="true" />
          )}
        </button>
      </div>
    );
  }
);

PasswordInput.displayName = "PasswordInput";
export default PasswordInput;
