import { forwardRef, type HTMLAttributes } from 'react';
import styles from './Card.module.css';

type DivProps = HTMLAttributes<HTMLDivElement>;
const cx = (...c: (string | undefined)[]) => c.filter(Boolean).join(' ');

/** Groups related content on a surface. Not clickable: for a clickable row, use a link or button inside. */
export const Card = forwardRef<HTMLDivElement, DivProps>(({ className, ...props }, ref) => (
  <div ref={ref} className={cx(styles.card, className)} {...props} />
));
Card.displayName = 'Card';

export const CardHeader = forwardRef<HTMLDivElement, DivProps>(({ className, ...props }, ref) => (
  <div ref={ref} className={cx(styles.header, className)} {...props} />
));
CardHeader.displayName = 'CardHeader';

export interface CardTitleProps extends HTMLAttributes<HTMLHeadingElement> {
  /** Heading level for the document outline. The look stays the same. */
  as?: 'h2' | 'h3' | 'h4';
}

export const CardTitle = forwardRef<HTMLHeadingElement, CardTitleProps>(({ as: Heading = 'h3', className, ...props }, ref) => (
  <Heading ref={ref} className={cx(styles.title, className)} {...props} />
));
CardTitle.displayName = 'CardTitle';

export const CardDescription = forwardRef<HTMLParagraphElement, HTMLAttributes<HTMLParagraphElement>>(
  ({ className, ...props }, ref) => <p ref={ref} className={cx(styles.description, className)} {...props} />,
);
CardDescription.displayName = 'CardDescription';

export const CardContent = forwardRef<HTMLDivElement, DivProps>(({ className, ...props }, ref) => (
  <div ref={ref} className={cx(styles.content, className)} {...props} />
));
CardContent.displayName = 'CardContent';

export const CardFooter = forwardRef<HTMLDivElement, DivProps>(({ className, ...props }, ref) => (
  <div ref={ref} className={cx(styles.footer, className)} {...props} />
));
CardFooter.displayName = 'CardFooter';
