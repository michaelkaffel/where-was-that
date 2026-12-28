import { createBrowserRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import QueryProvider from './api/QueryProvider';
import SessionProvider from './auth/SessionProvider';
import { routes } from './routes';

const router = createBrowserRouter(routes);

const App = () => (
    <SessionProvider>
        <QueryProvider>
            <RouterProvider router={router} />
        </QueryProvider>
    </SessionProvider>
);

export default App;
