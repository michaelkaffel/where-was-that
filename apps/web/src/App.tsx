import { createBrowserRouter, RouterProvider } from 'react-router';
import SessionProvider from './auth/SessionProvider';
import { routes } from './routes';

const router = createBrowserRouter(routes);

const App = () => (
    <SessionProvider>
        <RouterProvider router={router} />
    </SessionProvider>
);

export default App;
