/**
 * Company cast: departments and character looks. Single source of truth for the server seed and
 * the web app. Original pixel/voxel art, no external assets.
 */
export interface DepartmentDef { id: string; name: string; description: string; color: string; sortOrder: number }

export const DEPARTMENTS: readonly DepartmentDef[] = [
  { id: 'executive', name: 'Diretoria', description: 'Sala do CEO', color: '#D9A85B', sortOrder: 0 },
  { id: 'product', name: 'Gestão e Produto', description: 'Planejamento, requisitos e coordenação', color: '#7C8CF8', sortOrder: 1 },
  { id: 'design', name: 'Design e Experiência', description: 'UX/UI, Design Systems e acessibilidade', color: '#E879C6', sortOrder: 2 },
  { id: 'engineering', name: 'Engenharia', description: 'Arquitetura e desenvolvimento', color: '#60A5FA', sortOrder: 3 },
  { id: 'quality', name: 'Qualidade e Segurança', description: 'Testes, revisão e segurança', color: '#4ADE80', sortOrder: 4 },
  { id: 'marketing', name: 'Marketing', description: 'Posicionamento, campanhas e conteúdo', color: '#FB923C', sortOrder: 5 },
  { id: 'business', name: 'Negócios', description: 'Modelo de negócio, propostas e precificação', color: '#2DD4BF', sortOrder: 6 },
];

export interface CharacterDef { palette: Record<string, string>; traits: { hair: string; outfit: string; accessory: string } }

export const CHARACTERS: Readonly<Record<string, CharacterDef>> = {
  atlas: { palette: { hair: '#6B4226', skin: '#E8B98F', top: '#3B4A9C', accent: '#8B7CF6', pants: '#2A2F45', shoes: '#1B1E2B' }, traits: { hair: 'side-part', outfit: 'blazer', accessory: 'tablet' } },
  iris: { palette: { hair: '#D46BB0', skin: '#F1C7A3', top: '#8E5BD6', accent: '#F59BD0', pants: '#33264D', shoes: '#F2F4F7' }, traits: { hair: 'bob', outfit: 'patterned-jacket', accessory: 'earrings' } },
  orion: { palette: { hair: '#1F1B18', skin: '#C88E62', top: '#2D4A6E', accent: '#60A5FA', pants: '#2B2F36', shoes: '#E5E7EB' }, traits: { hair: 'messy', outfit: 'hoodie', accessory: 'glasses+headphones' } },
  sentinel: { palette: { hair: '#2E2A26', skin: '#9C6B4A', top: '#2F5D45', accent: '#4ADE80', pants: '#3A3F47', shoes: '#22262B' }, traits: { hair: 'short', outfit: 'vest', accessory: 'badge' } },
  nova: { palette: { hair: '#B5651D', skin: '#F3CFAE', top: '#E25C3D', accent: '#FB923C', pants: '#3B2A2A', shoes: '#1B1E2B' }, traits: { hair: 'bun', outfit: 'blazer', accessory: 'earrings' } },
  lyra: { palette: { hair: '#2B2340', skin: '#D9A27A', top: '#F2C14E', accent: '#FACC15', pants: '#2E3440', shoes: '#F2F4F7' }, traits: { hair: 'long', outfit: 'sweater', accessory: 'glasses' } },
  hermes: { palette: { hair: '#3A2A20', skin: '#8D5A3B', top: '#1F4E5F', accent: '#2DD4BF', pants: '#1E293B', shoes: '#1B1E2B' }, traits: { hair: 'curly', outfit: 'blazer', accessory: 'badge' } },
};
