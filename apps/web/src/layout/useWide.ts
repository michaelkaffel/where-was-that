import { useSyncExternalStore } from 'react';

/**
 * Where the panel sits beside the map instead of over it: a computer or a
 * tablet, or a phone on its side. The styles that go with it repeat this, as
 * CSS can't read it from here: search for "width >= 44rem".
 */
const WIDE = '(width >= 44rem), ((width >= 36rem) and (height < 30rem))';

const subscribe = (onChange: () => void) => {
    const media = window.matchMedia(WIDE);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
};

export const useWide = () =>
    useSyncExternalStore(subscribe, () => window.matchMedia(WIDE).matches);
