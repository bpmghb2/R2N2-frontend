import { QueryClient } from '@tanstack/react-query';

let client;

// Reaproveita a mesma instância entre re-renders no cliente.
export function getQueryClient() {
  if (!client) {
    client = new QueryClient({
      defaultOptions: {
        queries: {
          staleTime: 30_000,
          refetchOnWindowFocus: false,
          retry: 1,
        },
      },
    });
  }
  return client;
}
