import { MARK } from "@/components/brand/KeystoneMark";

/**
 * The product name, ResilAIence. The word is navy like the ring of the mark,
 * and the letters "AI" take the colour of its keystone, so the name and the
 * mark read as one: AI is the stone that closes the ring.
 */

/** Product name as plain text, for titles, labels and anything read aloud. */
export const PRODUCT_NAME = "ResilAIence";

interface WordmarkProps {
  className?: string;
  /** Large display version with soft gradients, for the home page. */
  hero?: boolean;
}

/** The keystone's own colours: its base for small text, crown to base for the large name. */
const AI_INK = MARK.key[1];
const AI_GRADIENT = `linear-gradient(to bottom, ${MARK.key[0]}, ${MARK.key[1]})`;

export const Wordmark = ({ className = "", hero = false }: WordmarkProps) => {
  const clip = "bg-clip-text text-transparent";
  return (
    <span className={`whitespace-nowrap ${className}`} role="img" aria-label={PRODUCT_NAME} data-wordmark>
      <span aria-hidden="true" className={hero ? `${clip} bg-gradient-to-r from-[#1f2a52] to-[#33426b]` : ""}>Resil</span>
      <span aria-hidden="true" data-wordmark-ai className={hero ? `${clip} font-bold` : "font-bold"} style={hero ? { backgroundImage: AI_GRADIENT } : { color: AI_INK }}>AI</span>
      <span aria-hidden="true" className={hero ? `${clip} bg-gradient-to-r from-[#33426b] to-[#1f2a52]` : ""}>ence</span>
    </span>
  );
};
