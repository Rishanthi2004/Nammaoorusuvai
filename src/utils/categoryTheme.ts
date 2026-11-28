export interface CategoryPalette {
  text: string;
  softBg: string;
  border: string;
  activeBtn: string;
  idleBtn: string;
}

export function getCategoryPalette(category: string): CategoryPalette {
  const key = category.trim().toLowerCase();

  if (key === 'veg' || key === 'breakfast') {
    return {
      text: 'text-[#15803D]',
      softBg: 'bg-[#F0FDF4]',
      border: 'border-[#BBF7D0]',
      activeBtn: 'bg-[#15803D] text-white border-[#15803D]',
      idleBtn: 'border-[#BBF7D0] bg-[#F0FDF4] text-[#166534] hover:bg-[#DCFCE7]',
    };
  }

  if (key === 'non-veg' || key === 'dinner') {
    return {
      text: 'text-[#C2410C]',
      softBg: 'bg-[#FFF7ED]',
      border: 'border-[#FED7AA]',
      activeBtn: 'bg-[#C2410C] text-white border-[#C2410C]',
      idleBtn: 'border-[#FED7AA] bg-[#FFF7ED] text-[#9A3412] hover:bg-[#FFEDD5]',
    };
  }

  if (key === 'drinks' || key === 'coffee') {
    return {
      text: 'text-[#B45309]',
      softBg: 'bg-[#FFFBEB]',
      border: 'border-[#FDE68A]',
      activeBtn: 'bg-[#D97706] text-white border-[#D97706]',
      idleBtn: 'border-[#FDE68A] bg-[#FFFBEB] text-[#92400E] hover:bg-[#FEF3C7]',
    };
  }

  if (key === 'desserts' || key === 'sweets') {
    return {
      text: 'text-[#D97706]',
      softBg: 'bg-[#FFF8EE]',
      border: 'border-[#FFD8A8]',
      activeBtn: 'bg-[#E85D04] text-white border-[#E85D04]',
      idleBtn: 'border-[#FFD8A8] bg-[#FFF8EE] text-[#C2410C] hover:bg-[#FFEDD5]',
    };
  }

  return {
    text: 'text-[#E85D04]',
    softBg: 'bg-[#FFF4E6]',
    border: 'border-[#F3E6D3]',
    activeBtn: 'bg-[#E85D04] text-white border-[#E85D04]',
    idleBtn: 'border-[#F3E6D3] bg-[#FFFBF4] text-[#C2410C] hover:bg-[#FFF4E6]',
  };
}
