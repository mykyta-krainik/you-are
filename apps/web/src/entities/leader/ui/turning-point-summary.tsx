import type { Lang, TurningPoint } from '@you-are/shared';

/** Year, title and description, written in the story language. */
export function TurningPointSummary({ turningPoint, lang }: { turningPoint: TurningPoint; lang: Lang }) {
  return (
    <div className="turning-point" lang={lang}>
      <p className="turning-point-title">
        <span className="turning-point-year">{turningPoint.year}</span> {turningPoint.title}
      </p>
      <p className="turning-point-description">{turningPoint.description}</p>
    </div>
  );
}
