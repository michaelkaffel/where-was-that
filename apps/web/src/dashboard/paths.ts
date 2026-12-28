import type { Category } from '@wwt/shared';

/** The dashboard with one place picked, and nothing filtered out. */
export const pickedPlacePath = (id: string) => `/?place=${id}`;

/** The dashboard with only one category turned on. */
export const onlyCategoryPath = (id: string, categories: Category[]) => {
    const off = categories.map((each) => each.id).filter((each) => each !== id);
    return off.length === 0 ? '/' : `/?off=${off.join(',')}`;
};
