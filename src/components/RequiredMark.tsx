// Marks a form field as required. When forms only mark the optional fields, people miss required
// ones (Baymard), so required fields get a visible star too. The star is hidden from screen
// readers: the field's own `required` attribute already makes them say "required".
export function RequiredMark() {
  return (
    <span aria-hidden="true" className="ml-0.5 text-gold-bright">
      *
    </span>
  );
}

/** The one-line key for the star, shown once above the fields. */
export function RequiredLegend({ className = "" }: { className?: string }) {
  return (
    <p aria-hidden="true" className={`text-xs text-muted ${className}`}>
      Fields marked <span className="text-gold-bright">*</span> are required.
    </p>
  );
}
