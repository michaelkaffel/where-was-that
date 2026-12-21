import * as z from 'zod';

// Imported first by main.tsx. The shared schemas run in the browser too, and
// zod checks once whether it may compile faster validators with
// `new Function`. The Content-Security-Policy forbids that (no 'unsafe-eval',
// DESIGN.md, Request hardening); zod catches the refusal, but the browser
// still reports a violation on every page load. `jitless` skips the check.
// Set here, not in @wwt/shared, which has no side effects at import time.
z.config({ jitless: true });
