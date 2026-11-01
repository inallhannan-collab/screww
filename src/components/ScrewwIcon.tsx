import React from "react";

interface ScrewwIconProps {
  className?: string;
  variant?: "black" | "white" | "auto";
  alt?: string;
}

export const ScrewwIcon: React.FC<ScrewwIconProps> = ({
  className = "h-4 w-4",
  variant = "auto",
  alt = "SCREWW Logo",
}) => {
  const isWhite =
    variant === "white" ||
    (variant === "auto" &&
      (className.includes("text-white") || className.includes("text-neutral-100")));

  const src = isWhite ? "/screww-logo-white.png" : "/screww-logo-original.png";

  return (
    <img
      src={src}
      alt={alt}
      className={`inline-block object-contain shrink-0 ${className}`}
    />
  );
};

export default ScrewwIcon;
