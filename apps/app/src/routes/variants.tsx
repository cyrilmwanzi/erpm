import { createFileRoute, redirect } from '@tanstack/react-router';

export const Route = createFileRoute('/variants')({
  beforeLoad: () => {
    throw redirect({ to: '/items', replace: true });
  },
  component: () => null,
});
