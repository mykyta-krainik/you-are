import type { Lang, TurningPoint } from '@you-are/shared';

type Props = { turningPoint: TurningPoint; lang: Lang };

const YEAR = 'text-muted-foreground tabular-nums';

function YearAndTitle({ turningPoint, yearClassName = YEAR }: { turningPoint: TurningPoint; yearClassName?: string }) {
  return (
    <>
      <span className={yearClassName}>{turningPoint.year}</span> {turningPoint.title}
    </>
  );
}

/** Year and title, written in the story language, as the subtitle of the story page. */
export function TurningPointTitle({ turningPoint, lang }: Props) {
  return (
    <p className="m-0 font-serif text-[1.25rem] leading-[1.35] font-normal flex items-center gap-2" lang={lang}>
      <YearAndTitle turningPoint={turningPoint} yearClassName={`font-sans text-[1rem] ${YEAR}`} />
    </p>
  );
}

/** Year, title and description, written in the story language. Spans only, so it can sit inside a radio's label. */
export function TurningPointSummary({ turningPoint, lang }: Props) {
  return (
    <span lang={lang}>
      <span className="mb-1 block font-semibold">
        <YearAndTitle turningPoint={turningPoint} />
      </span>
      <span className="mb-1 block">{turningPoint.description}</span>
    </span>
  );
}
