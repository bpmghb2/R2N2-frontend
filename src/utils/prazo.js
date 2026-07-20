// =============================================================
// Cálculo de prazo em dias úteis — portado de ProjetoCRU/src/utils.ts.
// (Espelho para exibição; a regra de negócio autoritativa é do backend.)
// =============================================================

export const getBusinessDaysAfter = (startDateStr, daysToAdd) => {
  if (!startDateStr) return '—';
  const [year, month, day] = startDateStr.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  if (isNaN(date.getTime())) return '—';
  let daysAdded = 0;
  while (daysAdded < daysToAdd) {
    date.setDate(date.getDate() + 1);
    if (date.getDay() !== 0 && date.getDay() !== 6) daysAdded++;
  }
  return date.toLocaleDateString('pt-BR');
};

export const getRemainingDays = (createdAt, businessDaysTotal = 5, targetDate) => {
  if (!createdAt) return businessDaysTotal;
  let createdDate;
  if (createdAt.includes('T')) {
    createdDate = new Date(createdAt);
  } else {
    const [year, month, day] = createdAt.split('-').map(Number);
    createdDate = new Date(year, month - 1, day);
  }
  createdDate.setHours(0, 0, 0, 0);

  const deadline = new Date(createdDate);
  let daysAdded = 0;
  while (daysAdded < businessDaysTotal) {
    deadline.setDate(deadline.getDate() + 1);
    if (deadline.getDay() !== 0 && deadline.getDay() !== 6) daysAdded++;
  }

  const today = targetDate ? new Date(targetDate) : new Date();
  today.setHours(0, 0, 0, 0);

  let remaining = 0;
  const current = new Date(today);
  if (current.getTime() <= deadline.getTime()) {
    while (current.getTime() < deadline.getTime()) {
      current.setDate(current.getDate() + 1);
      if (current.getDay() !== 0 && current.getDay() !== 6) remaining++;
    }
    return remaining;
  }
  while (current.getTime() > deadline.getTime()) {
    current.setDate(current.getDate() - 1);
    if (current.getDay() !== 0 && current.getDay() !== 6) remaining--;
  }
  return remaining;
};

export const getAdjustedDateForUnfreeze = (frozenRemainingDays, businessDaysTotal, format = 'iso') => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const targetDeadline = new Date(today);
  let daysAdded = 0;
  if (frozenRemainingDays >= 0) {
    while (daysAdded < frozenRemainingDays) {
      targetDeadline.setDate(targetDeadline.getDate() + 1);
      if (targetDeadline.getDay() !== 0 && targetDeadline.getDay() !== 6) daysAdded++;
    }
  } else {
    const absDays = Math.abs(frozenRemainingDays);
    while (daysAdded < absDays) {
      targetDeadline.setDate(targetDeadline.getDate() - 1);
      if (targetDeadline.getDay() !== 0 && targetDeadline.getDay() !== 6) daysAdded++;
    }
  }
  const newStartDate = new Date(targetDeadline);
  let daysSubtracted = 0;
  while (daysSubtracted < businessDaysTotal) {
    newStartDate.setDate(newStartDate.getDate() - 1);
    if (newStartDate.getDay() !== 0 && newStartDate.getDay() !== 6) daysSubtracted++;
  }
  if (format === 'yyyy-mm-dd') {
    const tzOffset = newStartDate.getTimezoneOffset();
    const localDate = new Date(newStartDate.getTime() - tzOffset * 60 * 1000);
    return localDate.toISOString().split('T')[0];
  }
  const now = new Date();
  newStartDate.setHours(now.getHours(), now.getMinutes(), now.getSeconds(), now.getMilliseconds());
  return newStartDate.toISOString();
};
