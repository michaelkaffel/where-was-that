import { useQuery } from '@tanstack/react-query';
import { placeListSchema } from '@wwt/shared';
import { request } from '../api/request';

// The signed-in user's places (DESIGN.md, Places and notes): one cached list,
// which every page and the map read.

const LIST_KEY = ['places'];

export const usePlaces = () =>
    useQuery({
        queryKey: LIST_KEY,
        queryFn: () => request('/places', placeListSchema),
        select: (list) => list.places,
    });
