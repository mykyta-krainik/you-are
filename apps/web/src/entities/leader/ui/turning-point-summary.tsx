import type { Lang, TurningPoint } from '@you-are/shared';

type Props = { turningPoint: TurningPoint; lang: Lang };

/** Year and title, written in the story language. */
export function TurningPointTitle({ turningPoint, lang }: Props) {
  return (
    <p className="turning-point-title" lang={lang}>
      <span className="turning-point-year">{turningPoint.year}</span> {turningPoint.title}
    </p>
  );
}

/** Year, title and description, written in the story language. */
export function TurningPointSummary({ turningPoint, lang }: Props) {
  return (
    <div className="turning-point" lang={lang}>
      <TurningPointTitle turningPoint={turningPoint} lang={lang} />
      <p className="turning-point-description">{turningPoint.description}</p>
    </div>
  );
}
