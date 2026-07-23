'use client';

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import Header from './Header';
import Sidebar from './Sidebar';
import TrocaSenhaModal from './TrocaSenhaModal';
import AppBadge from '@/components/AppBadge';
import PullToRefresh from '@/components/PullToRefresh';
import LoadingSpinner from '@/components/ui/LoadingSpinner';

// Rotas que exibem a sidebar de lista (workspace de cotações/controles).
const COM_SIDEBAR = ['/cotacoes', '/controles'];

export default function ProtectedLayout({ children }) {
  const { usuario, carregando } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  // Perfil "cliente" só acessa o Painel de Pendências (lista de cards).
  useEffect(() => {
    if (usuario?.perfil === 'cliente' && pathname !== '/pendencias') {
      router.replace('/pendencias');
    }
  }, [usuario, pathname, router]);

  if (carregando) {
    return (
      <div className="fixed inset-0 flex items-center justify-center bg-[#f8fafc]">
        <LoadingSpinner label="Carregando sessão..." />
      </div>
    );
  }

  if (!usuario) {
    // O middleware já redireciona; isto evita flash de conteúdo protegido.
    return (
      <div className="fixed inset-0 flex items-center justify-center bg-[#f8fafc]">
        <LoadingSpinner label="Redirecionando..." />
      </div>
    );
  }

  // Primeiro acesso de usuário migrado: força a troca de senha antes de tudo.
  if (usuario.precisa_trocar_senha) {
    return <TrocaSenhaModal />;
  }

  const mostrarSidebar = COM_SIDEBAR.some((p) => pathname.startsWith(p));

  return (
    <div className="flex flex-col min-h-screen lg:h-screen bg-[#f8fafc]">
      <AppBadge />
      <Header />
      <div className="flex flex-1 min-h-0 flex-col lg:flex-row">
        {mostrarSidebar && <Sidebar />}
        <main className="flex-1 min-h-0 lg:overflow-y-auto p-3 sm:p-6">
          <PullToRefresh>{children}</PullToRefresh>
        </main>
      </div>
    </div>
  );
}
