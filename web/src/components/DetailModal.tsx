import { useEffect, useRef, type ReactNode } from 'react';
import { ExternalLink, X } from 'lucide-react';
import type { SourceItem, SpecialReport } from '../types/brief';
import { formatShortDate, getCampMeta, getStanceLabel, parseSimpleMarkdown } from '../utils/format';

function renderInlineMarkdown(text: string): ReactNode[] {
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\(https?:\/\/[^)\s]+\))/g);
  return tokens.map((tok, idx) => {
    if (tok.startsWith('**') && tok.endsWith('**') && tok.length > 4) {
      return (
        <strong key={idx} className="font-semibold" style={{ color: 'var(--text-primary)' }}>
          {tok.slice(2, -2)}
        </strong>
      );
    }
    if (tok.startsWith('`') && tok.endsWith('`') && tok.length > 2) {
      return (
        <code
          key={idx}
          className="rounded px-1.5 py-0.5 font-mono text-xs"
          style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-primary)' }}
        >
          {tok.slice(1, -1)}
        </code>
      );
    }
    const linkMatch = /^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/.exec(tok);
    if (linkMatch) {
      return (
        <a
          key={idx}
          href={linkMatch[2]}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-0.5 font-medium underline underline-offset-2 hover:opacity-80"
          style={{ color: 'var(--accent-ws)' }}
        >
          {linkMatch[1]}
          <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
        </a>
      );
    }
    return <span key={idx}>{tok}</span>;
  });
}

interface DetailModalProps {
  item: SourceItem | null;
  special: SpecialReport | null;
  onClose: () => void;
}

export function DetailModal({ item, special, onClose }: DetailModalProps) {
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!item && !special) return;
    closeBtnRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [item, special, onClose]);

  if (!item && !special) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={item ? item.title : special?.title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="max-h-[88vh] w-full max-w-3xl overflow-y-auto rounded-t-2xl border p-5 sm:rounded-2xl"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-hairline)',
          color: 'var(--text-primary)',
        }}
      >
        <div className="flex items-start justify-between gap-3 border-b pb-3" style={{ borderColor: 'var(--border-hairline)' }}>
          <div className="min-w-0">
            {item && (
              <>
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <span
                    className="rounded px-2 py-0.5 font-semibold"
                    style={{
                      backgroundColor: getCampMeta(item.camp).softVar,
                      color: getCampMeta(item.camp).accentVar,
                    }}
                  >
                    {item.source_name}
                  </span>
                  <span style={{ color: 'var(--text-muted)' }}>{getStanceLabel(item.stance)}</span>
                  <span className="tabular-nums" style={{ color: 'var(--text-muted)' }}>
                    {formatShortDate(item.published_at)}
                  </span>
                </div>
                <h2 className="font-editorial mt-2 text-lg font-bold leading-snug">
                  {item.title_zh || item.title}
                </h2>
              </>
            )}
            {special && (
              <>
                <div className="flex items-center gap-2 text-xs">
                  <span
                    className="rounded px-2 py-0.5 font-semibold"
                    style={{
                      backgroundColor: 'var(--accent-personal-soft)',
                      color: 'var(--accent-personal)',
                    }}
                  >
                    {special.source_label}
                  </span>
                  <span className="tabular-nums" style={{ color: 'var(--text-muted)' }}>
                    {formatShortDate(special.published_at)}
                  </span>
                </div>
                <h2 className="font-editorial mt-2 text-lg font-bold leading-snug">{special.title}</h2>
                <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
                  {special.subtitle}
                </p>
              </>
            )}
          </div>

          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="关闭详情"
            className="shrink-0 rounded-lg border p-1.5"
            style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {item && (
          <div className="mt-4 space-y-4 text-sm leading-relaxed">
            {item.title_zh && item.title_zh !== item.title && (
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                原始标题：{item.title}
              </p>
            )}
            <div className="rounded-lg p-3.5" style={{ backgroundColor: 'var(--bg-subtle)' }}>
              <p className="font-medium">{item.summary_zh}</p>
            </div>
            {item.key_points.length > 0 && (
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
                  结构化要点
                </h3>
                <ul className="mt-2 list-disc space-y-1.5 pl-5" style={{ color: 'var(--text-secondary)' }}>
                  {item.key_points.map((kp, i) => (
                    <li key={i}>{kp}</li>
                  ))}
                </ul>
              </div>
            )}
            {item.metrics_cited.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                  提及数值：
                </span>
                {item.metrics_cited.map((m) => (
                  <span
                    key={m}
                    className="tabular-nums rounded px-2 py-0.5 text-xs font-semibold"
                    style={{ backgroundColor: 'var(--bg-subtle)' }}
                  >
                    {m}
                  </span>
                ))}
              </div>
            )}
            {(item.url.startsWith('http://') || item.url.startsWith('https://')) && (
              <a
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg px-4 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-90"
                style={{ backgroundColor: getCampMeta(item.camp).accentVar }}
              >
                阅读一手原文
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
              </a>
            )}
          </div>
        )}

        {special && (
          <div className="mt-4 space-y-3 text-sm leading-relaxed">
            {parseSimpleMarkdown(special.body_md).map((blk, i) => {
              if (blk.type === 'h2') {
                return (
                  <h3 key={i} className="font-editorial pt-2 text-base font-bold">
                    {blk.text}
                  </h3>
                );
              }
              if (blk.type === 'h3') {
                return (
                  <h4 key={i} className="pt-1.5 text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                    {blk.text}
                  </h4>
                );
              }
              if (blk.type === 'h4') {
                return (
                  <h5 key={i} className="pt-1 text-xs font-bold tracking-wide" style={{ color: 'var(--accent-ws)' }}>
                    {blk.text}
                  </h5>
                );
              }
              if (blk.type === 'image') {
                return (
                  <figure
                    key={i}
                    className="my-3 overflow-hidden rounded-xl border"
                    style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-subtle)' }}
                  >
                    <a href={blk.src} target="_blank" rel="noopener noreferrer" className="block">
                      <img
                        src={blk.src}
                        alt={blk.alt}
                        loading="lazy"
                        className="h-auto w-full object-contain bg-white"
                      />
                    </a>
                    <figcaption
                      className="flex items-center justify-between gap-2 px-3 py-2 text-[11px]"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      <span>{blk.alt}</span>
                      <a
                        href={blk.src}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="shrink-0 font-medium underline"
                        style={{ color: 'var(--accent-ws)' }}
                      >
                        原图缩放
                      </a>
                    </figcaption>
                  </figure>
                );
              }
              if (blk.type === 'table') {
                return (
                  <div
                    key={i}
                    className="my-3 overflow-x-auto rounded-xl border"
                    style={{ borderColor: 'var(--border-hairline)' }}
                  >
                    <table className="w-full border-collapse text-left text-xs leading-relaxed">
                      <thead>
                        <tr style={{ backgroundColor: 'var(--bg-subtle)' }}>
                          {blk.headers.map((h, hi) => (
                            <th
                              key={hi}
                              className="whitespace-nowrap border-b px-3 py-2 font-semibold"
                              style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                            >
                              {renderInlineMarkdown(h)}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {blk.rows.map((row, ri) => (
                          <tr
                            key={ri}
                            style={{
                              backgroundColor: ri % 2 === 1 ? 'var(--bg-subtle)' : 'var(--bg-surface)',
                            }}
                          >
                            {blk.headers.map((_, ci) => (
                              <td
                                key={ci}
                                className="tabular-nums min-w-[110px] border-b px-3 py-2 align-top"
                                style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }}
                              >
                                {renderInlineMarkdown(row[ci] ?? '')}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                );
              }
              if (blk.type === 'quote') {
                return (
                  <blockquote
                    key={i}
                    className="border-l-2 pl-3 text-xs"
                    style={{ borderColor: 'var(--accent-personal)', color: 'var(--text-secondary)' }}
                  >
                    {renderInlineMarkdown(blk.text)}
                  </blockquote>
                );
              }
              if (blk.type === 'li') {
                return (
                  <p key={i} className="pl-3 text-sm" style={{ color: 'var(--text-secondary)' }}>
                    • {renderInlineMarkdown(blk.text)}
                  </p>
                );
              }
              return (
                <p key={i} style={{ color: 'var(--text-secondary)' }}>
                  {renderInlineMarkdown(blk.text)}
                </p>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
