import type { ReactNode } from "react";

/** Paginakop van de app, als h3 omdat de pagina zelf al een h1 en h2 heeft. */
export function PhoneHeader({ eyebrow, title, description, actions }: { eyebrow: string; title: string; description: string; actions?: ReactNode }) {
  return (
    <header className="k-page-header">
      <div className="k-page-header-text">
        <p className="k-eyebrow">{eyebrow}</p>
        <h3 className="l-ph">{title}</h3>
        <p className="k-page-header-description">{description}</p>
      </div>
      {actions ? <div className="k-page-header-actions">{actions}</div> : null}
    </header>
  );
}

export function DayTile({ weekday, day }: { weekday: string; day: number }) {
  return (
    <span className="classbook-daytile" data-today="true" aria-hidden="true">
      <span className="classbook-daytile-weekday">{weekday}</span><span className="classbook-daytile-number">{day}</span>
    </span>
  );
}
