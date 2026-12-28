import React from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import rehypeHighlight from 'rehype-highlight';
import rehypeSanitize from 'rehype-sanitize';

export const MarkdownMessage: React.FC<{ content: string }> = ({ content }) => (
  <div className="nova-prose break-words">
    <ReactMarkdown
      remarkPlugins={[remarkGfm, remarkMath]}
      rehypePlugins={[rehypeSanitize, rehypeKatex, rehypeHighlight]}
      components={{
        a: ({ href, children }) => {
          const safe = href && /^(https?:\/\/|mailto:)/i.test(href) ? href : '#';
          return (
            <a href={safe} target="_blank" rel="noopener noreferrer" className="text-cyan-400 hover:underline">
              {children}
            </a>
          );
        },
      }}
    >
      {content}
    </ReactMarkdown>
  </div>
);
