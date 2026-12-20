import { APP_SECURITY_HEADERS } from '@wwt/shared/security';
import { describe, expect, it } from 'vitest';
import { headersFile } from './security-headers-plugin.ts';

describe('headersFile', () => {
    const lines = headersFile().trimEnd().split('\n');

    it('applies to every path', () => {
        expect(lines[0]).toBe('/*');
    });

    it('lists every app security header, indented under the path', () => {
        const headers = Object.fromEntries(
            lines.slice(1).map((line) => {
                expect(line).toMatch(/^ {2}[A-Za-z-]+: \S/);
                const [name = '', ...rest] = line.trim().split(': ');
                return [name, rest.join(': ')];
            }),
        );
        expect(headers).toEqual(APP_SECURITY_HEADERS);
    });
});
