import type { ReactNode } from "react";

interface CardProps {
  children?: ReactNode;
  className?: string;
  onClick?: () => void;
}

/** Frosted-glass card (Aurora Glass). */
export const Card = ({ children, className = "", onClick }: CardProps) => (
  <div onClick={onClick} className={`glass-card rounded-2xl ${onClick ? "cursor-pointer transition-all hover:-translate-y-0.5" : ""} ${className}`}>
    {children}
  </div>
);
