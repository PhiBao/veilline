import type { ButtonHTMLAttributes, ReactNode } from "react";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "seal";
  block?: boolean;
  children: ReactNode;
};

export default function Button({
  variant = "primary",
  block,
  className = "",
  children,
  ...rest
}: Props) {
  const cls = [
    "btn",
    variant === "secondary" ? "btn-secondary" : "",
    variant === "seal" ? "btn-seal" : "",
    block ? "btn-block" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <button type="button" className={cls} {...rest}>
      {children}
    </button>
  );
}
