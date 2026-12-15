import type { HTMLAttributes, ReactNode } from "react";

interface CardProps extends Omit<HTMLAttributes<HTMLDivElement>, "onClick" | "className" | "children"> {
  children?: ReactNode;
  className?: string;
  onClick?: () => void;
}

/** White frosted-glass card. Other attributes (labels, data markers) pass through to the card itself. */
export const Card = ({ children, className = "", onClick, ...rest }: CardProps) => (
  <div {...rest} onClick={onClick} className={`glass-card rounded-2xl ${onClick ? "cursor-pointer transition-all hover:-translate-y-0.5" : ""} ${className}`}>
    {children}
  </div>
);
