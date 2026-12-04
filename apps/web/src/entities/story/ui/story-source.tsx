import { WIKI_LICENSE, wikiPageUrl, type Story } from '@you-are/shared';

/** Required on every story page: the fiction label and the Wikipedia source with its license. */
export function StorySource({ story }: { story: Story }) {
  return (
    <p className="story-source">
      <span className="badge badge-fiction">Fictional simulation</span>{' '}
      <span>
        Based on facts from{' '}
        <a href={wikiPageUrl(story.wikiLang, story.pageId)} target="_blank" rel="noreferrer">
          the Wikipedia article on {story.leaderName}
        </a>
        , available under{' '}
        <a href={WIKI_LICENSE.url} target="_blank" rel="noreferrer license">
          {WIKI_LICENSE.name}
        </a>
        .
      </span>
    </p>
  );
}
