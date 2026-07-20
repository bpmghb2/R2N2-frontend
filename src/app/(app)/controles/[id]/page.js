'use client';

import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { controlesService } from '@/services/controlesService';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import ControleEditor from '@/app/(app)/controles/components/ControleEditor';

export default function ControleDetalhePage() {
  const { id } = useParams();
  const { data, isLoading, error } = useQuery({
    queryKey: ['controles', 'detalhe', id],
    queryFn: () => controlesService.buscarPorId(id),
    enabled: !!id,
  });

  if (isLoading) return <LoadingSpinner label="Carregando controle..." className="py-20" />;
  if (error || !data?.data)
    return <div className="text-center text-sm text-rose-500 py-20">Controle não encontrado.</div>;

  return <ControleEditor controle={data.data} />;
}
