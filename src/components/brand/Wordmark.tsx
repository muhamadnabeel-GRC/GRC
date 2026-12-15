/**
 * The product name, ResilAIence. The letters "AI" are set in the berry colour
 * that every AI button in the product uses, so the name shows what they stand for.
 */

/** Product name as plain text, for titles, labels and anything read aloud. */
export const PRODUCT_NAME = "ResilAIence";

interface WordmarkProps {
  className?: string;
  /** Large display version with soft gradients, for the home page. */
  hero?: boolean;
}

const AI_INK = "#b0506e";

export const Wordmark = ({ className = "", hero = false }: WordmarkProps) => {
  const clip = "bg-clip-text text-transparent";
  return (
    <span className={`whitespace-nowrap ${className}`} role="img" aria-label={PRODUCT_NAME} data-wordmark>
      <span aria-hidden="true" className={hero ? `${clip} bg-gradient-to-r from-[#1f2a52] to-[#3d4a68]` : ""}>Resil</span>
      <span aria-hidden="true" data-wordmark-ai className={hero ? `${clip} bg-gradient-to-b from-[#cf6f8e] to-[#a3405f] font-bold` : "font-bold"} style={hero ? undefined : { color: AI_INK }}>AI</span>
      <span aria-hidden="true" className={hero ? `${clip} bg-gradient-to-r from-[#3d4a68] to-[#36837c]` : ""}>ence</span>
    </span>
  );
};
