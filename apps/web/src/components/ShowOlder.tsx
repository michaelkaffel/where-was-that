import Alert from './Alert';
import Button from './Button';

type Props = {
    /** A list that loads a page at a time (TanStack Query's infinite query). */
    list: {
        hasNextPage: boolean;
        isFetchingNextPage: boolean;
        isFetchNextPageError: boolean;
        fetchNextPage: () => unknown;
    };
};

/** Loads a list's next page, while there is one. */
const ShowOlder = ({ list }: Props) => (
    <>
        {list.isFetchNextPageError && (
            <Alert tone="error">Couldn’t load more. Try again.</Alert>
        )}
        {list.hasNextPage && (
            <div>
                <Button
                    variant="secondary"
                    inline
                    busy={list.isFetchingNextPage}
                    busyText="Loading…"
                    onClick={() => void list.fetchNextPage()}
                >
                    Show older
                </Button>
            </div>
        )}
    </>
);

export default ShowOlder;
