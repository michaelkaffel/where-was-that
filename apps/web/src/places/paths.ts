/** The place form, with a category already chosen when there is one. */
export const addPlacePath = (categoryId?: string) =>
    categoryId === undefined
        ? '/places/new'
        : `/places/new?category=${categoryId}`;

export const placePath = (id: string) => `/places/${id}`;
