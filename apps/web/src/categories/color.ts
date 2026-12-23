import type { CategoryColor } from '@wwt/shared';

/** The CSS color for a category's color name (styles/tokens.css). */
export const categoryColor = (color: CategoryColor) =>
    `var(--category-${color})`;
