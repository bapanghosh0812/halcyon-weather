import { Fragment } from 'react';

/**
 * A translated sentence with links in it. The template names each link as a
 * placeholder ("Forecasts from {openMeteo}…"), so every language can put the
 * links wherever its word order needs them.
 */
export function Linked({ template, links }: { template: string; links: Record<string, [href: string, text: string]> }) {
  const parts = template.split(/\{(\w+)\}/g);
  return (
    <>
      {parts.map((part, i) => {
        if (i % 2 === 0) return <Fragment key={i}>{part}</Fragment>;
        const link = links[part];
        if (!link) return <Fragment key={i}>{`{${part}}`}</Fragment>;
        return (
          <a key={i} href={link[0]} target="_blank" rel="noopener noreferrer">
            {link[1]}
          </a>
        );
      })}
    </>
  );
}
