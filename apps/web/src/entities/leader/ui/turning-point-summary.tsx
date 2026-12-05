import type { Lang, TurningPoint } from '@you-are/shared';

type Props = { turningPoint: TurningPoint; lang: Lang };

function YearAndTitle({ turningPoint }: { turningPoint: TurningPoint }) {
  return (
    <>
      <span className="turning-point-year">{turningPoint.year}</span> {turningPoint.title}
    </>
  );
}

/** Year and title, written in the story language. */
export function TurningPointTitle({ turningPoint, lang }: Props) {
  return (
    <p className="turning-point-title" lang={lang}>
      <YearAndTitle turningPoint={turningPoint} />
    </p>
  );
}

/** Year, title and description, written in the story language. Spans only, so it can sit inside a radio's label. */
export function TurningPointSummary({ turningPoint, lang }: Props) {
  return (
    <span className="turning-point" lang={lang}>
      <span className="turning-point-title">
        <YearAndTitle turningPoint={turningPoint} />
      </span>
      <span className="turning-point-description">{turningPoint.description}</span>
    </span>
  );
}
