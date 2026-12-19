import { describe, expect, it } from 'vitest';
import { newId } from './ids';
import { createNoteSchema, updateNoteSchema } from './notes';

describe('createNoteSchema', () => {
    it('takes a device-made id, a body and the capture time', () => {
        const note = {
            id: newId(),
            body: 'Bring bug spray.',
            capturedAt: new Date().toISOString(),
        };
        expect(createNoteSchema.parse(note)).toEqual(note);
    });

    it('rejects a blank or too-long body', () => {
        const base = { id: newId(), capturedAt: new Date().toISOString() };
        expect(
            createNoteSchema.safeParse({ ...base, body: ' \n ' }).success,
        ).toBe(false);
        expect(
            createNoteSchema.safeParse({ ...base, body: 'a'.repeat(5001) })
                .success,
        ).toBe(false);
    });
});

describe('updateNoteSchema', () => {
    it('trims the body', () => {
        expect(updateNoteSchema.parse({ body: ' Updated. ' })).toEqual({
            body: 'Updated.',
        });
    });
});
