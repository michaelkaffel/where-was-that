import { existsSync } from 'node:fs';
import { expect, it } from 'vitest';
import { welcomeContent } from '../../api/src/welcome/content.ts';

it('has a file for every photo the welcome friend shares', () => {
    const { avatarKey, places } = welcomeContent;
    const files = [
        ...(avatarKey === null ? [] : [avatarKey]),
        ...places.flatMap(({ imageKey }) => [
            `${imageKey}/display`,
            `${imageKey}/thumbnail`,
        ]),
    ];
    // Vitest runs from apps/web.
    expect(files.filter((file) => !existsSync(`public/${file}.webp`))).toEqual(
        [],
    );
});
