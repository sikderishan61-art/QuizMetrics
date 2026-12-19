import { useId, type ReactNode } from "react";

interface CardProps {
  title: string;
  description?: string;
  children: ReactNode;
  headingLevel?: 2 | 3;
}

/** A labelled section: the heading names the region for assistive technology. */
export function Card({ title, description, children, headingLevel = 2 }: CardProps) {
  const id = useId();
  const Heading = headingLevel === 2 ? "h2" : "h3";
  return (
    <section className="card" aria-labelledby={id}>
      <Heading id={id} className="card__title">
        {title}
      </Heading>
      {description && <p className="card__description">{description}</p>}
      {children}
    </section>
  );
}
