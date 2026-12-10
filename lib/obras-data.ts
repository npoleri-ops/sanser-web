export type ObraCategory = 'Dos Aguas' | 'Un Agua' | 'Reticulado' | 'Galpones' | 'Taller';

export interface Obra {
  id: string;
  title: string;
  category: ObraCategory;
  src: string;
}

export const OBRAS_DATA: Obra[] = [
  // Dos Aguas
  { id: 'da-1', title: 'Estructura Dos Aguas 1', category: 'Dos Aguas', src: '/obras/Dos Aguas/1d.png' },
  { id: 'da-2', title: 'Estructura Dos Aguas 2', category: 'Dos Aguas', src: '/obras/Dos Aguas/2d.png' },
  { id: 'da-3', title: 'Estructura Dos Aguas 3', category: 'Dos Aguas', src: '/obras/Dos Aguas/3d.png' },
  { id: 'da-7', title: 'Estructura Dos Aguas 7', category: 'Dos Aguas', src: '/obras/Dos Aguas/7d.png' },

  // Galpones
  { id: 'g-1', title: 'Galpón 1', category: 'Galpones', src: '/obras/Galpones/1g.png' },
  { id: 'g-2', title: 'Galpón 2', category: 'Galpones', src: '/obras/Galpones/2g.png' },
  { id: 'g-3', title: 'Galpón 3', category: 'Galpones', src: '/obras/Galpones/3g.png' },

  // Taller
  { id: 't-10', title: 'Envío a Mendoza — Carga de columnas y chapas', category: 'Taller', src: '/obras/Taller/mendoza-1.jpeg' },
  { id: 't-11', title: 'Envío a Mendoza — Estructura reticulada lista para despacho', category: 'Taller', src: '/obras/Taller/mendoza-2.jpeg' },
  { id: 't-9', title: 'Envío a Trenque Lauquen, Buenos Aires', category: 'Taller', src: '/obras/Taller/trenque-lauquen.jpeg' },
  { id: 't-1', title: 'Trabajo en Taller 1', category: 'Taller', src: '/obras/Taller/4d.jpg' },
  { id: 't-2', title: 'Trabajo en Taller 2', category: 'Taller', src: '/obras/Taller/5d.jpg' },
  { id: 't-3', title: 'Trabajo en Taller 3', category: 'Taller', src: '/obras/Taller/6d.png' },
  { id: 't-4', title: 'Trabajo en Taller 4', category: 'Taller', src: '/obras/Taller/1t.jpg' },
  { id: 't-5', title: 'Trabajo en Taller 5', category: 'Taller', src: '/obras/Taller/2t.jpg' },
  { id: 't-6', title: 'Trabajo en Taller 6', category: 'Taller', src: '/obras/Taller/3t.jpg' },
  { id: 't-7', title: 'Trabajo en Taller 7', category: 'Taller', src: '/obras/Taller/4t.jpg' },
  { id: 't-8', title: 'Trabajo en Taller 8', category: 'Taller', src: '/obras/Taller/5t.jpg' },

  // Un Agua
  { id: 'ua-1', title: 'Estructura Un Agua 1', category: 'Un Agua', src: '/obras/Un Agua/1a.png' },
  { id: 'ua-2', title: 'Estructura Un Agua 2', category: 'Un Agua', src: '/obras/Un Agua/2a.png' },
  { id: 'ua-3', title: 'Estructura Un Agua 3', category: 'Un Agua', src: '/obras/Un Agua/3a.jpg' },
  { id: 'ua-4', title: 'Estructura Un Agua 4', category: 'Un Agua', src: '/obras/Un Agua/4a.jpg' },
  { id: 'ua-5', title: 'Estructura Un Agua 5', category: 'Un Agua', src: '/obras/Un Agua/5a.jpg' },
  { id: 'ua-6', title: 'Estructura Un Agua 6', category: 'Un Agua', src: '/obras/Un Agua/6a.jpg' },
  { id: 'ua-9', title: 'Estructura Un Agua 9', category: 'Un Agua', src: '/obras/Un Agua/9a.jpeg' },
  { id: 'ua-10', title: 'Estructura Un Agua 10', category: 'Un Agua', src: '/obras/Un Agua/10a.jpeg' },

  // Reticulado
  { id: 'r-1', title: 'Estructura Reticulado 1', category: 'Reticulado', src: '/obras/Reticulado/g1.png' },
  { id: 'r-2', title: 'Estructura Reticulado 2', category: 'Reticulado', src: '/obras/Reticulado/g2.png' },
  { id: 'r-3', title: 'Estructura Reticulado 3', category: 'Reticulado', src: '/obras/Reticulado/g3.png' },
];
