import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../.env') });

import prisma from '../src/config/prisma.js';

const INITIAL_LOOKS = [
  {
    celebrity: 'ANANYA PANDAY & NAVYA NAVELI NANDA',
    caption: 'Bespoke Silver Sequin Bustier & Ivory Pleated Saree',
    tag: 'Couture Saree Edit',
    imageUrl: '/images/in-mc/ananya-navya.jpg',
    displayOrder: 0,
    isActive: true,
  },
  {
    celebrity: 'SHARVARI WAGH',
    caption: 'Chartreuse Hand-Embroidered Saree & Micro Pearl Potli',
    tag: 'Festive Saree',
    imageUrl: '/images/in-mc/sharvari-wagh.jpg',
    displayOrder: 1,
    isActive: true,
  },
  {
    celebrity: 'KIARA ADVANI',
    caption: 'Ivory & Champagne Zari Embroidered Grand Lehenga',
    tag: 'Bridal Atelier',
    imageUrl: 'https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=1200&h=1600&q=85',
    displayOrder: 2,
    isActive: true,
  },
  {
    celebrity: 'KRITI SANON',
    caption: 'Rose Gold Artisan Flare Kurta Ensemble',
    tag: 'Luxury Kurta Set',
    imageUrl: 'https://images.unsplash.com/photo-1566737236500-c8ac43014a67?auto=format&fit=crop&w=1200&h=1600&q=85',
    displayOrder: 3,
    isActive: true,
  },
  {
    celebrity: 'VAANI KAPOOR',
    caption: 'Ombre Metallic Sequin Gown with Cascading Train',
    tag: 'Red Carpet Gala',
    imageUrl: '/images/in-mc/vaani-kapoor.jpg',
    displayOrder: 4,
    isActive: true,
  },
];

async function seedCelebrityLooks() {
  console.log('Seeding Celebrity Looks (In MC)...');

  const existingCount = await prisma.celebrityLook.count();
  if (existingCount > 0) {
    console.log(`Celebrity looks already exist (${existingCount} records). Checking for updates...`);
  }

  for (const look of INITIAL_LOOKS) {
    const existing = await prisma.celebrityLook.findFirst({
      where: { celebrity: look.celebrity },
    });

    if (!existing) {
      await prisma.celebrityLook.create({
        data: look,
      });
      console.log(`+ Created look for: ${look.celebrity}`);
    } else {
      await prisma.celebrityLook.update({
        where: { id: existing.id },
        data: look,
      });
      console.log(`~ Updated look for: ${look.celebrity}`);
    }
  }

  const allLooks = await prisma.celebrityLook.findMany({
    orderBy: { displayOrder: 'asc' },
  });
  console.log(`Successfully seeded ${allLooks.length} celebrity looks.`);
  await prisma.$disconnect();
}

seedCelebrityLooks().catch((err) => {
  console.error('Error seeding celebrity looks:', err);
  process.exit(1);
});
