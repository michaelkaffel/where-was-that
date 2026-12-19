// Placeholder until the React app is scaffolded: proves the page and the API
// are served together by the one Worker.
import { APP_NAME } from '@wwt/shared';

const showApiStatus = async () => {
    const title = document.getElementById('title');
    if (!title) return;
    try {
        const res = await fetch('/api/health');
        title.textContent = `${APP_NAME}: API ${res.ok ? 'ok' : 'unavailable'}`;
    } catch {
        title.textContent = `${APP_NAME}: API unreachable`;
    }
};

void showApiStatus();
