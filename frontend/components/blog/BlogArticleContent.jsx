'use client';

import sanitizeHtml from 'sanitize-html';

const SANITIZE_OPTIONS = {
  allowedTags: [
    'p', 'br', 'strong', 'b', 'em', 'i', 'u', 's', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
    'ul', 'ol', 'li', 'blockquote', 'a', 'img', 'figure', 'figcaption', 'pre', 'code',
    'table', 'thead', 'tbody', 'tr', 'th', 'td', 'div', 'span', 'hr', 'video',
  ],
  allowedAttributes: {
    a: ['href', 'title', 'target', 'rel'],
    img: ['src', 'alt', 'title', 'width', 'height', 'loading'],
    video: ['src', 'controls', 'poster', 'width', 'height'],
    '*': ['class'],
  },
  allowedSchemes: ['http', 'https', 'mailto', 'tel'],
  allowedSchemesByTag: { img: ['http', 'https', 'data'], video: ['http', 'https'] },
  allowProtocolRelative: false,
};

function renderSafeHtml(html) {
  const source = html || '<p>No article content written yet.</p>';
  return sanitizeHtml(source, SANITIZE_OPTIONS);
}

export default function BlogArticleContent({ html = '' }) {
  return (
    <div className="mc-blog-prose-wrap">
      <div
        className="mc-blog-prose"
        dangerouslySetInnerHTML={{ __html: renderSafeHtml(html) }}
      />
      <style jsx global>{`
        .mc-blog-prose {
          color: var(--text-body);
          font-family: var(--sans);
          font-size: 1.0625rem;
          line-height: 1.85;
          word-break: break-word;
        }
        .mc-blog-prose h1 {
          font-family: var(--serif);
          color: var(--text-heading);
          font-size: clamp(1.85rem, 3vw, 2.5rem);
          font-weight: 600;
          line-height: 1.2;
          margin: 2rem 0 1rem;
          letter-spacing: -0.01em;
        }
        .mc-blog-prose h2 {
          font-family: var(--serif);
          color: var(--text-heading);
          font-size: clamp(1.5rem, 2.4vw, 2rem);
          font-weight: 600;
          line-height: 1.25;
          margin: 2rem 0 0.85rem;
          padding-bottom: 0.4rem;
          border-bottom: 1px solid var(--border);
        }
        .mc-blog-prose h3 {
          font-family: var(--serif);
          color: var(--text-heading);
          font-size: clamp(1.25rem, 2vw, 1.55rem);
          font-weight: 600;
          line-height: 1.3;
          margin: 1.5rem 0 0.65rem;
        }
        .mc-blog-prose p {
          margin: 0 0 1.25rem;
        }
        .mc-blog-prose a {
          color: var(--accent);
          text-decoration: underline;
          text-underline-offset: 3px;
          font-weight: 500;
        }
        .mc-blog-prose a:hover {
          color: var(--gold-text);
        }
        .mc-blog-prose strong {
          color: var(--text-heading);
          font-weight: 600;
        }
        .mc-blog-prose ul,
        .mc-blog-prose ol {
          margin: 1rem 0 1.35rem 1.5rem;
          padding-left: 0.5rem;
        }
        .mc-blog-prose ul {
          list-style-type: disc;
        }
        .mc-blog-prose ol {
          list-style-type: decimal;
        }
        .mc-blog-prose li {
          margin-bottom: 0.45rem;
          padding-left: 0.25rem;
        }
        .mc-blog-prose blockquote {
          margin: 1.75rem 0;
          padding: 1.15rem 1.5rem;
          border-left: 3px solid var(--gold);
          background: var(--surface-raised);
          border-radius: 0 0.75rem 0.75rem 0;
          font-family: var(--serif);
          font-style: italic;
          font-size: 1.22rem;
          color: var(--text-heading);
        }
        .mc-blog-prose figure.blog-media-figure {
          margin: 2rem auto;
          background: var(--surface-raised);
          border: 1px solid var(--border);
          border-radius: 0.9rem;
          overflow: hidden;
        }
        .mc-blog-prose img {
          display: block;
          width: 100%;
          max-height: 620px;
          object-fit: cover;
          margin: 1.5rem auto;
          border-radius: 0.75rem;
        }
        .mc-blog-prose figure.blog-media-figure img {
          margin: 0;
          border-radius: 0;
        }
        .mc-blog-prose video {
          display: block;
          width: 100%;
          max-height: 580px;
          background: #0a0908;
          margin: 1.5rem auto;
          border-radius: 0.75rem;
        }
        .mc-blog-prose figure.blog-media-figure video {
          margin: 0;
          border-radius: 0;
        }
        .mc-blog-prose figcaption {
          padding: 0.75rem 1rem;
          font-size: 0.85rem;
          color: var(--text-muted);
          text-align: center;
          border-top: 1px solid var(--border);
          font-style: italic;
        }
      `}</style>
    </div>
  );
}
