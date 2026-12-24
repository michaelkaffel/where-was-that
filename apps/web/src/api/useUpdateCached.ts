import { type QueryKey, useQueryClient } from '@tanstack/react-query';

/**
 * Changes a cached answer after a change the API has accepted, first stopping
 * any older answer on its way, which would put the old data back.
 */
export const useUpdateCached = <Answer>(queryKey: QueryKey) => {
    const client = useQueryClient();
    return async (change: (answer: Answer) => Answer) => {
        await client.cancelQueries({ queryKey });
        const cached = client.getQueryData<Answer>(queryKey);
        if (cached === undefined) {
            // What was stopped was the first load. Start it again, or a page
            // showing it would wait forever.
            void client.invalidateQueries({ queryKey });
            return;
        }
        client.setQueryData<Answer>(queryKey, change(cached));
    };
};
