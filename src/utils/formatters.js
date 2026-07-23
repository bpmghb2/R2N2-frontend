// =============================================================
// Formatadores — portados de ProjetoCRU/src/utils.ts (sem sha256).
// =============================================================

export const formatBRL = (val) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val || 0);

export const formatNumberBR = (val) =>
  new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(val || 0);

export const formatDateBR = (dateStr) => {
  if (!dateStr) return '—';
  if (dateStr.includes('-')) {
    const parts = dateStr.split('T')[0].split('-');
    if (parts.length === 3) {
      if (parts[0].length === 4) return `${parts[2]}/${parts[1]}/${parts[0]}`;
      if (parts[2].length === 4) return `${parts[0]}/${parts[1]}/${parts[2]}`;
    }
  }
  try {
    const d = new Date(dateStr);
    if (!isNaN(d.getTime())) {
      const day = String(d.getDate()).padStart(2, '0');
      const month = String(d.getMonth() + 1).padStart(2, '0');
      return `${day}/${month}/${d.getFullYear()}`;
    }
  } catch {}
  return dateStr;
};

// Data + hora (dd/mm/aaaa hh:mm). Mostra a hora só quando o valor a possui (ISO com "T").
export const formatDateTimeBR = (v) => {
  if (!v) return '—';
  const d = new Date(v);
  if (isNaN(d.getTime())) return formatDateBR(v);
  const dia = String(d.getDate()).padStart(2, '0');
  const mes = String(d.getMonth() + 1).padStart(2, '0');
  const ano = d.getFullYear();
  const temHora = typeof v === 'string' && v.includes('T');
  if (!temHora) return `${dia}/${mes}/${ano}`;
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${dia}/${mes}/${ano} ${hh}:${mm}`;
};

export const getUserNameFromEmail = (email, customUsers) => {
  if (!email) return '';
  const cleanEmail = email.trim().toLowerCase();
  if (customUsers && customUsers[cleanEmail]) {
    const val = customUsers[cleanEmail];
    if (typeof val === 'string') return val;
    if (val && typeof val === 'object' && 'name' in val) return val.name;
  }
  return email.split('@')[0];
};

export const getHistoryUserFromEmail = (email) => {
  if (!email || email === 'rnadministrador@system.local') return 'Sistema';
  return email;
};

export const copyToClipboard = async (text) => {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {}
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.cssText = 'top:0;left:0;position:fixed;opacity:0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
};

export const copyRichTextToClipboard = async (plainText, htmlText) => {
  try {
    if (navigator.clipboard && typeof window !== 'undefined' && 'ClipboardItem' in window) {
      const blobPlain = new Blob([plainText], { type: 'text/plain' });
      const blobHtml = new Blob([htmlText], { type: 'text/html' });
      await navigator.clipboard.write([
        new ClipboardItem({ 'text/plain': blobPlain, 'text/html': blobHtml }),
      ]);
      return true;
    }
  } catch {}
  return copyToClipboard(plainText);
};
