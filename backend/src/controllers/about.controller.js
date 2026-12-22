import prisma from '../config/prisma.js';
import { sendError, sendSuccess } from '../utils/response.js';
import { deleteCloudinaryAsset } from './media.controller.js';

const DEFAULT_FOUNDER_IMG =
  'https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=900&q=85';

let seedPromise = null;

export async function ensureAboutCmsSeeded() {
  const existingCount = await prisma.aboutSection.count();
  if (existingCount > 0) return;

  if (seedPromise) {
    await seedPromise;
    return;
  }

  seedPromise = (async () => {
    try {
      await prisma.$transaction(async (tx) => {
        const recheck = await tx.aboutSection.count();
        if (recheck > 0) return;

        await tx.aboutPageSetting.create({
          data: {
            metaTitle: 'About Us | Muskan Collection — Founded by Piyush Jethani',
            metaDescription:
              'Discover the story of Muskan Collection, trusted Indian ethnic and luxury bridal wear boutique since 2015 founded by Piyush Jethani.',
            ogImageUrl: DEFAULT_FOUNDER_IMG,
            canonicalUrl: '/about',
          },
        });

        // 1. Hero
        await tx.aboutSection.create({
          data: {
            sectionName: 'Hero Brand Introduction',
            sectionType: 'hero',
            title: 'Elegance in Every Thread',
            subtitle: 'Our Heritage & Passion',
            shortDescription:
              'Founded in 2015 by Piyush Jethani, Muskan Collection is an ode to timeless Indian craftsmanship, regal bridal couture, and the delicate art of bespoke celebratory dressing.',
            layoutType: 'text_only',
            backgroundColor: 'default',
            textAlignment: 'center',
            displayOrder: 0,
            isActive: true,
            status: 'published',
          },
        });

        // 2. Founder's Vision
        const founderSec = await tx.aboutSection.create({
          data: {
            sectionName: "Founder's Vision",
            sectionType: 'founder_vision',
            title: "A Decade of Dressing India's Royal Celebrations",
            subtitle: "Founder's Vision",
            shortDescription:
              'Muskan Collection began in 2015 under the visionary leadership of Piyush Jethani with a singular ambition: to bridge classical royal Indian silhouettes with contemporary, effortless grace for modern women.',
            detailedDescription:
              'What started as an intimate boutique has grown into a trusted destination for bridal trousseaux, festive edits, and heirloom occasion wear. Each lehenga, saree, and sharara set is conceptualized with months of intricate zardozi, hand-placed crystals, and artisanal dabka embroidery.',
            content: {
              imageUrl: DEFAULT_FOUNDER_IMG,
              imageBadge: 'Trusted Boutique Since 2015',
              imageCaption: 'Bhilwara Flagship Atelier',
              quote:
                "A woman's outfit on her special day is not merely fabric; it is a tapestry of her aspirations, memories, and familial celebration. We treat every stitch with that sacred reverence.",
              founderName: 'Piyush Jethani',
              founderDesignation: 'Founder & Creative Director',
              estYear: '2015',
              paragraphs: [
                'Muskan Collection began in 2015 under the visionary leadership of Piyush Jethani with a singular ambition: to bridge classical royal Indian silhouettes with contemporary, effortless grace for modern women.',
                'What started as an intimate boutique has grown into a trusted destination for bridal trousseaux, festive edits, and heirloom occasion wear. Each lehenga, saree, and sharara set is conceptualized with months of intricate zardozi, hand-placed crystals, and artisanal dabka embroidery.',
              ],
            },
            layoutType: 'image_left',
            backgroundColor: 'surface',
            textAlignment: 'left',
            displayOrder: 1,
            isActive: true,
            status: 'published',
          },
        });

        await tx.aboutSectionMedia.create({
          data: {
            sectionId: founderSec.id,
            category: 'founder',
            mediaType: 'image',
            mediaUrl: DEFAULT_FOUNDER_IMG,
            title: 'Bhilwara Flagship Atelier',
            caption: 'Trusted Boutique Since 2015 · Bhilwara Flagship Atelier',
            altText: 'Muskan Collection Atelier Bridal Showcase',
            isFeatured: true,
            displayOrder: 0,
          },
        });

        // 3. Brand Story / Our Journey
        const journeySec = await tx.aboutSection.create({
          data: {
            sectionName: 'Our Journey & Heritage Timeline',
            sectionType: 'brand_story',
            title: 'Our Journey Through the Years',
            subtitle: 'Est. 2015 · Bhilwara, Rajasthan',
            shortDescription:
              'From a boutique storefront in Azad Chowk to dressing celebrations across India.',
            content: {
              estYear: '2015',
            },
            layoutType: 'timeline',
            backgroundColor: 'raised',
            textAlignment: 'center',
            displayOrder: 2,
            isActive: true,
            status: 'published',
          },
        });

        await tx.aboutJourneyMilestone.createMany({
          data: [
            {
              sectionId: journeySec.id,
              year: '2015',
              title: 'Foundation of Muskan Collection',
              subtitle: 'Bhilwara Flagship Opening',
              description:
                'Piyush Jethani founded Muskan Collection in Bhilwara with curated handwoven sarees and artisanal festive ensembles.',
              imageUrl: DEFAULT_FOUNDER_IMG,
              displayOrder: 0,
              isActive: true,
            },
            {
              sectionId: journeySec.id,
              year: '2018',
              title: 'Bridal Couture Expansion',
              subtitle: 'Bespoke Zardozi & Gota Atelier',
              description:
                'Launched bespoke bridal lehenga customization, collaborating directly with master karigars from Jaipur and Lucknow.',
              displayOrder: 1,
              isActive: true,
            },
            {
              sectionId: journeySec.id,
              year: '2021',
              title: 'Festive & Celebrity Lookbooks',
              subtitle: 'National Trousseau Styling',
              description:
                'Expanded pan-India concierge styling and insured express delivery for weddings and milestone occasions.',
              displayOrder: 2,
              isActive: true,
            },
            {
              sectionId: journeySec.id,
              year: '2026',
              title: 'Digital Flagship & Couture Studio',
              subtitle: 'Modern Heritage Online',
              description:
                'Uniting heritage craftsmanship with personalized online fittings, video showcases, and worldwide styling consultations.',
              displayOrder: 3,
              isActive: true,
            },
          ],
        });

        // 4. Four Pillars
        const pillarsSec = await tx.aboutSection.create({
          data: {
            sectionName: 'The Four Pillars',
            sectionType: 'pillars',
            title: 'The Four Pillars of Muskan Collection',
            subtitle: 'Our Philosophy',
            shortDescription: 'Our commitment to every bride and discerning patron.',
            layoutType: 'cards',
            backgroundColor: 'default',
            textAlignment: 'center',
            displayOrder: 3,
            isActive: true,
            status: 'published',
          },
        });

        await tx.aboutPillar.createMany({
          data: [
            {
              sectionId: pillarsSec.id,
              iconName: 'Sparkles',
              title: 'Timeless Craftsmanship',
              shortDescription:
                'Handcrafted by multigenerational master karigars specializing in authentic zardozi, gota, and threadwork.',
              detailedDescription:
                'Every motif is sketched in-house and embroidered meticulously over weeks using archival handcraft techniques.',
              displayOrder: 0,
              isActive: true,
            },
            {
              sectionId: pillarsSec.id,
              iconName: 'Award',
              title: 'Royal Indian Heritage',
              shortDescription:
                'Rooted in Rajasthani and Mughal court aesthetics reimagined for contemporary celebratory wardrobes.',
              detailedDescription:
                'Our silhouettes celebrate royal heirloom drapes, rich jewel tones, and traditional Indian textile lineages.',
              displayOrder: 1,
              isActive: true,
            },
            {
              sectionId: pillarsSec.id,
              iconName: 'Heart',
              title: 'Premium Quality',
              shortDescription:
                'We select only premium micro-velvets, pure Banarasi georgettes, raw silks, and delicate Italian tulles.',
              detailedDescription:
                'Each garment undergoes multi-stage fabric and finishing inspection before leaving our studio.',
              displayOrder: 2,
              isActive: true,
            },
            {
              sectionId: pillarsSec.id,
              iconName: 'ShieldCheck',
              title: 'Customer Excellence',
              shortDescription:
                'Bespoke waist, blouse, and length customizations with insured Pan-India express dispatch.',
              detailedDescription:
                'Direct WhatsApp concierge styling and dedicated post-order care ensure an effortless bridal journey.',
              displayOrder: 3,
              isActive: true,
            },
          ],
        });

        // 5. Craftsmanship & Collections
        await tx.aboutSection.create({
          data: {
            sectionName: 'Craftsmanship & Collections',
            sectionType: 'craftsmanship',
            title: 'Craftsmanship & Couture Collections',
            subtitle: 'Bridal · Festive · Designer Edits',
            shortDescription:
              'From heavily embellished bridal lehengas to fluid Banarasi sarees and contemporary Indo-western gowns.',
            detailedDescription:
              'Our collections span Bridal Trousseau, Festive Specials, Traditional Indian Ensembles, Designer Silhouettes, and intricate Hand Embroidery perfected by veteran artisans.',
            content: {
              imageUrl:
                'https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=900&q=85',
              highlights: [
                'Bridal Lehengas & Trousseau',
                'Festive & Wedding Guest Edits',
                'Pure Silk Sarees & Traditional Suits',
                'Designer Gowns & Contemporary Cuts',
                'Hand Zardozi, Dabka & Gota Patti',
              ],
            },
            layoutType: 'image_right',
            backgroundColor: 'surface',
            textAlignment: 'left',
            displayOrder: 4,
            isActive: true,
            status: 'published',
          },
        });

        // 6. Behind the Scenes
        const btsSec = await tx.aboutSection.create({
          data: {
            sectionName: 'Behind the Scenes',
            sectionType: 'behind_the_scenes',
            title: 'Inside the Muskan Atelier',
            subtitle: 'Behind the Scenes',
            shortDescription:
              'A glimpse into our fabric sourcing, sketching tables, hand-embroidery frames, and bridal photoshoots.',
            layoutType: 'image_gallery',
            backgroundColor: 'raised',
            textAlignment: 'center',
            displayOrder: 5,
            isActive: true,
            status: 'published',
          },
        });

        await tx.aboutSectionMedia.createMany({
          data: [
            {
              sectionId: btsSec.id,
              category: 'behind_the_scenes',
              mediaType: 'image',
              mediaUrl: DEFAULT_FOUNDER_IMG,
              title: 'Bridal Draping & Fitting',
              caption: 'Personal silhouette consultations in our flagship salon.',
              altText: 'Bridal draping at Muskan Collection',
              displayOrder: 0,
            },
            {
              sectionId: btsSec.id,
              category: 'behind_the_scenes',
              mediaType: 'image',
              mediaUrl:
                'https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=900&q=85',
              title: 'Pure Silk & Zari Selection',
              caption: 'Handpicking heirloom Banarasi weaves and dyed silk swatches.',
              altText: 'Silk fabric curation',
              displayOrder: 1,
            },
          ],
        });

        // 7. Brand Gallery / Video Showcase
        const gallerySec = await tx.aboutSection.create({
          data: {
            sectionName: 'Brand Gallery & Films',
            sectionType: 'media_gallery',
            title: 'Couture Gallery & Runway Films',
            subtitle: 'Visual Lookbook',
            shortDescription:
              'Explore high-resolution lookbook frames and atelier runway films celebrating Indian elegance in motion.',
            layoutType: 'image_video_combo',
            backgroundColor: 'default',
            textAlignment: 'center',
            displayOrder: 6,
            isActive: true,
            status: 'published',
          },
        });

        await tx.aboutSectionMedia.create({
          data: {
            sectionId: gallerySec.id,
            category: 'gallery',
            mediaType: 'image',
            mediaUrl:
              'https://images.unsplash.com/photo-1595777457583-95e059d581b8?auto=format&fit=crop&w=900&q=85',
            title: 'Festive Evening Showcase',
            caption: 'Hand-embellished celebratory ensemble from the signature collection.',
            altText: 'Muskan Collection Festive Showcase',
            isFeatured: true,
            displayOrder: 0,
          },
        });

        // 8. Brand Values / Why Choose Us
        const valuesSec = await tx.aboutSection.create({
          data: {
            sectionName: 'Why Choose Muskan Collection',
            sectionType: 'brand_values',
            title: 'Why Discerning Patrons Choose Us',
            subtitle: 'Our Promise',
            shortDescription:
              'Every detail of your shopping experience is crafted with transparency, authenticity, and care.',
            layoutType: 'cards',
            backgroundColor: 'surface',
            textAlignment: 'center',
            displayOrder: 7,
            isActive: true,
            status: 'published',
          },
        });

        await tx.aboutBrandValue.createMany({
          data: [
            {
              sectionId: valuesSec.id,
              iconName: 'CheckCircle2',
              title: '100% Authentic Couture',
              description: 'Every outfit is crafted in verified fabrics with genuine handwork.',
              displayOrder: 0,
              isActive: true,
            },
            {
              sectionId: valuesSec.id,
              iconName: 'Scissors',
              title: 'Made-to-Measure Tailoring',
              description: 'Custom blouse, waist, and length adjustments fitted to you.',
              displayOrder: 1,
              isActive: true,
            },
            {
              sectionId: valuesSec.id,
              iconName: 'Truck',
              title: 'Pan-India Insured Dispatch',
              description: 'Carefully boxed and tracked express delivery nationwide.',
              displayOrder: 2,
              isActive: true,
            },
            {
              sectionId: valuesSec.id,
              iconName: 'MessageCircle',
              title: 'Dedicated Stylist Access',
              description: 'Direct guidance from our founders and bridal stylists on WhatsApp.',
              displayOrder: 3,
              isActive: true,
            },
          ],
        });

        // 9. Final Brand Statement
        await tx.aboutSection.create({
          data: {
            sectionName: 'Final Brand Statement',
            sectionType: 'final_statement',
            title: 'Ready to Discover Your Dream Outfit?',
            subtitle: 'Muskan Collection Atelier',
            shortDescription:
              'Browse our new bridal and festive arrivals online, or chat directly with our founder and master stylists.',
            content: {
              ctaPrimaryText: 'Explore New Arrivals',
              ctaPrimaryUrl: '/new-arrivals',
              ctaSecondaryText: 'Book Styling Call',
              ctaSecondaryUrl:
                'https://wa.me/919829356967?text=Namaste%20Piyush%20ji!%20I%20would%20like%20to%20schedule%20a%20personal%20bridal%20styling%20consultation.',
              contactPageUrl: '/contact',
            },
            layoutType: 'quote',
            backgroundColor: 'raised',
            textAlignment: 'center',
            displayOrder: 8,
            isActive: true,
            status: 'published',
          },
        });
      });
    } finally {
      seedPromise = null;
    }
  })();

  await seedPromise;
}

async function fetchFullCmsState(publicOnly = false) {
  await ensureAboutCmsSeeded();

  const sectionWhere = publicOnly ? { isActive: true, status: 'published' } : {};
  const itemWhere = publicOnly ? { isActive: true } : {};

  const [sections, pillars, milestones, brandValues, media, seo] = await Promise.all([
    prisma.aboutSection.findMany({
      where: sectionWhere,
      orderBy: [{ displayOrder: 'asc' }, { id: 'asc' }],
      include: {
        mediaItems: { orderBy: [{ displayOrder: 'asc' }, { id: 'asc' }] },
        pillars: { where: itemWhere, orderBy: [{ displayOrder: 'asc' }, { id: 'asc' }] },
        milestones: { where: itemWhere, orderBy: [{ displayOrder: 'asc' }, { id: 'asc' }] },
        brandValues: { where: itemWhere, orderBy: [{ displayOrder: 'asc' }, { id: 'asc' }] },
      },
    }),
    prisma.aboutPillar.findMany({
      where: itemWhere,
      orderBy: [{ displayOrder: 'asc' }, { id: 'asc' }],
    }),
    prisma.aboutJourneyMilestone.findMany({
      where: itemWhere,
      orderBy: [{ displayOrder: 'asc' }, { id: 'asc' }],
    }),
    prisma.aboutBrandValue.findMany({
      where: itemWhere,
      orderBy: [{ displayOrder: 'asc' }, { id: 'asc' }],
    }),
    prisma.aboutSectionMedia.findMany({
      orderBy: [{ displayOrder: 'asc' }, { id: 'asc' }],
    }),
    prisma.aboutPageSetting.findFirst({ orderBy: { id: 'asc' } }),
  ]);

  return { sections, pillars, milestones, brandValues, media, seo };
}

// ==========================================
// PUBLIC CONTROLLER
// ==========================================

export const getPublicAboutPage = async (_req, res, next) => {
  try {
    const data = await fetchFullCmsState(true);
    return sendSuccess(res, {
      message: 'About Us content retrieved successfully.',
      data,
    });
  } catch (error) {
    return next(error);
  }
};

// ==========================================
// ADMIN OVERVIEW & SEO
// ==========================================

export const getAdminAboutOverview = async (_req, res, next) => {
  try {
    const data = await fetchFullCmsState(false);

    const totalSections = data.sections.length;
    const publishedSections = data.sections.filter((s) => s.status === 'published' && s.isActive).length;
    const draftSections = data.sections.filter((s) => s.status === 'draft').length;
    const inactiveSections = data.sections.filter((s) => !s.isActive).length;
    const totalImages = data.media.filter((m) => m.mediaType === 'image').length;
    const totalVideos = data.media.filter((m) => m.mediaType === 'video').length;

    const timestamps = [
      ...data.sections.map((s) => new Date(s.updatedAt).getTime()),
      ...data.pillars.map((p) => new Date(p.updatedAt).getTime()),
      ...data.milestones.map((m) => new Date(m.updatedAt).getTime()),
      ...data.brandValues.map((v) => new Date(v.updatedAt).getTime()),
      ...(data.seo?.updatedAt ? [new Date(data.seo.updatedAt).getTime()] : []),
    ].filter((t) => Number.isFinite(t));

    const lastUpdatedAt = timestamps.length > 0 ? new Date(Math.max(...timestamps)).toISOString() : null;

    return sendSuccess(res, {
      data: {
        stats: {
          totalSections,
          publishedSections,
          draftSections,
          inactiveSections,
          totalImages,
          totalVideos,
          totalPillars: data.pillars.length,
          totalMilestones: data.milestones.length,
          totalValues: data.brandValues.length,
          lastUpdatedAt,
        },
        ...data,
      },
    });
  } catch (error) {
    return next(error);
  }
};

export const getAdminAboutSeo = async (_req, res, next) => {
  try {
    await ensureAboutCmsSeeded();
    const seo = await prisma.aboutPageSetting.findFirst({ orderBy: { id: 'asc' } });
    return sendSuccess(res, { data: { seo } });
  } catch (error) {
    return next(error);
  }
};

export const updateAdminAboutSeo = async (req, res, next) => {
  try {
    await ensureAboutCmsSeeded();
    const existing = await prisma.aboutPageSetting.findFirst({ orderBy: { id: 'asc' } });
    const seo = existing
      ? await prisma.aboutPageSetting.update({
          where: { id: existing.id },
          data: req.body,
        })
      : await prisma.aboutPageSetting.create({ data: req.body });

    return sendSuccess(res, { message: 'About Us SEO settings saved.', data: { seo } });
  } catch (error) {
    return next(error);
  }
};

// ==========================================
// ADMIN SECTIONS CRUD + REORDER + DUPLICATE
// ==========================================

export const getAdminAboutSections = async (_req, res, next) => {
  try {
    const { sections } = await fetchFullCmsState(false);
    return sendSuccess(res, { data: { sections } });
  } catch (error) {
    return next(error);
  }
};

export const createAdminAboutSection = async (req, res, next) => {
  try {
    await ensureAboutCmsSeeded();
    const last = await prisma.aboutSection.findFirst({ orderBy: { displayOrder: 'desc' } });
    const nextOrder = req.body.displayOrder ?? (last ? last.displayOrder + 1 : 0);

    const section = await prisma.aboutSection.create({
      data: {
        ...req.body,
        displayOrder: nextOrder,
      },
      include: {
        mediaItems: true,
        pillars: true,
        milestones: true,
        brandValues: true,
      },
    });

    return sendSuccess(res, {
      statusCode: 201,
      message: 'Section created successfully.',
      data: { section },
    });
  } catch (error) {
    return next(error);
  }
};

export const updateAdminAboutSection = async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const existing = await prisma.aboutSection.findUnique({ where: { id } });
    if (!existing) {
      return sendError(res, { message: 'About section not found.', statusCode: 404 });
    }

    const section = await prisma.aboutSection.update({
      where: { id },
      data: req.body,
      include: {
        mediaItems: { orderBy: { displayOrder: 'asc' } },
        pillars: { orderBy: { displayOrder: 'asc' } },
        milestones: { orderBy: { displayOrder: 'asc' } },
        brandValues: { orderBy: { displayOrder: 'asc' } },
      },
    });

    return sendSuccess(res, { message: 'Section updated successfully.', data: { section } });
  } catch (error) {
    return next(error);
  }
};

export const publishAdminAboutSection = async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const existing = await prisma.aboutSection.findUnique({ where: { id } });
    if (!existing) {
      return sendError(res, { message: 'About section not found.', statusCode: 404 });
    }

    const section = await prisma.aboutSection.update({
      where: { id },
      data: {
        ...(req.body.status !== undefined ? { status: req.body.status } : {}),
        ...(req.body.isActive !== undefined ? { isActive: req.body.isActive } : {}),
      },
    });

    return sendSuccess(res, { message: 'Section status updated.', data: { section } });
  } catch (error) {
    return next(error);
  }
};

export const duplicateAdminAboutSection = async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const source = await prisma.aboutSection.findUnique({ where: { id } });
    if (!source) {
      return sendError(res, { message: 'About section not found.', statusCode: 404 });
    }

    const last = await prisma.aboutSection.findFirst({ orderBy: { displayOrder: 'desc' } });
    const duplicated = await prisma.aboutSection.create({
      data: {
        sectionName: `${source.sectionName} (Copy)`,
        sectionType: source.sectionType,
        title: `${source.title} (Copy)`,
        subtitle: source.subtitle,
        shortDescription: source.shortDescription,
        detailedDescription: source.detailedDescription,
        content: source.content,
        layoutType: source.layoutType,
        backgroundColor: source.backgroundColor,
        textAlignment: source.textAlignment,
        displayOrder: (last?.displayOrder ?? 0) + 1,
        isActive: source.isActive,
        status: 'draft',
      },
    });

    return sendSuccess(res, {
      statusCode: 201,
      message: 'Section duplicated as draft.',
      data: { section: duplicated },
    });
  } catch (error) {
    return next(error);
  }
};

export const deleteAdminAboutSection = async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const existing = await prisma.aboutSection.findUnique({ where: { id } });
    if (!existing) {
      return sendError(res, { message: 'About section not found.', statusCode: 404 });
    }

    await prisma.aboutSection.delete({ where: { id } });
    return sendSuccess(res, { message: 'Section deleted.' });
  } catch (error) {
    return next(error);
  }
};

export const reorderAdminAboutSections = async (req, res, next) => {
  try {
    const { orderedIds } = req.body;
    await prisma.$transaction(
      orderedIds.map((id, idx) =>
        prisma.aboutSection.updateMany({
          where: { id },
          data: { displayOrder: idx },
        })
      )
    );
    const sections = await prisma.aboutSection.findMany({
      orderBy: [{ displayOrder: 'asc' }, { id: 'asc' }],
    });
    return sendSuccess(res, { message: 'Sections reordered.', data: { sections } });
  } catch (error) {
    return next(error);
  }
};

// ==========================================
// ADMIN PILLARS CRUD + REORDER
// ==========================================

export const getAdminAboutPillars = async (_req, res, next) => {
  try {
    await ensureAboutCmsSeeded();
    const pillars = await prisma.aboutPillar.findMany({
      orderBy: [{ displayOrder: 'asc' }, { id: 'asc' }],
    });
    return sendSuccess(res, { data: { pillars } });
  } catch (error) {
    return next(error);
  }
};

export const createAdminAboutPillar = async (req, res, next) => {
  try {
    await ensureAboutCmsSeeded();
    let targetSectionId = req.body.sectionId || null;
    if (!targetSectionId) {
      const sec = await prisma.aboutSection.findFirst({ where: { sectionType: 'pillars' } });
      targetSectionId = sec?.id || null;
    }
    const last = await prisma.aboutPillar.findFirst({ orderBy: { displayOrder: 'desc' } });
    const pillar = await prisma.aboutPillar.create({
      data: {
        ...req.body,
        sectionId: targetSectionId,
        displayOrder: req.body.displayOrder ?? (last ? last.displayOrder + 1 : 0),
      },
    });
    return sendSuccess(res, { statusCode: 201, message: 'Pillar added.', data: { pillar } });
  } catch (error) {
    return next(error);
  }
};

export const updateAdminAboutPillar = async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const pillar = await prisma.aboutPillar.update({
      where: { id },
      data: req.body,
    });
    return sendSuccess(res, { message: 'Pillar updated.', data: { pillar } });
  } catch (error) {
    return next(error);
  }
};

export const deleteAdminAboutPillar = async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    await prisma.aboutPillar.delete({ where: { id } });
    return sendSuccess(res, { message: 'Pillar deleted.' });
  } catch (error) {
    return next(error);
  }
};

export const reorderAdminAboutPillars = async (req, res, next) => {
  try {
    const { orderedIds } = req.body;
    await prisma.$transaction(
      orderedIds.map((id, idx) =>
        prisma.aboutPillar.updateMany({
          where: { id },
          data: { displayOrder: idx },
        })
      )
    );
    const pillars = await prisma.aboutPillar.findMany({
      orderBy: [{ displayOrder: 'asc' }, { id: 'asc' }],
    });
    return sendSuccess(res, { message: 'Pillars reordered.', data: { pillars } });
  } catch (error) {
    return next(error);
  }
};

// ==========================================
// ADMIN JOURNEY MILESTONES CRUD + REORDER
// ==========================================

export const getAdminAboutMilestones = async (_req, res, next) => {
  try {
    await ensureAboutCmsSeeded();
    const milestones = await prisma.aboutJourneyMilestone.findMany({
      orderBy: [{ displayOrder: 'asc' }, { id: 'asc' }],
    });
    return sendSuccess(res, { data: { milestones } });
  } catch (error) {
    return next(error);
  }
};

export const createAdminAboutMilestone = async (req, res, next) => {
  try {
    await ensureAboutCmsSeeded();
    let targetSectionId = req.body.sectionId || null;
    if (!targetSectionId) {
      const sec = await prisma.aboutSection.findFirst({ where: { sectionType: 'brand_story' } });
      targetSectionId = sec?.id || null;
    }
    const last = await prisma.aboutJourneyMilestone.findFirst({ orderBy: { displayOrder: 'desc' } });
    const milestone = await prisma.aboutJourneyMilestone.create({
      data: {
        ...req.body,
        sectionId: targetSectionId,
        displayOrder: req.body.displayOrder ?? (last ? last.displayOrder + 1 : 0),
      },
    });
    return sendSuccess(res, { statusCode: 201, message: 'Milestone added.', data: { milestone } });
  } catch (error) {
    return next(error);
  }
};

export const updateAdminAboutMilestone = async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const milestone = await prisma.aboutJourneyMilestone.update({
      where: { id },
      data: req.body,
    });
    return sendSuccess(res, { message: 'Milestone updated.', data: { milestone } });
  } catch (error) {
    return next(error);
  }
};

export const deleteAdminAboutMilestone = async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    await prisma.aboutJourneyMilestone.delete({ where: { id } });
    return sendSuccess(res, { message: 'Milestone deleted.' });
  } catch (error) {
    return next(error);
  }
};

export const reorderAdminAboutMilestones = async (req, res, next) => {
  try {
    const { orderedIds } = req.body;
    await prisma.$transaction(
      orderedIds.map((id, idx) =>
        prisma.aboutJourneyMilestone.updateMany({
          where: { id },
          data: { displayOrder: idx },
        })
      )
    );
    const milestones = await prisma.aboutJourneyMilestone.findMany({
      orderBy: [{ displayOrder: 'asc' }, { id: 'asc' }],
    });
    return sendSuccess(res, { message: 'Milestones reordered.', data: { milestones } });
  } catch (error) {
    return next(error);
  }
};

// ==========================================
// ADMIN BRAND VALUES CRUD + REORDER
// ==========================================

export const getAdminAboutValues = async (_req, res, next) => {
  try {
    await ensureAboutCmsSeeded();
    const brandValues = await prisma.aboutBrandValue.findMany({
      orderBy: [{ displayOrder: 'asc' }, { id: 'asc' }],
    });
    return sendSuccess(res, { data: { brandValues } });
  } catch (error) {
    return next(error);
  }
};

export const createAdminAboutValue = async (req, res, next) => {
  try {
    await ensureAboutCmsSeeded();
    let targetSectionId = req.body.sectionId || null;
    if (!targetSectionId) {
      const sec = await prisma.aboutSection.findFirst({ where: { sectionType: 'brand_values' } });
      targetSectionId = sec?.id || null;
    }
    const last = await prisma.aboutBrandValue.findFirst({ orderBy: { displayOrder: 'desc' } });
    const brandValue = await prisma.aboutBrandValue.create({
      data: {
        ...req.body,
        sectionId: targetSectionId,
        displayOrder: req.body.displayOrder ?? (last ? last.displayOrder + 1 : 0),
      },
    });
    return sendSuccess(res, { statusCode: 201, message: 'Brand value added.', data: { brandValue } });
  } catch (error) {
    return next(error);
  }
};

export const updateAdminAboutValue = async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const brandValue = await prisma.aboutBrandValue.update({
      where: { id },
      data: req.body,
    });
    return sendSuccess(res, { message: 'Brand value updated.', data: { brandValue } });
  } catch (error) {
    return next(error);
  }
};

export const deleteAdminAboutValue = async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    await prisma.aboutBrandValue.delete({ where: { id } });
    return sendSuccess(res, { message: 'Brand value deleted.' });
  } catch (error) {
    return next(error);
  }
};

export const reorderAdminAboutValues = async (req, res, next) => {
  try {
    const { orderedIds } = req.body;
    await prisma.$transaction(
      orderedIds.map((id, idx) =>
        prisma.aboutBrandValue.updateMany({
          where: { id },
          data: { displayOrder: idx },
        })
      )
    );
    const brandValues = await prisma.aboutBrandValue.findMany({
      orderBy: [{ displayOrder: 'asc' }, { id: 'asc' }],
    });
    return sendSuccess(res, { message: 'Brand values reordered.', data: { brandValues } });
  } catch (error) {
    return next(error);
  }
};

// ==========================================
// ADMIN ABOUT MEDIA MANAGER CRUD
// ==========================================

export const getAdminAboutMedia = async (req, res, next) => {
  try {
    await ensureAboutCmsSeeded();
    const { category, mediaType } = req.query;
    const where = {};
    if (category) where.category = String(category);
    if (mediaType && ['image', 'video'].includes(mediaType)) where.mediaType = mediaType;

    const media = await prisma.aboutSectionMedia.findMany({
      where,
      orderBy: [{ displayOrder: 'asc' }, { id: 'asc' }],
      include: { section: { select: { id: true, sectionName: true, sectionType: true } } },
    });
    return sendSuccess(res, { data: { media } });
  } catch (error) {
    return next(error);
  }
};

export const getAdminMediaLibraryChoices = async (_req, res, next) => {
  try {
    const library = await prisma.media.findMany({
      orderBy: { createdAt: 'desc' },
      take: 60,
    });
    return sendSuccess(res, { data: { library } });
  } catch (error) {
    return next(error);
  }
};

export const createAdminAboutMedia = async (req, res, next) => {
  try {
    await ensureAboutCmsSeeded();
    const last = await prisma.aboutSectionMedia.findFirst({ orderBy: { displayOrder: 'desc' } });
    const item = await prisma.aboutSectionMedia.create({
      data: {
        ...req.body,
        displayOrder: req.body.displayOrder ?? (last ? last.displayOrder + 1 : 0),
      },
    });
    return sendSuccess(res, {
      statusCode: 201,
      message: 'Media item added to About Us gallery.',
      data: { item },
    });
  } catch (error) {
    return next(error);
  }
};

export const updateAdminAboutMedia = async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const existing = await prisma.aboutSectionMedia.findUnique({ where: { id } });
    if (!existing) {
      return sendError(res, { message: 'Media item not found.', statusCode: 404 });
    }

    // If replacing media with a different Cloudinary asset, delete previous unused cloud asset cleanly
    if (
      req.body.cloudinaryPublicId &&
      existing.cloudinaryPublicId &&
      req.body.cloudinaryPublicId !== existing.cloudinaryPublicId
    ) {
      deleteCloudinaryAsset(existing.cloudinaryPublicId, existing.mediaType).catch(() => {});
    }

    const item = await prisma.aboutSectionMedia.update({
      where: { id },
      data: req.body,
    });
    return sendSuccess(res, { message: 'Media item updated.', data: { item } });
  } catch (error) {
    return next(error);
  }
};

export const deleteAdminAboutMedia = async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const existing = await prisma.aboutSectionMedia.findUnique({ where: { id } });
    if (!existing) {
      return sendError(res, { message: 'Media item not found.', statusCode: 404 });
    }

    await prisma.aboutSectionMedia.delete({ where: { id } });

    if (existing.cloudinaryPublicId) {
      await deleteCloudinaryAsset(existing.cloudinaryPublicId, existing.mediaType);
    }

    return sendSuccess(res, { message: 'Media item deleted.' });
  } catch (error) {
    return next(error);
  }
};

export const reorderAdminAboutMedia = async (req, res, next) => {
  try {
    const { orderedIds } = req.body;
    await prisma.$transaction(
      orderedIds.map((id, idx) =>
        prisma.aboutSectionMedia.updateMany({
          where: { id },
          data: { displayOrder: idx },
        })
      )
    );
    const media = await prisma.aboutSectionMedia.findMany({
      orderBy: [{ displayOrder: 'asc' }, { id: 'asc' }],
    });
    return sendSuccess(res, { message: 'Media items reordered.', data: { media } });
  } catch (error) {
    return next(error);
  }
};
