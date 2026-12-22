import React, { useEffect, useState } from 'react';
import { ArrowRight, Newspaper } from 'lucide-react';
import { NewsArticle } from '../../types';
import newsFallbackImg from '../../assets/images/cricket_news_fallback_1797225723380.jpg';

interface NewsHighlightCardProps {
  article: NewsArticle | null;
  isDark: boolean;
  newsError?: string | null;
  onSelectNews: (article: NewsArticle) => void;
  onOpenNewsFeed: () => void;
}

export const NewsHighlightCard: React.FC<NewsHighlightCardProps> = ({
  article,
  isDark,
  newsError,
  onSelectNews,
  onOpenNewsFeed,
}) => {
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    setImageFailed(false);
  }, [article?.id, article?.imageUrl]);

  const resolvedImage =
    !imageFailed && article?.imageUrl ? article.imageUrl : newsFallbackImg;

  return (
    <section aria-labelledby="home-news-highlight-heading" className="space-y-3">
      <div className="flex items-center gap-2">
        <Newspaper
          className={`w-4 h-4 shrink-0 ${
            isDark ? 'text-cyan-400' : 'text-cyan-700'
          }`}
        />
        <h2
          id="home-news-highlight-heading"
          className="font-display text-xl sm:text-2xl font-bold tracking-tight"
        >
          Global Cricket Story
        </h2>
      </div>

      {article ? (
        <article
          className={`rounded-2xl border overflow-hidden grid grid-cols-1 md:grid-cols-12 items-stretch transition-colors duration-150 ${
            isDark
              ? 'bg-[#091b2e] border-slate-800 text-white'
              : 'bg-white border-slate-200 text-slate-900 shadow-xs'
          }`}
        >
          <div className="md:col-span-5 relative aspect-[16/10] md:aspect-auto md:min-h-[260px] bg-slate-900 overflow-hidden">
            <img
              src={resolvedImage}
              alt={article.title}
              referrerPolicy="no-referrer"
              loading="lazy"
              onError={() => setImageFailed(true)}
              className="w-full h-full object-cover"
            />
          </div>

          <div className="md:col-span-7 p-5 sm:p-7 flex flex-col justify-between gap-5">
            <div className="space-y-3">
              <div
                className={`flex flex-wrap items-center gap-2 text-xs ${
                  isDark ? 'text-cyan-400' : 'text-cyan-700'
                }`}
              >
                <span className="font-semibold">{article.category}</span>
                <span aria-hidden="true" className="opacity-60">
                  ·
                </span>
                <span className="font-medium">{article.source}</span>
                <span aria-hidden="true" className="opacity-60">
                  ·
                </span>
                <span
                  className={`font-mono ${
                    isDark ? 'text-slate-400' : 'text-slate-500'
                  }`}
                >
                  {article.timeAgo}
                </span>
              </div>

              <h3 className="text-lg sm:text-2xl font-bold leading-snug text-balance">
                {article.title}
              </h3>

              {article.summary && (
                <p
                  className={`text-xs sm:text-sm leading-relaxed line-clamp-3 ${
                    isDark ? 'text-slate-300' : 'text-slate-600'
                  }`}
                >
                  {article.summary}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-800/40 dark:border-slate-800">
              <span
                className={`text-xs font-mono ${
                  isDark ? 'text-slate-400' : 'text-slate-500'
                }`}
              >
                {article.readTime}
              </span>

              <button
                type="button"
                onClick={() => onSelectNews(article)}
                className="min-h-[44px] w-full sm:w-auto px-5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500"
              >
                <span>Read Full Story</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            </div>
          </div>
        </article>
      ) : (
        <div
          className={`p-6 rounded-2xl border flex flex-col sm:flex-row items-center justify-between gap-3 text-xs sm:text-sm ${
            isDark
              ? 'bg-[#091b2e] border-slate-800 text-slate-400'
              : 'bg-white border-slate-200 text-slate-500 shadow-xs'
          }`}
        >
          <span>
            {newsError
              ? `News feed temporarily unavailable (${newsError}).`
              : 'Global cricket news stories will appear here as feeds refresh.'}
          </span>
          <button
            type="button"
            onClick={onOpenNewsFeed}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-bold shrink-0"
          >
            Open News Feed
          </button>
        </div>
      )}
    </section>
  );
};
