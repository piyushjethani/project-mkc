import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../.env') });

import prisma from '../src/config/prisma.js';

const INITIAL_UPCOMING_VIDEO = {
  title: 'BECOMING',
  subtitle: 'A regal couture preview. Where heritage craftsmanship meets modern bridal silhouettes.',
  badge: 'UPCOMING COLLECTION',
  videoUrl: '/videos/upcoming-becoming.mp4',
  thumbnailUrl: '/videos/upcoming-becoming-poster.jpg',
  ctaText: 'VIEW THE COLLECTION',
  ctaUrl: '/collections/couture',
  displayOrder: 0,
  isActive: true,
};

async function seedUpcomingVideo() {
  console.log('Seeding Upcoming Video...');

  const existing = await prisma.upcomingVideo.findFirst({
    where: { title: INITIAL_UPCOMING_VIDEO.title },
  });

  if (!existing) {
    const created = await prisma.upcomingVideo.create({
      data: INITIAL_UPCOMING_VIDEO,
    });
    console.log(`+ Created upcoming video: ${created.title} (ID: ${created.id})`);
  } else {
    const updated = await prisma.upcomingVideo.update({
      where: { id: existing.id },
      data: INITIAL_UPCOMING_VIDEO,
    });
    console.log(`~ Updated upcoming video: ${updated.title} (ID: ${updated.id})`);
  }

  const all = await prisma.upcomingVideo.findMany();
  console.log(`Total upcoming videos in database: ${all.length}`);
  await prisma.$disconnect();
}

seedUpcomingVideo().catch((err) => {
  console.error('Error seeding upcoming video:', err);
  process.exit(1);
});
