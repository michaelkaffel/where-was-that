import { existsSync } from 'node:fs';
import { expect, it } from 'vitest';
import { demoAccounts, demoPlaces } from '../../api/src/demo/content.ts';
import { welcomeFriend } from '../../api/src/welcome/content.ts';

it('has a file for every photo the app comes with', () => {
    const accounts = [welcomeFriend, ...demoAccounts];
    const places = [...accounts.flatMap(({ places }) => places), ...demoPlaces];
    const files = [
        ...accounts.flatMap(({ avatarKey }) => avatarKey ?? []),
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
