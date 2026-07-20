import ProtectedLayout from '@/components/layout/ProtectedLayout';

export default function AppGroupLayout({ children }) {
  return <ProtectedLayout>{children}</ProtectedLayout>;
}
