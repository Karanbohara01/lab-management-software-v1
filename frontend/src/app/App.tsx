import { useEffect } from 'react';
import { RouterProvider } from 'react-router-dom';
import { useAppDispatch } from '@/store/hooks';
import { bootstrapAuth, sessionExpired, userRefreshed } from '@/features/auth/authSlice';
import { registerSessionExpiredHandler, registerUserRefreshedHandler } from '@/api/client';
import { router } from '@/routes/router';

export function App() {
  const dispatch = useAppDispatch();

  useEffect(() => {
    registerSessionExpiredHandler(() => {
      dispatch(sessionExpired());
      router.navigate('/login');
    });
    // `bootstrapAuth()` below reads the server-filtered permission payload exactly once, at mount.
    // A token refresh answers with that payload again, already re-filtered by the clinic's current
    // modules, so taking it is what lets a module switched off by a platform admin reach a tab that
    // has been open since before the change instead of waiting for a full reload.
    registerUserRefreshedHandler((user) => dispatch(userRefreshed(user)));
    void dispatch(bootstrapAuth());
  }, [dispatch]);

  // Opts into React Router v7's behavior now — silences the "Future Flag Warning" console
  // noise and avoids a breaking change on the next major upgrade.
  //
  // No `<MotionConfig>` here. This used to be `reducedMotion="never"`, to stop the Windows
  // "Animate controls and elements" toggle from quietly switching off the dashboard and chart
  // animations — but it renders *inside* the `reducedMotion="user"` config in `main.tsx`, and the
  // inner config wins. So every one of the ~40 animating components ignored the operating
  // system's "reduce motion" setting, cancelling the accessibility fix outright. Honouring the
  // user's stated preference is the point; a clinic that wants motion can leave the OS toggle on.
  return <RouterProvider router={router} future={{ v7_startTransition: true }} />;
}
