// One sign for "this opens here": a gold down chevron that flips when its <details> opens.
// NN/g's accordion tests found a down caret is the clearest marker; a plus is overloaded, and
// no icon (or the browser's own triangle) makes people expect a new page. Same chevron as the
// Premium FAQ and the /commanders "More filters" box.
//
// Use it inside a <summary> whose <details> has the `group/disclosure` class, and give that
// summary DISCLOSURE_SUMMARY so the browser's own marker is hidden and only this one shows.
export const DISCLOSURE_SUMMARY =
  "list-none [&::-webkit-details-marker]:hidden rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold";

export default function DisclosureCaret({ className = "" }: { className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`h-4 w-4 shrink-0 text-gold transition-transform group-open/disclosure:rotate-180 motion-reduce:transition-none ${className}`}
    >
      <path d="M5 7.5l5 5 5-5" />
    </svg>
  );
}
