/**
 * Where to go after signing in: the `redirect` query value when it is a path
 * on this site, else home. Anything else (`https://…`, `//host`, `/\host`,
 * `javascript:`) is ignored, so a crafted link can't send someone off the
 * site after they sign in.
 */
export const safeRedirect = (value: string | null): string => {
    if (value === null) return '/';
    if (!value.startsWith('/') || value.startsWith('//')) return '/';
    if (value.includes('\\')) return '/';
    // Control characters can turn into a host in some browsers' parsing.
    const hasControl = [...value].some((char) => {
        const code = char.charCodeAt(0);
        return code < 0x20 || code === 0x7f;
    });
    if (hasControl) return '/';
    return value;
};
