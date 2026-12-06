import type { Lang } from '@you-are/shared';

const PARAGRAPH = 'mx-0 mt-0 mb-[1em] whitespace-pre-line [overflow-wrap:anywhere] last:mb-0';

/**
 * Model output as plain text: blank lines split paragraphs, single line breaks are kept. While `streaming`, a blinking
 * caret follows the last paragraph.
 */
export function StoryText({ text, lang, streaming = false }: { text: string; lang: Lang; streaming?: boolean }) {
  const paragraphs = text
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);

  return (
    <div className="font-serif text-[1.2rem] leading-[1.68] phone:text-[1.125rem]" lang={lang}>
      {paragraphs.map((paragraph, index) => (
        <p
          key={index}
          className={
            streaming && index === paragraphs.length - 1
              ? `${PARAGRAPH} after:ml-[0.1rem] after:text-muted-foreground after:content-['▍'] after:animate-blink motion-reduce:after:animate-none`
              : PARAGRAPH
          }
        >
          {paragraph}
        </p>
      ))}
    </div>
  );
}
