import type { Lang } from '@you-are/shared';

/** Model output as plain text: blank lines split paragraphs, single line breaks are kept. */
export function StoryText({ text, lang }: { text: string; lang: Lang }) {
  const paragraphs = text
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);

  return (
    <div className="story-text" lang={lang}>
      {paragraphs.map((paragraph, index) => (
        <p key={index}>{paragraph}</p>
      ))}
    </div>
  );
}
