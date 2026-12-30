"use client";

import { inputClass, labelClass } from "./styles";

export function PasswordInput({
  id,
  label,
  value,
  onChange,
  shown,
  ...rest
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** True while the typed text is shown. */
  shown: boolean;
} & Pick<React.InputHTMLAttributes<HTMLInputElement>, "autoComplete" | "minLength">) {
  return (
    <div>
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      <input
        id={id}
        name={id}
        type={shown ? "text" : "password"}
        required
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`${inputClass} py-2.5 text-base`}
        {...rest}
      />
    </div>
  );
}

export function ShowPassword({
  shown,
  onChange,
}: {
  shown: boolean;
  onChange: (shown: boolean) => void;
}) {
  return (
    <label className="flex w-fit items-center gap-2 text-sm text-slate-700">
      <input
        type="checkbox"
        checked={shown}
        onChange={(e) => onChange(e.target.checked)}
        className="h-4 w-4 accent-navy-600"
      />
      Show password
    </label>
  );
}
